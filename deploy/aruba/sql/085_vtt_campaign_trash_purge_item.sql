-- Owner-only permanent delete of ONE archived campaign Note or folder.
-- Active dependents are never detached or deleted; cross-campaign references
-- fail closed. Note image links cascade and orphaned image blobs are collected.
BEGIN;
CREATE FUNCTION hollowgate_vtt.purge_owned_campaign_trash_note(
 p_actor uuid,p_campaign uuid,p_note uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_parent uuid;v_deleted integer;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR p_note IS NULL OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
  WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
   AND u.email_verified_at IS NOT NULL) THEN RETURN NULL;END IF;
 LOCK TABLE hollowgate_vtt.campaign_notes,hollowgate_vtt.campaign_note_folders
  IN SHARE ROW EXCLUSIVE MODE;
 PERFORM 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
  AND u.email_verified_at IS NOT NULL FOR SHARE OF c,u;
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT n.parent_note_id INTO v_parent FROM hollowgate_vtt.campaign_notes n
 WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.status='archived' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL;END IF;
 IF v_parent IS NULL THEN
  -- A root Note may be purged only with its archived child tabs; active or
  -- foreign children keep the parent protected.
  IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes c
   WHERE c.parent_note_id=p_note AND (c.campaign_id<>p_campaign OR c.status<>'archived'))
  THEN RETURN NULL;END IF;
  DELETE FROM hollowgate_vtt.campaign_notes
  WHERE campaign_id=p_campaign AND parent_note_id=p_note AND status='archived';
 ELSE
  IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes c
   WHERE c.parent_note_id=p_note AND c.campaign_id<>p_campaign) THEN RETURN NULL;END IF;
  DELETE FROM hollowgate_vtt.campaign_notes
  WHERE campaign_id=p_campaign AND parent_note_id=p_note AND status='archived';
 END IF;
 DELETE FROM hollowgate_vtt.campaign_notes
 WHERE id=p_note AND campaign_id=p_campaign AND status='archived';
 GET DIAGNOSTICS v_deleted=ROW_COUNT;
 IF v_deleted<>1 THEN RETURN NULL;END IF;
 PERFORM hollowgate_vtt.collect_note_images(p_campaign);
 RETURN p_note;
END $$;

CREATE FUNCTION hollowgate_vtt.purge_owned_campaign_trash_folder(
 p_actor uuid,p_campaign uuid,p_folder uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_folders uuid[];v_id uuid;v_deleted integer;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR p_folder IS NULL OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
  WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
   AND u.email_verified_at IS NOT NULL) THEN RETURN NULL;END IF;
 LOCK TABLE hollowgate_vtt.campaign_notes,hollowgate_vtt.campaign_note_folders
  IN SHARE ROW EXCLUSIVE MODE;
 PERFORM 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE c.id=p_campaign AND c.owner_id=p_actor AND u.status='active'
  AND u.email_verified_at IS NOT NULL FOR SHARE OF c,u;
 IF NOT FOUND THEN RETURN NULL;END IF;
 WITH RECURSIVE tree AS (
  SELECT f.id,f.status,f.campaign_id,1 AS depth
  FROM hollowgate_vtt.campaign_note_folders f
  WHERE f.id=p_folder AND f.campaign_id=p_campaign AND f.status='archived'
  UNION ALL
  SELECT f.id,f.status,f.campaign_id,t.depth+1
  FROM hollowgate_vtt.campaign_note_folders f JOIN tree t ON f.parent_folder_id=t.id
 )
 SELECT array_agg(id ORDER BY depth DESC) INTO v_folders
 FROM (SELECT id,depth FROM tree) ordered;
 IF v_folders IS NULL THEN RETURN NULL;END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_note_folders f
  WHERE f.id=ANY(v_folders) AND (f.campaign_id<>p_campaign OR f.status<>'archived'))
 THEN RETURN NULL;END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_note_folders f
  WHERE f.parent_folder_id=ANY(v_folders) AND f.id<>ALL(v_folders))
 THEN RETURN NULL;END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n
  WHERE (n.folder_id=ANY(v_folders) OR n.parent_note_id IN(
   SELECT r.id FROM hollowgate_vtt.campaign_notes r
   WHERE r.campaign_id=p_campaign AND r.folder_id=ANY(v_folders)))
  AND (n.campaign_id<>p_campaign OR n.status<>'archived'))
 THEN RETURN NULL;END IF;
 DELETE FROM hollowgate_vtt.campaign_notes
 WHERE campaign_id=p_campaign AND status='archived'
  AND parent_note_id IN(SELECT id FROM hollowgate_vtt.campaign_notes
   WHERE campaign_id=p_campaign AND folder_id=ANY(v_folders));
 DELETE FROM hollowgate_vtt.campaign_notes
 WHERE campaign_id=p_campaign AND status='archived' AND folder_id=ANY(v_folders);
 FOREACH v_id IN ARRAY v_folders LOOP
  DELETE FROM hollowgate_vtt.campaign_note_folders
  WHERE id=v_id AND campaign_id=p_campaign AND status='archived';
  GET DIAGNOSTICS v_deleted=ROW_COUNT;
  IF v_deleted<>1 THEN RAISE EXCEPTION 'Campaign trash folder changed during purge' USING ERRCODE='P0001';END IF;
 END LOOP;
 PERFORM hollowgate_vtt.collect_note_images(p_campaign);
 RETURN p_folder;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.purge_owned_campaign_trash_note(uuid,uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION hollowgate_vtt.purge_owned_campaign_trash_folder(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.purge_owned_campaign_trash_note(uuid,uuid,uuid) TO hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.purge_owned_campaign_trash_folder(uuid,uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
