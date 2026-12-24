-- DRAFT PRIVATE STORAGE ONLY. Do not enable image UI/HTTP yet: snapshot
-- publication/retention (chat/Notes/history) must be installed and rehearsed too.
-- Requires dice 002/003; it does not touch Note-image or visual-assets storage.
BEGIN;
ALTER TABLE hollowgate_vtt.custom_dice ADD CONSTRAINT custom_dice_private_scope UNIQUE(id,campaign_id,owner_id);
CREATE TABLE hollowgate_vtt.dice_face_blobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 mime_type text NOT NULL CHECK(mime_type IN('image/png','image/webp','image/jpeg')),
 width integer NOT NULL CHECK(width BETWEEN 1 AND 512),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 512),
 bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 12 AND 131072),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(campaign_id,digest),UNIQUE(campaign_id,id)
);
CREATE TABLE hollowgate_vtt.dice_face_links(
 campaign_id uuid NOT NULL,
 owner_id uuid NOT NULL,
 die_id uuid NOT NULL,
 image_id uuid NOT NULL,
 expires_at timestamptz,
 PRIMARY KEY(die_id,image_id),
 FOREIGN KEY(die_id,campaign_id,owner_id) REFERENCES hollowgate_vtt.custom_dice(id,campaign_id,owner_id) ON DELETE CASCADE,
 FOREIGN KEY(campaign_id,image_id) REFERENCES hollowgate_vtt.dice_face_blobs(campaign_id,id) ON DELETE RESTRICT
);
CREATE INDEX dice_face_links_image ON hollowgate_vtt.dice_face_links(campaign_id,image_id,owner_id);
CREATE INDEX dice_face_links_expiry ON hollowgate_vtt.dice_face_links(expires_at) WHERE expires_at IS NOT NULL;
CREATE TABLE hollowgate_vtt.dice_face_leases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 die_id uuid NOT NULL, -- draft IDs are valid before the die is committed
 image_id uuid NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 FOREIGN KEY(campaign_id,image_id) REFERENCES hollowgate_vtt.dice_face_blobs(campaign_id,id) ON DELETE RESTRICT
);
CREATE INDEX dice_face_leases_scope ON hollowgate_vtt.dice_face_leases(campaign_id,owner_id,die_id,image_id);
CREATE INDEX dice_face_leases_expiry ON hollowgate_vtt.dice_face_leases(expires_at);
REVOKE ALL ON hollowgate_vtt.dice_face_blobs,hollowgate_vtt.dice_face_links,hollowgate_vtt.dice_face_leases
 FROM PUBLIC,hollowgate_api_runtime;

CREATE OR REPLACE FUNCTION hollowgate_vtt.valid_custom_die_core(p jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE f jsonb;v jsonb;replacement jsonb:='[]';parts text[];
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' OR jsonb_typeof(p->'faces')<>'array'
  OR octet_length(p::text)>65536 THEN RETURN false;END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(p->'faces') LOOP
  v:=f->'visual';
  IF v->>'kind'='image' THEN
   IF jsonb_typeof(v)<>'object' OR
    (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(v) key) IS DISTINCT FROM ARRAY['assetPath','kind','publicUrl']
    OR jsonb_typeof(v->'assetPath')<>'string' OR jsonb_typeof(v->'publicUrl')<>'string' THEN RETURN false;END IF;
   parts:=regexp_match(v->>'publicUrl',
    '^/vtt/campaigns/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/dice-face-images/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/content$');
   IF parts IS NULL OR parts[2]<>v->>'assetPath' THEN RETURN false;END IF;
   f:=jsonb_set(f,'{visual}','{"kind":"icon","iconName":"Star"}');
  END IF;
  replacement:=replacement||jsonb_build_array(f);
 END LOOP;
 RETURN hollowgate_vtt.valid_custom_die_without_images(jsonb_set(p,'{faces}',replacement));
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;
CREATE FUNCTION hollowgate_vtt.dice_face_ids(p_definition jsonb,p_campaign uuid)
RETURNS SETOF uuid LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT DISTINCT((regexp_match(f->'visual'->>'publicUrl',
  '^/vtt/campaigns/'||p_campaign::text||'/dice-face-images/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/content$'))[1])::uuid
 FROM jsonb_array_elements(p_definition->'faces') f WHERE f->'visual'->>'kind'='image'
$$;
CREATE FUNCTION hollowgate_vtt.can_read_private_dice_face(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL AND(
  EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases WHERE campaign_id=p_campaign AND owner_id=p_actor
   AND image_id=p_image AND expires_at>now()) OR
  EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links WHERE campaign_id=p_campaign AND owner_id=p_actor
   AND image_id=p_image AND(expires_at IS NULL OR expires_at>now())))
$$;
CREATE FUNCTION hollowgate_vtt.dice_face_storage_used(p_campaign uuid,p_actor uuid DEFAULT NULL)
RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT
  (SELECT coalesce(sum(greatest(octet_length(b.bytes),4096)+1024+octet_length(b.bytes)/64),0)
   FROM hollowgate_vtt.dice_face_blobs b WHERE(p_campaign IS NULL OR b.campaign_id=p_campaign) AND(p_actor IS NULL OR
    EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.campaign_id=b.campaign_id AND l.owner_id=p_actor AND l.image_id=b.id) OR
    EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.campaign_id=b.campaign_id AND u.owner_id=p_actor AND u.image_id=b.id)))
  +(SELECT count(*)*512 FROM hollowgate_vtt.dice_face_links WHERE(p_campaign IS NULL OR campaign_id=p_campaign) AND(p_actor IS NULL OR owner_id=p_actor))
  +(SELECT count(*)*512 FROM hollowgate_vtt.dice_face_leases WHERE(p_campaign IS NULL OR campaign_id=p_campaign) AND(p_actor IS NULL OR owner_id=p_actor))
$$;
CREATE FUNCTION hollowgate_vtt.assert_dice_face_quota(p_actor uuid,p_campaign uuid)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF hollowgate_vtt.dice_face_storage_used(p_campaign,p_actor)>8388608
  OR hollowgate_vtt.dice_face_storage_used(p_campaign)>33554432
  OR hollowgate_vtt.dice_face_storage_used(NULL)>268435456 THEN
  RAISE EXCEPTION 'Custom dice face storage quota reached' USING ERRCODE='P0001';END IF;
END $$;
CREATE FUNCTION hollowgate_vtt.collect_dice_faces(p_campaign uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 DELETE FROM hollowgate_vtt.dice_face_leases WHERE campaign_id=p_campaign AND expires_at<=now();
 UPDATE hollowgate_vtt.dice_face_links l SET expires_at=NULL
 WHERE l.campaign_id=p_campaign AND l.expires_at<=now() AND EXISTS(
  SELECT 1 FROM hollowgate_vtt.custom_dice d WHERE d.id=l.die_id
   AND l.image_id IN(SELECT hollowgate_vtt.dice_face_ids(d.definition,p_campaign)));
 DELETE FROM hollowgate_vtt.dice_face_links l WHERE l.campaign_id=p_campaign AND l.expires_at<=now()
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.custom_dice d WHERE d.id=l.die_id
   AND l.image_id IN(SELECT hollowgate_vtt.dice_face_ids(d.definition,p_campaign)));
 DELETE FROM hollowgate_vtt.dice_face_blobs b WHERE b.campaign_id=p_campaign
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.image_id=b.id)
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id);
END $$;
CREATE FUNCTION hollowgate_vtt.upload_member_dice_face(p_actor uuid,p_campaign uuid,p_die uuid,p_mime text,p_width integer,p_height integer,p_bytes bytea)
RETURNS TABLE(image_id uuid,lease_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE image uuid;lease uuid;hash bytea;lease_count integer;image_count integer;
BEGIN
 IF p_die IS NULL OR hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN;END IF;
 IF p_mime IS NULL OR p_mime NOT IN('image/png','image/webp','image/jpeg')
  OR p_width IS NULL OR p_height IS NULL OR p_width NOT BETWEEN 1 AND 512 OR p_height NOT BETWEEN 1 AND 512
  OR p_bytes IS NULL OR octet_length(p_bytes) NOT BETWEEN 12 AND 131072 THEN
  RAISE EXCEPTION 'Invalid Custom die image' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.custom_dice WHERE id=p_die AND(campaign_id<>p_campaign OR owner_id<>p_actor))
  THEN RETURN;END IF;
 PERFORM hollowgate_vtt.collect_dice_faces(p_campaign);
 SELECT count(*) INTO lease_count FROM hollowgate_vtt.dice_face_leases WHERE owner_id=p_actor AND campaign_id=p_campaign;
 IF lease_count>=200 THEN RAISE EXCEPTION 'Custom dice face storage quota reached' USING ERRCODE='P0001';END IF;
 hash:=sha256(p_bytes);
 INSERT INTO hollowgate_vtt.dice_face_blobs(campaign_id,digest,mime_type,width,height,bytes)
 VALUES(p_campaign,hash,p_mime,p_width,p_height,p_bytes) ON CONFLICT(campaign_id,digest) DO NOTHING;
 SELECT id INTO image FROM hollowgate_vtt.dice_face_blobs WHERE campaign_id=p_campaign AND digest=hash
  AND mime_type=p_mime AND width=p_width AND height=p_height AND bytes=p_bytes;
 IF image IS NULL THEN RAISE EXCEPTION 'Invalid Custom die image' USING ERRCODE='22023';END IF;
 SELECT count(DISTINCT u.image_id) INTO image_count FROM hollowgate_vtt.dice_face_leases u
 WHERE u.owner_id=p_actor AND u.campaign_id=p_campaign AND u.die_id=p_die;
 IF image_count>=20 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u
  WHERE u.owner_id=p_actor AND u.campaign_id=p_campaign AND u.die_id=p_die AND u.image_id=image)
 THEN RAISE EXCEPTION 'Custom dice face storage quota reached' USING ERRCODE='P0001';END IF;
 INSERT INTO hollowgate_vtt.dice_face_leases(campaign_id,owner_id,die_id,image_id)
 VALUES(p_campaign,p_actor,p_die,image) RETURNING id INTO lease;
 PERFORM hollowgate_vtt.assert_dice_face_quota(p_actor,p_campaign);
 RETURN QUERY SELECT image,lease;
END $$;
CREATE FUNCTION hollowgate_vtt.cancel_member_dice_face(p_actor uuid,p_campaign uuid,p_die uuid,p_image uuid,p_lease uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 DELETE FROM hollowgate_vtt.dice_face_leases WHERE id=p_lease AND owner_id=p_actor
  AND campaign_id=p_campaign AND die_id=p_die AND image_id=p_image;
 PERFORM hollowgate_vtt.collect_dice_faces(p_campaign);
 RETURN true;
END $$;
CREATE FUNCTION hollowgate_vtt.read_member_dice_face(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS TABLE(mime_type text,bytes bytea,digest bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT mime_type,bytes,digest FROM hollowgate_vtt.dice_face_blobs
 WHERE id=p_image AND campaign_id=p_campaign AND hollowgate_vtt.can_read_private_dice_face(p_actor,p_campaign,p_image)
$$;
CREATE FUNCTION hollowgate_vtt.sync_private_dice_faces(p_actor uuid,p_campaign uuid,p_die uuid,p_definition jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE images uuid[];image uuid;f jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 FOR f IN SELECT value FROM jsonb_array_elements(p_definition->'faces') WHERE value->'visual'->>'kind'='image' LOOP
  IF f->'visual'->>'publicUrl'<>('/vtt/campaigns/'||p_campaign::text||'/dice-face-images/'|| (f->'visual'->>'assetPath')||'/content')
   THEN RAISE EXCEPTION 'Custom die face not authorized' USING ERRCODE='42501';END IF;
 END LOOP;
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO images FROM hollowgate_vtt.dice_face_ids(p_definition,p_campaign) id;
 FOREACH image IN ARRAY images LOOP
  IF NOT hollowgate_vtt.can_read_private_dice_face(p_actor,p_campaign,image) THEN
   RAISE EXCEPTION 'Custom die face not authorized' USING ERRCODE='42501';END IF;
 END LOOP;
 -- Check ALL references before inserting any: no self-authorizing image links.
 FOREACH image IN ARRAY images LOOP
  INSERT INTO hollowgate_vtt.dice_face_links(campaign_id,owner_id,die_id,image_id)
  VALUES(p_campaign,p_actor,p_die,image) ON CONFLICT(die_id,image_id) DO UPDATE SET expires_at=NULL;
 END LOOP;
 UPDATE hollowgate_vtt.dice_face_links SET expires_at=coalesce(expires_at,now()+interval '24 hours')
 WHERE die_id=p_die AND campaign_id=p_campaign AND owner_id=p_actor AND NOT(image_id=ANY(images));
 DELETE FROM hollowgate_vtt.dice_face_leases WHERE owner_id=p_actor AND campaign_id=p_campaign AND die_id=p_die AND image_id=ANY(images);
 PERFORM hollowgate_vtt.assert_dice_face_quota(p_actor,p_campaign);
 PERFORM hollowgate_vtt.collect_dice_faces(p_campaign);
END $$;
-- Keep existing signatures and folder behavior. Add reference validation to
-- the lowest save routine so every direct/parent wrapper path is protected.
ALTER FUNCTION hollowgate_vtt.save_member_custom_die_core(uuid,uuid,uuid,jsonb,boolean)
 RENAME TO save_member_custom_die_core_before_faces;
CREATE FUNCTION hollowgate_vtt.save_member_custom_die_core(p_actor uuid,p_campaign uuid,p_id uuid,p_data jsonb,p_create boolean)
RETURNS SETOF hollowgate_vtt.custom_dice LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE saved hollowgate_vtt.custom_dice;
BEGIN
 SELECT * INTO saved FROM hollowgate_vtt.save_member_custom_die_core_before_faces(p_actor,p_campaign,p_id,p_data,p_create);
 IF NOT FOUND THEN RETURN;END IF;
 PERFORM hollowgate_vtt.sync_private_dice_faces(p_actor,p_campaign,p_id,saved.definition);
 RETURN QUERY SELECT * FROM hollowgate_vtt.custom_dice WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
END $$;
CREATE FUNCTION hollowgate_vtt.collect_expired_dice_faces()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE campaign uuid;total integer:=0;
BEGIN
 FOR campaign IN SELECT campaign_id FROM(
  SELECT campaign_id FROM hollowgate_vtt.dice_face_leases WHERE expires_at<=now()
  UNION SELECT campaign_id FROM hollowgate_vtt.dice_face_links WHERE expires_at<=now()
  UNION SELECT b.campaign_id FROM hollowgate_vtt.dice_face_blobs b
   WHERE NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.image_id=b.id)
   AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id)
 ) candidates ORDER BY campaign_id LIMIT 10 LOOP
  PERFORM hollowgate_vtt.collect_dice_faces(campaign);total:=total+1;
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.valid_custom_die_core(jsonb),
 hollowgate_vtt.dice_face_ids(jsonb,uuid),hollowgate_vtt.can_read_private_dice_face(uuid,uuid,uuid),
 hollowgate_vtt.dice_face_storage_used(uuid,uuid),hollowgate_vtt.assert_dice_face_quota(uuid,uuid),
 hollowgate_vtt.collect_dice_faces(uuid),hollowgate_vtt.sync_private_dice_faces(uuid,uuid,uuid,jsonb),
 hollowgate_vtt.save_member_custom_die_core_before_faces(uuid,uuid,uuid,jsonb,boolean),
 hollowgate_vtt.save_member_custom_die_core(uuid,uuid,uuid,jsonb,boolean),
 hollowgate_vtt.upload_member_dice_face(uuid,uuid,uuid,text,integer,integer,bytea),
 hollowgate_vtt.cancel_member_dice_face(uuid,uuid,uuid,uuid,uuid),
 hollowgate_vtt.read_member_dice_face(uuid,uuid,uuid),
 hollowgate_vtt.collect_expired_dice_faces() FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.upload_member_dice_face(uuid,uuid,uuid,text,integer,integer,bytea),
 hollowgate_vtt.cancel_member_dice_face(uuid,uuid,uuid,uuid,uuid),
 hollowgate_vtt.read_member_dice_face(uuid,uuid,uuid),
 hollowgate_vtt.collect_expired_dice_faces() TO hollowgate_api_runtime;
COMMIT;
