-- Atomic restore of the authenticated GM's campaign trash.
-- Same conservative privacy as individual restoration: restored Notes are private.
BEGIN;
CREATE FUNCTION hollowgate_vtt.restore_all_owned_campaign_trash(p_actor uuid,p_campaign uuid)
RETURNS TABLE(notes_restored integer,folders_restored integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_notes integer;v_folders integer;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
  WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
   AND u.email_verified_at IS NOT NULL) THEN RETURN;END IF;
 LOCK TABLE hollowgate_vtt.campaign_notes,hollowgate_vtt.campaign_note_folders
  IN SHARE ROW EXCLUSIVE MODE;
 PERFORM 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
  AND u.email_verified_at IS NOT NULL FOR SHARE OF c,u;
 IF NOT FOUND THEN RETURN;END IF;

 -- Invalid Note ancestry must fail without resurrecting a dangling child.
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n
  WHERE n.campaign_id=p_campaign AND n.status='archived' AND n.parent_note_id IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes p
    WHERE p.id=n.parent_note_id AND p.campaign_id=p_campaign AND p.scope=n.scope
     AND p.parent_note_id IS NULL AND p.status IN('active','archived')))
 THEN RETURN;END IF;

 -- Preserve valid folder trees; dangling/cross-scope parents are detached as
 -- in individual restore. Cycles are rejected before any mutation.
 IF EXISTS(
  WITH RECURSIVE effective AS (
   SELECT f.id,f.status,CASE WHEN EXISTS(
    SELECT 1 FROM hollowgate_vtt.campaign_note_folders p
    WHERE p.id=f.parent_folder_id AND p.campaign_id=p_campaign AND p.scope=f.scope
   ) THEN f.parent_folder_id ELSE NULL END AS parent_id
   FROM hollowgate_vtt.campaign_note_folders f WHERE f.campaign_id=p_campaign
  ),reachable AS (
   SELECT id FROM effective WHERE parent_id IS NULL
   UNION SELECT f.id FROM effective f JOIN reachable p ON p.id=f.parent_id
  )
  SELECT 1 FROM effective f WHERE f.status='archived' AND NOT EXISTS(
   SELECT 1 FROM reachable r WHERE r.id=f.id)
 ) THEN RETURN;END IF;

 UPDATE hollowgate_vtt.campaign_note_folders f SET status='active',updated_at=now(),
  parent_folder_id=CASE WHEN EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_note_folders p
   WHERE p.id=f.parent_folder_id AND p.campaign_id=p_campaign AND p.scope=f.scope
  ) THEN f.parent_folder_id ELSE NULL END
 WHERE f.campaign_id=p_campaign AND f.status='archived';
 GET DIAGNOSTICS v_folders=ROW_COUNT;
 UPDATE hollowgate_vtt.campaign_notes n SET status='active',visibility='private',updated_at=now(),
  folder_id=CASE WHEN n.parent_note_id IS NULL AND EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_note_folders f
   WHERE f.id=n.folder_id AND f.campaign_id=p_campaign AND f.scope=n.scope AND f.status='active'
  ) THEN n.folder_id ELSE NULL END
 WHERE n.campaign_id=p_campaign AND n.status='archived';
 GET DIAGNOSTICS v_notes=ROW_COUNT;
 RETURN QUERY SELECT v_notes,v_folders;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.restore_all_owned_campaign_trash(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.restore_all_owned_campaign_trash(uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
