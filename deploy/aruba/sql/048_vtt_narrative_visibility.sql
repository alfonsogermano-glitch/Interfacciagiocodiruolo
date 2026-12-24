-- Atomic visibility changes on imported narratives. No media/Note rewriting.
BEGIN;
CREATE FUNCTION hollowgate_vtt.narrative_visible_to_players(p_payload jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT CASE WHEN p_payload ? 'visibleToPlayers'
  THEN coalesce(p_payload->'visibleToPlayers'='true'::jsonb,false)
  ELSE coalesce(p_payload->'visible_to_players'='true'::jsonb,false) END
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.narrative_visible_to_players(jsonb) FROM PUBLIC;

CREATE FUNCTION hollowgate_vtt.set_owned_narrative_visibility(
 p_actor uuid,p_campaign uuid,p_kind text,p_id uuid,p_visible boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;
BEGIN
 IF p_visible IS NULL OR p_kind NOT IN ('npcs','monsters')
  OR NOT hollowgate_vtt.narrative_content_owner_authorized(p_actor,p_campaign)
 THEN RETURN NULL;END IF;
 UPDATE hollowgate_vtt.narrative_content_documents d
 SET payload=d.payload || jsonb_build_object('visibleToPlayers',p_visible) ||
  CASE WHEN d.payload ? 'visible_to_players'
   THEN jsonb_build_object('visible_to_players',p_visible) ELSE '{}'::jsonb END
 WHERE d.id=p_id AND d.campaign_id=p_campaign AND d.kind=p_kind
  AND d.payload->'recoveredPlaceholder' IS DISTINCT FROM 'true'::jsonb
  AND length(btrim(coalesce(d.payload->>'name','')))>0
 RETURNING d.id INTO v_id;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.set_owned_narrative_visibility(uuid,uuid,text,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.set_owned_narrative_visibility(uuid,uuid,text,uuid,boolean) TO hollowgate_api_runtime;

-- Existing imported visibility and supported public snake_case fields must
-- work without returning raw owner payloads. Explicit allowlist remains.
CREATE OR REPLACE FUNCTION hollowgate_vtt.list_member_visible_narrative_sheets(
 p_player uuid,p_campaign uuid,p_kind text)
RETURNS TABLE(id uuid,kind text,campaign_id uuid,payload jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT d.id,d.kind,d.campaign_id,
  (SELECT coalesce(jsonb_object_agg(k.key,v.value),'{}'::jsonb)
   FROM unnest(ARRAY[
    'name','role','description','personality','location','ruleset',
    'freschezza','maxFreschezza','audacia','attacco','difesa','d20Stats',
    'tratti','trattiPersonalizzati','azioniSpeciali','azioniSpecialiPersonalizzate',
    'traitIds','specialActionIds','customTraits','customSpecialActions',
    'caselleFreschezzaCritiche','caselleFrischezzaCruciali','tiroFollia',
    'puntoDebole','portraitImageUrl','coverImageUrl','portraitAssetId',
    'portraitFrameAssetId','coverFrameAssetId','portraitCrop','coverCrop',
    'tokenColor','tokenBackgroundColor','tokenBorderStyle','tokenBorderThickness'
   ]) k(key)
   CROSS JOIN LATERAL (VALUES(
    CASE WHEN d.payload ? k.key THEN d.payload->k.key
     ELSE d.payload->lower(regexp_replace(k.key,'([A-Z])','_\1','g')) END
   )) v(value)
   WHERE (d.payload ? k.key OR
    d.payload ? lower(regexp_replace(k.key,'([A-Z])','_\1','g')))
   AND (k.key NOT IN ('portraitImageUrl','coverImageUrl') OR
    (v.value #>> '{}') ~ format(
     '^/vtt/campaigns/%s/visual-assets/[0-9a-fA-F-]{36}/content$',p_campaign)))
 FROM hollowgate_vtt.narrative_content_documents d
 JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id
 JOIN hollowgate_auth.users gm ON gm.id=c.owner_id
  AND gm.status='active' AND gm.email_verified_at IS NOT NULL
 JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=d.campaign_id
  AND m.user_id=p_player AND m.status='active' AND m.member_role='player'
 JOIN hollowgate_auth.users u ON u.id=m.user_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE d.campaign_id=p_campaign AND d.kind=p_kind AND p_kind IN ('npcs','monsters')
  AND hollowgate_vtt.narrative_visible_to_players(d.payload)
  AND d.payload->'recoveredPlaceholder' IS DISTINCT FROM 'true'::jsonb
  AND length(btrim(coalesce(d.payload->>'name','')))>0
 ORDER BY d.id LIMIT 1001
$$;
COMMIT;
