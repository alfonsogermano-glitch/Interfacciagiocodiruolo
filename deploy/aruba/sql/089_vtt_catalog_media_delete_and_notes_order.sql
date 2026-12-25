-- 089: allow the campaign-scoped notes-order presentation document and add
-- reversible native catalog media removal. Both routines remain owner-scoped.
-- Note images: preserve migration 046's public wrapper (map image reference
-- synchronization) and only extend its renamed prerequisite function.
BEGIN;

ALTER TABLE hollowgate_vtt.campaign_documents
 DROP CONSTRAINT IF EXISTS campaign_documents_document_key_check;
ALTER TABLE hollowgate_vtt.campaign_documents
 ADD CONSTRAINT campaign_documents_document_key_check CHECK(document_key IN (
  'map','phases','combat','active-encounter','active-scene',
  'session-map-placements','session-map-grids','session-map-tokens',
  'session-map-drawings','session-map-pois','session-map-fog',
  'session-map-object-order','notes-order'
 ));

CREATE OR REPLACE FUNCTION hollowgate_vtt.save_owned_campaign_document_before_images_046(
 p_owner uuid,p_campaign uuid,p_key text,p_payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT hollowgate_vtt.campaign_document_owner_authorized(p_owner,p_campaign)
 OR p_payload IS NULL OR p_key NOT IN (
  'map','phases','combat','active-encounter','active-scene',
  'session-map-placements','session-map-grids','session-map-tokens',
  'session-map-drawings','session-map-pois','session-map-fog',
  'session-map-object-order','notes-order'
 ) THEN RETURN false; END IF;
 INSERT INTO hollowgate_vtt.campaign_documents(campaign_id,document_key,payload)
 VALUES(p_campaign,p_key,p_payload)
 ON CONFLICT(campaign_id,document_key)
 DO UPDATE SET payload=EXCLUDED.payload,updated_at=now();
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.delete_native_catalog_media(
 p_actor uuid,p_kind text,p_id uuid,p_revision integer,p_role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_entry hollowgate_vtt.catalog_entities;
BEGIN
 IF p_kind NOT IN ('characters','npcs','monsters')
 OR p_role NOT IN ('portrait','source','cover') THEN RETURN NULL;END IF;
 SELECT * INTO v_entry FROM hollowgate_vtt.catalog_entities e
 WHERE e.kind=p_kind AND e.id=p_id AND e.owner_id=p_actor AND e.status='active'
  AND hollowgate_vtt.native_catalog_context_authorized(p_actor,e.campaign_id)
 FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL;END IF;
 IF p_revision IS DISTINCT FROM v_entry.revision THEN
  RAISE EXCEPTION 'Catalog revision conflict' USING ERRCODE='40001';END IF;
 DELETE FROM hollowgate_vtt.catalog_entity_media m
 WHERE m.kind=p_kind AND m.entity_id=p_id AND m.role=p_role;
 UPDATE hollowgate_vtt.catalog_entities
 SET revision=revision+1,updated_at=clock_timestamp()
 WHERE kind=p_kind AND id=p_id RETURNING * INTO v_entry;
 RETURN hollowgate_vtt.catalog_entity_document(v_entry);
END $$;

REVOKE ALL ON FUNCTION
 hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text) TO hollowgate_api_runtime;
COMMIT;
