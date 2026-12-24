-- ONLY a disposable restored clone. All fixture writes roll back.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE g uuid:=gen_random_uuid();p uuid:=gen_random_uuid();o uuid:=gen_random_uuid();c uuid:=gen_random_uuid();
 die uuid:=gen_random_uuid();message uuid:=gen_random_uuid();note uuid;other_note uuid;
 image uuid;lease uuid;second_image uuid;second_lease uuid;v jsonb;definition jsonb;doc jsonb;payload jsonb;result uuid;
BEGIN
 IF current_database() NOT LIKE 'hg_dice_clone_%' THEN
  RAISE EXCEPTION 'Custom smoke requires an explicitly named disposable clone';END IF;
 IF has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.custom_dice','SELECT')
  OR has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.note_dice_face_links','INSERT')
  OR has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.sync_note_dice_faces(uuid,uuid,uuid,jsonb)','EXECUTE')
  OR NOT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.read_member_dice_face(uuid,uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected Custom runtime privileges';END IF;
 INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES
 (g,'qa-dice-g-'||g::text||'@example.invalid','QA Dice GM','active',now(),'local'),
 (p,'qa-dice-p-'||p::text||'@example.invalid','QA Dice Player','active',now(),'local'),
 (o,'qa-dice-o-'||o::text||'@example.invalid','QA Dice Other','active',now(),'local');
 INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES(c,g,'QA Custom clone','hsc');
 PERFORM hollowgate_vtt.set_campaign_membership(g,c,p,'player',true);
 PERFORM hollowgate_vtt.set_campaign_membership(g,c,o,'player',true);
 note:=hollowgate_vtt.create_member_campaign_note(p,c,'Private player Custom',NULL,'shared');
 other_note:=hollowgate_vtt.create_member_campaign_note(o,c,'Other Custom',NULL,'shared');
 SELECT image_id,lease_id INTO image,lease FROM hollowgate_vtt.upload_member_dice_face(p,c,die,'image/png',1,1,decode(
  '89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efa31af30000000049454e44ae426082','hex'));
 SELECT image_id,lease_id INTO second_image,second_lease FROM hollowgate_vtt.upload_member_dice_face(p,c,die,'image/png',1,1,decode(
  '89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efa31af30000000049454e44ae426082','hex'));
 IF image IS NULL OR image IS DISTINCT FROM second_image OR lease IS NOT DISTINCT FROM second_lease
 THEN RAISE EXCEPTION 'Dedup/per-upload lease failure';END IF;
 PERFORM hollowgate_vtt.cancel_member_dice_face(p,c,die,image,lease);
 IF NOT hollowgate_vtt.can_read_private_dice_face(p,c,image) THEN RAISE EXCEPTION 'Cancellation removed another lease';END IF;
 v:=jsonb_build_object('kind','image','assetPath',image::text,'publicUrl','/vtt/campaigns/'||c::text||'/dice-face-images/'||image::text||'/content');
 SELECT jsonb_build_object('name','QA Image die','sides',6,'quickRollQuantity',1,'definitionMode','faces',
  'resultDisplayMode','single','bodyColor','#20242f','symbolColor','#ffffff','skinId','none',
  'effectsEnabled',false,'textureScale',100,'iconName',NULL,
  'faces',jsonb_agg(jsonb_build_object('index',n,'role','single','visual',v,'label','',
    'numericValue',n,'resultGroup',NULL,'isLibraryIcon',n=1))) INTO definition FROM generate_series(1,6) n;
 PERFORM hollowgate_vtt.save_member_custom_die(p,c,die,definition,true);
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_custom_dice(g,c)) THEN RAISE EXCEPTION 'GM enumerated player library';END IF;
 doc:=jsonb_build_object('type','doc','content',jsonb_build_array(jsonb_build_object('type','paragraph','content',
  jsonb_build_array(jsonb_build_object('type','text','text',chr(8203),'marks',jsonb_build_array(
   jsonb_build_object('type','inlineDice','attrs',jsonb_build_object('mode','custom','customDie',definition))))))));
 result:=hollowgate_vtt.save_member_campaign_note(p,c,note,'Private player Custom',doc,0,'private');
 IF result IS DISTINCT FROM note THEN RAISE EXCEPTION 'Note snapshot save failed';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.read_member_dice_face(o,c,image)) THEN RAISE EXCEPTION 'Private Note leaked face';END IF;
 BEGIN
  PERFORM hollowgate_vtt.save_member_campaign_note(o,c,other_note,'FORBIDDEN',doc,0,'all');
  RAISE EXCEPTION 'Unauthorized Note face was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=other_note AND title='FORBIDDEN')
 THEN RAISE EXCEPTION 'Denied Note save had partial effects';END IF;
 PERFORM hollowgate_vtt.save_member_campaign_note(p,c,note,'Shared player Custom',doc,0,'all');
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.read_member_dice_face(o,c,image)) THEN RAISE EXCEPTION 'Shared Note face unreadable';END IF;
 PERFORM hollowgate_vtt.save_member_campaign_note(p,c,note,'Private player Custom',doc,0,'private');
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.read_member_dice_face(o,c,image)) THEN RAISE EXCEPTION 'Privacy change did not revoke face read';END IF;
 payload:=jsonb_build_object('visibility','public','sourceItems',jsonb_build_array(jsonb_build_object('kind','custom-die','customDie',definition)));
 result:=hollowgate_vtt.insert_campaign_chat(p,c,message,'roll','QA Custom roll',payload);
 IF result IS DISTINCT FROM message OR NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications WHERE ref_id=message)
 THEN RAISE EXCEPTION 'Atomic chat publication failed';END IF;
 PERFORM hollowgate_vtt.delete_campaign_chat_message(p,c,message);
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications WHERE ref_id=message)
 THEN RAISE EXCEPTION 'Chat publication cleanup failed';END IF;
 UPDATE hollowgate_vtt.campaign_notes SET status='archived' WHERE id=note;
 PERFORM hollowgate_vtt.collect_dice_faces(c);
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_blobs WHERE id=image) THEN RAISE EXCEPTION 'Trash lost referenced face bytes';END IF;
 PERFORM hollowgate_vtt.set_campaign_membership(g,c,p,'player',false);
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.read_member_dice_face(p,c,image)) THEN RAISE EXCEPTION 'Revoked member read face';END IF;
END $$;
ROLLBACK;
SELECT 'CUSTOM_DICE_CLONE_SMOKE_OK' AS result;
