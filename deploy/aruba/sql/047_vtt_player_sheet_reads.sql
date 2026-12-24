-- Player-facing sheet reads. Never return owner narrative payloads or private notes.
-- Apply only as part of a coordinated SQL/API/frontend/media release.
BEGIN;

CREATE FUNCTION hollowgate_vtt.list_member_player_character_sheets(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,owner_id uuid,name text,
 sheet_data jsonb,status text,created_at timestamptz,updated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT d.id,d.campaign_id,d.owner_id,d.name,
  -- Positive projection: unrecognized and GM-only fields are never serialized.
  (SELECT coalesce(jsonb_object_agg(k.key,d.sheet_data->k.key),'{}'::jsonb)
   FROM unnest(ARRAY[
    'name','style','viaggio','description','ruleset','ambiti','abilita',
    'freschezza','maxFreschezza','caselleFrischezzaCruciali',
    'follia','maxFollia','conditions','turbe','audacia','prodigi',
    'legame','linkedCharacterId','legameDescription','tutore','tipoSpeciale',
    'equipment','attacco','difesa','d20Stats','tratti','trattiPersonalizzati',
    'azioniSpeciali','azioniSpecialiPersonalizzate','portraitAssetId',
    'portraitFrameAssetId','coverFrameAssetId','coverImageUrl',
    'portraitFrameRotationDegrees','portraitFrameOffsetX','portraitFrameOffsetY',
    'portraitFrameScaleX','portraitFrameScaleY','coverCrop','portraitCrop',
    'tokenColor','tokenBackgroundColor','tokenBorderStyle','tokenBorderThickness'
   ]) AS k(key) WHERE d.sheet_data ? k.key) AS sheet_data,
  d.status,d.created_at,d.updated_at
 FROM hollowgate_vtt.character_drafts d
 JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id AND c.owner_id=d.owner_id
 JOIN hollowgate_auth.users gm ON gm.id=c.owner_id
  AND gm.status='active' AND gm.email_verified_at IS NOT NULL
 JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=d.campaign_id
  AND m.user_id=p_player AND m.status='active' AND m.member_role='player'
 JOIN hollowgate_auth.users u ON u.id=m.user_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE d.campaign_id=p_campaign AND d.status='active'
 ORDER BY d.created_at,d.id LIMIT 1001
$$;

CREATE FUNCTION hollowgate_vtt.list_member_visible_narrative_sheets(
 p_player uuid,p_campaign uuid,p_kind text)
RETURNS TABLE(id uuid,kind text,campaign_id uuid,payload jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT d.id,d.kind,d.campaign_id,
  (SELECT coalesce(jsonb_object_agg(k.key,d.payload->k.key),'{}'::jsonb)
   FROM unnest(ARRAY[
    'name','role','description','personality','location','ruleset',
    'freschezza','maxFreschezza','audacia','attacco','difesa','d20Stats',
    'tratti','trattiPersonalizzati','azioniSpeciali','azioniSpecialiPersonalizzate',
    'puntoDebole','portraitImageUrl','coverImageUrl','portraitAssetId',
    'portraitFrameAssetId','coverFrameAssetId','portraitCrop','coverCrop',
    'tokenColor','tokenBackgroundColor','tokenBorderStyle','tokenBorderThickness'
   ]) AS k(key) WHERE d.payload ? k.key) AS payload
 FROM hollowgate_vtt.narrative_content_documents d
 JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id
 JOIN hollowgate_auth.users gm ON gm.id=c.owner_id
  AND gm.status='active' AND gm.email_verified_at IS NOT NULL
 JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=d.campaign_id
  AND m.user_id=p_player AND m.status='active' AND m.member_role='player'
 JOIN hollowgate_auth.users u ON u.id=m.user_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE d.campaign_id=p_campaign AND d.kind=p_kind
  AND p_kind IN ('npcs','monsters')
  AND d.payload->'visibleToPlayers'='true'::jsonb
 ORDER BY d.id LIMIT 1001
$$;

-- The claimant receives the same public projection. Saving must preserve
-- private keys in SQL rather than round-tripping them through the browser.
CREATE FUNCTION hollowgate_vtt.read_claimed_player_character_sheet(
 p_player uuid,p_campaign uuid,p_character uuid)
RETURNS TABLE(id uuid,campaign_id uuid,owner_id uuid,name text,
 sheet_data jsonb,status text,created_at timestamptz,updated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.id,s.campaign_id,s.owner_id,s.name,s.sheet_data,s.status,s.created_at,s.updated_at
 FROM hollowgate_vtt.character_claims cl
 JOIN hollowgate_vtt.list_member_player_character_sheets(p_player,p_campaign) s
  ON s.id=cl.character_id AND s.campaign_id=cl.campaign_id
 WHERE cl.player_id=p_player AND cl.campaign_id=p_campaign
  AND cl.character_id=p_character
$$;

-- Existing player routes must no longer return raw GM fields either.
CREATE OR REPLACE FUNCTION hollowgate_vtt.list_assigned_player_character_sheets(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,owner_id uuid,name text,
 sheet_data jsonb,status text,created_at timestamptz,updated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.* FROM hollowgate_vtt.list_member_player_character_sheets(p_player,p_campaign) s
 JOIN hollowgate_vtt.character_player_assignments a ON a.character_id=s.id
  AND a.campaign_id=s.campaign_id AND a.player_id=p_player
 WHERE EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts d
  WHERE d.id=s.id AND d.available_for_players=true)
 ORDER BY s.created_at,s.id LIMIT 100
$$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.list_claimable_characters(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,owner_id uuid,name text,
 sheet_data jsonb,status text,created_at timestamptz,updated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.* FROM hollowgate_vtt.list_member_player_character_sheets(p_player,p_campaign) s
 JOIN hollowgate_vtt.character_drafts d ON d.id=s.id AND d.available_for_players=true
 WHERE NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_player_assignments a
  WHERE a.character_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl
  WHERE cl.campaign_id=s.campaign_id AND cl.player_id=p_player)
 ORDER BY s.created_at,s.id LIMIT 100
$$;

-- Preserve server-only keys on claim save, ignoring forged private fields.
-- This replaces the full-object assignment in 038 without broadening writes.
CREATE OR REPLACE FUNCTION hollowgate_vtt.save_claimed_character_sheet(
 p_player uuid,p_campaign uuid,p_character uuid,p_name text,p_sheet jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;
BEGIN
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120
  OR p_sheet IS NULL OR jsonb_typeof(p_sheet)<>'object'
  OR octet_length(p_sheet::text)>32768
  OR NOT (p_sheet ? 'style' AND p_sheet ? 'viaggio' AND p_sheet ? 'ambiti'
   AND p_sheet ? 'abilita' AND p_sheet ? 'tratti' AND p_sheet ? 'equipment')
 THEN RAISE EXCEPTION 'Invalid character sheet' USING ERRCODE='22023';END IF;
 UPDATE hollowgate_vtt.character_drafts d
 SET name=btrim(p_name),
  sheet_data=d.sheet_data || (
   SELECT coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb)
   FROM jsonb_each(p_sheet) e
   WHERE e.key=ANY(ARRAY[
    'name','style','viaggio','description','ruleset','ambiti','abilita',
    'freschezza','maxFreschezza','caselleFrischezzaCruciali',
    'follia','maxFollia','conditions','turbe','audacia','prodigi',
    'legame','linkedCharacterId','legameDescription','tutore','tipoSpeciale',
    'equipment','attacco','difesa','d20Stats','tratti','trattiPersonalizzati',
    'azioniSpeciali','azioniSpecialiPersonalizzate','portraitAssetId',
    'portraitFrameAssetId','coverFrameAssetId','coverImageUrl',
    'portraitFrameRotationDegrees','portraitFrameOffsetX','portraitFrameOffsetY',
    'portraitFrameScaleX','portraitFrameScaleY','coverCrop','portraitCrop',
    'tokenColor','tokenBackgroundColor','tokenBorderStyle','tokenBorderThickness'
   ])),
  updated_at=now()
 FROM hollowgate_vtt.character_claims cl,hollowgate_vtt.campaign_members m,
  hollowgate_auth.users player_u
 WHERE d.id=p_character AND d.campaign_id=p_campaign AND d.status='active'
  AND cl.character_id=d.id AND cl.campaign_id=d.campaign_id AND cl.player_id=p_player
  AND m.campaign_id=d.campaign_id AND m.user_id=p_player
  AND m.status='active' AND m.member_role='player'
  AND player_u.id=p_player AND player_u.status='active'
  AND player_u.email_verified_at IS NOT NULL
 RETURNING d.id INTO v_id;
 RETURN v_id;
END $$;

-- Preserve GM reads; player portraits follow the same live membership and
-- character status/availability checks as the new PG sheet list.
CREATE OR REPLACE FUNCTION hollowgate_vtt.read_authorized_character_portrait(
 p_user uuid,p_campaign uuid,p_character uuid)
RETURNS TABLE(mime_type text,bytes bytea)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT p.mime_type,p.bytes FROM hollowgate_vtt.character_portraits p
 JOIN hollowgate_vtt.character_drafts d ON d.id=p.character_id
 JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id AND c.owner_id=d.owner_id
 JOIN hollowgate_auth.users gm ON gm.id=c.owner_id
  AND gm.status='active' AND gm.email_verified_at IS NOT NULL
 WHERE d.id=p_character AND d.campaign_id=p_campaign
 AND ((d.owner_id=p_user AND d.status IN ('draft','active'))
  OR (d.status='active'
   AND EXISTS(
    SELECT 1 FROM hollowgate_vtt.campaign_members m
    JOIN hollowgate_auth.users u ON u.id=m.user_id
     AND u.status='active' AND u.email_verified_at IS NOT NULL
    WHERE m.user_id=p_user AND m.campaign_id=d.campaign_id
     AND m.status='active' AND m.member_role='player')))
 LIMIT 1
$$;

-- Only assets explicitly referenced by an accessible sheet are readable.
-- Resolve references from the projected payload, never from raw private keys.
CREATE FUNCTION hollowgate_vtt.list_member_sheet_asset_ids(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 WITH sheets AS (
  SELECT sheet_data AS payload FROM hollowgate_vtt.list_member_player_character_sheets(p_player,p_campaign)
  UNION ALL
  SELECT payload FROM hollowgate_vtt.list_member_visible_narrative_sheets(p_player,p_campaign,'npcs')
  UNION ALL
  SELECT payload FROM hollowgate_vtt.list_member_visible_narrative_sheets(p_player,p_campaign,'monsters')
 ), asset_references AS (
  SELECT r.value
  FROM sheets s CROSS JOIN LATERAL (
   VALUES (s.payload->>'portraitAssetId'),(s.payload->>'portraitFrameAssetId'),
    (s.payload->>'coverFrameAssetId'),(s.payload->>'coverImageUrl'),
    (s.payload->>'portraitImageUrl')
  ) r(value)
 ), canonical AS (
  SELECT CASE
   WHEN value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN value::uuid
   WHEN value LIKE format('/vtt/campaigns/%s/visual-assets/%%/content',p_campaign)
    AND split_part(value,'/',6) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND value=format('/vtt/campaigns/%s/visual-assets/%s/content',
      p_campaign,split_part(value,'/',6))
    THEN split_part(value,'/',6)::uuid
   END AS asset_id FROM asset_references
 )
 SELECT DISTINCT a.id FROM canonical r
 JOIN hollowgate_vtt.visual_assets a ON a.id=r.asset_id AND a.campaign_id=p_campaign
$$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.list_assigned_player_visual_assets(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,name text,asset_type text,
 thumbnail_mime text,thumbnail_data bytea,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT a.id,a.campaign_id,a.name,a.asset_type,a.thumbnail_mime,a.thumbnail_data,a.created_at
 FROM hollowgate_vtt.visual_assets a
 JOIN hollowgate_vtt.list_member_sheet_asset_ids(p_player,p_campaign) refs ON refs.id=a.id
 WHERE a.campaign_id=p_campaign ORDER BY a.name,a.id LIMIT 1000
$$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.player_visual_asset_referenced(
 p_player uuid,p_campaign uuid,p_asset uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.list_member_sheet_asset_ids(p_player,p_campaign) r
  WHERE r.id=p_asset)
$$;
-- read_authorized_visual_asset already calls player_visual_asset_referenced
-- for every GET; keep its owner branch and signature unchanged.
REVOKE ALL ON FUNCTION hollowgate_vtt.list_member_sheet_asset_ids(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_member_sheet_asset_ids(uuid,uuid) TO hollowgate_api_runtime;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_member_player_character_sheets(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_member_visible_narrative_sheets(uuid,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION hollowgate_vtt.read_claimed_player_character_sheet(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_member_player_character_sheets(uuid,uuid) TO hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_member_visible_narrative_sheets(uuid,uuid,text) TO hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.read_claimed_player_character_sheet(uuid,uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
