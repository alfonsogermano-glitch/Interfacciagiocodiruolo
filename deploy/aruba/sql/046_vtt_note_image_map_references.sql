-- Free map images share the canonical optimized Note bytes, not Note privacy.
-- Rehearse on a restored clone before applying. SQL 045 is immutable/live.
BEGIN;
CREATE TABLE hollowgate_vtt.note_image_map_links(
 campaign_id uuid NOT NULL,
 document_key text NOT NULL CHECK(document_key IN('session-map-drawings','active-scene')),
 image_id uuid NOT NULL,
 expires_at timestamptz,
 PRIMARY KEY(campaign_id,document_key,image_id),
 FOREIGN KEY(campaign_id,document_key) REFERENCES hollowgate_vtt.campaign_documents(campaign_id,document_key) ON DELETE CASCADE,
 FOREIGN KEY(campaign_id,image_id) REFERENCES hollowgate_vtt.note_image_blobs(campaign_id,id) ON DELETE CASCADE
);
CREATE INDEX note_image_map_links_image ON hollowgate_vtt.note_image_map_links(image_id);
CREATE INDEX note_image_map_links_expiry ON hollowgate_vtt.note_image_map_links(expires_at) WHERE expires_at IS NOT NULL;
REVOKE ALL ON hollowgate_vtt.note_image_map_links FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.map_note_image_ids(p_doc jsonb,p_campaign uuid,p_public boolean DEFAULT false)
RETURNS SETOF uuid LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT DISTINCT((regexp_match(value->>'imageSrc',
  '^/vtt/campaigns/'||p_campaign::text||'/map-note-images/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/content$'))[1])::uuid
 FROM jsonb_path_query(coalesce(p_doc,'{}'::jsonb),'lax $.** ? (@.kind == "image")') value
 WHERE jsonb_typeof(value->'imageSrc')='string'
 AND value->>'imageSrc' ~ ('^/vtt/campaigns/'||p_campaign::text||'/map-note-images/[0-9a-f-]{36}/content$')
 AND(NOT p_public OR coalesce(value->>'visible','true')<>'false')
$$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.note_image_storage_used(p_campaign uuid)
RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT
  (SELECT coalesce(sum(greatest(octet_length(bytes),4096)+1024+octet_length(bytes)/64),0)
   FROM hollowgate_vtt.note_image_blobs WHERE p_campaign IS NULL OR campaign_id=p_campaign)
  +(SELECT count(*)*512 FROM hollowgate_vtt.note_image_links WHERE p_campaign IS NULL OR campaign_id=p_campaign)
  +(SELECT count(*)*512 FROM hollowgate_vtt.note_image_leases u JOIN hollowgate_vtt.note_image_links l
    ON l.note_id=u.note_id AND l.image_id=u.image_id WHERE p_campaign IS NULL OR l.campaign_id=p_campaign)
  +(SELECT count(*)*512 FROM hollowgate_vtt.note_image_map_links WHERE p_campaign IS NULL OR campaign_id=p_campaign)
$$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.collect_note_images(p_campaign uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(702511270045::bigint);
 DELETE FROM hollowgate_vtt.note_image_leases u USING hollowgate_vtt.note_image_links l
 WHERE u.note_id=l.note_id AND u.image_id=l.image_id AND l.campaign_id=p_campaign AND u.expires_at<=now();
 UPDATE hollowgate_vtt.note_image_links l SET expires_at=NULL
 WHERE l.campaign_id=p_campaign AND l.expires_at<=now() AND EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=l.note_id
  AND l.image_id IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign)));
 DELETE FROM hollowgate_vtt.note_image_links l WHERE l.campaign_id=p_campaign AND l.expires_at<=now()
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_leases u WHERE u.note_id=l.note_id AND u.image_id=l.image_id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=l.note_id
  AND l.image_id IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign)));
 UPDATE hollowgate_vtt.note_image_map_links l SET expires_at=NULL
 WHERE l.campaign_id=p_campaign AND l.expires_at<=now() AND EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_documents d WHERE d.campaign_id=p_campaign AND d.document_key=l.document_key
  AND l.image_id IN(SELECT hollowgate_vtt.map_note_image_ids(d.payload,p_campaign)));
 DELETE FROM hollowgate_vtt.note_image_map_links l WHERE l.campaign_id=p_campaign AND l.expires_at<=now()
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_documents d WHERE d.campaign_id=p_campaign AND d.document_key=l.document_key
  AND l.image_id IN(SELECT hollowgate_vtt.map_note_image_ids(d.payload,p_campaign)));
 DELETE FROM hollowgate_vtt.note_image_blobs b WHERE b.campaign_id=p_campaign
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links l WHERE l.image_id=b.id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_map_links l WHERE l.image_id=b.id);
END $$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.collect_expired_note_images()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_campaign uuid;v_count integer:=0;
BEGIN
 FOR v_campaign IN SELECT campaign_id FROM(
  SELECT campaign_id FROM hollowgate_vtt.note_image_links WHERE expires_at<=now()
  UNION SELECT l.campaign_id FROM hollowgate_vtt.note_image_leases u JOIN hollowgate_vtt.note_image_links l
   ON l.note_id=u.note_id AND l.image_id=u.image_id WHERE u.expires_at<=now()
  UNION SELECT campaign_id FROM hollowgate_vtt.note_image_map_links WHERE expires_at<=now()
 ) candidates ORDER BY campaign_id LIMIT 10 LOOP
  PERFORM hollowgate_vtt.collect_note_images(v_campaign);v_count:=v_count+1;
 END LOOP;
 RETURN v_count;
END $$;
CREATE FUNCTION hollowgate_vtt.sync_map_note_images(p_actor uuid,p_campaign uuid,p_key text,p_doc jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_ids uuid[];v_id uuid;
BEGIN
 IF p_key NOT IN('session-map-drawings','active-scene') THEN RETURN;END IF;
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO v_ids FROM hollowgate_vtt.map_note_image_ids(p_doc,p_campaign) id;
 IF cardinality(v_ids)=0 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_map_links
  WHERE campaign_id=p_campaign AND document_key=p_key) THEN RETURN;END IF;
 PERFORM pg_advisory_xact_lock(702511270045::bigint);
 IF cardinality(v_ids)>100 THEN RAISE EXCEPTION 'Note image storage quota reached' USING ERRCODE='P0001';END IF;
 PERFORM hollowgate_vtt.collect_note_images(p_campaign);
 FOREACH v_id IN ARRAY v_ids LOOP
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_blobs WHERE id=v_id AND campaign_id=p_campaign)
   OR NOT(
    EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_map_links WHERE campaign_id=p_campaign AND image_id=v_id) OR
    EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links l WHERE l.campaign_id=p_campaign AND l.image_id=v_id
     AND hollowgate_vtt.can_read_note_image_note(p_actor,p_campaign,l.note_id)))
  THEN RAISE EXCEPTION 'Map Note image not authorized' USING ERRCODE='42501';END IF;
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_map_links
   WHERE campaign_id=p_campaign AND document_key=p_key AND image_id=v_id) THEN
   IF hollowgate_vtt.note_image_storage_used(p_campaign)+512>20971520
    OR hollowgate_vtt.note_image_storage_used(NULL)+512>268435456
   THEN RAISE EXCEPTION 'Note image storage quota reached' USING ERRCODE='P0001';END IF;
   INSERT INTO hollowgate_vtt.note_image_map_links(campaign_id,document_key,image_id) VALUES(p_campaign,p_key,v_id);
  END IF;
  UPDATE hollowgate_vtt.note_image_map_links SET expires_at=NULL
   WHERE campaign_id=p_campaign AND document_key=p_key AND image_id=v_id;
 END LOOP;
 UPDATE hollowgate_vtt.note_image_map_links SET expires_at=coalesce(expires_at,now()+interval '24 hours')
 WHERE campaign_id=p_campaign AND document_key=p_key AND NOT(image_id=ANY(v_ids));
END $$;
ALTER FUNCTION hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)
 RENAME TO save_owned_campaign_document_before_images_046;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)
 FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.save_owned_campaign_document(p_actor uuid,p_campaign uuid,p_key text,p_doc jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT hollowgate_vtt.save_owned_campaign_document_before_images_046(p_actor,p_campaign,p_key,p_doc) THEN RETURN false;END IF;
 PERFORM hollowgate_vtt.sync_map_note_images(p_actor,p_campaign,p_key,p_doc);
 RETURN true;
END $$;
CREATE FUNCTION hollowgate_vtt.read_member_map_note_image(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS TABLE(mime_type text,bytes bytea,digest bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT b.mime_type,b.bytes,b.digest FROM hollowgate_vtt.note_image_blobs b
 WHERE b.id=p_image AND b.campaign_id=p_campaign
 AND hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL
 AND EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_map_links l JOIN hollowgate_vtt.campaign_documents d
  ON d.campaign_id=l.campaign_id AND d.document_key=l.document_key
  WHERE l.campaign_id=p_campaign AND l.image_id=b.id AND(
   (hollowgate_vtt.campaign_document_owner_authorized(p_actor,p_campaign)
    AND b.id IN(SELECT hollowgate_vtt.map_note_image_ids(d.payload,p_campaign))) OR
   (d.document_key='active-scene' AND b.id IN(
    SELECT hollowgate_vtt.map_note_image_ids(jsonb_build_object('mapDrawings',d.payload->'mapDrawings'),p_campaign,true)))))
$$;
CREATE FUNCTION hollowgate_vtt.map_note_images_delete_cleanup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF OLD.document_key IN('session-map-drawings','active-scene') THEN
  PERFORM hollowgate_vtt.collect_note_images(OLD.campaign_id);
 END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER map_note_images_delete_cleanup AFTER DELETE ON hollowgate_vtt.campaign_documents
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.map_note_images_delete_cleanup();
REVOKE ALL ON FUNCTION hollowgate_vtt.map_note_image_ids(jsonb,uuid,boolean),
 hollowgate_vtt.sync_map_note_images(uuid,uuid,text,jsonb),hollowgate_vtt.map_note_images_delete_cleanup(),
 hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb),
 hollowgate_vtt.read_member_map_note_image(uuid,uuid,uuid) FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb),
 hollowgate_vtt.read_member_map_note_image(uuid,uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
