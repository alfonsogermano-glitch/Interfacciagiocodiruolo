-- Prevent detaching a claimed GM sheet and preserve membership while a
-- separate native personal sheet remains attached to the same campaign.
-- No historical rows are repaired by this migration.
BEGIN;
DO $guard$
DECLARE v_fn text;v_old text;v_new text;
BEGIN
 v_fn:=pg_get_functiondef('hollowgate_vtt.assign_legacy_logical_character_to_campaign(uuid,uuid,uuid)'::regprocedure);
 v_old:='IF p_campaign IS NULL THEN
  DELETE FROM hollowgate_vtt.character_player_assignments WHERE character_id=p_character;';
 v_new:='IF p_campaign IS NULL THEN
   IF EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl
    WHERE cl.character_id=p_character AND cl.player_id=p_actor) THEN
    RETURN QUERY SELECT ''projection_required''::text,NULL::uuid,NULL::text;RETURN;
   END IF;
  DELETE FROM hollowgate_vtt.character_player_assignments WHERE character_id=p_character;';
 IF position(v_old IN v_fn)=0 THEN RAISE EXCEPTION 'Claim detach contract changed';END IF;
 v_fn:=replace(v_fn,v_old,v_new);
 v_old:='AND coalesce(d.logical_owner_id,d.owner_id)=p_actor
  ) THEN
   PERFORM hollowgate_vtt.set_campaign_membership';
 v_new:='AND coalesce(d.logical_owner_id,d.owner_id)=p_actor
  ) AND NOT EXISTS(
    SELECT 1 FROM hollowgate_vtt.personal_character_campaigns a
    WHERE a.campaign_id=v_campaign_id AND a.player_id=p_actor
   ) THEN
   PERFORM hollowgate_vtt.set_campaign_membership';
 IF position(v_old IN v_fn)=0 THEN RAISE EXCEPTION 'Detach membership contract changed';END IF;
 v_fn:=replace(v_fn,v_old,v_new);
 EXECUTE v_fn;

 v_fn:=pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure);
 v_old:='AND coalesce(d.logical_owner_id,d.owner_id)=p_actor
 ) THEN
  PERFORM hollowgate_vtt.set_campaign_membership';
 v_new:='AND coalesce(d.logical_owner_id,d.owner_id)=p_actor
 ) AND NOT EXISTS(
   SELECT 1 FROM hollowgate_vtt.personal_character_campaigns a
   WHERE a.campaign_id=v_entry.campaign_id AND a.player_id=p_actor
  ) THEN
  PERFORM hollowgate_vtt.set_campaign_membership';
 IF position(v_old IN v_fn)=0 THEN RAISE EXCEPTION 'Archive membership contract changed';END IF;
 v_fn:=replace(v_fn,v_old,v_new);
 EXECUTE v_fn;
END $guard$;
COMMIT;
