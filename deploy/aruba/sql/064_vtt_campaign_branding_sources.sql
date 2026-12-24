-- Non-destructive source tracking. Existing visual assets are never deleted.
BEGIN;
CREATE TABLE hollowgate_vtt.campaign_branding_sources (
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('logo','cover')),
 source_asset_id uuid NOT NULL,
 crop_asset_id uuid NOT NULL,
 crop_area jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(campaign_id,kind),
 FOREIGN KEY(source_asset_id,campaign_id) REFERENCES hollowgate_vtt.visual_assets(id,campaign_id),
 FOREIGN KEY(crop_asset_id,campaign_id) REFERENCES hollowgate_vtt.visual_assets(id,campaign_id),
 CHECK(source_asset_id<>crop_asset_id)
);
REVOKE ALL ON hollowgate_vtt.campaign_branding_sources FROM PUBLIC,hollowgate_api_runtime;
CREATE TABLE hollowgate_vtt.campaign_branding_crop_history (
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
 crop_asset_id uuid NOT NULL,
 PRIMARY KEY(campaign_id,crop_asset_id),
 FOREIGN KEY(crop_asset_id,campaign_id) REFERENCES hollowgate_vtt.visual_assets(id,campaign_id)
);
REVOKE ALL ON hollowgate_vtt.campaign_branding_crop_history FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.list_owned_branding_crop_ids(p_owner uuid,p_campaign uuid)
RETURNS TABLE(id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.crop_asset_id FROM hollowgate_vtt.campaign_branding_crop_history s
 JOIN hollowgate_vtt.campaigns c ON c.id=s.campaign_id AND c.owner_id=p_owner
 JOIN hollowgate_auth.users u ON u.id=c.owner_id
 AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE s.campaign_id=p_campaign
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_owned_branding_crop_ids(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_owned_branding_crop_ids(uuid,uuid) TO hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.read_owned_campaign_branding_source(p_owner uuid,p_campaign uuid,p_kind text)
RETURNS TABLE(source_asset_id uuid,crop_asset_id uuid,crop_area jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.source_asset_id,s.crop_asset_id,s.crop_area
 FROM hollowgate_vtt.campaign_branding_sources s
 JOIN hollowgate_vtt.campaigns c ON c.id=s.campaign_id AND c.owner_id=p_owner
 JOIN hollowgate_auth.users u ON u.id=c.owner_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE s.campaign_id=p_campaign AND s.kind=p_kind
 -- Do not reopen an obsolete source after an external branding change.
 AND s.crop_asset_id=CASE p_kind WHEN 'logo' THEN c.logo_asset_id ELSE c.cover_asset_id END
$$;

CREATE FUNCTION hollowgate_vtt.save_owned_campaign_branding_source(
 p_owner uuid,p_campaign uuid,p_kind text,p_source uuid,p_crop uuid,p_area jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE x numeric;y numeric;w numeric;h numeric;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('logo','cover') OR p_source=p_crop
  OR p_source IS NULL OR p_crop IS NULL OR p_area IS NULL
  OR jsonb_typeof(p_area)<>'object' THEN RETURN false;END IF;
 IF NOT (p_area ?& ARRAY['x','y','width','height'])
  OR (SELECT count(*) FROM jsonb_object_keys(p_area))<>4
  OR EXISTS(SELECT 1 FROM jsonb_each(p_area) WHERE jsonb_typeof(value)<>'number')
 THEN RETURN false;END IF;
 x:=(p_area->>'x')::numeric;y:=(p_area->>'y')::numeric;
 w:=(p_area->>'width')::numeric;h:=(p_area->>'height')::numeric;
 IF x<0 OR y<0 OR w<=0 OR h<=0 OR x+w>100.01 OR y+h>100.01 THEN RETURN false;END IF;
 -- Lock the campaign so metadata and visible reference change together.
 PERFORM 1 FROM hollowgate_vtt.campaigns c
 JOIN hollowgate_auth.users u ON u.id=c.owner_id
 WHERE c.id=p_campaign AND c.owner_id=p_owner
 AND u.status='active' AND u.email_verified_at IS NOT NULL FOR UPDATE OF c;
 IF NOT FOUND THEN RETURN false;END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.visual_assets WHERE id=p_source AND campaign_id=p_campaign)
 OR NOT EXISTS(SELECT 1 FROM hollowgate_vtt.visual_assets WHERE id=p_crop AND campaign_id=p_campaign)
 THEN RETURN false;END IF;
 UPDATE hollowgate_vtt.campaigns SET
  logo_asset_id=CASE WHEN p_kind='logo' THEN p_crop ELSE logo_asset_id END,
  cover_asset_id=CASE WHEN p_kind='cover' THEN p_crop ELSE cover_asset_id END,
  updated_at=now() WHERE id=p_campaign;
 INSERT INTO hollowgate_vtt.campaign_branding_sources(campaign_id,kind,source_asset_id,crop_asset_id,crop_area)
 VALUES(p_campaign,p_kind,p_source,p_crop,p_area)
 ON CONFLICT(campaign_id,kind) DO UPDATE SET source_asset_id=excluded.source_asset_id,
 crop_asset_id=excluded.crop_asset_id,crop_area=excluded.crop_area,updated_at=now();
 INSERT INTO hollowgate_vtt.campaign_branding_crop_history(campaign_id,crop_asset_id)
 VALUES(p_campaign,p_crop) ON CONFLICT(campaign_id,crop_asset_id) DO NOTHING;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.read_owned_campaign_branding_source(uuid,uuid,text),
 hollowgate_vtt.save_owned_campaign_branding_source(uuid,uuid,text,uuid,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.read_owned_campaign_branding_source(uuid,uuid,text),
 hollowgate_vtt.save_owned_campaign_branding_source(uuid,uuid,text,uuid,uuid,jsonb) TO hollowgate_api_runtime;
COMMIT;
