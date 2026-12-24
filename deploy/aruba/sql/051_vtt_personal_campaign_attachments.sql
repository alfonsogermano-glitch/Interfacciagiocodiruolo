-- Explicit campaign membership of native personal PGs. Canonical ownership,
-- campaign_id, private Note and all media remain unchanged.
BEGIN;
CREATE TABLE hollowgate_vtt.personal_campaign_attachment_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
INSERT INTO hollowgate_vtt.personal_campaign_attachment_settings(singleton,enabled) VALUES(true,false);
REVOKE ALL ON hollowgate_vtt.personal_campaign_attachment_settings FROM PUBLIC,hollowgate_api_runtime;
CREATE TABLE hollowgate_vtt.personal_character_campaigns(
 character_id uuid PRIMARY KEY REFERENCES hollowgate_vtt.character_drafts(id) ON DELETE RESTRICT,
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 player_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 attached_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON hollowgate_vtt.personal_character_campaigns FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.personal_campaign_public_sheet(p_sheet jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce(jsonb_object_agg(k.key,p_sheet->k.key),'{}'::jsonb)
 FROM unnest(ARRAY[
  'name','style','viaggio','description','ruleset','ambiti','abilita',
  'freschezza','maxFreschezza','caselleFrischezzaCruciali','follia','maxFollia',
  'conditions','turbe','audacia','prodigi','legame','legameDescription','tutore','tipoSpeciale',
  'equipment','attacco','difesa','d20Stats','tratti','trattiPersonalizzati',
  'azioniSpeciali','azioniSpecialiPersonalizzate','tokenColor','tokenBackgroundColor',
  'tokenBorderStyle','tokenBorderThickness'
 ]) k(key) WHERE p_sheet ? k.key
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.personal_campaign_public_sheet(jsonb) FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.list_personal_campaign_sheets(p_actor uuid,p_campaign uuid)
RETURNS SETOF jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('id',d.id,'campaignId',a.campaign_id,'ownerId',c.owner_id,
  'personalOwnerId',a.player_id,'personalOwnerDisplayName',owner_u.display_name,
  'canEditPersonal',p_actor=a.player_id,'personalRevision',d.revision,
  'personalCoverUrl',CASE WHEN EXISTS(SELECT 1 FROM hollowgate_vtt.personal_character_media m
   WHERE m.character_id=d.id AND m.role='cover') THEN
   '/vtt/campaigns/'||a.campaign_id::text||'/personal-character-media/'||d.id::text||'/cover' ELSE NULL END,
  'name',d.name,'status',d.status,'sheetData',hollowgate_vtt.personal_campaign_public_sheet(d.sheet_data),
  'createdAt',d.created_at,'updatedAt',d.updated_at)
 FROM hollowgate_vtt.personal_character_campaigns a
 JOIN hollowgate_vtt.character_drafts d ON d.id=a.character_id
  AND d.owner_id=a.player_id AND d.logical_owner_id=a.player_id AND d.campaign_id IS NULL AND d.status='active'
 JOIN hollowgate_vtt.campaigns c ON c.id=a.campaign_id
 JOIN hollowgate_vtt.campaign_members owner_m ON owner_m.campaign_id=c.id AND owner_m.user_id=a.player_id
  AND owner_m.status='active' AND owner_m.member_role='player'
 JOIN hollowgate_auth.users owner_u ON owner_u.id=a.player_id AND owner_u.status='active' AND owner_u.email_verified_at IS NOT NULL
 JOIN hollowgate_auth.users gm_u ON gm_u.id=c.owner_id AND gm_u.status='active' AND gm_u.email_verified_at IS NOT NULL
 JOIN hollowgate_auth.users actor_u ON actor_u.id=p_actor AND actor_u.status='active' AND actor_u.email_verified_at IS NOT NULL
 WHERE (SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton)
  AND a.campaign_id=p_campaign AND (c.owner_id=p_actor OR EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_members m WHERE m.campaign_id=c.id AND m.user_id=p_actor
   AND m.status='active' AND m.member_role='player'))
 ORDER BY d.created_at,d.id LIMIT 100
$$;

CREATE FUNCTION hollowgate_vtt.save_personal_campaign_sheet(
 p_actor uuid,p_campaign uuid,p_character uuid,p_revision integer,p_name text,p_sheet jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_entry hollowgate_vtt.character_drafts;v_public jsonb;
BEGIN
 SELECT * INTO v_entry FROM hollowgate_vtt.lock_logical_character_catalog_entry(p_actor,p_character,p_revision);
 IF v_entry.id IS NULL THEN RETURN NULL;END IF;
 IF NOT (SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton) THEN RETURN NULL;END IF;
 -- Recheck explicit attachment, never infer authority from availability/claim.
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.personal_character_campaigns a
  JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=a.campaign_id AND m.user_id=a.player_id
   AND m.status='active' AND m.member_role='player'
  JOIN hollowgate_vtt.campaigns c ON c.id=a.campaign_id
  JOIN hollowgate_auth.users gm ON gm.id=c.owner_id AND gm.status='active' AND gm.email_verified_at IS NOT NULL
  WHERE a.character_id=p_character AND a.player_id=p_actor AND a.campaign_id=p_campaign FOR SHARE OF m,c)
 THEN RETURN NULL;END IF;
 v_public:=hollowgate_vtt.personal_campaign_public_sheet(p_sheet);
 PERFORM hollowgate_vtt.validate_character_catalog_sheet(p_name,v_entry.ruleset,v_public);
 -- Positive merge: never overwrite the private fields not sent to campaign UI.
 UPDATE hollowgate_vtt.character_drafts SET name=btrim(p_name),sheet_data=v_entry.sheet_data||v_public,updated_at=now()
 WHERE id=p_character;
 RETURN (SELECT x FROM hollowgate_vtt.list_personal_campaign_sheets(p_actor,p_campaign) x WHERE x->>'id'=p_character::text);
END $$;

CREATE FUNCTION hollowgate_vtt.read_personal_campaign_media(
 p_actor uuid,p_campaign uuid,p_character uuid,p_role text)
RETURNS TABLE(mime_type text,bytes bytea,revision integer)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 -- The full source is personal. A campaign may see only crop/cover.
 SELECT m.mime_type,m.bytes,m.revision FROM hollowgate_vtt.personal_character_media m
 WHERE m.character_id=p_character AND m.role=p_role AND p_role IN ('portrait','cover')
  AND (EXISTS(SELECT 1 FROM hollowgate_vtt.list_personal_campaign_sheets(p_actor,p_campaign) x
   WHERE x->>'id'=p_character::text)
   OR EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts d
    JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id AND c.owner_id=d.owner_id
    JOIN hollowgate_auth.users gm ON gm.id=c.owner_id AND gm.status='active' AND gm.email_verified_at IS NOT NULL
    JOIN hollowgate_auth.users actor_u ON actor_u.id=p_actor AND actor_u.status='active' AND actor_u.email_verified_at IS NOT NULL
    WHERE d.id=p_character AND d.campaign_id=p_campaign AND d.status='active' AND d.logical_owner_id=d.owner_id
     AND (c.owner_id=p_actor OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_members cm
      WHERE cm.campaign_id=c.id AND cm.user_id=p_actor AND cm.status='active' AND cm.member_role='player'))))
$$;

-- Keep the old implementation for imported/claimed characters; no ownership
-- backfill and no generic relaxation of its projection_required guard.
ALTER FUNCTION hollowgate_vtt.assign_logical_character_to_campaign(uuid,uuid,uuid)
 RENAME TO assign_legacy_logical_character_to_campaign;
REVOKE ALL ON FUNCTION hollowgate_vtt.assign_legacy_logical_character_to_campaign(uuid,uuid,uuid)
 FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.assign_logical_character_to_campaign(p_actor uuid,p_character uuid,p_campaign uuid)
RETURNS TABLE(outcome text,campaign_id uuid,ruleset text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE d hollowgate_vtt.character_drafts;v_target text;v_legacy record;
BEGIN
 SELECT * INTO d FROM hollowgate_vtt.character_drafts WHERE id=p_character FOR UPDATE;
 IF NOT FOUND OR NOT hollowgate_vtt.character_catalog_actor_active(p_actor) THEN
  RETURN QUERY SELECT 'not_found'::text,NULL::uuid,NULL::text;RETURN;END IF;
 IF d.owner_id=p_actor AND d.logical_owner_id=p_actor AND d.campaign_id IS NULL
  AND d.original_owner_id IS NULL AND NOT d.claimable_origin AND NOT d.available_for_players
  AND NOT d.sheet_data ? 'sourceRecord' AND d.status='active' THEN
  IF p_campaign IS NULL THEN
   DELETE FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=p_character AND player_id=p_actor;
   RETURN QUERY SELECT 'detached'::text,NULL::uuid,NULL::text;RETURN;
  END IF;
  -- Preserve the existing GM-owned native creation path. A GM does not need
  -- (and cannot invent) a player membership in their own campaign.
  IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c WHERE c.id=p_campaign AND c.owner_id=p_actor) THEN
   SELECT * INTO v_legacy FROM hollowgate_vtt.assign_legacy_logical_character_to_campaign(p_actor,p_character,p_campaign);
   IF v_legacy.outcome='assigned' THEN
    DELETE FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=p_character AND player_id=p_actor;
   END IF;
   RETURN QUERY SELECT v_legacy.outcome::text,v_legacy.campaign_id::uuid,v_legacy.ruleset::text;RETURN;
  END IF;
  IF NOT (SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton) THEN
   RETURN QUERY SELECT * FROM hollowgate_vtt.assign_legacy_logical_character_to_campaign(p_actor,p_character,p_campaign);
   RETURN;
  END IF;
  SELECT c.ruleset INTO v_target FROM hollowgate_vtt.campaigns c
   JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=c.id AND m.user_id=p_actor
    AND m.status='active' AND m.member_role='player'
   JOIN hollowgate_auth.users gm ON gm.id=c.owner_id AND gm.status='active' AND gm.email_verified_at IS NOT NULL
   WHERE c.id=p_campaign FOR SHARE OF c,m;
  IF NOT FOUND THEN
   RETURN QUERY SELECT 'not_found'::text,NULL::uuid,NULL::text;RETURN;END IF;
  IF d.ruleset IS DISTINCT FROM v_target THEN
   RETURN QUERY SELECT 'ruleset_mismatch'::text,NULL::uuid,NULL::text;RETURN;END IF;
  INSERT INTO hollowgate_vtt.personal_character_campaigns(character_id,campaign_id,player_id)
   VALUES(p_character,p_campaign,p_actor)
   ON CONFLICT(character_id) DO UPDATE SET campaign_id=EXCLUDED.campaign_id,attached_at=now()
    WHERE personal_character_campaigns.player_id=p_actor;
  RETURN QUERY SELECT 'assigned'::text,p_campaign,v_target;RETURN;
 END IF;
 RETURN QUERY SELECT * FROM hollowgate_vtt.assign_legacy_logical_character_to_campaign(p_actor,p_character,p_campaign);
END $$;

-- Personal catalog reports the explicit attachment without storing a GM anchor
-- on the canonical row or exposing the private attachment table.
CREATE OR REPLACE FUNCTION hollowgate_vtt.character_catalog_document(p_entry hollowgate_vtt.character_drafts)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('id',p_entry.id,'ownerId',p_entry.owner_id,
  'logicalOwnerId',coalesce(p_entry.logical_owner_id,p_entry.owner_id),
  'originalOwnerId',p_entry.original_owner_id,'campaignId',
   CASE WHEN (SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton)
    THEN coalesce((SELECT a.campaign_id FROM hollowgate_vtt.personal_character_campaigns a
     WHERE a.character_id=p_entry.id),p_entry.campaign_id)
    ELSE p_entry.campaign_id END,
  'personalAttachment',(SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton)
   AND EXISTS(SELECT 1 FROM hollowgate_vtt.personal_character_campaigns a WHERE a.character_id=p_entry.id),
  'claimableOrigin',p_entry.claimable_origin,'ruleset',p_entry.ruleset,'name',p_entry.name,
  'sheetData',p_entry.sheet_data,'status',p_entry.status,'availableForPlayers',p_entry.available_for_players,
  'revision',p_entry.revision,'createdAt',p_entry.created_at,'updatedAt',p_entry.updated_at)
$$;

CREATE FUNCTION hollowgate_vtt.protect_personal_campaign_origins()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_key text;
BEGIN
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.personal_character_campaigns a WHERE a.character_id=OLD.id) THEN
  FOREACH v_key IN ARRAY ARRAY['style','viaggio','legame','tutore','tipoSpeciale','tratti'] LOOP
   IF OLD.sheet_data ? v_key AND NEW.sheet_data->v_key IS DISTINCT FROM OLD.sheet_data->v_key THEN
    RAISE EXCEPTION 'ORIGINI_LOCKED' USING ERRCODE='22023';END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_personal_campaign_origins BEFORE UPDATE ON hollowgate_vtt.character_drafts
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.protect_personal_campaign_origins();
CREATE FUNCTION hollowgate_vtt.detach_inactive_personal_character()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NEW.status<>'active' THEN DELETE FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=NEW.id;END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER detach_inactive_personal_character AFTER UPDATE ON hollowgate_vtt.character_drafts
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.detach_inactive_personal_character();
CREATE FUNCTION hollowgate_vtt.revoke_personal_campaign_attachment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NEW.status<>'active' OR NEW.member_role<>'player' THEN
  DELETE FROM hollowgate_vtt.personal_character_campaigns WHERE campaign_id=NEW.campaign_id AND player_id=NEW.user_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER revoke_personal_campaign_attachment AFTER UPDATE ON hollowgate_vtt.campaign_members
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.revoke_personal_campaign_attachment();
REVOKE ALL ON FUNCTION hollowgate_vtt.protect_personal_campaign_origins(),
 hollowgate_vtt.detach_inactive_personal_character(),hollowgate_vtt.revoke_personal_campaign_attachment() FROM PUBLIC,hollowgate_api_runtime;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_personal_campaign_sheets(uuid,uuid),
 hollowgate_vtt.save_personal_campaign_sheet(uuid,uuid,uuid,integer,text,jsonb),
 hollowgate_vtt.read_personal_campaign_media(uuid,uuid,uuid,text),
 hollowgate_vtt.assign_logical_character_to_campaign(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_personal_campaign_sheets(uuid,uuid),
 hollowgate_vtt.save_personal_campaign_sheet(uuid,uuid,uuid,integer,text,jsonb),
 hollowgate_vtt.read_personal_campaign_media(uuid,uuid,uuid,text),
 hollowgate_vtt.assign_logical_character_to_campaign(uuid,uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
