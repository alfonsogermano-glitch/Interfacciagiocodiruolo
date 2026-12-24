-- Restored disposable clone only. No credentials or live identities.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE g uuid:=gen_random_uuid();p uuid:=gen_random_uuid();c uuid:=gen_random_uuid();
 n uuid;image uuid;rich jsonb;drawing jsonb;rows_count integer;before_hash text;after_hash text;
 bytes bytea:=decode('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efa31af30000000049454e44ae426082','hex');
BEGIN
 IF current_database()='hollowgate' THEN RAISE EXCEPTION 'Map image QA forbidden in production database';END IF;
 IF has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.note_image_map_links','SELECT')
  OR has_function_privilege('hollowgate_api_runtime',
   'hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)','EXECUTE')
  OR NOT has_function_privilege('hollowgate_api_runtime',
   'hollowgate_vtt.read_member_map_note_image(uuid,uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected map image runtime privileges';END IF;
 SELECT md5(coalesce(string_agg(s,',' ORDER BY s),'')) INTO before_hash FROM(
  SELECT 'd:'||campaign_id||':'||document_key||':'||md5(to_jsonb(d)::text) s FROM hollowgate_vtt.campaign_documents d
  UNION ALL SELECT 'n:'||id||':'||md5(to_jsonb(baseline_note)::text) FROM hollowgate_vtt.campaign_notes baseline_note
  UNION ALL SELECT 'a:'||id||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
  UNION ALL SELECT 'b:'||id||':'||md5(to_jsonb(b)::text) FROM hollowgate_vtt.note_image_blobs b
 ) baseline;
 INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES
 (g,'qa-map-gm-'||g||'@example.invalid','QA Map GM','active',now(),'local'),
 (p,'qa-map-player-'||p||'@example.invalid','QA Map Player','active',now(),'local');
 INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES(c,g,'QA Note map images 046','hsc');
 PERFORM hollowgate_vtt.set_campaign_membership(g,c,p,'player',true);
 n:=hollowgate_vtt.create_member_campaign_note(g,c,'Private Note',NULL,'gm');
 SELECT image_id INTO image FROM hollowgate_vtt.upload_member_note_image(g,c,n,'image/png',1,1,bytes);
 rich:=jsonb_build_object('type','doc','content',jsonb_build_array(jsonb_build_object('type','image',
  'attrs',jsonb_build_object('src','/vtt/campaigns/'||c||'/note-images/'||image||'/content'))));
 PERFORM hollowgate_vtt.save_member_campaign_note(g,c,n,'Private Note',rich,0,'private');
 drawing:=jsonb_build_object('id',gen_random_uuid(),'kind','image','visible',true,
  'imageSrc','/vtt/campaigns/'||c||'/map-note-images/'||image||'/content');
 IF hollowgate_vtt.save_owned_campaign_document(p,c,'active-scene',jsonb_build_object('mapDrawings',jsonb_build_array(drawing)))
 THEN RAISE EXCEPTION 'Player impersonated GM publication';END IF;
 PERFORM hollowgate_vtt.save_owned_campaign_document(g,c,'session-map-drawings',jsonb_build_object('chapter',jsonb_build_array(drawing)));
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_map_note_image(p,c,image);
 IF rows_count<>0 THEN RAISE EXCEPTION 'Unpublished private chapter exposed image';END IF;
 PERFORM hollowgate_vtt.save_owned_campaign_document(g,c,'active-scene',jsonb_build_object('mapDrawings',jsonb_build_array(drawing)));
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_map_note_image(p,c,image);
 IF rows_count<>1 THEN RAISE EXCEPTION 'Published map image unavailable';END IF;
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_note_image(p,c,image);
 IF rows_count<>0 THEN RAISE EXCEPTION 'Map sharing opened private Note URL';END IF;
 DELETE FROM hollowgate_vtt.campaign_notes WHERE id=n;
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_map_note_image(p,c,image);
 IF rows_count<>1 THEN RAISE EXCEPTION 'Deleting source Note deleted map bytes';END IF;
 IF(SELECT count(*) FROM hollowgate_vtt.note_image_blobs WHERE campaign_id=c)<>1
 THEN RAISE EXCEPTION 'Map duplicated canonical image bytes';END IF;
 PERFORM hollowgate_vtt.save_owned_campaign_document(g,c,'active-scene',
  jsonb_build_object('mapDrawings',jsonb_build_array(drawing||'{"visible":false}'::jsonb)));
 SELECT count(*) INTO rows_count FROM hollowgate_vtt.read_member_map_note_image(p,c,image);
 IF rows_count<>0 THEN RAISE EXCEPTION 'Hidden map image remained readable';END IF;
 BEGIN
  PERFORM hollowgate_vtt.save_owned_campaign_document(g,c,'active-scene',
   jsonb_build_object('mapDrawings',jsonb_build_array(drawing||jsonb_build_object('imageSrc',
    '/vtt/campaigns/'||c||'/map-note-images/'||gen_random_uuid()||'/content'))));
  RAISE EXCEPTION 'Unknown image reference accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 DELETE FROM hollowgate_vtt.campaign_documents WHERE campaign_id=c;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_blobs WHERE campaign_id=c)
 THEN RAISE EXCEPTION 'Last permanent map reference leaked image bytes';END IF;
 SELECT md5(coalesce(string_agg(s,',' ORDER BY s),'')) INTO after_hash FROM(
  SELECT 'd:'||campaign_id||':'||document_key||':'||md5(to_jsonb(d)::text) s FROM hollowgate_vtt.campaign_documents d WHERE campaign_id<>c
  UNION ALL SELECT 'n:'||id||':'||md5(to_jsonb(baseline_note)::text) FROM hollowgate_vtt.campaign_notes baseline_note WHERE campaign_id<>c
  UNION ALL SELECT 'a:'||id||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
  UNION ALL SELECT 'b:'||id||':'||md5(to_jsonb(b)::text) FROM hollowgate_vtt.note_image_blobs b WHERE campaign_id<>c
 ) preserved;
 IF before_hash IS DISTINCT FROM after_hash THEN RAISE EXCEPTION 'Existing documents/Notes/media/image bytes changed';END IF;
END $$;
ROLLBACK;
SELECT 'NOTE_IMAGE_MAP_CLONE_OK' AS result;
