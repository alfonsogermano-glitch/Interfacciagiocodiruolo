BEGIN;
-- Exact JSON references only: never replace substrings in user-authored text.
CREATE FUNCTION hollowgate_vtt.clear_visual_asset_reference(p_value jsonb,p_id uuid,p_campaign uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF jsonb_typeof(p_value)='string' AND p_value #>> '{}' IN
  (p_id::text,format('/vtt/campaigns/%s/visual-assets/%s/content',p_campaign,p_id))
 THEN RETURN 'null'::jsonb;END IF;
 IF jsonb_typeof(p_value)='object' THEN
  SELECT coalesce(jsonb_object_agg(key,hollowgate_vtt.clear_visual_asset_reference(value,p_id,p_campaign)),'{}'::jsonb)
  INTO result FROM jsonb_each(p_value);RETURN result;
 ELSIF jsonb_typeof(p_value)='array' THEN
  SELECT coalesce(jsonb_agg(hollowgate_vtt.clear_visual_asset_reference(value,p_id,p_campaign) ORDER BY ord),'[]'::jsonb)
  INTO result FROM jsonb_array_elements(p_value) WITH ORDINALITY a(value,ord);RETURN result;
 END IF;
 RETURN p_value;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.clear_visual_asset_reference(jsonb,uuid,uuid) FROM PUBLIC;

CREATE FUNCTION hollowgate_vtt.visual_asset_collection_usage(p_owner uuid,p_campaign uuid,p_id uuid)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE usages text[]:=ARRAY[]::text[]; r record; found_ref boolean;
BEGIN
 IF NOT hollowgate_vtt.visual_asset_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.visual_assets WHERE id=p_id AND campaign_id=p_campaign) THEN RETURN NULL;END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=p_campaign AND logo_asset_id=p_id)
 THEN usages:=array_append(usages,'Logo campagna');END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=p_campaign AND cover_asset_id=p_id)
 THEN usages:=array_append(usages,'Copertina campagna');END IF;
 FOR r IN SELECT s.kind FROM hollowgate_vtt.campaign_branding_sources s
 JOIN hollowgate_vtt.campaigns c ON c.id=s.campaign_id
 WHERE s.campaign_id=p_campaign AND s.source_asset_id=p_id
 AND s.crop_asset_id=CASE s.kind WHEN 'logo' THEN c.logo_asset_id ELSE c.cover_asset_id END
 ORDER BY s.kind LOOP
  usages:=array_append(usages,CASE r.kind WHEN 'logo' THEN 'Sorgente logo campagna' ELSE 'Sorgente copertina campagna' END);
 END LOOP;
 -- All JSON columns in campaign-scoped application tables are examined,
 -- including archived sheets, maps and notes. No payloads leave this function.
 FOR r IN
  SELECT c.table_name,c.column_name FROM information_schema.columns c
  WHERE c.table_schema='hollowgate_vtt' AND c.data_type='jsonb'
  AND EXISTS(SELECT 1 FROM information_schema.columns k
   WHERE k.table_schema=c.table_schema AND k.table_name=c.table_name AND k.column_name='campaign_id')
  ORDER BY c.table_name,c.column_name
 LOOP
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.%I WHERE campaign_id=$1 AND %I IS DISTINCT FROM hollowgate_vtt.clear_visual_asset_reference(%I,$2,$1))',
   r.table_name,r.column_name,r.column_name) INTO found_ref USING p_campaign,p_id;
  IF found_ref THEN usages:=array_append(usages,'Contenuti campagna: '||r.table_name||'.'||r.column_name);END IF;
 END LOOP;
 RETURN usages;
END $$;

CREATE FUNCTION hollowgate_vtt.delete_collection_visual_asset(p_owner uuid,p_campaign uuid,p_id uuid,p_expected text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE usages text[]; r record;
BEGIN
 IF NOT hollowgate_vtt.visual_asset_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 -- Serialize reference writers while checking the confirmation and detaching.
 LOCK TABLE hollowgate_vtt.campaigns,hollowgate_vtt.visual_assets,
 hollowgate_vtt.campaign_branding_sources,hollowgate_vtt.campaign_branding_crop_history IN SHARE ROW EXCLUSIVE MODE;
 FOR r IN SELECT DISTINCT c.table_name FROM information_schema.columns c
 WHERE c.table_schema='hollowgate_vtt' AND c.data_type='jsonb'
 AND EXISTS(SELECT 1 FROM information_schema.columns k WHERE k.table_schema=c.table_schema
  AND k.table_name=c.table_name AND k.column_name='campaign_id') ORDER BY c.table_name
 LOOP EXECUTE format('LOCK TABLE hollowgate_vtt.%I IN SHARE ROW EXCLUSIVE MODE',r.table_name);END LOOP;
 usages:=hollowgate_vtt.visual_asset_collection_usage(p_owner,p_campaign,p_id);
 IF usages IS NULL THEN RETURN NULL;END IF;
 IF p_expected IS DISTINCT FROM md5(array_to_json(usages)::text)
 THEN RAISE EXCEPTION 'Asset usage changed; reload confirmation' USING ERRCODE='40001';END IF;
 UPDATE hollowgate_vtt.campaigns c SET
  logo_asset_id=CASE WHEN c.logo_asset_id=p_id OR EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_branding_sources s WHERE s.campaign_id=c.id AND s.kind='logo'
   AND s.source_asset_id=p_id AND s.crop_asset_id=c.logo_asset_id) THEN NULL ELSE c.logo_asset_id END,
  cover_asset_id=CASE WHEN c.cover_asset_id=p_id OR EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_branding_sources s WHERE s.campaign_id=c.id AND s.kind='cover'
   AND s.source_asset_id=p_id AND s.crop_asset_id=c.cover_asset_id) THEN NULL ELSE c.cover_asset_id END,
  updated_at=now() WHERE c.id=p_campaign;
 DELETE FROM hollowgate_vtt.campaign_branding_sources
 WHERE campaign_id=p_campaign AND (source_asset_id=p_id OR crop_asset_id=p_id);
 DELETE FROM hollowgate_vtt.campaign_branding_crop_history WHERE campaign_id=p_campaign AND crop_asset_id=p_id;
 FOR r IN SELECT c.table_name,c.column_name FROM information_schema.columns c
 WHERE c.table_schema='hollowgate_vtt' AND c.data_type='jsonb'
 AND EXISTS(SELECT 1 FROM information_schema.columns k WHERE k.table_schema=c.table_schema
  AND k.table_name=c.table_name AND k.column_name='campaign_id') ORDER BY c.table_name,c.column_name
 LOOP
  EXECUTE format('UPDATE hollowgate_vtt.%I SET %I=hollowgate_vtt.clear_visual_asset_reference(%I,$2,$1) WHERE campaign_id=$1 AND %I IS DISTINCT FROM hollowgate_vtt.clear_visual_asset_reference(%I,$2,$1)',
   r.table_name,r.column_name,r.column_name,r.column_name,r.column_name) USING p_campaign,p_id;
 END LOOP;
 DELETE FROM hollowgate_vtt.visual_assets WHERE id=p_id AND campaign_id=p_campaign;
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.visual_asset_collection_usage(uuid,uuid,uuid),
 hollowgate_vtt.delete_collection_visual_asset(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.visual_asset_collection_usage(uuid,uuid,uuid),
 hollowgate_vtt.delete_collection_visual_asset(uuid,uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
