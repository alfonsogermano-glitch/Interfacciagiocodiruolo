-- A claimant's duplicate is a NEW personal sheet, never a campaign-owned clone.
-- Private GM notes, source media and arbitrary sheet metadata are not copied.
BEGIN;
ALTER FUNCTION hollowgate_vtt.duplicate_logical_character_catalog_entry(uuid,uuid,integer,uuid)
 RENAME TO duplicate_owned_logical_character_catalog_entry;
REVOKE ALL ON FUNCTION hollowgate_vtt.duplicate_owned_logical_character_catalog_entry(uuid,uuid,integer,uuid)
 FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.duplicate_logical_character_catalog_entry(
 p_actor uuid,p_id uuid,p_revision integer,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE source hollowgate_vtt.character_drafts;copy hollowgate_vtt.character_drafts;
 receipt hollowgate_vtt.character_catalog_duplicate_requests;public_sheet jsonb;
BEGIN
 IF NOT hollowgate_vtt.character_catalog_actor_active(p_actor) THEN RETURN NULL;END IF;
 IF p_request IS NULL THEN RAISE EXCEPTION 'Duplicate request required' USING ERRCODE='22023';END IF;
 SELECT * INTO receipt FROM hollowgate_vtt.character_catalog_duplicate_requests
  WHERE actor_id=p_actor AND request_id=p_request;
 IF FOUND THEN
  IF receipt.source_id<>p_id OR receipt.source_revision<>p_revision THEN
   RAISE EXCEPTION 'Duplicate request reused' USING ERRCODE='22023';
  END IF;
  RETURN hollowgate_vtt.get_logical_character_catalog_entry(p_actor,receipt.result_id);
 END IF;
 source:=hollowgate_vtt.lock_logical_character_catalog_entry(p_actor,p_id,p_revision);
 IF source.id IS NULL THEN RETURN NULL;END IF;
 IF source.owner_id=p_actor THEN
  RETURN hollowgate_vtt.duplicate_owned_logical_character_catalog_entry(p_actor,p_id,p_revision,p_request);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl
  JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=cl.campaign_id AND m.user_id=cl.player_id
   AND m.status='active' AND m.member_role='player'
  JOIN hollowgate_vtt.campaigns c ON c.id=cl.campaign_id AND c.owner_id=source.owner_id
  WHERE cl.character_id=p_id AND cl.player_id=p_actor AND cl.campaign_id=source.campaign_id
   AND source.claimable_origin AND source.original_owner_id=source.owner_id
  FOR SHARE OF cl,m,c) THEN
  RAISE EXCEPTION 'Claimed character duplication is not authorized' USING ERRCODE='42501';
 END IF;
 public_sheet:=hollowgate_vtt.personal_campaign_public_sheet(source.sheet_data);
 INSERT INTO hollowgate_vtt.character_drafts(
  owner_id,logical_owner_id,original_owner_id,campaign_id,name,ruleset,sheet_data,status,
  claimable_origin,available_for_players)
 VALUES(p_actor,p_actor,NULL,NULL,left('Copia di '||source.name,500),
  coalesce(source.ruleset,(SELECT c.ruleset FROM hollowgate_vtt.campaigns c WHERE c.id=source.campaign_id)),
  public_sheet,'active',false,false)
 RETURNING * INTO copy;
 -- Only the displayed crop is shared. Never duplicate the GM's source image.
 INSERT INTO hollowgate_vtt.personal_character_media(character_id,role,mime_type,bytes)
 SELECT copy.id,'portrait',p.mime_type,p.bytes FROM hollowgate_vtt.character_portraits p WHERE p.character_id=p_id;
 INSERT INTO hollowgate_vtt.character_catalog_duplicate_requests(actor_id,request_id,source_id,source_revision,result_id)
 VALUES(p_actor,p_request,p_id,p_revision,copy.id);
 SELECT * INTO copy FROM hollowgate_vtt.character_drafts WHERE id=copy.id;
 RETURN hollowgate_vtt.character_catalog_document(copy);
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.duplicate_logical_character_catalog_entry(uuid,uuid,integer,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.duplicate_logical_character_catalog_entry(uuid,uuid,integer,uuid) TO hollowgate_api_runtime;
COMMIT;
