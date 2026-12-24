-- Exact incident repair. Execute only after the external backup/preflight.
-- Transaction aborts in full if any expected identity or relation changed.
BEGIN ISOLATION LEVEL SERIALIZABLE;
SET LOCAL statement_timeout='15s';
DO $repair$
DECLARE v_campaign uuid:='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
 v_gm uuid:='3c298159-e7d1-4507-ad06-b44765968162';
 v_player uuid:='78e9543f-bb7c-440b-a8fb-bccb4f966295';
 v_personal uuid:='1dee04ea-65e0-4a55-97e6-2649ca272c3e';
 v_liam uuid:='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f';
 v_outcome text;v_claim uuid;
BEGIN
 PERFORM 1 FROM hollowgate_vtt.campaign_members
  WHERE campaign_id=v_campaign AND user_id=v_player AND status='revoked' AND member_role='player'
  FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Incident membership state changed';END IF;
 PERFORM 1 FROM hollowgate_vtt.character_drafts WHERE id IN (v_personal,v_liam)
  ORDER BY id FOR UPDATE;
 IF (SELECT count(*) FROM hollowgate_vtt.character_drafts WHERE id IN (v_personal,v_liam))<>2
  OR NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=v_campaign AND owner_id=v_gm AND ruleset='hsc')
  OR (SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton) IS DISTINCT FROM true
  OR NOT EXISTS(SELECT 1 FROM hollowgate_auth.users
   WHERE id=v_player AND status='active' AND email_verified_at IS NOT NULL)
  OR NOT EXISTS(SELECT 1 FROM hollowgate_auth.users
   WHERE id=v_gm AND status='active' AND email_verified_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Incident identity or settings changed';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts d
   WHERE d.id=v_personal AND d.owner_id=v_player AND d.logical_owner_id=v_player
    AND d.name='Vincenzo test' AND d.status='active' AND d.campaign_id IS NULL
    AND d.ruleset='hsc' AND NOT d.claimable_origin AND NOT d.available_for_players)
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=v_personal)
 THEN RAISE EXCEPTION 'Personal character state changed';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts d
   WHERE d.id=v_liam AND d.name='Liam' AND d.status='active' AND d.campaign_id IS NULL
    AND d.owner_id=v_gm AND d.logical_owner_id=v_gm AND d.original_owner_id=v_gm
    AND d.claimable_origin AND d.available_for_players AND d.ruleset IS NULL)
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims WHERE character_id=v_liam)
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.character_player_assignments WHERE character_id=v_liam)
 THEN RAISE EXCEPTION 'Liam state changed';END IF;
 IF (SELECT count(*) FROM hollowgate_vtt.entity_notes WHERE character_id=v_liam)<>1
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.entity_notes
   WHERE character_id=v_liam AND (campaign_id IS DISTINCT FROM v_campaign OR owner_id IS DISTINCT FROM v_gm))
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.character_portraits WHERE character_id=v_liam)
  OR EXISTS(SELECT 1 FROM hollowgate_vtt.character_portrait_sources WHERE character_id=v_liam)
 THEN RAISE EXCEPTION 'Liam dependent content changed';END IF;

 PERFORM hollowgate_vtt.set_campaign_membership(v_gm,v_campaign,v_player,'player',true);
 SELECT outcome INTO v_outcome FROM hollowgate_vtt.assign_logical_character_to_campaign(v_player,v_personal,v_campaign);
 IF v_outcome<>'assigned' OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.personal_character_campaigns
   WHERE character_id=v_personal AND campaign_id=v_campaign AND player_id=v_player)
 THEN RAISE EXCEPTION 'Personal character attachment not confirmed';END IF;
 -- Restore the original campaign pointer without moving the pre-existing note.
 UPDATE hollowgate_vtt.character_drafts SET campaign_id=v_campaign,updated_at=clock_timestamp()
  WHERE id=v_liam AND campaign_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Liam attachment not confirmed';END IF;
 SELECT hollowgate_vtt.claim_available_character(v_player,v_liam) INTO v_claim;
 IF v_claim IS DISTINCT FROM v_campaign OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.character_claims
   WHERE character_id=v_liam AND campaign_id=v_campaign AND player_id=v_player)
  OR NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_player_assignments
   WHERE character_id=v_liam AND campaign_id=v_campaign AND player_id=v_player)
 THEN RAISE EXCEPTION 'Liam claim not confirmed';END IF;
END $repair$;
COMMIT;
