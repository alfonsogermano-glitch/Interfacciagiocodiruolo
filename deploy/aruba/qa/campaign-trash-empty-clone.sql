-- Run ONLY on a freshly restored disposable clone, never the live database.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE v_actor uuid;v_campaign uuid;v_notes integer;v_folders integer;v_result record;
 v_before text;v_after text;
BEGIN
 SELECT c.owner_id,c.id INTO v_actor,v_campaign FROM hollowgate_vtt.campaigns c
 JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE u.status='active' AND u.email_verified_at IS NOT NULL ORDER BY c.id LIMIT 1;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'No authorized clone campaign for rehearsal';END IF;
 IF NOT has_function_privilege('hollowgate_api_runtime',
  'hollowgate_vtt.empty_owned_campaign_trash(uuid,uuid)','EXECUTE')
  OR has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.campaign_notes','DELETE')
 THEN RAISE EXCEPTION 'Unexpected runtime trash privileges';END IF;
 SELECT count(*) INTO v_notes FROM hollowgate_vtt.campaign_notes WHERE campaign_id=v_campaign AND status='archived';
 SELECT count(*) INTO v_folders FROM hollowgate_vtt.campaign_note_folders WHERE campaign_id=v_campaign AND status='archived';
 -- Fingerprint every row which must remain, including all other campaigns.
 SELECT md5(coalesce(string_agg(signature,',' ORDER BY signature),'')) INTO v_before FROM (
  SELECT 'n:'||id::text||':'||md5(to_jsonb(n)::text) AS signature FROM hollowgate_vtt.campaign_notes n
   WHERE campaign_id<>v_campaign OR status<>'archived'
  UNION ALL SELECT 'f:'||id::text||':'||md5(to_jsonb(f)::text) FROM hollowgate_vtt.campaign_note_folders f
   WHERE campaign_id<>v_campaign OR status<>'archived'
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 ) preserved;
 SELECT * INTO v_result FROM hollowgate_vtt.empty_owned_campaign_trash(v_actor,v_campaign);
 IF NOT FOUND OR v_result.notes_deleted<>v_notes OR v_result.folders_deleted<>v_folders
 THEN RAISE EXCEPTION 'Clone trash confirmation does not match archived snapshot';END IF;
 SELECT md5(coalesce(string_agg(signature,',' ORDER BY signature),'')) INTO v_after FROM (
  SELECT 'n:'||id::text||':'||md5(to_jsonb(n)::text) AS signature FROM hollowgate_vtt.campaign_notes n
  UNION ALL SELECT 'f:'||id::text||':'||md5(to_jsonb(f)::text) FROM hollowgate_vtt.campaign_note_folders f
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 ) preserved;
 IF v_before IS DISTINCT FROM v_after THEN RAISE EXCEPTION 'Clone active/foreign/media fingerprint changed';END IF;
END $$;
ROLLBACK;
SELECT 'TRASH_EMPTY_CLONE_OK' AS result;
