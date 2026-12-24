-- Disposable restored clone ONLY. Synthetic users have no credentials.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE g uuid:=gen_random_uuid();p uuid:=gen_random_uuid();o uuid:=gen_random_uuid();c uuid:=gen_random_uuid();
 n uuid;copy_note uuid;player_note uuid;other_note uuid;image uuid;secret uuid;result uuid;
 bytes bytea:=decode('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efa31af30000000049454e44ae426082','hex');
 rich jsonb;before_hash text;after_hash text;rows_count integer;
BEGIN
 IF current_database()='hollowgate' THEN RAISE EXCEPTION 'QA fixtures forbidden in production database';END IF;
 IF has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.note_image_blobs','SELECT')
  OR has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.note_image_links','UPDATE')
  OR has_function_privilege('hollowgate_api_runtime',
   'hollowgate_vtt.save_member_campaign_note_before_images_045(uuid,uuid,uuid,text,jsonb,integer,text)','EXECUTE')
  OR NOT has_function_privilege('hollowgate_api_runtime',
   'hollowgate_vtt.upload_member_note_image(uuid,uuid,uuid,text,integer,integer,bytea)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected Note image runtime privileges';END IF;
 SELECT md5(coalesce(string_agg(s,',' ORDER BY s),'')) INTO before_hash FROM(
  SELECT 'n:'||id::text||':'||md5(to_jsonb(baseline_note)::text) s FROM hollowgate_vtt.campaign_notes baseline_note
  UNION ALL SELECT 'f:'||id::text||':'||md5(to_jsonb(f)::text) FROM hollowgate_vtt.campaign_note_folders f
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
  UNION ALL SELECT 'u:'||id::text||':'||md5(to_jsonb(u)::text) FROM hollowgate_auth.users u
 ) baseline;
 INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES
 (g,'qa-gm-'||g::text||'@example.invalid','QA GM','active',now(),'local'),
 (p,'qa-player-'||p::text||'@example.invalid','QA Player','active',now(),'local'),
 (o,'qa-other-'||o::text||'@example.invalid','QA Other','active',now(),'local');
 INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES(c,g,'QA Note images 045','hsc');
 PERFORM hollowgate_vtt.set_campaign_membership(g,c,p,'player',true);
 PERFORM hollowgate_vtt.set_campaign_membership(g,c,o,'player',true);
 n:=hollowgate_vtt.create_member_campaign_note(g,c,'Private GM',NULL,'gm');
 copy_note:=hollowgate_vtt.create_member_campaign_note(g,c,'Copy',NULL,'gm');
 player_note:=hollowgate_vtt.create_member_campaign_note(p,c,'Private player',NULL,'shared');
 other_note:=hollowgate_vtt.create_member_campaign_note(o,c,'Other',NULL,'shared');
 SELECT image_id INTO image FROM hollowgate_vtt.upload_member_note_image(g,c,n,'image/png',1,1,bytes);
 rich:=jsonb_build_object('type','doc','content',jsonb_build_array(jsonb_build_object('type','image',
  'attrs',jsonb_build_object('src','/vtt/campaigns/'||c::text||'/note-images/'||image::text||'/content'))));
 result:=hollowgate_vtt.save_member_campaign_note(g,c,n,'Private GM',rich,0,'private');
 IF image IS NULL OR result IS DISTINCT FROM n THEN RAISE EXCEPTION 'Image upload/save failed';END IF;
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_note_image(p,c,image);
 IF rows_count<>0 THEN RAISE EXCEPTION 'Player read GM-only image';END IF;
 SELECT image_id INTO result FROM hollowgate_vtt.upload_member_note_image(g,c,copy_note,'image/png',1,1,bytes);
 IF result IS DISTINCT FROM image THEN RAISE EXCEPTION 'Identical bytes were stored twice';END IF;
 PERFORM hollowgate_vtt.save_member_campaign_note(g,c,copy_note,'Copy',rich,0,'private');
 PERFORM hollowgate_vtt.move_gm_campaign_note_scope(g,c,n,'shared');
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_note_image(p,c,image);
 IF rows_count<>1 THEN RAISE EXCEPTION 'Authorized shared image not readable';END IF;
 PERFORM hollowgate_vtt.move_gm_campaign_note_scope(g,c,n,'gm');
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_note_image(p,c,image);
 IF rows_count<>0 THEN RAISE EXCEPTION 'Hidden image did not reevaluate authorization';END IF;
 BEGIN
  PERFORM hollowgate_vtt.save_member_campaign_note(o,c,other_note,'FORBIDDEN asset copy',rich,0,'all');
  RAISE EXCEPTION 'Asset reference laundering accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=other_note AND title<>'Other')
 THEN RAISE EXCEPTION 'Rejected image reference had partial effects';END IF;
 SELECT image_id INTO secret FROM hollowgate_vtt.upload_member_note_image(p,c,player_note,'image/png',1,1,bytes);
 PERFORM hollowgate_vtt.save_member_campaign_note(p,c,player_note,'Private player',rich,0,'private');
 result:=hollowgate_vtt.save_member_campaign_note(g,c,player_note,'FORBIDDEN privacy override',rich,0,'all');
 IF result IS NOT NULL THEN RAISE EXCEPTION 'Image support weakened author-only privacy';END IF;
 UPDATE hollowgate_vtt.campaign_notes SET status='archived' WHERE id=player_note;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_blobs WHERE id=secret)
 THEN RAISE EXCEPTION 'Archiving deleted recoverable image bytes';END IF;
 UPDATE hollowgate_vtt.campaign_notes SET status='active' WHERE id=player_note;
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_note_image(p,c,secret);
 IF rows_count<>1 THEN RAISE EXCEPTION 'Restoration lost image';END IF;
 DELETE FROM hollowgate_vtt.campaign_notes WHERE campaign_id=c;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_blobs WHERE campaign_id=c)
 THEN RAISE EXCEPTION 'Last permanent reference deletion leaked image bytes';END IF;
 SELECT md5(coalesce(string_agg(s,',' ORDER BY s),'')) INTO after_hash FROM(
  SELECT 'n:'||id::text||':'||md5(to_jsonb(baseline_note)::text) s FROM hollowgate_vtt.campaign_notes baseline_note WHERE campaign_id<>c
  UNION ALL SELECT 'f:'||id::text||':'||md5(to_jsonb(f)::text) FROM hollowgate_vtt.campaign_note_folders f WHERE campaign_id<>c
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
  UNION ALL SELECT 'u:'||id::text||':'||md5(to_jsonb(u)::text) FROM hollowgate_auth.users u WHERE id NOT IN(g,p,o)
 ) preserved;
 IF before_hash IS DISTINCT FROM after_hash THEN RAISE EXCEPTION 'Existing Note/folder/media/user data changed';END IF;
END $$;
ROLLBACK;
SELECT 'NOTE_IMAGES_CLONE_OK' AS result;
