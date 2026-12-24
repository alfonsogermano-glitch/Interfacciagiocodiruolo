-- Permanent, owner-only campaign deletion. Active personal player sheets are
-- detached (campaign_id = NULL) and keep ownership, ruleset, sheet and media.
-- NPC/monster narrative content is deleted with the campaign for now.
-- Never installed before backup, read-only schema inspection and clone rehearsal.
BEGIN;

CREATE OR REPLACE FUNCTION hollowgate_vtt.delete_owned_campaign(
 p_actor uuid,p_campaign uuid,p_confirmation_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_owner uuid;v_name text;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR p_confirmation_name IS NULL
  OR length(p_confirmation_name)<1 OR length(p_confirmation_name)>100
  OR NOT EXISTS(SELECT 1 FROM hollowgate_auth.users u
   WHERE u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL)
  THEN RETURN NULL;END IF;
 SELECT c.owner_id,c.name INTO v_owner,v_name FROM hollowgate_vtt.campaigns c
  WHERE c.id=p_campaign FOR UPDATE;
 IF v_owner IS DISTINCT FROM p_actor OR v_name IS DISTINCT FROM p_confirmation_name
  OR length(btrim(p_confirmation_name))<>length(p_confirmation_name) THEN RETURN NULL;END IF;

 -- Personal player sheets stay ACTIVE and FREE: no campaign_id, no archive,
 -- no reassignment. They remain visible under the owner's Personaggi screen
 -- and can be attached only to a new campaign with the same ruleset.
 UPDATE hollowgate_vtt.character_drafts d
  SET campaign_id=NULL,updated_at=now()
  WHERE d.campaign_id=p_campaign AND d.owner_id<>p_actor
   AND (d.logical_owner_id IS NULL OR d.logical_owner_id=d.owner_id);

 -- All remaining campaign-owned content, including GM precompilati and the
 -- NPC/monster narrative archive, is removed with the campaign.
 DELETE FROM hollowgate_vtt.character_claims WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.character_player_assignments WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.personal_character_campaigns WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.campaign_members WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.entity_notes WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.narrative_entity_notes WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.narrative_content_documents WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.campaign_notes WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.campaign_note_folders WHERE campaign_id=p_campaign;
 DELETE FROM hollowgate_vtt.campaigns WHERE id=p_campaign AND owner_id=p_actor;
 IF FOUND THEN RETURN p_campaign;END IF;
 RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION hollowgate_vtt.delete_owned_campaign(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.delete_owned_campaign(uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
