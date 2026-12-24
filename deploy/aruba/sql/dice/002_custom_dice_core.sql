-- DRAFT: native private Custom definitions (numeric/icon/text faces).
-- Not a complete Custom restoration: folders, image assets and HTTP/UI gates
-- follow separately. Restore a backup on a disposable clone before live apply.
BEGIN;
CREATE FUNCTION hollowgate_vtt.valid_custom_die_without_images(p jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE f jsonb;v jsonb;r text;n integer;s integer;mode text;k text;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RETURN false;END IF;
 IF (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(p) key) IS DISTINCT FROM
  ARRAY['bodyColor','definitionMode','effectsEnabled','faces','iconName','name','quickRollQuantity',
   'resultDisplayMode','sides','skinId','symbolColor','textureScale'] THEN RETURN false;END IF;
 FOREACH k IN ARRAY ARRAY['name','definitionMode','resultDisplayMode','bodyColor','symbolColor','skinId'] LOOP
  IF jsonb_typeof(p->k)<>'string' THEN RETURN false;END IF;
 END LOOP;
 IF jsonb_typeof(p->'name')<>'string' OR length(p->>'name') NOT BETWEEN 1 AND 200
  OR btrim(p->>'name')='' THEN RETURN false;END IF;
 FOREACH k IN ARRAY ARRAY['sides','quickRollQuantity','textureScale'] LOOP
  IF jsonb_typeof(p->k)<>'number' OR (p->>k)!~'^[0-9]+$' THEN RETURN false;END IF;
 END LOOP;
 s:=(p->>'sides')::integer;mode:=p->>'definitionMode';
 IF s NOT BETWEEN 2 AND 999 OR (p->>'quickRollQuantity')::integer NOT BETWEEN 1 AND 1000
  OR (p->>'textureScale')::integer NOT BETWEEN 100 AND 200 THEN RETURN false;END IF;
 IF mode NOT IN('faces','numeric') OR p->>'resultDisplayMode' NOT IN('single','grouped')
  OR jsonb_typeof(p->'effectsEnabled')<>'boolean' THEN RETURN false;END IF;
 IF p->>'bodyColor'!~'^#[0-9a-fA-F]{6}$' OR p->>'symbolColor'!~'^#[0-9a-fA-F]{6}$'
  OR p->>'skinId' NOT IN('none','fire','ice','lightning','poison','stone','metal','obsidian','arcane')
  THEN RETURN false;END IF;
 IF p->'iconName'<>'null'::jsonb AND
  (jsonb_typeof(p->'iconName')<>'string' OR p->>'iconName'!~'^[a-zA-Z0-9:_-]{1,100}$') THEN RETURN false;END IF;
 IF jsonb_typeof(p->'faces')<>'array' OR jsonb_array_length(p->'faces')>20 THEN RETURN false;END IF;
 IF mode='numeric' THEN
  RETURN jsonb_array_length(p->'faces')=0 AND p->>'resultDisplayMode'='single';
 END IF;
 IF s>20 AND s<>100 THEN RETURN false;END IF;
 n:=CASE WHEN s=100 THEN 10 ELSE s END;
 IF jsonb_array_length(p->'faces')<>(CASE WHEN s=100 THEN 20 ELSE s END)
  OR(s=100 AND (p->>'quickRollQuantity')::integer>500) THEN RETURN false;END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(p->'faces') LOOP
  IF jsonb_typeof(f)<>'object' OR
   (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(f) key) IS DISTINCT FROM
    ARRAY['index','isLibraryIcon','label','numericValue','resultGroup','role','visual']
   THEN RETURN false;END IF;
  IF jsonb_typeof(f->'index')<>'number' OR(f->>'index')!~'^[0-9]+$'
   OR (f->>'index')::integer NOT BETWEEN 1 AND n THEN RETURN false;END IF;
  IF jsonb_typeof(f->'role')<>'string' OR
   (s=100 AND f->>'role' NOT IN('tens','units')) OR(s<>100 AND f->>'role'<>'single') THEN RETURN false;END IF;
  IF jsonb_typeof(f->'isLibraryIcon')<>'boolean' OR
   (jsonb_typeof(f->'numericValue') NOT IN('null','number')) OR
   (jsonb_typeof(f->'label') NOT IN('null','string')) OR length(f->>'label')>200 THEN RETURN false;END IF;
  IF f->'resultGroup'<>'null'::jsonb AND
   (jsonb_typeof(f->'resultGroup')<>'number' OR(f->>'resultGroup')!~'^[0-9]+$'
    OR(f->>'resultGroup')::numeric NOT BETWEEN 1 AND 9007199254740991) THEN RETURN false;END IF;
  v:=f->'visual';
  IF jsonb_typeof(v)<>'object' THEN RETURN false;END IF;
  IF v->>'kind'='icon' THEN
   IF (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(v) key) IS DISTINCT FROM ARRAY['iconName','kind']
    OR jsonb_typeof(v->'iconName')<>'string' OR v->>'iconName'!~'^[a-zA-Z0-9:_-]{1,100}$' THEN RETURN false;END IF;
  ELSIF v->>'kind'='text' THEN
   IF (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(v) key) IS DISTINCT FROM ARRAY['kind','text']
    OR jsonb_typeof(v->'text')<>'string' OR length(v->>'text') NOT BETWEEN 1 AND 200
    OR btrim(v->>'text')='' OR array_length(string_to_array(v->>'text',E'\n'),1)>2 THEN RETURN false;END IF;
  ELSE RETURN false;END IF;
 END LOOP;
 FOREACH r IN ARRAY (CASE WHEN s=100 THEN ARRAY['tens','units'] ELSE ARRAY['single'] END) LOOP
  IF (SELECT array_agg((value->>'index')::integer ORDER BY(value->>'index')::integer)
   FROM jsonb_array_elements(p->'faces') WHERE value->>'role'=r)
   IS DISTINCT FROM ARRAY(SELECT generate_series(1,n)) THEN RETURN false;END IF;
 END LOOP;
 RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;

CREATE FUNCTION hollowgate_vtt.valid_custom_die_core(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT hollowgate_vtt.valid_custom_die_without_images(p)
$$;
CREATE TABLE hollowgate_vtt.custom_dice(
 id uuid PRIMARY KEY,
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 definition jsonb NOT NULL CHECK(hollowgate_vtt.valid_custom_die_core(definition)),
 sort_order integer NOT NULL DEFAULT 0 CHECK(sort_order>=0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX custom_dice_owner_order ON hollowgate_vtt.custom_dice(campaign_id,owner_id,sort_order,created_at,id);
REVOKE ALL ON hollowgate_vtt.custom_dice FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.list_member_custom_dice(p_actor uuid,p_campaign uuid)
RETURNS SETOF hollowgate_vtt.custom_dice LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 SELECT * FROM hollowgate_vtt.custom_dice
 WHERE campaign_id=p_campaign AND owner_id=p_actor
 AND hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL
 ORDER BY sort_order,created_at,id
$$;
CREATE FUNCTION hollowgate_vtt.save_member_custom_die(p_actor uuid,p_campaign uuid,p_id uuid,p_data jsonb,p_create boolean)
RETURNS SETOF hollowgate_vtt.custom_dice LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_data jsonb;v_previous integer:=0;v_count integer;v_used bigint;v_scope bigint;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR p_id IS NULL OR p_create IS NULL OR
  hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN;END IF;
 -- Metadata quota/reordering are serialized; no direct runtime table writes.
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 IF p_create THEN v_data:=p_data;
 ELSE
  SELECT definition||p_data,octet_length(definition::text)+512 INTO v_data,v_previous
  FROM hollowgate_vtt.custom_dice WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor FOR UPDATE;
  IF NOT FOUND THEN RETURN;END IF;
 END IF;
 IF NOT hollowgate_vtt.valid_custom_die_core(v_data) THEN
  RAISE EXCEPTION 'Invalid Custom die definition' USING ERRCODE='22023';END IF;
 SELECT count(*),coalesce(sum(octet_length(definition::text)+512),0) INTO v_count,v_scope
 FROM hollowgate_vtt.custom_dice WHERE campaign_id=p_campaign AND owner_id=p_actor;
 SELECT coalesce(sum(octet_length(definition::text)+512),0) INTO v_used FROM hollowgate_vtt.custom_dice;
 IF(p_create AND v_count>=200) OR v_scope-v_previous+octet_length(v_data::text)+512>2097152
  OR v_used-v_previous+octet_length(v_data::text)+512>33554432 THEN
  RAISE EXCEPTION 'Custom dice metadata quota reached' USING ERRCODE='P0001';END IF;
 IF p_create THEN
  RETURN QUERY INSERT INTO hollowgate_vtt.custom_dice(id,campaign_id,owner_id,definition,sort_order)
   VALUES(p_id,p_campaign,p_actor,v_data,v_count) RETURNING *;
 ELSE
  RETURN QUERY UPDATE hollowgate_vtt.custom_dice SET definition=v_data,updated_at=clock_timestamp()
   WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor RETURNING *;
 END IF;
END $$;
CREATE FUNCTION hollowgate_vtt.delete_member_custom_die(p_actor uuid,p_campaign uuid,p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 DELETE FROM hollowgate_vtt.custom_dice WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.valid_custom_die_core(jsonb),
 hollowgate_vtt.valid_custom_die_without_images(jsonb),
 hollowgate_vtt.list_member_custom_dice(uuid,uuid),
 hollowgate_vtt.save_member_custom_die(uuid,uuid,uuid,jsonb,boolean),
 hollowgate_vtt.delete_member_custom_die(uuid,uuid,uuid) FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_member_custom_dice(uuid,uuid),
 hollowgate_vtt.save_member_custom_die(uuid,uuid,uuid,jsonb,boolean),
 hollowgate_vtt.delete_member_custom_die(uuid,uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
