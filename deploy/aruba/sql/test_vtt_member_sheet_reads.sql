-- Run after 047 and narrative/001 against an isolated test database.
BEGIN;
DO $$
DECLARE gm uuid:=gen_random_uuid(); player uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid(); campaign uuid; pg uuid; npc uuid:=gen_random_uuid();
 monster uuid:=gen_random_uuid(); changed uuid; enabled boolean; n integer;
 secret jsonb:='{"style":"Jock","viaggio":"Campione","ambiti":{},"abilita":{},"tratti":[],"equipment":[],"notes":"GM secret","secrets":"private","unexpected":"hidden"}'::jsonb;
BEGIN
 INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source)
 VALUES (gm,'member-sheets-gm@example.org','GM','active',now(),'local'),
 (player,'member-sheets-player@example.org','Player','active',now(),'local'),
 (outsider,'member-sheets-outsider@example.org','Outsider','active',now(),'local');
 SELECT hollowgate_vtt.create_owned_campaign(gm,'Member sheets','','hsc') INTO campaign;
 SELECT hollowgate_vtt.set_campaign_membership(gm,campaign,player,'player',true) INTO changed;
 SELECT hollowgate_vtt.create_character_draft(gm,campaign,'Shared PG') INTO pg;
 SELECT hollowgate_vtt.save_owned_character_sheet(gm,campaign,pg,'Shared PG',secret) INTO changed;
 SELECT hollowgate_vtt.set_owned_character_availability(gm,campaign,pg,true) INTO enabled;
 IF NOT enabled THEN RAISE EXCEPTION 'PG prerequisite failed';END IF;
 SELECT count(*) INTO n FROM hollowgate_vtt.list_member_player_character_sheets(player,campaign)
 WHERE id=pg AND sheet_data->>'style'='Jock' AND NOT (sheet_data ?| ARRAY['notes','secrets','unexpected']);
 IF n<>1 THEN RAISE EXCEPTION 'Unassigned PG missing or private keys leaked';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.read_claimed_player_character_sheet(player,campaign,pg))
 THEN RAISE EXCEPTION 'Unclaimed full sheet leaked';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_player_character_sheets(outsider,campaign))
 THEN RAISE EXCEPTION 'Outsider read PG';END IF;
 IF hollowgate_vtt.save_owned_narrative_content(gm,campaign,'npcs',npc,
  jsonb_build_object('id',npc,'campaignId',campaign,'name','Visible NPC',
   'visibleToPlayers',true,'description','Public','notes','Private','secrets','GM only',
   'tabOrder',jsonb_build_array('secret'),'unexpected','hidden')) IS DISTINCT FROM npc
 THEN RAISE EXCEPTION 'NPC prerequisite failed';END IF;
 IF hollowgate_vtt.save_owned_narrative_content(gm,campaign,'monsters',monster,
  jsonb_build_object('id',monster,'campaignId',campaign,'name','Hidden monster',
   'visibleToPlayers',false)) IS DISTINCT FROM monster
 THEN RAISE EXCEPTION 'Monster prerequisite failed';END IF;
 SELECT count(*) INTO n FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'npcs')
 WHERE id=npc AND payload->>'description'='Public'
  AND NOT (payload ?| ARRAY['notes','secrets','tabOrder','unexpected']);
 IF n<>1 THEN RAISE EXCEPTION 'Visible NPC missing or private keys leaked';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'monsters'))
 THEN RAISE EXCEPTION 'Hidden monster leaked';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(outsider,campaign,'npcs'))
 THEN RAISE EXCEPTION 'Outsider read NPC';END IF;
 SELECT hollowgate_vtt.set_owned_character_player_assignment(gm,campaign,pg,player) INTO enabled;
 IF NOT enabled THEN RAISE EXCEPTION 'Claim prerequisite assignment failed';END IF;
 -- Claim is deliberately NOT inferred from assignment: full JSON is never
 -- returned merely because a GM assigned a character.
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.read_claimed_player_character_sheet(player,campaign,pg))
 THEN RAISE EXCEPTION 'Assignment granted full sheet without claim';END IF;
 SELECT hollowgate_vtt.set_campaign_membership(gm,campaign,player,'player',false) INTO changed;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_player_character_sheets(player,campaign))
 OR EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_visible_narrative_sheets(player,campaign,'npcs'))
 OR EXISTS(SELECT 1 FROM hollowgate_vtt.read_claimed_player_character_sheet(player,campaign,pg))
 THEN RAISE EXCEPTION 'Revoked member retained sheet access';END IF;
 IF has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.narrative_content_documents','SELECT')
 THEN RAISE EXCEPTION 'Runtime reads raw narrative documents';END IF;
END $$;
ROLLBACK;
