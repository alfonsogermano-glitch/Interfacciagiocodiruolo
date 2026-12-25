-- When a Chapter is explicitly saved without its private chapter-map URL,
-- remove the stored map bytes so deleting/replacing a map releases quota.
BEGIN;
CREATE OR REPLACE FUNCTION hollowgate_vtt.save_owned_chapter_document(
 p_owner uuid,p_campaign uuid,p_id uuid,p_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT hollowgate_vtt.chapter_owner_authorized(p_owner,p_campaign)
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object'
 OR p_payload->>'id' IS DISTINCT FROM p_id::text
 OR p_payload->>'campaignId' IS DISTINCT FROM p_campaign::text
 THEN RETURN NULL; END IF;
 INSERT INTO hollowgate_vtt.chapter_documents(id,campaign_id,payload)
 VALUES(p_id,p_campaign,p_payload)
 ON CONFLICT(id,campaign_id) DO UPDATE SET payload=EXCLUDED.payload;
 IF p_payload->>'mapUrl' IS DISTINCT FROM
  '/vtt/campaigns/'||p_campaign||'/chapter-maps/'||p_id||'/content' THEN
  DELETE FROM hollowgate_vtt.chapter_map_images
  WHERE chapter_id=p_id AND campaign_id=p_campaign;
 END IF;
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb) TO hollowgate_api_runtime;
COMMIT;
