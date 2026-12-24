-- Fresh disposable restored clone ONLY. All QA rows/writes are rolled back.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE v_gm uuid;v_player uuid;v_campaign uuid:=gen_random_uuid();
 v_player_note uuid;v_gm_note uuid;v_child uuid;v_gm_child uuid;v_result uuid;v_before text;v_after text;
BEGIN
 -- Never depend on the status of real imported accounts and never activate
 -- one for QA. These credential-free synthetic identities exist only inside
 -- this rolled-back transaction on the disposable clone.
 IF current_database()='hollowgate'
 THEN RAISE EXCEPTION 'QA fixtures forbidden on the production database';END IF;
 v_gm:=gen_random_uuid();v_player:=gen_random_uuid();
 INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source)
 VALUES(v_gm,'qa-gm-'||v_gm::text||'@example.invalid','QA GM','active',now(),'local'),
  (v_player,'qa-player-'||v_player::text||'@example.invalid','QA Player','active',now(),'local');
 IF NOT has_function_privilege('hollowgate_api_runtime',
  'hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)','EXECUTE')
  OR has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.campaign_notes','UPDATE')
 THEN RAISE EXCEPTION 'Unexpected Note write privileges';END IF;
 SELECT md5(coalesce(string_agg(signature,',' ORDER BY signature),'')) INTO v_before FROM(
  SELECT 'n:'||id::text||':'||md5(to_jsonb(n)::text) AS signature FROM hollowgate_vtt.campaign_notes n
  UNION ALL SELECT 'f:'||id::text||':'||md5(to_jsonb(f)::text) FROM hollowgate_vtt.campaign_note_folders f
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 ) preserved;
 INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset)
 VALUES(v_campaign,v_gm,'QA one-click Show 044 - transactional only','hsc');
 PERFORM hollowgate_vtt.set_campaign_membership(v_gm,v_campaign,v_player,'player',true);
 v_player_note:=hollowgate_vtt.create_member_campaign_note(v_player,v_campaign,'Player Note',NULL,'shared');
 v_gm_note:=hollowgate_vtt.create_member_campaign_note(v_gm,v_campaign,'GM Note',NULL,'shared');
 IF v_player_note IS NULL OR v_gm_note IS NULL THEN RAISE EXCEPTION 'QA Note creation failed';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_player,v_campaign,v_player_note,
  'Player private','{"type":"doc"}',0,'private');
 IF v_result IS DISTINCT FROM v_player_note THEN RAISE EXCEPTION 'Author cannot make own Note private';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_gm,v_campaign,v_player_note,
  'FORBIDDEN privacy override','{"type":"doc"}',0,'all');
 IF v_result IS NOT NULL THEN RAISE EXCEPTION 'GM changed another author privacy';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=v_player_note
  AND(visibility<>'private' OR title<>'Player private'))
 THEN RAISE EXCEPTION 'Rejected GM privacy override had partial effects';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_gm,v_campaign,v_player_note,
  'Permitted GM content edit','{"type":"doc"}',0,'private');
 IF v_result IS DISTINCT FROM v_player_note THEN RAISE EXCEPTION 'Permitted GM content edit was blocked';END IF;
 v_result:=hollowgate_vtt.move_gm_campaign_note_scope(v_gm,v_campaign,v_player_note,'gm');
 IF v_result IS NOT NULL THEN RAISE EXCEPTION 'GM moved another author Note into GM scope';END IF;
 v_result:=hollowgate_vtt.move_gm_campaign_note_scope(v_player,v_campaign,v_player_note,'gm');
 IF v_result IS NOT NULL THEN RAISE EXCEPTION 'Player obtained GM section control';END IF;
 v_child:=hollowgate_vtt.create_member_campaign_note(v_gm,v_campaign,'GM-created child in Player Note',v_player_note,NULL);
 IF v_child IS NULL THEN RAISE EXCEPTION 'QA child creation failed';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_gm,v_campaign,v_child,
  'FORBIDDEN child override','{"type":"doc"}',0,'all');
 IF v_result IS NOT NULL THEN RAISE EXCEPTION 'GM bypassed parent author privacy through child creator';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_player,v_campaign,v_child,
  'Permitted parent author child edit','{"type":"doc"}',0,'all');
 IF v_result IS DISTINCT FROM v_child THEN RAISE EXCEPTION 'Parent author lost inherited child rights';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_player,v_campaign,v_player_note,
  'Author public','{"type":"doc"}',0,'all');
 IF v_result IS DISTINCT FROM v_player_note THEN RAISE EXCEPTION 'Author cannot make own Note public';END IF;
 v_result:=hollowgate_vtt.save_member_campaign_note(v_gm,v_campaign,v_player_note,
  'FORBIDDEN stale snapshot','{"type":"doc"}',0,'private');
 IF v_result IS NOT NULL THEN RAISE EXCEPTION 'Stale GM save overrode author public choice';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=v_player_note
  AND visibility='all' AND creator_id=v_player AND title='Author public')
 THEN RAISE EXCEPTION 'Author choice or identity was lost';END IF;
 v_gm_child:=hollowgate_vtt.create_member_campaign_note(v_gm,v_campaign,'Private child',v_gm_note,NULL);
 v_result:=hollowgate_vtt.save_member_campaign_note(v_gm,v_campaign,v_gm_child,
  'Private child','{"type":"doc"}',0,'private');
 IF v_result IS DISTINCT FROM v_gm_child THEN RAISE EXCEPTION 'Private child fixture failed';END IF;
 v_result:=hollowgate_vtt.move_gm_campaign_note_scope(v_gm,v_campaign,v_gm_note,'gm');
 IF v_result IS DISTINCT FROM v_gm_note THEN RAISE EXCEPTION 'GM cannot hide own Note';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=v_gm_note AND scope='gm' AND visibility='private')
 THEN RAISE EXCEPTION 'Hide did not hide the root in one operation';END IF;
 v_result:=hollowgate_vtt.move_gm_campaign_note_scope(v_gm,v_campaign,v_gm_note,'shared');
 IF v_result IS DISTINCT FROM v_gm_note OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=v_gm_note AND scope='shared' AND visibility='all')
 THEN RAISE EXCEPTION 'One Show call did not move AND publish the root';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=v_gm_child AND scope='shared' AND visibility='private')
 THEN RAISE EXCEPTION 'Show published a private child document';END IF;
 -- Identical target is a no-op, not another visibility change.
 v_result:=hollowgate_vtt.move_gm_campaign_note_scope(v_gm,v_campaign,v_gm_note,'shared');
 IF v_result IS DISTINCT FROM v_gm_note THEN RAISE EXCEPTION 'Repeated Show not idempotent';END IF;
 SELECT md5(coalesce(string_agg(signature,',' ORDER BY signature),'')) INTO v_after FROM(
  SELECT 'n:'||id::text||':'||md5(to_jsonb(n)::text) AS signature
   FROM hollowgate_vtt.campaign_notes n WHERE campaign_id<>v_campaign
  UNION ALL SELECT 'f:'||id::text||':'||md5(to_jsonb(f)::text)
   FROM hollowgate_vtt.campaign_note_folders f WHERE campaign_id<>v_campaign
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 ) preserved;
 IF v_before IS DISTINCT FROM v_after THEN RAISE EXCEPTION 'Existing Note/folder/media rows changed';END IF;
END $$;
ROLLBACK;
SELECT 'GM_NOTE_SHOW_ATOMIC_CLONE_OK' AS result;
