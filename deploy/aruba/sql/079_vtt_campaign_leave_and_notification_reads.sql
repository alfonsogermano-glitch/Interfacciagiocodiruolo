-- Leave a joined campaign without deleting personal characters or sheets.
-- Notification reads are persisted for the authenticated recipient only.
BEGIN;
CREATE FUNCTION hollowgate_vtt.mark_campaign_invite_read(p_actor uuid,p_notification uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 UPDATE hollowgate_vtt.notifications n SET read=true
 FROM hollowgate_vtt.campaign_targeted_invites i
 WHERE n.id=p_notification AND i.id=n.id AND n.user_id=p_actor
  AND i.invitee_id=p_actor AND n.type='campaign_invite';
 RETURN FOUND;
END $$;

CREATE FUNCTION hollowgate_vtt.leave_joined_campaign(p_actor uuid,p_campaign uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_owner uuid;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR NOT EXISTS(
  SELECT 1 FROM hollowgate_auth.users u WHERE u.id=p_actor
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 ) THEN RETURN false;END IF;
 SELECT c.owner_id INTO v_owner FROM hollowgate_vtt.campaigns c
 WHERE c.id=p_campaign FOR UPDATE;
 IF v_owner IS NULL OR v_owner=p_actor THEN RETURN false;END IF;
 PERFORM 1 FROM hollowgate_vtt.campaign_members m
 WHERE m.campaign_id=p_campaign AND m.user_id=p_actor
  AND m.member_role='player' AND m.status='active' FOR UPDATE;
 IF NOT FOUND THEN RETURN false;END IF;

 -- Free personal sheets, preserving sheet data, notes, media and ownership.
 -- Lock their rows before removing any player links.
 PERFORM 1 FROM hollowgate_vtt.character_drafts d
 WHERE d.campaign_id=p_campaign AND COALESCE(d.logical_owner_id,d.owner_id)=p_actor
 FOR UPDATE;
 DELETE FROM hollowgate_vtt.character_player_assignments a
 WHERE a.campaign_id=p_campaign AND (a.player_id=p_actor OR EXISTS(
  SELECT 1 FROM hollowgate_vtt.character_drafts d WHERE d.id=a.character_id
  AND COALESCE(d.logical_owner_id,d.owner_id)=p_actor));
 DELETE FROM hollowgate_vtt.character_claims cl
 WHERE cl.campaign_id=p_campaign AND (cl.player_id=p_actor OR EXISTS(
  SELECT 1 FROM hollowgate_vtt.character_drafts d WHERE d.id=cl.character_id
  AND COALESCE(d.logical_owner_id,d.owner_id)=p_actor));
 DELETE FROM hollowgate_vtt.personal_character_campaigns
 WHERE campaign_id=p_campaign AND player_id=p_actor;
 UPDATE hollowgate_vtt.character_drafts d
 SET campaign_id=NULL,updated_at=now()
 WHERE d.campaign_id=p_campaign AND COALESCE(d.logical_owner_id,d.owner_id)=p_actor;
 UPDATE hollowgate_vtt.campaign_members SET status='revoked',updated_at=now()
 WHERE campaign_id=p_campaign AND user_id=p_actor AND status='active';
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.mark_campaign_invite_read(uuid,uuid),
 hollowgate_vtt.leave_joined_campaign(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.mark_campaign_invite_read(uuid,uuid),
 hollowgate_vtt.leave_joined_campaign(uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
