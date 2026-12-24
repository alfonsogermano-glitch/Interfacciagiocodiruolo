-- Clone-only regression. All fixtures and changes are rolled back.
BEGIN;
DO $$
DECLARE gm uuid:=gen_random_uuid();player uuid:=gen_random_uuid();outsider uuid:=gen_random_uuid();
 campaign uuid;npc uuid:=gen_random_uuid();hidden uuid:=gen_random_uuid();
 changed uuid;before_payload jsonb;after_payload jsonb;projected jsonb;
BEGIN
 INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source)
 VALUES(gm,gm::text||'@visibility.invalid','QA GM','active',now(),'local'),
 (player,player::text||'@visibility.invalid','QA player','active',now(),'local'),
 (outsider,outsider::text||'@visibility.invalid','QA outsider','active',now(),'local');
 SELECT hollowgate_vtt.create_owned_campaign(gm,'Visibility clone QA','','hsc') INTO campaign;
 SELECT hollowgate_vtt.set_campaign_membership(gm,campaign,player,'player',true) INTO changed;
 before_payload:=jsonb_build_object('id',npc,'campaignId',campaign,'name','Imported NPC',
  'visible_to_players',true,'notes','private QA','secrets','private QA',
  'portrait_image_url','https://legacy.supabase.co/private.png',
  'portrait_crop',jsonb_build_object('center_x',0.5,'center_y',0.5,'zoom',1),
  'max_freschezza',12);
 INSERT INTO hollowgate_vtt.narrative_content_documents VALUES(npc,campaign,'npcs',before_payload);
 INSERT INTO hollowgate_vtt.narrative_content_documents VALUES(hidden,campaign,'monsters',
  jsonb_build_object('name','Hidden QA','visible_to_players',true,'visibleToPlayers',false));
 SELECT payload INTO projected FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'npcs') WHERE id=npc;
 IF projected IS NULL OR projected ?| ARRAY['notes','secrets','portraitImageUrl']
  OR projected->>'maxFreschezza'<>'12'
 THEN RAISE EXCEPTION 'Imported visibility/projection regression';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'monsters'))
 THEN RAISE EXCEPTION 'Explicit false did not override legacy true';END IF;
 IF hollowgate_vtt.set_owned_narrative_visibility(player,campaign,'npcs',npc,false) IS NOT NULL
  OR hollowgate_vtt.set_owned_narrative_visibility(outsider,campaign,'npcs',npc,false) IS NOT NULL
 THEN RAISE EXCEPTION 'Non-owner changed visibility';END IF;
 IF hollowgate_vtt.set_owned_narrative_visibility(gm,campaign,'npcs',npc,false) IS DISTINCT FROM npc
 THEN RAISE EXCEPTION 'Owner could not hide imported entity';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'npcs'))
 THEN RAISE EXCEPTION 'Hidden NPC leaked';END IF;
 IF hollowgate_vtt.set_owned_narrative_visibility(gm,campaign,'npcs',npc,true) IS DISTINCT FROM npc
 THEN RAISE EXCEPTION 'Owner could not show imported entity';END IF;
 SELECT payload INTO after_payload FROM hollowgate_vtt.narrative_content_documents WHERE id=npc AND campaign_id=campaign;
 IF after_payload IS DISTINCT FROM (before_payload||'{"visibleToPlayers":true}'::jsonb)
 THEN RAISE EXCEPTION 'Visibility rewrote unrelated content';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(outsider,campaign,'npcs'))
 THEN RAISE EXCEPTION 'Outsider read narrative';END IF;
 SELECT hollowgate_vtt.set_campaign_membership(gm,campaign,player,'player',false) INTO changed;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'npcs'))
 THEN RAISE EXCEPTION 'Revoked player retained visibility';END IF;
 IF has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.narrative_content_documents','SELECT')
  OR NOT has_function_privilege('hollowgate_api_runtime',
   'hollowgate_vtt.set_owned_narrative_visibility(uuid,uuid,text,uuid,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'Visibility runtime grants incorrect';END IF;
END $$;
ROLLBACK;
