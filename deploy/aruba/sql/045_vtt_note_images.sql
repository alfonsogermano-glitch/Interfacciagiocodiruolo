-- Native optimized Note images. No original files, thumbnails or map assets.
-- Install only after full backup/restore-clone rehearsal. No existing rows rewritten.
BEGIN;
CREATE TABLE hollowgate_vtt.note_image_blobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 mime_type text NOT NULL CHECK(mime_type IN('image/webp','image/jpeg','image/png')),
 width integer NOT NULL CHECK(width BETWEEN 1 AND 1600),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 1600),
 bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 12 AND 524288),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(campaign_id,digest),UNIQUE(campaign_id,id)
);
CREATE TABLE hollowgate_vtt.note_image_links(
 note_id uuid NOT NULL REFERENCES hollowgate_vtt.campaign_notes(id) ON DELETE CASCADE,
 campaign_id uuid NOT NULL,
 image_id uuid NOT NULL,
 uploader_id uuid NOT NULL REFERENCES hollowgate_auth.users(id),
 -- NULL = referenced document; expiry = pending upload / undo grace.
 expires_at timestamptz DEFAULT(now()+interval '24 hours'),
 undo_until timestamptz,
 PRIMARY KEY(note_id,image_id),
 FOREIGN KEY(campaign_id,image_id) REFERENCES hollowgate_vtt.note_image_blobs(campaign_id,id) ON DELETE CASCADE
);
CREATE INDEX note_image_links_image ON hollowgate_vtt.note_image_links(image_id);
CREATE TABLE hollowgate_vtt.note_image_leases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 note_id uuid NOT NULL,image_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES hollowgate_auth.users(id),
 expires_at timestamptz NOT NULL DEFAULT(now()+interval '24 hours'),
 FOREIGN KEY(note_id,image_id) REFERENCES hollowgate_vtt.note_image_links(note_id,image_id) ON DELETE CASCADE
);
CREATE INDEX note_image_leases_link ON hollowgate_vtt.note_image_leases(note_id,image_id);
CREATE INDEX note_image_leases_expiry ON hollowgate_vtt.note_image_leases(expires_at);
REVOKE ALL ON hollowgate_vtt.note_image_blobs,hollowgate_vtt.note_image_links,hollowgate_vtt.note_image_leases FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.note_image_ids(p_doc jsonb,p_campaign uuid)
RETURNS SETOF uuid LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT DISTINCT ((regexp_match(lower(value#>>'{}'),
  '^(https://[^/]+)?/vtt/campaigns/'||p_campaign::text||'/note-images/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/content$'))[2])::uuid
 FROM jsonb_path_query(coalesce(p_doc,'{}'::jsonb),'lax $.** ? (@.type == "image").attrs.src') value
 WHERE jsonb_typeof(value)='string'
 AND lower(value#>>'{}') ~ ('^(https://[^/]+)?/vtt/campaigns/'||p_campaign::text||'/note-images/[0-9a-f-]{36}/content$')
$$;
CREATE FUNCTION hollowgate_vtt.can_read_note_image_note(p_actor uuid,p_campaign uuid,p_note uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_notes n
  LEFT JOIN hollowgate_vtt.campaign_notes p ON p.id=n.parent_note_id AND p.campaign_id=n.campaign_id
  CROSS JOIN LATERAL(SELECT hollowgate_vtt.campaign_member_role(p_actor,p_campaign) AS role) a
  WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.status='active' AND a.role IS NOT NULL
  AND(n.scope='shared' OR a.role='gm')
  AND(
   (n.parent_note_id IS NULL AND(n.visibility='all' OR n.creator_id=p_actor OR a.role='gm')) OR
   (n.parent_note_id IS NOT NULL AND p.status='active' AND p.parent_note_id IS NULL AND p.scope=n.scope
    AND(p.scope='shared' OR a.role='gm')
    AND(p.visibility='all' OR p.creator_id=p_actor OR a.role='gm')
    AND(n.visibility='all' OR p.creator_id=p_actor OR a.role='gm'))
  ))
$$;
CREATE FUNCTION hollowgate_vtt.can_edit_note_image_note(p_actor uuid,p_campaign uuid,p_note uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_notes n
  LEFT JOIN hollowgate_vtt.campaign_notes p ON p.id=n.parent_note_id AND p.campaign_id=n.campaign_id
  CROSS JOIN LATERAL(SELECT hollowgate_vtt.campaign_member_role(p_actor,p_campaign) AS role) a
  WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.status='active' AND a.role IS NOT NULL
  AND(n.scope='shared' OR a.role='gm')
  AND(n.parent_note_id IS NULL OR(p.status='active' AND p.parent_note_id IS NULL AND p.scope=n.scope))
  AND(a.role='gm' OR(n.scope='shared' AND coalesce(p.creator_id,n.creator_id)=p_actor)))
$$;
CREATE FUNCTION hollowgate_vtt.collect_note_images(p_campaign uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 -- A single global storage lock serializes byte quotas, GC and references.
 PERFORM pg_advisory_xact_lock(702511270045::bigint);
 DELETE FROM hollowgate_vtt.note_image_leases u USING hollowgate_vtt.note_image_links l
 WHERE u.note_id=l.note_id AND u.image_id=l.image_id AND l.campaign_id=p_campaign AND u.expires_at<=now();
 UPDATE hollowgate_vtt.note_image_links l SET expires_at=NULL
 WHERE l.campaign_id=p_campaign AND l.expires_at<=now() AND EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=l.note_id
  AND l.image_id IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign)));
 DELETE FROM hollowgate_vtt.note_image_links l
 WHERE l.campaign_id=p_campaign AND l.expires_at<=now()
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_leases u WHERE u.note_id=l.note_id AND u.image_id=l.image_id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n
  WHERE n.id=l.note_id AND l.image_id IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign)));
 -- Archived notes still have links and remain fully recoverable.
 DELETE FROM hollowgate_vtt.note_image_blobs b WHERE b.campaign_id=p_campaign
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links l WHERE l.image_id=b.id);
END $$;
CREATE FUNCTION hollowgate_vtt.collect_expired_note_images()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_campaign uuid;v_count integer:=0;
BEGIN
 -- Bounded maintenance, not an HTTP endpoint or an arbitrary delete API.
 FOR v_campaign IN SELECT campaign_id FROM(
  SELECT campaign_id FROM hollowgate_vtt.note_image_links WHERE expires_at<=now()
  UNION SELECT l.campaign_id FROM hollowgate_vtt.note_image_leases u
   JOIN hollowgate_vtt.note_image_links l ON l.note_id=u.note_id AND l.image_id=u.image_id WHERE u.expires_at<=now()
 ) candidates ORDER BY campaign_id LIMIT 10 LOOP
  PERFORM hollowgate_vtt.collect_note_images(v_campaign);v_count:=v_count+1;
 END LOOP;
 RETURN v_count;
END $$;
CREATE INDEX note_image_links_expiry ON hollowgate_vtt.note_image_links(expires_at) WHERE expires_at IS NOT NULL;
CREATE FUNCTION hollowgate_vtt.note_image_storage_used(p_campaign uuid)
RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT
  (SELECT coalesce(sum(greatest(octet_length(bytes),4096)+1024+octet_length(bytes)/64),0)
   FROM hollowgate_vtt.note_image_blobs WHERE p_campaign IS NULL OR campaign_id=p_campaign)
  +(SELECT count(*)*512 FROM hollowgate_vtt.note_image_links WHERE p_campaign IS NULL OR campaign_id=p_campaign)
  +(SELECT count(*)*512 FROM hollowgate_vtt.note_image_leases u JOIN hollowgate_vtt.note_image_links l
   ON l.note_id=u.note_id AND l.image_id=u.image_id WHERE p_campaign IS NULL OR l.campaign_id=p_campaign)
$$;
CREATE FUNCTION hollowgate_vtt.reserve_note_image_link(
 p_actor uuid,p_campaign uuid,p_note uuid,p_image uuid,p_expiry timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links WHERE note_id=p_note AND image_id=p_image) THEN RETURN;END IF;
 IF(SELECT count(*) FROM hollowgate_vtt.note_image_links WHERE note_id=p_note)>=100
  OR hollowgate_vtt.note_image_storage_used(p_campaign)+512>20971520
  OR hollowgate_vtt.note_image_storage_used(NULL)+512>268435456
 THEN RAISE EXCEPTION 'Note image storage quota reached' USING ERRCODE='P0001';END IF;
 INSERT INTO hollowgate_vtt.note_image_links(note_id,campaign_id,image_id,uploader_id,expires_at)
  VALUES(p_note,p_campaign,p_image,p_actor,p_expiry);
END $$;
CREATE FUNCTION hollowgate_vtt.sync_note_images(p_actor uuid,p_campaign uuid,p_note uuid,p_doc jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;v_ids uuid[];
BEGIN
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO v_ids FROM hollowgate_vtt.note_image_ids(p_doc,p_campaign) id;
 IF cardinality(v_ids)=0 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links WHERE note_id=p_note)
 THEN RETURN;END IF;
 PERFORM pg_advisory_xact_lock(702511270045::bigint);
 IF cardinality(v_ids)>100 THEN RAISE EXCEPTION 'Note image storage quota reached' USING ERRCODE='P0001';END IF;
 PERFORM hollowgate_vtt.collect_note_images(p_campaign);
 FOREACH v_id IN ARRAY v_ids LOOP
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_blobs b WHERE b.id=v_id AND b.campaign_id=p_campaign)
  OR NOT(
   EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links l WHERE l.note_id=p_note AND l.image_id=v_id) OR
   EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_links l JOIN hollowgate_vtt.campaign_notes n ON n.id=l.note_id
    WHERE l.image_id=v_id AND l.campaign_id=p_campaign
    AND v_id IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign))
    AND hollowgate_vtt.can_read_note_image_note(p_actor,p_campaign,n.id)))
  THEN RAISE EXCEPTION 'Note image not authorized' USING ERRCODE='42501';END IF;
  PERFORM hollowgate_vtt.reserve_note_image_link(p_actor,p_campaign,p_note,v_id,NULL);
  UPDATE hollowgate_vtt.note_image_links SET expires_at=NULL,undo_until=NULL WHERE note_id=p_note AND image_id=v_id;
  DELETE FROM hollowgate_vtt.note_image_leases WHERE note_id=p_note AND image_id=v_id;
 END LOOP;
 UPDATE hollowgate_vtt.note_image_links SET
  undo_until=CASE WHEN expires_at IS NULL THEN now()+interval '24 hours' ELSE undo_until END,
  expires_at=coalesce(expires_at,now()+interval '24 hours')
 WHERE note_id=p_note AND NOT(image_id=ANY(v_ids));
END $$;

-- Keep the reviewed 043 author/privacy routine intact and private. The
-- wrapper makes content save + reference authorization ONE transaction.
ALTER FUNCTION hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)
 RENAME TO save_member_campaign_note_before_images_045;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_member_campaign_note_before_images_045(uuid,uuid,uuid,text,jsonb,integer,text)
 FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.save_member_campaign_note(
 p_actor uuid,p_campaign uuid,p_note uuid,p_title text,p_rich jsonb,p_position integer,p_visibility text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;
BEGIN
 -- note-images-045; privacy-author-only-043 enforced by private baseline.
 v_id:=hollowgate_vtt.save_member_campaign_note_before_images_045(p_actor,p_campaign,p_note,p_title,p_rich,p_position,p_visibility);
 IF v_id IS NOT NULL THEN PERFORM hollowgate_vtt.sync_note_images(p_actor,p_campaign,p_note,p_rich);END IF;
 RETURN v_id;
END $$;

CREATE FUNCTION hollowgate_vtt.upload_member_note_image(
 p_actor uuid,p_campaign uuid,p_note uuid,p_mime text,p_width integer,p_height integer,p_bytes bytea)
RETURNS TABLE(image_id uuid,lease_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_image uuid;v_lease uuid;v_hash bytea;v_used bigint;v_global bigint;
BEGIN
 PERFORM 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=p_note AND n.campaign_id=p_campaign FOR UPDATE;
 IF NOT hollowgate_vtt.can_edit_note_image_note(p_actor,p_campaign,p_note) THEN RETURN;END IF;
 IF p_mime IS NULL OR p_mime NOT IN('image/webp','image/jpeg','image/png')
  OR p_width IS NULL OR p_width NOT BETWEEN 1 AND 1600 OR p_height IS NULL OR p_height NOT BETWEEN 1 AND 1600
  OR p_bytes IS NULL OR octet_length(p_bytes) NOT BETWEEN 12 AND 524288
 THEN RAISE EXCEPTION 'Invalid optimized Note image' USING ERRCODE='22023';END IF;
 PERFORM hollowgate_vtt.collect_note_images(p_campaign);
 v_hash:=sha256(p_bytes);
 SELECT id INTO v_image FROM hollowgate_vtt.note_image_blobs WHERE campaign_id=p_campaign AND digest=v_hash;
 IF v_image IS NULL THEN
  v_used:=hollowgate_vtt.note_image_storage_used(p_campaign);
  v_global:=hollowgate_vtt.note_image_storage_used(NULL);
  IF v_used+greatest(octet_length(p_bytes),4096)+1024+octet_length(p_bytes)/64>20971520
   OR v_global+greatest(octet_length(p_bytes),4096)+1024+octet_length(p_bytes)/64>268435456
  THEN RAISE EXCEPTION 'Note image storage quota reached' USING ERRCODE='P0001';END IF;
  INSERT INTO hollowgate_vtt.note_image_blobs(campaign_id,digest,mime_type,width,height,bytes)
   VALUES(p_campaign,v_hash,p_mime,p_width,p_height,p_bytes) RETURNING id INTO v_image;
 END IF;
 PERFORM hollowgate_vtt.reserve_note_image_link(p_actor,p_campaign,p_note,v_image,now()+interval '24 hours');
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=p_note
  AND v_image IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign))) THEN
  IF(SELECT count(*) FROM hollowgate_vtt.note_image_leases WHERE note_id=p_note)>=100
   OR hollowgate_vtt.note_image_storage_used(p_campaign)+512>20971520
   OR hollowgate_vtt.note_image_storage_used(NULL)+512>268435456
  THEN RAISE EXCEPTION 'Note image storage quota reached' USING ERRCODE='P0001';END IF;
  INSERT INTO hollowgate_vtt.note_image_leases(note_id,image_id,actor_id)
   VALUES(p_note,v_image,p_actor) RETURNING id INTO v_lease;
  UPDATE hollowgate_vtt.note_image_links SET expires_at=greatest(expires_at,now()+interval '24 hours')
   WHERE note_id=p_note AND note_image_links.image_id=v_image;
 END IF;
 RETURN QUERY SELECT v_image,v_lease;
END $$;
CREATE FUNCTION hollowgate_vtt.read_member_note_image(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS TABLE(mime_type text,bytes bytea,digest bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT b.mime_type,b.bytes,b.digest FROM hollowgate_vtt.note_image_blobs b
 WHERE b.id=p_image AND b.campaign_id=p_campaign AND EXISTS(
  SELECT 1 FROM hollowgate_vtt.note_image_links l JOIN hollowgate_vtt.campaign_notes n ON n.id=l.note_id
  WHERE l.image_id=b.id AND l.campaign_id=p_campaign
   AND hollowgate_vtt.can_read_note_image_note(p_actor,p_campaign,n.id)
   AND(
    b.id IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign))
    OR(l.expires_at>now()
      AND hollowgate_vtt.can_edit_note_image_note(p_actor,p_campaign,n.id))
   ))
$$;
CREATE FUNCTION hollowgate_vtt.cancel_member_note_image(p_actor uuid,p_campaign uuid,p_note uuid,p_image uuid,p_lease uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_removed boolean;
BEGIN
 PERFORM 1 FROM hollowgate_vtt.campaign_notes WHERE id=p_note AND campaign_id=p_campaign FOR UPDATE;
 IF NOT hollowgate_vtt.can_edit_note_image_note(p_actor,p_campaign,p_note) THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(702511270045::bigint);
 DELETE FROM hollowgate_vtt.note_image_leases WHERE id=p_lease AND actor_id=p_actor AND note_id=p_note AND image_id=p_image;
 v_removed:=FOUND;
 DELETE FROM hollowgate_vtt.note_image_links l WHERE v_removed AND l.note_id=p_note AND l.image_id=p_image
 AND l.expires_at IS NOT NULL
 AND(l.undo_until IS NULL OR l.undo_until<=now())
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_image_leases u WHERE u.note_id=p_note AND u.image_id=p_image)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=p_note
  AND p_image IN(SELECT hollowgate_vtt.note_image_ids(n.content_rich,p_campaign)));
 PERFORM hollowgate_vtt.collect_note_images(p_campaign);
 RETURN true;
END $$;
CREATE FUNCTION hollowgate_vtt.note_images_delete_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(702511270045::bigint);RETURN OLD;
END $$;
CREATE FUNCTION hollowgate_vtt.note_images_delete_cleanup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM hollowgate_vtt.collect_note_images(OLD.campaign_id);RETURN OLD;
END $$;
CREATE TRIGGER note_images_delete_guard BEFORE DELETE ON hollowgate_vtt.campaign_notes
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.note_images_delete_guard();
CREATE TRIGGER note_images_delete_cleanup AFTER DELETE ON hollowgate_vtt.campaign_notes
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.note_images_delete_cleanup();
REVOKE ALL ON FUNCTION hollowgate_vtt.note_image_ids(jsonb,uuid),
 hollowgate_vtt.can_read_note_image_note(uuid,uuid,uuid),hollowgate_vtt.can_edit_note_image_note(uuid,uuid,uuid),
 hollowgate_vtt.collect_note_images(uuid),hollowgate_vtt.sync_note_images(uuid,uuid,uuid,jsonb),
 hollowgate_vtt.collect_expired_note_images(),
 hollowgate_vtt.note_image_storage_used(uuid),hollowgate_vtt.reserve_note_image_link(uuid,uuid,uuid,uuid,timestamptz),
 hollowgate_vtt.note_images_delete_guard(),hollowgate_vtt.note_images_delete_cleanup(),
 hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text),
 hollowgate_vtt.upload_member_note_image(uuid,uuid,uuid,text,integer,integer,bytea),
 hollowgate_vtt.read_member_note_image(uuid,uuid,uuid),
 hollowgate_vtt.cancel_member_note_image(uuid,uuid,uuid,uuid,uuid) FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text),
 hollowgate_vtt.upload_member_note_image(uuid,uuid,uuid,text,integer,integer,bytea),
 hollowgate_vtt.read_member_note_image(uuid,uuid,uuid),
 hollowgate_vtt.cancel_member_note_image(uuid,uuid,uuid,uuid,uuid) TO hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.collect_expired_note_images() TO hollowgate_api_runtime;
COMMIT;
