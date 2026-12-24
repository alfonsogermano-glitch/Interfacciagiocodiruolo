-- Atomic wizard saves: never create a PG and then fail its photo separately.
BEGIN;
CREATE TABLE hollowgate_vtt.character_wizard_requests(
 actor_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 fingerprint text NOT NULL,
 character_id uuid NOT NULL REFERENCES hollowgate_vtt.character_drafts(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,request_id)
);
REVOKE ALL ON hollowgate_vtt.character_wizard_requests FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.save_character_wizard(
 p_actor uuid,p_character uuid,p_revision integer,p_request uuid,p_name text,
 p_ruleset text,p_sheet jsonb,p_media jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_doc jsonb;v_id uuid;v_fingerprint text;v_existing hollowgate_vtt.character_wizard_requests;
 v_role text;v_image jsonb;v_saved integer;
BEGIN
 IF p_actor IS NULL OR p_request IS NULL OR p_media IS NULL OR jsonb_typeof(p_media)<>'object'
  OR p_media='{}'::jsonb OR (p_media ? 'source' AND NOT p_media ? 'portrait')
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_media) k WHERE k NOT IN ('source','portrait','cover'))
 THEN RAISE EXCEPTION 'Invalid wizard media' USING ERRCODE='22023';END IF;
 IF NOT hollowgate_vtt.character_catalog_actor_active(p_actor) THEN RETURN NULL;END IF;
 v_fingerprint:=md5(jsonb_build_array(p_character,p_revision,p_name,p_ruleset,p_sheet,p_media)::text);
 -- Serialize retries of this specific user's request. Never take ownership
 -- or infer campaign membership from the request or any JSON field.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_actor::text||':'||p_request::text,0));
 SELECT * INTO v_existing FROM hollowgate_vtt.character_wizard_requests r
 WHERE r.actor_id=p_actor AND r.request_id=p_request;
 IF FOUND THEN
  IF v_existing.fingerprint<>v_fingerprint THEN
   RAISE EXCEPTION 'Wizard request changed' USING ERRCODE='40001';END IF;
  RETURN hollowgate_vtt.get_logical_character_catalog_entry(p_actor,v_existing.character_id);
 END IF;
 IF p_character IS NULL THEN
  IF p_revision IS NOT NULL THEN RAISE EXCEPTION 'Invalid create revision' USING ERRCODE='22023';END IF;
  v_doc:=hollowgate_vtt.create_logical_character_catalog_entry(p_actor,p_name,p_ruleset,p_sheet);
 ELSE
  v_doc:=hollowgate_vtt.save_logical_character_catalog_entry(p_actor,p_character,p_revision,p_name,p_ruleset,p_sheet);
 END IF;
 IF v_doc IS NULL THEN RETURN NULL;END IF;
 v_id:=(v_doc->>'id')::uuid;
 FOR v_role,v_image IN SELECT e.key,e.value FROM jsonb_each(p_media) e LOOP
  IF jsonb_typeof(v_image)<>'object' OR NOT (v_image ?& ARRAY['revision','mimeType','dataBase64'])
   OR (SELECT count(*) FROM jsonb_object_keys(v_image))<>3 THEN
   RAISE EXCEPTION 'Invalid wizard image' USING ERRCODE='22023';END IF;
  v_saved:=hollowgate_vtt.save_personal_character_media(p_actor,v_id,v_role,
   (v_image->>'revision')::integer,v_image->>'mimeType',decode(v_image->>'dataBase64','base64'));
  IF v_saved IS NULL THEN RAISE EXCEPTION 'Wizard image denied' USING ERRCODE='42501';END IF;
 END LOOP;
 INSERT INTO hollowgate_vtt.character_wizard_requests(actor_id,request_id,fingerprint,character_id)
 VALUES(p_actor,p_request,v_fingerprint,v_id);
 RETURN v_doc;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_character_wizard(uuid,uuid,integer,uuid,text,text,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_character_wizard(uuid,uuid,integer,uuid,text,text,jsonb,jsonb) TO hollowgate_api_runtime;
COMMIT;
