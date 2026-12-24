-- DRAFT. Keep face images disabled until this migration is applied and tested.
-- Published roll snapshots retain their canonical face bytes independently of
-- later die edits/deletes, while remaining readable only inside the campaign.
BEGIN;
ALTER TABLE hollowgate_vtt.campaign_chat_messages ADD CONSTRAINT campaign_chat_campaign_id_unique UNIQUE(campaign_id,id);
CREATE TABLE hollowgate_vtt.dice_face_publications(
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 context text NOT NULL CHECK(context='chat-roll'),
 ref_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 image_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(context,ref_id,image_id),
 FOREIGN KEY(campaign_id,image_id) REFERENCES hollowgate_vtt.dice_face_blobs(campaign_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(campaign_id,ref_id) REFERENCES hollowgate_vtt.campaign_chat_messages(campaign_id,id) ON DELETE CASCADE
);
CREATE INDEX dice_face_publications_image ON hollowgate_vtt.dice_face_publications(campaign_id,image_id);
REVOKE ALL ON hollowgate_vtt.dice_face_publications FROM PUBLIC,hollowgate_api_runtime;

-- No callable "publish" primitive: only a real, authorized chat INSERT can
-- publish. An AFTER trigger is part of the same SQL statement/transaction.
CREATE FUNCTION hollowgate_vtt.publish_inserted_chat_dice_faces()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE snapshot jsonb;visual jsonb;image uuid;images uuid[]:=ARRAY[]::uuid[];
BEGIN
 IF NEW.kind='roll' THEN snapshot:=NEW.payload;
 ELSIF NEW.kind='message' AND NEW.payload->'quote'->>'kind'='roll' THEN
  snapshot:=NEW.payload->'quote'->'diceFaces';
 ELSE RETURN NEW;END IF;
 -- All copies inside the real roll snapshot (sourceItems, groups and results)
 -- must retain their bytes; quotes have their own independent real chat row.
 FOR visual IN SELECT value FROM jsonb_path_query(snapshot,'$.**.visual ? (@.kind == "image")') AS matches(value) LOOP
   IF jsonb_typeof(visual)<>'object' OR
    (SELECT count(*) FROM jsonb_object_keys(visual))<>3 OR
    coalesce(visual->>'assetPath','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
    visual->>'publicUrl' IS DISTINCT FROM
     '/vtt/campaigns/'||NEW.campaign_id::text||'/dice-face-images/'||(visual->>'assetPath')||'/content' THEN
    RAISE EXCEPTION 'Invalid dice face reference' USING ERRCODE='22023';END IF;
   images:=array_append(images,(visual->>'assetPath')::uuid);
 END LOOP;
 IF cardinality(images)=0 THEN RETURN NEW;END IF;
 IF (NEW.kind='roll' AND NEW.payload->>'visibility' IS DISTINCT FROM 'public') OR
  hollowgate_vtt.campaign_member_role(NEW.sender_id,NEW.campaign_id) IS NULL THEN
  RAISE EXCEPTION 'Dice face publication not authorized' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 FOR image IN SELECT DISTINCT unnest(images) LOOP
  IF NOT hollowgate_vtt.can_read_dice_face(NEW.sender_id,NEW.campaign_id,image) THEN
   RAISE EXCEPTION 'Dice face publication not authorized' USING ERRCODE='42501';
  END IF;
  INSERT INTO hollowgate_vtt.dice_face_publications(campaign_id,context,ref_id,owner_id,image_id)
  VALUES(NEW.campaign_id,'chat-roll',NEW.id,NEW.sender_id,image) ON CONFLICT DO NOTHING;
 END LOOP;
 PERFORM hollowgate_vtt.assert_dice_face_quota(NEW.sender_id,NEW.campaign_id);
 PERFORM hollowgate_vtt.assert_dice_library_metadata_quota(NEW.sender_id,NEW.campaign_id);
 RETURN NEW;
END $$;
CREATE TRIGGER campaign_chat_publish_dice_faces AFTER INSERT ON hollowgate_vtt.campaign_chat_messages
 FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.publish_inserted_chat_dice_faces();
CREATE FUNCTION hollowgate_vtt.can_read_dice_face(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL AND(
  hollowgate_vtt.can_read_private_dice_face(p_actor,p_campaign,p_image) OR
   EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p
    JOIN hollowgate_vtt.campaign_chat_messages m ON m.id=p.ref_id AND m.campaign_id=p.campaign_id
    WHERE p.campaign_id=p_campaign AND p.image_id=p_image AND(
     (m.kind='roll' AND m.payload->>'visibility'='public') OR
     (m.kind='message' AND m.payload->'quote'->>'kind'='roll'))))
$$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.assert_dice_library_metadata_quota(p_actor uuid,p_campaign uuid)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE used_scope bigint;used_all bigint;n integer;
BEGIN
 SELECT count(*) INTO n FROM hollowgate_vtt.dice_library_folders WHERE campaign_id=p_campaign AND owner_id=p_actor;
 SELECT coalesce(sum(bytes),0),coalesce(sum(bytes) FILTER(WHERE campaign_id=p_campaign AND owner_id=p_actor),0)
 INTO used_all,used_scope FROM(
  SELECT campaign_id,owner_id,octet_length(definition::text)+512 AS bytes FROM hollowgate_vtt.custom_dice
  UNION ALL SELECT campaign_id,owner_id,octet_length(name)+coalesce(octet_length(icon_name),0)+512 FROM hollowgate_vtt.dice_library_folders
  UNION ALL SELECT campaign_id,owner_id,512 FROM hollowgate_vtt.dice_face_publications
 ) usage_rows;
 IF n>200 OR used_scope>2097152 OR used_all>33554432 THEN
  RAISE EXCEPTION 'Custom dice metadata quota reached' USING ERRCODE='P0001';END IF;
END $$;
-- Charge publication rows and the owner's retained bytes after die deletion.
CREATE OR REPLACE FUNCTION hollowgate_vtt.dice_face_storage_used(p_campaign uuid,p_actor uuid DEFAULT NULL)
RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT
  (SELECT coalesce(sum(greatest(octet_length(b.bytes),4096)+1024+octet_length(b.bytes)/64),0)
   FROM hollowgate_vtt.dice_face_blobs b WHERE(p_campaign IS NULL OR b.campaign_id=p_campaign) AND(p_actor IS NULL OR
    EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.campaign_id=b.campaign_id AND l.owner_id=p_actor AND l.image_id=b.id) OR
    EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.campaign_id=b.campaign_id AND u.owner_id=p_actor AND u.image_id=b.id) OR
    EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p WHERE p.campaign_id=b.campaign_id AND p.owner_id=p_actor AND p.image_id=b.id)))
  +(SELECT count(*)*512 FROM hollowgate_vtt.dice_face_links WHERE(p_campaign IS NULL OR campaign_id=p_campaign) AND(p_actor IS NULL OR owner_id=p_actor))
  +(SELECT count(*)*512 FROM hollowgate_vtt.dice_face_leases WHERE(p_campaign IS NULL OR campaign_id=p_campaign) AND(p_actor IS NULL OR owner_id=p_actor))
  +(SELECT count(*)*512 FROM hollowgate_vtt.dice_face_publications WHERE(p_campaign IS NULL OR campaign_id=p_campaign) AND(p_actor IS NULL OR owner_id=p_actor))
$$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.read_member_dice_face(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS TABLE(mime_type text,bytes bytea,digest bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT mime_type,bytes,digest FROM hollowgate_vtt.dice_face_blobs
 WHERE id=p_image AND campaign_id=p_campaign AND hollowgate_vtt.can_read_dice_face(p_actor,p_campaign,p_image)
$$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.collect_dice_faces(p_campaign uuid)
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
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id)
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p WHERE p.image_id=b.id);
END $$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.collect_expired_dice_faces()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE campaign uuid;total integer:=0;
BEGIN
 FOR campaign IN SELECT campaign_id FROM(
  SELECT campaign_id FROM hollowgate_vtt.dice_face_leases WHERE expires_at<=now()
  UNION SELECT campaign_id FROM hollowgate_vtt.dice_face_links WHERE expires_at<=now()
  UNION SELECT b.campaign_id FROM hollowgate_vtt.dice_face_blobs b
   WHERE NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.image_id=b.id)
   AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id)
   AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p WHERE p.image_id=b.id)
 ) candidates ORDER BY campaign_id LIMIT 10 LOOP
  PERFORM hollowgate_vtt.collect_dice_faces(campaign);total:=total+1;
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.publish_inserted_chat_dice_faces(),
 hollowgate_vtt.can_read_dice_face(uuid,uuid,uuid),
 hollowgate_vtt.read_member_dice_face(uuid,uuid,uuid),
 hollowgate_vtt.collect_dice_faces(uuid),hollowgate_vtt.collect_expired_dice_faces()
 FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.read_member_dice_face(uuid,uuid,uuid),hollowgate_vtt.collect_expired_dice_faces()
 TO hollowgate_api_runtime;
COMMIT;
