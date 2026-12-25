-- Restore the previous save_owned_chapter_document function without the
-- chapter-map cleanup for rollback of release 178.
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
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb) TO hollowgate_api_runtime;
COMMIT;
