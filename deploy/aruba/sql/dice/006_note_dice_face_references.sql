-- DRAFT, not live. Requires dice 002-005 and Note images 045.
-- Sharing a Note is NOT publication to the whole campaign: every image read
-- rechecks the real Note/parent visibility. No library enumeration is granted.
BEGIN;
-- Never silently grandfather historical/private URLs or rewrite existing Notes.
-- A clone rehearsal must identify and review any pre-existing image snapshots.
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n
  CROSS JOIN LATERAL jsonb_path_query(n.content_rich,'$.**.visual ? (@.kind == "image")') v(visual))
 THEN RAISE EXCEPTION 'Existing Note dice face snapshots require review before SQL 006';END IF;
END $$;
CREATE TABLE hollowgate_vtt.note_dice_face_links(
 note_id uuid NOT NULL REFERENCES hollowgate_vtt.campaign_notes(id) ON DELETE CASCADE,
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 image_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 expires_at timestamptz,
 PRIMARY KEY(note_id,image_id),
 FOREIGN KEY(campaign_id,image_id) REFERENCES hollowgate_vtt.dice_face_blobs(campaign_id,id) ON DELETE RESTRICT
);
CREATE INDEX note_dice_face_links_image ON hollowgate_vtt.note_dice_face_links(campaign_id,image_id);
REVOKE ALL ON hollowgate_vtt.note_dice_face_links FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.note_dice_face_ids(p_doc jsonb,p_campaign uuid)
RETURNS SETOF uuid LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE visual jsonb;
BEGIN
 FOR visual IN SELECT value FROM jsonb_path_query(p_doc,'$.**.visual ? (@.kind == "image")') AS matches(value) LOOP
  IF jsonb_typeof(visual)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(visual))<>3 OR
   coalesce(visual->>'assetPath','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
   visual->>'publicUrl' IS DISTINCT FROM
    '/vtt/campaigns/'||p_campaign::text||'/dice-face-images/'||(visual->>'assetPath')||'/content'
  THEN RAISE EXCEPTION 'Invalid Note dice face reference' USING ERRCODE='22023';END IF;
  RETURN NEXT (visual->>'assetPath')::uuid;
 END LOOP;
END $$;
ALTER FUNCTION hollowgate_vtt.can_read_dice_face(uuid,uuid,uuid) RENAME TO can_read_dice_face_before_notes_006;
REVOKE ALL ON FUNCTION hollowgate_vtt.can_read_dice_face_before_notes_006(uuid,uuid,uuid) FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.can_read_dice_face(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL AND(
  hollowgate_vtt.can_read_dice_face_before_notes_006(p_actor,p_campaign,p_image) OR EXISTS(
   SELECT 1 FROM hollowgate_vtt.note_dice_face_links l
   JOIN hollowgate_vtt.campaign_notes n ON n.id=l.note_id AND n.campaign_id=l.campaign_id
   WHERE l.campaign_id=p_campaign AND l.image_id=p_image
    AND hollowgate_vtt.can_read_note_image_note(p_actor,p_campaign,n.id)
    AND(
     (l.expires_at IS NULL AND p_image IN(SELECT hollowgate_vtt.note_dice_face_ids(n.content_rich,p_campaign))) OR
     (l.expires_at>now() AND hollowgate_vtt.can_edit_note_image_note(p_actor,p_campaign,n.id)))))
$$;
-- SQL-language read routines may retain their old function dependency after a
-- rename: replace explicitly so reads use the new authorization boundary.
CREATE OR REPLACE FUNCTION hollowgate_vtt.read_member_dice_face(p_actor uuid,p_campaign uuid,p_image uuid)
RETURNS TABLE(mime_type text,bytes bytea,digest bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT mime_type,bytes,digest FROM hollowgate_vtt.dice_face_blobs
 WHERE id=p_image AND campaign_id=p_campaign AND hollowgate_vtt.can_read_dice_face(p_actor,p_campaign,p_image)
$$;

ALTER FUNCTION hollowgate_vtt.dice_face_storage_used(uuid,uuid) RENAME TO dice_face_storage_used_before_notes_006;
REVOKE ALL ON FUNCTION hollowgate_vtt.dice_face_storage_used_before_notes_006(uuid,uuid) FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.dice_face_storage_used(p_campaign uuid,p_actor uuid DEFAULT NULL)
RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT hollowgate_vtt.dice_face_storage_used_before_notes_006(p_campaign,p_actor)
  +(SELECT count(*)*512 FROM hollowgate_vtt.note_dice_face_links
    WHERE(p_campaign IS NULL OR campaign_id=p_campaign) AND(p_actor IS NULL OR owner_id=p_actor))
  +CASE WHEN p_actor IS NULL THEN 0 ELSE(
   SELECT coalesce(sum(greatest(octet_length(b.bytes),4096)+1024+octet_length(b.bytes)/64),0)
   FROM hollowgate_vtt.dice_face_blobs b WHERE(p_campaign IS NULL OR b.campaign_id=p_campaign)
    AND EXISTS(SELECT 1 FROM hollowgate_vtt.note_dice_face_links l WHERE l.campaign_id=b.campaign_id AND l.image_id=b.id AND l.owner_id=p_actor)
    AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id AND l.owner_id=p_actor)
    AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.image_id=b.id AND u.owner_id=p_actor)
    AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p WHERE p.image_id=b.id AND p.owner_id=p_actor)
   ) END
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
  UNION ALL SELECT campaign_id,owner_id,512 FROM hollowgate_vtt.note_dice_face_links
 ) usage_rows;
 IF n>200 OR used_scope>2097152 OR used_all>33554432 THEN
  RAISE EXCEPTION 'Custom dice metadata quota reached' USING ERRCODE='P0001';END IF;
END $$;
CREATE FUNCTION hollowgate_vtt.sync_note_dice_faces(p_actor uuid,p_campaign uuid,p_note uuid,p_doc jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE images uuid[];image uuid;
BEGIN
 IF NOT hollowgate_vtt.can_edit_note_image_note(p_actor,p_campaign,p_note) OR NOT EXISTS(
  SELECT 1 FROM hollowgate_vtt.campaign_notes WHERE id=p_note AND campaign_id=p_campaign AND content_rich IS NOT DISTINCT FROM p_doc)
 THEN RAISE EXCEPTION 'Note dice face not authorized' USING ERRCODE='42501';END IF;
 SELECT coalesce(array_agg(DISTINCT id),ARRAY[]::uuid[]) INTO images FROM hollowgate_vtt.note_dice_face_ids(p_doc,p_campaign) id;
 IF cardinality(images)=0 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_dice_face_links WHERE note_id=p_note)
 THEN RETURN;END IF;
 IF cardinality(images)>200 THEN RAISE EXCEPTION 'Too many Note dice faces' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 FOREACH image IN ARRAY images LOOP
  IF NOT hollowgate_vtt.can_read_dice_face(p_actor,p_campaign,image) THEN
   RAISE EXCEPTION 'Note dice face not authorized' USING ERRCODE='42501';END IF;
  INSERT INTO hollowgate_vtt.note_dice_face_links(note_id,campaign_id,image_id,owner_id)
   VALUES(p_note,p_campaign,image,p_actor)
   ON CONFLICT(note_id,image_id) DO UPDATE SET expires_at=NULL;
 END LOOP;
 UPDATE hollowgate_vtt.note_dice_face_links SET expires_at=coalesce(expires_at,now()+interval '24 hours')
  WHERE note_id=p_note AND NOT(image_id=ANY(images));
 PERFORM hollowgate_vtt.assert_dice_face_quota(p_actor,p_campaign);
 PERFORM hollowgate_vtt.assert_dice_library_metadata_quota(p_actor,p_campaign);
END $$;
ALTER FUNCTION hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)
 RENAME TO save_member_campaign_note_before_dice_006;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_member_campaign_note_before_dice_006(uuid,uuid,uuid,text,jsonb,integer,text) FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.save_member_campaign_note(p_actor uuid,p_campaign uuid,p_note uuid,p_title text,p_rich jsonb,p_position integer,p_visibility text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result uuid;
BEGIN
 result:=hollowgate_vtt.save_member_campaign_note_before_dice_006(p_actor,p_campaign,p_note,p_title,p_rich,p_position,p_visibility);
 IF result IS NOT NULL THEN PERFORM hollowgate_vtt.sync_note_dice_faces(p_actor,p_campaign,p_note,p_rich);END IF;
 RETURN result;
END $$;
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
 UPDATE hollowgate_vtt.note_dice_face_links l SET expires_at=NULL WHERE l.campaign_id=p_campaign AND l.expires_at<=now()
  AND EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=l.note_id
   AND l.image_id IN(SELECT hollowgate_vtt.note_dice_face_ids(n.content_rich,p_campaign)));
 DELETE FROM hollowgate_vtt.note_dice_face_links l WHERE l.campaign_id=p_campaign AND l.expires_at<=now()
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_notes n WHERE n.id=l.note_id
   AND l.image_id IN(SELECT hollowgate_vtt.note_dice_face_ids(n.content_rich,p_campaign)));
 DELETE FROM hollowgate_vtt.dice_face_blobs b WHERE b.campaign_id=p_campaign
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.image_id=b.id)
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id)
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p WHERE p.image_id=b.id)
  AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_dice_face_links n WHERE n.image_id=b.id);
END $$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.collect_expired_dice_faces()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE campaign uuid;total integer:=0;
BEGIN
 FOR campaign IN SELECT campaign_id FROM(
  SELECT campaign_id FROM hollowgate_vtt.dice_face_leases WHERE expires_at<=now()
  UNION SELECT campaign_id FROM hollowgate_vtt.dice_face_links WHERE expires_at<=now()
  UNION SELECT campaign_id FROM hollowgate_vtt.note_dice_face_links WHERE expires_at<=now()
  UNION SELECT b.campaign_id FROM hollowgate_vtt.dice_face_blobs b
   WHERE NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_leases u WHERE u.image_id=b.id)
    AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_links l WHERE l.image_id=b.id)
    AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.dice_face_publications p WHERE p.image_id=b.id)
    AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.note_dice_face_links n WHERE n.image_id=b.id)
 ) candidates ORDER BY campaign_id LIMIT 10 LOOP
  PERFORM hollowgate_vtt.collect_dice_faces(campaign);total:=total+1;
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.note_dice_face_ids(jsonb,uuid),
 hollowgate_vtt.can_read_dice_face(uuid,uuid,uuid),hollowgate_vtt.dice_face_storage_used(uuid,uuid),
 hollowgate_vtt.sync_note_dice_faces(uuid,uuid,uuid,jsonb),
 hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)
 FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text) TO hollowgate_api_runtime;
COMMIT;
