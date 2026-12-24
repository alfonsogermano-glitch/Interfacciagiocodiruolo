-- Disposable freshly restored clone ONLY. The restoration below is rolled back.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE v_actor uuid;v_campaign uuid;v_notes integer;v_folders integer;v_result record;
 v_before text;v_after text;v_protected_notes uuid[];v_protected_folders uuid[];
BEGIN
 SELECT c.owner_id,c.id INTO v_actor,v_campaign FROM hollowgate_vtt.campaigns c
 JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE u.status='active' AND u.email_verified_at IS NOT NULL ORDER BY c.id LIMIT 1;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'No authorized clone campaign';END IF;
 IF NOT has_function_privilege('hollowgate_api_runtime',
  'hollowgate_vtt.restore_all_owned_campaign_trash(uuid,uuid)','EXECUTE')
  OR has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.campaign_notes','UPDATE')
 THEN RAISE EXCEPTION 'Unexpected runtime restoration privileges';END IF;
 SELECT count(*) INTO v_notes FROM hollowgate_vtt.campaign_notes WHERE campaign_id=v_campaign AND status='archived';
 SELECT count(*) INTO v_folders FROM hollowgate_vtt.campaign_note_folders WHERE campaign_id=v_campaign AND status='archived';
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO v_protected_notes FROM hollowgate_vtt.campaign_notes
  WHERE campaign_id<>v_campaign OR status<>'archived';
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO v_protected_folders FROM hollowgate_vtt.campaign_note_folders
  WHERE campaign_id<>v_campaign OR status<>'archived';
 SELECT md5(coalesce(string_agg(signature,',' ORDER BY signature),'')) INTO v_before FROM (
  SELECT 'n:'||id::text||':'||md5((to_jsonb(n)-'status'-'visibility'-'updated_at'-'folder_id')::text) AS signature
   FROM hollowgate_vtt.campaign_notes n
  UNION ALL SELECT 'f:'||id::text||':'||md5((to_jsonb(f)-'status'-'updated_at'-'parent_folder_id')::text)
   FROM hollowgate_vtt.campaign_note_folders f
  UNION ALL SELECT 'pn:'||id::text||':'||md5(to_jsonb(n)::text)
   FROM hollowgate_vtt.campaign_notes n WHERE id=ANY(v_protected_notes)
  UNION ALL SELECT 'pf:'||id::text||':'||md5(to_jsonb(f)::text)
   FROM hollowgate_vtt.campaign_note_folders f WHERE id=ANY(v_protected_folders)
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 ) preserved;
 SELECT * INTO v_result FROM hollowgate_vtt.restore_all_owned_campaign_trash(v_actor,v_campaign);
 IF NOT FOUND OR v_result.notes_restored<>v_notes OR v_result.folders_restored<>v_folders
 THEN RAISE EXCEPTION 'Clone restore counts do not match archived snapshot';END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE campaign_id=v_campaign AND status='archived')
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_note_folders WHERE campaign_id=v_campaign AND status='archived')
 THEN RAISE EXCEPTION 'Clone trash did not restore completely';END IF;
 SELECT md5(coalesce(string_agg(signature,',' ORDER BY signature),'')) INTO v_after FROM (
  SELECT 'n:'||id::text||':'||md5((to_jsonb(n)-'status'-'visibility'-'updated_at'-'folder_id')::text) AS signature
   FROM hollowgate_vtt.campaign_notes n
  UNION ALL SELECT 'f:'||id::text||':'||md5((to_jsonb(f)-'status'-'updated_at'-'parent_folder_id')::text)
   FROM hollowgate_vtt.campaign_note_folders f
  UNION ALL SELECT 'pn:'||id::text||':'||md5(to_jsonb(n)::text)
   FROM hollowgate_vtt.campaign_notes n WHERE id=ANY(v_protected_notes)
  UNION ALL SELECT 'pf:'||id::text||':'||md5(to_jsonb(f)::text)
   FROM hollowgate_vtt.campaign_note_folders f WHERE id=ANY(v_protected_folders)
  UNION ALL SELECT 'a:'||id::text||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 ) preserved;
 IF v_before IS DISTINCT FROM v_after THEN RAISE EXCEPTION 'Clone author/content/active/foreign/media data changed';END IF;
END $$;
ROLLBACK;
SELECT 'TRASH_RESTORE_ALL_CLONE_OK' AS result;
