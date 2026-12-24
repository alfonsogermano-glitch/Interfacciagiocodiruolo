-- Physical ownership remains with GM. Listing is separate from edit authority.
BEGIN;
CREATE FUNCTION hollowgate_vtt.list_owned_claimed_catalog_entries(p_actor uuid)
RETURNS SETOF jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT hollowgate_vtt.character_catalog_document(d)||jsonb_build_object(
  'catalogCustodian',true,'requestedBy',cl.player_id,'requestedByName',u.display_name)
 FROM hollowgate_vtt.character_drafts d
 JOIN hollowgate_vtt.character_claims cl ON cl.character_id=d.id AND cl.campaign_id=d.campaign_id
  AND cl.player_id=d.logical_owner_id AND cl.original_owner_id=d.owner_id
 JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id AND c.owner_id=p_actor
 JOIN hollowgate_auth.users u ON u.id=cl.player_id
 WHERE d.owner_id=p_actor AND d.logical_owner_id<>p_actor AND d.status='active'
  AND hollowgate_vtt.character_catalog_actor_active(p_actor)
 ORDER BY d.created_at,d.id LIMIT 100
$$;
CREATE FUNCTION hollowgate_vtt.reclaim_owned_catalog_character(p_actor uuid,p_id uuid,p_revision integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE entry hollowgate_vtt.character_drafts;
BEGIN
 IF NOT hollowgate_vtt.character_catalog_actor_active(p_actor) THEN RETURN NULL;END IF;
 SELECT * INTO entry FROM hollowgate_vtt.character_drafts d WHERE d.id=p_id FOR UPDATE;
 IF NOT FOUND OR entry.owner_id<>p_actor OR entry.original_owner_id<>p_actor
  OR entry.status<>'active' OR NOT EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaigns c WHERE c.id=entry.campaign_id AND c.owner_id=p_actor
  ) OR NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl
   WHERE cl.character_id=p_id AND cl.player_id=entry.logical_owner_id AND cl.original_owner_id=p_actor
    AND cl.campaign_id=entry.campaign_id FOR UPDATE)
 THEN RETURN NULL;END IF;
 IF entry.revision IS DISTINCT FROM p_revision THEN
  RAISE EXCEPTION 'Character revision conflict' USING ERRCODE='40001';
 END IF;
 UPDATE hollowgate_vtt.character_drafts SET logical_owner_id=p_actor,
  available_for_players=true,updated_at=clock_timestamp() WHERE id=p_id RETURNING * INTO entry;
 DELETE FROM hollowgate_vtt.character_player_assignments WHERE character_id=p_id;
 DELETE FROM hollowgate_vtt.character_claims WHERE character_id=p_id;
 -- Deliberately never call set_campaign_membership or alter personal attachments.
 RETURN hollowgate_vtt.character_catalog_document(entry);
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_owned_claimed_catalog_entries(uuid),
 hollowgate_vtt.reclaim_owned_catalog_character(uuid,uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_owned_claimed_catalog_entries(uuid),
 hollowgate_vtt.reclaim_owned_catalog_character(uuid,uuid,integer) TO hollowgate_api_runtime;
COMMIT;
