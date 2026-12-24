-- Personal character media are independent from campaign attachment.
-- No imported media or sheet JSON is rewritten.
BEGIN;
CREATE TABLE hollowgate_vtt.personal_character_media(
 character_id uuid NOT NULL REFERENCES hollowgate_vtt.character_drafts(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('portrait','source','cover')),
 mime_type text NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp')),
 bytes bytea NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(character_id,role),
 CHECK(octet_length(bytes) BETWEEN 12 AND 2097152),
 CHECK(role<>'portrait' OR octet_length(bytes)<=524288)
);
REVOKE ALL ON hollowgate_vtt.personal_character_media FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.list_personal_character_media(p_actor uuid,p_character uuid)
RETURNS TABLE(role text,revision integer)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT m.role,m.revision FROM hollowgate_vtt.personal_character_media m
 JOIN hollowgate_vtt.character_drafts d ON d.id=m.character_id
 JOIN hollowgate_auth.users u ON u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE m.character_id=p_character AND d.status IN ('draft','active')
  AND coalesce(d.logical_owner_id,d.owner_id)=p_actor
$$;

CREATE FUNCTION hollowgate_vtt.read_personal_character_media(p_actor uuid,p_character uuid,p_role text)
RETURNS TABLE(mime_type text,bytes bytea,revision integer)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT m.mime_type,m.bytes,m.revision
 FROM hollowgate_vtt.personal_character_media m
 JOIN hollowgate_vtt.character_drafts d ON d.id=m.character_id
 JOIN hollowgate_auth.users u ON u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE m.character_id=p_character AND m.role=p_role AND d.status IN ('draft','active')
  AND coalesce(d.logical_owner_id,d.owner_id)=p_actor
$$;
CREATE FUNCTION hollowgate_vtt.save_personal_character_media(
 p_actor uuid,p_character uuid,p_role text,p_revision integer,p_mime text,p_bytes bytea)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;v_current integer;v_next integer;
BEGIN
 IF p_role IS NULL OR p_role NOT IN ('portrait','source','cover')
  OR p_revision IS NULL OR p_revision<0
  OR p_mime IS NULL OR p_mime NOT IN ('image/jpeg','image/png','image/webp')
  OR p_bytes IS NULL OR octet_length(p_bytes) NOT BETWEEN 12 AND 2097152
  OR (p_role='portrait' AND octet_length(p_bytes)>524288)
 THEN RAISE EXCEPTION 'Invalid personal media' USING ERRCODE='22023';END IF;
 -- Serialize all media writes/archive on the canonical character, without
 -- incrementing its sheet revision or touching original/provenance fields.
 SELECT d.id INTO v_id FROM hollowgate_vtt.character_drafts d
 JOIN hollowgate_auth.users u ON u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE d.id=p_character AND d.status IN ('draft','active')
  AND coalesce(d.logical_owner_id,d.owner_id)=p_actor FOR UPDATE OF d;
 IF v_id IS NULL THEN RETURN NULL;END IF;
 SELECT m.revision INTO v_current FROM hollowgate_vtt.personal_character_media m
 WHERE m.character_id=p_character AND m.role=p_role;
 IF coalesce(v_current,0)<>p_revision THEN
  RAISE EXCEPTION 'Personal media changed' USING ERRCODE='40001';END IF;
 INSERT INTO hollowgate_vtt.personal_character_media AS m(character_id,role,mime_type,bytes)
 VALUES(p_character,p_role,p_mime,p_bytes)
 ON CONFLICT(character_id,role) DO UPDATE SET mime_type=EXCLUDED.mime_type,
  bytes=EXCLUDED.bytes,revision=m.revision+1,updated_at=now()
 RETURNING m.revision INTO v_next;
 RETURN v_next;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_personal_character_media(uuid,uuid),
 hollowgate_vtt.read_personal_character_media(uuid,uuid,text),
 hollowgate_vtt.save_personal_character_media(uuid,uuid,text,integer,text,bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_personal_character_media(uuid,uuid),
 hollowgate_vtt.read_personal_character_media(uuid,uuid,text),
 hollowgate_vtt.save_personal_character_media(uuid,uuid,text,integer,text,bytea) TO hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.save_personal_character_portrait(
 p_actor uuid,p_character uuid,p_revision integer,p_mime text,p_bytes bytea,
 p_source_revision integer,p_source_mime text,p_source_bytes bytea)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_portrait integer;v_source integer;
BEGIN
 -- One SQL statement: a failed crop write rolls back its source write too.
 IF p_source_revision IS NOT NULL OR p_source_mime IS NOT NULL OR p_source_bytes IS NOT NULL THEN
  v_source:=hollowgate_vtt.save_personal_character_media(
   p_actor,p_character,'source',p_source_revision,p_source_mime,p_source_bytes);
  IF v_source IS NULL THEN RETURN NULL;END IF;
 END IF;
 v_portrait:=hollowgate_vtt.save_personal_character_media(p_actor,p_character,'portrait',p_revision,p_mime,p_bytes);
 IF v_portrait IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('portrait',v_portrait,'source',v_source);
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_personal_character_portrait(uuid,uuid,integer,text,bytea,integer,text,bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_personal_character_portrait(uuid,uuid,integer,text,bytea,integer,text,bytea) TO hollowgate_api_runtime;
COMMIT;
