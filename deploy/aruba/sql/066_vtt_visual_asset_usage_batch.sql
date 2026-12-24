BEGIN;
-- One scan per JSON column for the whole collection, instead of one scan per
-- asset and column. Matching semantics are identical to
-- clear_visual_asset_reference: a string equals the asset id or its canonical
-- campaign content URL.
CREATE OR REPLACE FUNCTION hollowgate_vtt.visual_asset_collection_usage_all(p_owner uuid,p_campaign uuid)
RETURNS TABLE(asset_id uuid,usage text[])
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE forms jsonb:='{}';accum jsonb:='{}';r record;asset uuid;
 values text[];label text;value text;
BEGIN
 IF NOT hollowgate_vtt.visual_asset_owner_authorized(p_owner,p_campaign) THEN RETURN;END IF;
 FOR asset IN SELECT a.id FROM hollowgate_vtt.visual_assets a WHERE a.campaign_id=p_campaign LOOP
  forms:=forms||jsonb_build_object(asset::text,asset::text)
   ||jsonb_build_object(format('/vtt/campaigns/%s/visual-assets/%s/content',p_campaign,asset),asset::text);
  accum:=accum||jsonb_build_object(asset::text,'[]'::jsonb);
 END LOOP;
 IF forms='{}'::jsonb THEN RETURN;END IF;
 FOR r IN
  SELECT c.logo_asset_id AS id,'Logo campagna'::text AS label FROM hollowgate_vtt.campaigns c
   WHERE c.id=p_campaign AND c.logo_asset_id IS NOT NULL
  UNION ALL
  SELECT c.cover_asset_id,'Copertina campagna' FROM hollowgate_vtt.campaigns c
   WHERE c.id=p_campaign AND c.cover_asset_id IS NOT NULL
  UNION ALL
  SELECT s.source_asset_id,CASE s.kind WHEN 'logo' THEN 'Sorgente logo campagna' ELSE 'Sorgente copertina campagna' END
  FROM hollowgate_vtt.campaign_branding_sources s JOIN hollowgate_vtt.campaigns c ON c.id=s.campaign_id
  WHERE s.campaign_id=p_campaign
   AND s.crop_asset_id=CASE s.kind WHEN 'logo' THEN c.logo_asset_id ELSE c.cover_asset_id END
 LOOP
  accum:=jsonb_set(accum,ARRAY[r.id::text],(accum->r.id::text)||to_jsonb(r.label));
 END LOOP;
 FOR r IN SELECT c.table_name,c.column_name FROM information_schema.columns c
  WHERE c.table_schema='hollowgate_vtt' AND c.data_type='jsonb'
  AND EXISTS(SELECT 1 FROM information_schema.columns k
   WHERE k.table_schema=c.table_schema AND k.table_name=c.table_name AND k.column_name='campaign_id')
  ORDER BY c.table_name,c.column_name
 LOOP
  label:=format('Contenuti campagna: %s.%s',r.table_name,r.column_name);
  EXECUTE format('SELECT array_agg(DISTINCT v #>> ''{}'') FROM hollowgate_vtt.%I t
   CROSS JOIN LATERAL jsonb_path_query(t.%I, ''$.** ? (@.type() == "string")'') v
   WHERE t.campaign_id=$1 AND $2 ? (v #>> ''{}'')',r.table_name,r.column_name)
  INTO values USING p_campaign,forms;
  IF values IS NOT NULL THEN
   FOREACH value IN ARRAY values LOOP
    asset:=(forms->>value)::uuid;
    accum:=jsonb_set(accum,ARRAY[asset::text],(accum->asset::text)||to_jsonb(label));
   END LOOP;
  END IF;
 END LOOP;
 RETURN QUERY SELECT e.key::uuid,ARRAY(SELECT DISTINCT jsonb_array_elements_text(e.value))
  FROM jsonb_each(accum) e WHERE jsonb_array_length(e.value)>0;
END $$;

-- Confirmation tokens are order-independent and duplicate-free, so the list
-- and the deletion agree even if labels come from different scan paths.
CREATE OR REPLACE FUNCTION hollowgate_vtt.delete_collection_visual_asset(
 p_owner uuid,p_campaign uuid,p_id uuid,p_expected text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE usages text[];r record;
BEGIN
 IF NOT hollowgate_vtt.visual_asset_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 LOCK TABLE hollowgate_vtt.campaigns,hollowgate_vtt.visual_assets,
  hollowgate_vtt.campaign_branding_sources,hollowgate_vtt.campaign_branding_crop_history IN SHARE ROW EXCLUSIVE MODE;
 FOR r IN SELECT DISTINCT c.table_name FROM information_schema.columns c
  WHERE c.table_schema='hollowgate_vtt' AND c.data_type='jsonb'
  AND EXISTS(SELECT 1 FROM information_schema.columns k WHERE k.table_schema=c.table_schema
   AND k.table_name=c.table_name AND k.column_name='campaign_id') ORDER BY c.table_name
 LOOP EXECUTE format('LOCK TABLE hollowgate_vtt.%I IN SHARE ROW EXCLUSIVE MODE',r.table_name);END LOOP;
 usages:=hollowgate_vtt.visual_asset_collection_usage(p_owner,p_campaign,p_id);
 IF usages IS NULL THEN RETURN NULL;END IF;
 IF p_expected IS DISTINCT FROM md5(array_to_json(ARRAY(SELECT DISTINCT unnest(usages) ORDER BY 1))::text)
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
REVOKE ALL ON FUNCTION hollowgate_vtt.visual_asset_collection_usage_all(uuid,uuid),
 hollowgate_vtt.delete_collection_visual_asset(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.visual_asset_collection_usage_all(uuid,uuid),
 hollowgate_vtt.delete_collection_visual_asset(uuid,uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
