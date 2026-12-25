-- Chapter map upload stages private bytes without persisting the Chapter draft.
-- The Chapter document is updated only when the GM presses Save and the
-- chapter PUT runs save_owned_chapter_document with the chosen mapUrl.
BEGIN;
CREATE OR REPLACE FUNCTION hollowgate_vtt.save_owned_chapter_map(
 p_actor uuid,p_campaign uuid,p_chapter uuid,p_name text,
 p_width integer,p_height integer,p_bytes bytea,p_digest bytea)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_doc jsonb; v_url text; v_used bigint;
BEGIN
 IF NOT hollowgate_vtt.chapter_owner_authorized(p_actor,p_campaign)
 OR p_name IS NULL OR length(p_name)>160 OR length(p_name)<1
 OR p_name ~ '[[:cntrl:]]' OR p_width NOT BETWEEN 1 AND 4096
 OR p_height NOT BETWEEN 1 AND 4096 OR octet_length(p_bytes) NOT BETWEEN 12 AND 4194304
 OR octet_length(p_digest)<>32
 THEN RETURN NULL; END IF;
 -- Serialize all map writes in this campaign before evaluating its quota.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_campaign::text,0));
 SELECT payload INTO v_doc FROM hollowgate_vtt.chapter_documents
 WHERE id=p_chapter AND campaign_id=p_campaign FOR UPDATE;
 IF v_doc IS NULL THEN RETURN NULL; END IF;
 SELECT COALESCE(sum(octet_length(bytes)),0) INTO v_used
 FROM hollowgate_vtt.chapter_map_images
 WHERE campaign_id=p_campaign AND chapter_id<>p_chapter;
 IF v_used+octet_length(p_bytes)>52428800 THEN
  RAISE EXCEPTION 'Chapter map quota reached' USING ERRCODE='P0001';
 END IF;
 v_url='/vtt/campaigns/'||p_campaign||'/chapter-maps/'||p_chapter||'/content';
 INSERT INTO hollowgate_vtt.chapter_map_images(chapter_id,campaign_id,mime_type,width,height,bytes,digest)
 VALUES(p_chapter,p_campaign,'image/webp',p_width,p_height,p_bytes,p_digest)
 ON CONFLICT(chapter_id,campaign_id) DO UPDATE SET
 width=excluded.width,height=excluded.height,bytes=excluded.bytes,digest=excluded.digest;
 v_doc=jsonb_set(v_doc,'{mapUrl}',to_jsonb(v_url),true);
 v_doc=jsonb_set(v_doc,'{mapMetadata}',
  COALESCE(v_doc->'mapMetadata','{}'::jsonb)||
  jsonb_build_object('imageUrl',v_url,'displayUrl',v_url,'previewUrl',v_url,'source','upload','fileName',p_name),true);
 -- Deliberately do not UPDATE chapter_documents here: upload fills the draft;
 -- the Chapter is persisted only by the explicit Save action.
 RETURN v_doc;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea) TO hollowgate_api_runtime;
COMMIT;
