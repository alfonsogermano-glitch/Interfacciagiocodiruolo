-- 088: allow validated campaign-local location references (environmentId)
-- in narrative documents. Locations are stored by narrative/003_locations.sql
-- and remain owner-scoped; folderId continues to live in its own relation.
BEGIN;

CREATE OR REPLACE FUNCTION hollowgate_vtt.save_owned_narrative_content(
 p_owner uuid,p_campaign uuid,p_kind text,p_id uuid,p_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_chapter uuid;v_scene uuid;v_environment uuid;v_asset uuid;v_key text;v_value text;
BEGIN
 IF NOT hollowgate_vtt.narrative_content_owner_authorized(p_owner,p_campaign) OR p_kind NOT IN ('npcs','monsters','clues','events')
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR p_payload->>'id' IS DISTINCT FROM p_id::text
 OR p_payload->>'campaignId' IS DISTINCT FROM p_campaign::text THEN RETURN NULL; END IF;
 IF p_payload->>'mapLocationId' IS NOT NULL OR p_payload->>'folderId' IS NOT NULL THEN RETURN NULL;END IF;
 IF p_payload->>'chapterId' IS NOT NULL THEN
  BEGIN v_chapter:=(p_payload->>'chapterId')::uuid;EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;END;
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.chapter_documents c WHERE c.id=v_chapter AND c.campaign_id=p_campaign)
  THEN RETURN NULL;END IF;
 END IF;
 IF p_payload->>'environmentId' IS NOT NULL THEN
  BEGIN v_environment:=(p_payload->>'environmentId')::uuid;EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;END;
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.locations l
   WHERE l.id=v_environment AND l.campaign_id=p_campaign)
  THEN RETURN NULL;END IF;
 END IF;
 IF p_payload->>'sceneId' IS NOT NULL THEN
  IF v_chapter IS NULL THEN RETURN NULL;END IF;
  BEGIN v_scene:=(p_payload->>'sceneId')::uuid;EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;END;
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.scene_documents s
   WHERE s.id=v_scene AND s.campaign_id=p_campaign AND s.chapter_id=v_chapter)
  THEN RETURN NULL;END IF;
 END IF;
 FOREACH v_key IN ARRAY ARRAY['portraitImageUrl','portraitSourceImageUrl','coverImageUrl','imageUrl'] LOOP
  v_value:=p_payload->>v_key;
  IF v_value IS NOT NULL AND v_value<>'' THEN
   BEGIN v_asset:=split_part(v_value,'/',6)::uuid;EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;END;
   IF v_value IS DISTINCT FROM format('/vtt/campaigns/%s/visual-assets/%s/content',p_campaign,v_asset)
    OR NOT EXISTS(SELECT 1 FROM hollowgate_vtt.visual_assets a WHERE a.id=v_asset AND a.campaign_id=p_campaign)
   THEN RETURN NULL;END IF;
  END IF;
 END LOOP;
 FOREACH v_key IN ARRAY ARRAY['portraitAssetId','portraitFrameAssetId','coverFrameAssetId'] LOOP
  v_value:=p_payload->>v_key;
  IF v_value IS NOT NULL AND v_value<>'' AND v_value<>'__none__' THEN
   BEGIN v_asset:=v_value::uuid;EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;END;
   IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.visual_assets a WHERE a.id=v_asset AND a.campaign_id=p_campaign)
   THEN RETURN NULL;END IF;
  END IF;
 END LOOP;
 INSERT INTO hollowgate_vtt.narrative_content_documents(id,campaign_id,kind,payload) VALUES(p_id,p_campaign,p_kind,p_payload)
 ON CONFLICT(id,campaign_id,kind) DO UPDATE SET payload=EXCLUDED.payload;
 RETURN p_id;
END $$;

REVOKE ALL ON FUNCTION hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb) TO hollowgate_api_runtime;
COMMIT;
