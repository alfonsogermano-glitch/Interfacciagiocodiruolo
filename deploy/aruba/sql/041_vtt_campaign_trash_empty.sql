-- Opt-in permanent emptying of ONE owned campaign's archived Notes/folders.
-- No image/asset deletion. Install only after backup and disposable DB rehearsal.
BEGIN;
CREATE FUNCTION hollowgate_vtt.empty_owned_campaign_trash(p_actor uuid,p_campaign uuid)
RETURNS TABLE(notes_deleted integer,folders_deleted integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_notes integer;v_folders integer;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
  WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
   AND u.email_verified_at IS NOT NULL) THEN RETURN;END IF;

 -- Existing write routines do not share a campaign advisory-lock protocol.
 -- Serialize writes briefly so archive/restore cannot change the target set
 -- between the dependency checks and the deletes. Ordinary reads remain open.
 LOCK TABLE hollowgate_vtt.campaign_notes,hollowgate_vtt.campaign_note_folders
  IN SHARE ROW EXCLUSIVE MODE;
 PERFORM 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
  AND u.email_verified_at IS NOT NULL FOR SHARE OF c,u;
 IF NOT FOUND THEN RETURN;END IF;

 -- Never detach, archive or delete an active dependent to force a purge.
 -- Also reject corrupted cross-campaign references instead of touching them.
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n
  JOIN hollowgate_vtt.campaign_notes p ON p.id=n.parent_note_id
  WHERE p.campaign_id=p_campaign AND p.status='archived'
   AND(n.campaign_id<>p_campaign OR n.status<>'archived'))
 OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n
  JOIN hollowgate_vtt.campaign_note_folders f ON f.id=n.folder_id
  WHERE f.campaign_id=p_campaign AND f.status='archived'
   AND(n.campaign_id<>p_campaign OR n.status<>'archived'))
 OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_note_folders f
  JOIN hollowgate_vtt.campaign_note_folders p ON p.id=f.parent_folder_id
  WHERE p.campaign_id=p_campaign AND p.status='archived'
   AND(f.campaign_id<>p_campaign OR f.status<>'archived'))
 THEN RETURN;END IF;

 DELETE FROM hollowgate_vtt.campaign_notes
 WHERE campaign_id=p_campaign AND status='archived';
 GET DIAGNOSTICS v_notes=ROW_COUNT;
 DELETE FROM hollowgate_vtt.campaign_note_folders
 WHERE campaign_id=p_campaign AND status='archived';
 GET DIAGNOSTICS v_folders=ROW_COUNT;
 RETURN QUERY SELECT v_notes,v_folders;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.empty_owned_campaign_trash(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.empty_owned_campaign_trash(uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
