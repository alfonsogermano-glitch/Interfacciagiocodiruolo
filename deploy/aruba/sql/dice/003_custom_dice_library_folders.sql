-- DRAFT. Requires native dice core 002 and existing dice/001 formulas.
-- No live apply before restored-clone acceptance. No fixture writes.
BEGIN;
-- Never silently discard or reinterpret pre-existing folder references.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.dice_formulas WHERE folder_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Existing dice formula folder references require review';END IF;
END $$;
CREATE TABLE hollowgate_vtt.dice_library_folders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 icon_name text CHECK(icon_name IS NULL OR icon_name~'^[a-zA-Z0-9:_-]{1,100}$'),
 parent_folder_id uuid,
 sort_order integer NOT NULL DEFAULT 0 CHECK(sort_order>=0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(id,campaign_id,owner_id),
 FOREIGN KEY(parent_folder_id,campaign_id,owner_id)
  REFERENCES hollowgate_vtt.dice_library_folders(id,campaign_id,owner_id) ON DELETE RESTRICT
);
CREATE INDEX dice_library_folders_scope ON hollowgate_vtt.dice_library_folders(campaign_id,owner_id,parent_folder_id,sort_order,id);
ALTER TABLE hollowgate_vtt.custom_dice ADD COLUMN folder_id uuid,
 ADD FOREIGN KEY(folder_id,campaign_id,owner_id)
 REFERENCES hollowgate_vtt.dice_library_folders(id,campaign_id,owner_id) ON DELETE RESTRICT;
ALTER TABLE hollowgate_vtt.dice_formulas ADD CONSTRAINT dice_formulas_native_folder
 FOREIGN KEY(folder_id,campaign_id,owner_id)
 REFERENCES hollowgate_vtt.dice_library_folders(id,campaign_id,owner_id) ON DELETE RESTRICT;
REVOKE ALL ON hollowgate_vtt.dice_library_folders FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.dice_library_nodes(p_actor uuid,p_campaign uuid)
RETURNS TABLE(kind text,id uuid,parent_id uuid,sort_order integer)
LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT 'folder',id,parent_folder_id,sort_order FROM hollowgate_vtt.dice_library_folders WHERE campaign_id=p_campaign AND owner_id=p_actor
 UNION ALL SELECT 'custom-die',id,folder_id,sort_order FROM hollowgate_vtt.custom_dice WHERE campaign_id=p_campaign AND owner_id=p_actor
 UNION ALL SELECT 'formula',id,folder_id,sort_order FROM hollowgate_vtt.dice_formulas WHERE campaign_id=p_campaign AND owner_id=p_actor
$$;
CREATE FUNCTION hollowgate_vtt.assert_dice_library_metadata_quota(p_actor uuid,p_campaign uuid)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE used_scope bigint;used_all bigint;n integer;
BEGIN
 SELECT count(*) INTO n FROM hollowgate_vtt.dice_library_folders WHERE campaign_id=p_campaign AND owner_id=p_actor;
 SELECT coalesce(sum(bytes),0),coalesce(sum(bytes) FILTER(WHERE campaign_id=p_campaign AND owner_id=p_actor),0)
 INTO used_all,used_scope FROM(
  SELECT campaign_id,owner_id,octet_length(definition::text)+512 AS bytes FROM hollowgate_vtt.custom_dice
  UNION ALL SELECT campaign_id,owner_id,octet_length(name)+coalesce(octet_length(icon_name),0)+512 FROM hollowgate_vtt.dice_library_folders
 ) usage_rows;
 IF n>200 OR used_scope>2097152 OR used_all>33554432 THEN
  RAISE EXCEPTION 'Custom dice metadata quota reached' USING ERRCODE='P0001';END IF;
END $$;
CREATE FUNCTION hollowgate_vtt.set_dice_library_node_position(p_actor uuid,p_campaign uuid,p_kind text,p_id uuid,p_parent uuid,p_order integer)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF p_kind='folder' THEN
  UPDATE hollowgate_vtt.dice_library_folders SET parent_folder_id=p_parent,sort_order=p_order,updated_at=clock_timestamp()
  WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
 ELSIF p_kind='custom-die' THEN
  UPDATE hollowgate_vtt.custom_dice SET folder_id=p_parent,sort_order=p_order,updated_at=clock_timestamp()
  WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
 ELSIF p_kind='formula' THEN
  UPDATE hollowgate_vtt.dice_formulas SET folder_id=p_parent,sort_order=p_order,updated_at=clock_timestamp()
  WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
 ELSE RAISE EXCEPTION 'Invalid dice library node' USING ERRCODE='22023';END IF;
END $$;
CREATE FUNCTION hollowgate_vtt.reindex_dice_library_level(p_actor uuid,p_campaign uuid,p_parent uuid,
 p_kind text DEFAULT NULL,p_id uuid DEFAULT NULL,p_index integer DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE node record;pos integer:=0;insert_at integer;total integer;
BEGIN
 SELECT count(*) INTO total FROM hollowgate_vtt.dice_library_nodes(p_actor,p_campaign)
 WHERE parent_id IS NOT DISTINCT FROM p_parent AND NOT(kind IS NOT DISTINCT FROM p_kind AND id IS NOT DISTINCT FROM p_id);
 insert_at:=greatest(0,least(coalesce(p_index,total),total));
 FOR node IN SELECT * FROM hollowgate_vtt.dice_library_nodes(p_actor,p_campaign)
  WHERE parent_id IS NOT DISTINCT FROM p_parent AND NOT(kind IS NOT DISTINCT FROM p_kind AND id IS NOT DISTINCT FROM p_id)
  ORDER BY sort_order,kind COLLATE "C",id LOOP
  IF p_id IS NOT NULL AND pos=insert_at THEN pos:=pos+1;END IF;
  PERFORM hollowgate_vtt.set_dice_library_node_position(p_actor,p_campaign,node.kind,node.id,p_parent,pos);
  pos:=pos+1;
 END LOOP;
 IF p_id IS NOT NULL THEN
  PERFORM hollowgate_vtt.set_dice_library_node_position(p_actor,p_campaign,p_kind,p_id,p_parent,insert_at);
 END IF;
END $$;

CREATE FUNCTION hollowgate_vtt.list_member_dice_folders(p_actor uuid,p_campaign uuid)
RETURNS SETOF hollowgate_vtt.dice_library_folders LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 SELECT * FROM hollowgate_vtt.dice_library_folders WHERE owner_id=p_actor AND campaign_id=p_campaign
 AND hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL
 ORDER BY sort_order,id
$$;
CREATE FUNCTION hollowgate_vtt.save_member_dice_folder(p_actor uuid,p_campaign uuid,p_id uuid,p_create boolean,
 p_name text,p_icon text,p_icon_set boolean,p_parent uuid DEFAULT NULL)
RETURNS SETOF hollowgate_vtt.dice_library_folders LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
DECLARE depth integer:=0;next_parent uuid:=p_parent;total integer;
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR p_id IS NULL OR p_create IS NULL OR p_icon_set IS NULL
 OR hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN;END IF;
 IF(p_name IS NOT NULL AND length(btrim(p_name)) NOT BETWEEN 1 AND 200)
 OR(p_create AND p_name IS NULL) OR(p_icon IS NOT NULL AND p_icon!~'^[a-zA-Z0-9:_-]{1,100}$')
 OR(NOT p_create AND p_parent IS NOT NULL) THEN
  RAISE EXCEPTION 'Invalid dice folder metadata' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 IF p_create THEN
  WHILE next_parent IS NOT NULL LOOP
   SELECT parent_folder_id INTO next_parent FROM hollowgate_vtt.dice_library_folders
   WHERE id=next_parent AND campaign_id=p_campaign AND owner_id=p_actor;
   IF NOT FOUND THEN RETURN;END IF;
   depth:=depth+1;
   IF depth>=5 THEN RAISE EXCEPTION 'Dice library depth exceeded' USING ERRCODE='22023';END IF;
  END LOOP;
  SELECT count(*) INTO total FROM hollowgate_vtt.dice_library_nodes(p_actor,p_campaign)
   WHERE parent_id IS NOT DISTINCT FROM p_parent;
  INSERT INTO hollowgate_vtt.dice_library_folders(id,campaign_id,owner_id,name,icon_name,parent_folder_id,sort_order)
  VALUES(p_id,p_campaign,p_actor,btrim(p_name),p_icon,p_parent,total);
 ELSE
  UPDATE hollowgate_vtt.dice_library_folders SET name=coalesce(btrim(p_name),name),
   icon_name=CASE WHEN p_icon_set THEN p_icon ELSE icon_name END,updated_at=clock_timestamp()
  WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
  IF NOT FOUND THEN RETURN;END IF;
 END IF;
 PERFORM hollowgate_vtt.assert_dice_library_metadata_quota(p_actor,p_campaign);
 RETURN QUERY SELECT * FROM hollowgate_vtt.dice_library_folders WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
END $$;
CREATE FUNCTION hollowgate_vtt.move_member_dice_library_node(p_actor uuid,p_campaign uuid,p_kind text,p_id uuid,p_parent uuid,p_index integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE old_parent uuid;next_parent uuid:=p_parent;depth integer:=0;height integer;
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN false;END IF;
 IF p_kind IS NULL OR p_kind NOT IN('formula','custom-die','folder') OR p_index IS NULL OR p_index NOT BETWEEN 0 AND 1000
 THEN RAISE EXCEPTION 'Invalid dice library move' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 SELECT parent_id INTO old_parent FROM hollowgate_vtt.dice_library_nodes(p_actor,p_campaign) WHERE id=p_id AND kind=p_kind;
 IF NOT FOUND THEN RETURN false;END IF;
 WHILE next_parent IS NOT NULL LOOP
  IF p_kind='folder' AND next_parent=p_id THEN RAISE EXCEPTION 'Dice library cycle' USING ERRCODE='22023';END IF;
  SELECT parent_folder_id INTO next_parent FROM hollowgate_vtt.dice_library_folders
  WHERE id=next_parent AND campaign_id=p_campaign AND owner_id=p_actor;
  IF NOT FOUND THEN RETURN false;END IF;
  depth:=depth+1;
  IF depth>5 THEN RAISE EXCEPTION 'Dice library depth exceeded' USING ERRCODE='22023';END IF;
 END LOOP;
 IF p_kind='folder' THEN
  WITH RECURSIVE tree AS(
   SELECT id,1 AS h FROM hollowgate_vtt.dice_library_folders WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor
   UNION ALL SELECT f.id,t.h+1 FROM hollowgate_vtt.dice_library_folders f JOIN tree t ON f.parent_folder_id=t.id
    WHERE f.campaign_id=p_campaign AND f.owner_id=p_actor AND t.h<=5
  ) SELECT max(h) INTO height FROM tree;
  IF depth+height>5 THEN RAISE EXCEPTION 'Dice library depth exceeded' USING ERRCODE='22023';END IF;
 END IF;
 PERFORM hollowgate_vtt.set_dice_library_node_position(p_actor,p_campaign,p_kind,p_id,p_parent,1000);
 IF old_parent IS DISTINCT FROM p_parent THEN
  PERFORM hollowgate_vtt.reindex_dice_library_level(p_actor,p_campaign,old_parent);END IF;
 PERFORM hollowgate_vtt.reindex_dice_library_level(p_actor,p_campaign,p_parent,p_kind,p_id,p_index);
 RETURN true;
END $$;
CREATE FUNCTION hollowgate_vtt.delete_member_dice_folder(p_actor uuid,p_campaign uuid,p_id uuid,p_contents boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE parent uuid;node record;ids uuid[];
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN false;END IF;
 IF p_contents IS NULL THEN RAISE EXCEPTION 'Explicit folder deletion mode required' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 SELECT parent_folder_id INTO parent FROM hollowgate_vtt.dice_library_folders
 WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
 IF NOT FOUND THEN RETURN false;END IF;
 IF p_contents THEN
  WITH RECURSIVE tree AS(
   SELECT id FROM hollowgate_vtt.dice_library_folders WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor
   UNION ALL SELECT f.id FROM hollowgate_vtt.dice_library_folders f JOIN tree t ON f.parent_folder_id=t.id
    WHERE f.campaign_id=p_campaign AND f.owner_id=p_actor
  ) SELECT array_agg(id) INTO ids FROM tree;
  DELETE FROM hollowgate_vtt.dice_formulas WHERE campaign_id=p_campaign AND owner_id=p_actor AND folder_id=ANY(ids);
  DELETE FROM hollowgate_vtt.custom_dice WHERE campaign_id=p_campaign AND owner_id=p_actor AND folder_id=ANY(ids);
  -- Delete deepest-first, retaining RESTRICT FKs against accidental orphaning.
  FOR node IN WITH RECURSIVE tree AS(
   SELECT id,1 AS h FROM hollowgate_vtt.dice_library_folders WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor
   UNION ALL SELECT f.id,t.h+1 FROM hollowgate_vtt.dice_library_folders f JOIN tree t ON f.parent_folder_id=t.id
    WHERE f.campaign_id=p_campaign AND f.owner_id=p_actor
  ) SELECT id FROM tree ORDER BY h DESC,id LOOP
   DELETE FROM hollowgate_vtt.dice_library_folders WHERE id=node.id AND campaign_id=p_campaign AND owner_id=p_actor;
  END LOOP;
 ELSE
  FOR node IN SELECT * FROM hollowgate_vtt.dice_library_nodes(p_actor,p_campaign) WHERE parent_id=p_id
   ORDER BY sort_order,kind COLLATE "C",id LOOP
   PERFORM hollowgate_vtt.move_member_dice_library_node(p_actor,p_campaign,node.kind,node.id,parent,1000);
  END LOOP;
  DELETE FROM hollowgate_vtt.dice_library_folders WHERE id=p_id AND campaign_id=p_campaign AND owner_id=p_actor;
 END IF;
 PERFORM hollowgate_vtt.reindex_dice_library_level(p_actor,p_campaign,parent);
 RETURN true;
END $$;

-- Preserve the core routine, but count folder metadata in the SAME quota/lock.
ALTER FUNCTION hollowgate_vtt.save_member_custom_die(uuid,uuid,uuid,jsonb,boolean) RENAME TO save_member_custom_die_core;
CREATE FUNCTION hollowgate_vtt.save_member_custom_die(p_actor uuid,p_campaign uuid,p_id uuid,p_data jsonb,p_create boolean)
RETURNS SETOF hollowgate_vtt.custom_dice LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE saved_id uuid;
BEGIN
 SELECT id INTO saved_id FROM hollowgate_vtt.save_member_custom_die_core(p_actor,p_campaign,p_id,p_data,p_create);
 IF saved_id IS NULL THEN RETURN;END IF;
 IF p_create THEN
  IF NOT hollowgate_vtt.move_member_dice_library_node(p_actor,p_campaign,'custom-die',saved_id,NULL,1000) THEN
   RAISE EXCEPTION 'Dice library destination not authorized' USING ERRCODE='42501';END IF;
 END IF;
 PERFORM hollowgate_vtt.assert_dice_library_metadata_quota(p_actor,p_campaign);
 RETURN QUERY SELECT * FROM hollowgate_vtt.custom_dice WHERE id=saved_id AND campaign_id=p_campaign AND owner_id=p_actor;
END $$;
CREATE FUNCTION hollowgate_vtt.create_member_custom_die_in_folder(p_actor uuid,p_campaign uuid,p_id uuid,p_data jsonb,p_parent uuid)
RETURNS SETOF hollowgate_vtt.custom_dice LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE created uuid;
BEGIN
 SELECT id INTO created FROM hollowgate_vtt.save_member_custom_die(p_actor,p_campaign,p_id,p_data,true);
 IF created IS NULL THEN RETURN;END IF;
 IF NOT hollowgate_vtt.move_member_dice_library_node(p_actor,p_campaign,'custom-die',created,p_parent,1000) THEN
  RAISE EXCEPTION 'Dice library destination not authorized' USING ERRCODE='42501';END IF;
 RETURN QUERY SELECT * FROM hollowgate_vtt.custom_dice WHERE id=created AND campaign_id=p_campaign AND owner_id=p_actor;
END $$;
CREATE FUNCTION hollowgate_vtt.create_dice_formula_in_folder(p_actor uuid,p_campaign uuid,p_name text,p_items jsonb,
 p_secret boolean,p_icon text,p_parent uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE created uuid;
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL THEN RETURN NULL;END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 created:=hollowgate_vtt.create_dice_formula(p_actor,p_campaign,p_name,p_items,p_secret,p_icon);
 IF created IS NULL THEN RETURN NULL;END IF;
 IF NOT hollowgate_vtt.move_member_dice_library_node(p_actor,p_campaign,'formula',created,p_parent,1000) THEN
  RAISE EXCEPTION 'Dice library destination not authorized' USING ERRCODE='42501';END IF;
 RETURN created;
END $$;
-- Legacy formula entry points must use the same library lock and recheck
-- CURRENT membership. Older clients cannot bypass revocation or race moves.
ALTER FUNCTION hollowgate_vtt.create_dice_formula(uuid,uuid,text,jsonb,boolean,text)
 RENAME TO create_dice_formula_before_library;
CREATE FUNCTION hollowgate_vtt.create_dice_formula(p_user uuid,p_campaign uuid,p_name text,p_items jsonb,p_secret boolean,p_icon text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE created uuid;
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NULL THEN RETURN NULL;END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 created:=hollowgate_vtt.create_dice_formula_before_library(p_user,p_campaign,p_name,p_items,p_secret,p_icon);
 IF created IS NULL THEN RETURN NULL;END IF;
 IF NOT hollowgate_vtt.move_member_dice_library_node(p_user,p_campaign,'formula',created,NULL,1000) THEN
  RAISE EXCEPTION 'Dice library destination not authorized' USING ERRCODE='42501';END IF;
 RETURN created;
END $$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.update_dice_formula(p_user uuid,p_id uuid,p_name text,p_items jsonb,p_secret boolean,p_icon text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF p_name IS NOT NULL AND length(p_name) NOT BETWEEN 1 AND 200 THEN RETURN false;END IF;
 IF p_items IS NOT NULL AND jsonb_typeof(p_items)<>'array' THEN RETURN false;END IF;
 IF p_icon IS NOT NULL AND length(p_icon) NOT BETWEEN 1 AND 100 THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 UPDATE hollowgate_vtt.dice_formulas SET name=coalesce(p_name,name),items=coalesce(p_items,items),
  is_secret=coalesce(p_secret,is_secret),
  icon_name=CASE WHEN p_icon='__NULL__' THEN NULL ELSE coalesce(p_icon,icon_name) END,updated_at=clock_timestamp()
 WHERE id=p_id AND owner_id=p_user AND hollowgate_vtt.campaign_member_role(p_user,campaign_id) IS NOT NULL;
 RETURN FOUND;
END $$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.delete_dice_formula(p_user uuid,p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 DELETE FROM hollowgate_vtt.dice_formulas WHERE id=p_id AND owner_id=p_user
 AND hollowgate_vtt.campaign_member_role(p_user,campaign_id) IS NOT NULL;
 RETURN FOUND;
END $$;
CREATE OR REPLACE FUNCTION hollowgate_vtt.reorder_dice_formulas(p_user uuid,p_campaign uuid,p_ids uuid[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i integer;
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NULL OR p_ids IS NULL
  OR cardinality(p_ids)>500 OR array_position(p_ids,NULL) IS NOT NULL
  OR cardinality(p_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(702511270047::bigint);
 -- A formula-only reorder cannot define positions in a mixed tree. Reject
 -- old client requests rather than corrupt folders/custom dice ordering.
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.dice_library_nodes(p_user,p_campaign) WHERE kind<>'formula' OR parent_id IS NOT NULL)
  OR cardinality(p_ids)<>(SELECT count(*) FROM hollowgate_vtt.dice_formulas WHERE owner_id=p_user AND campaign_id=p_campaign)
  OR EXISTS(SELECT 1 FROM unnest(p_ids) x WHERE NOT EXISTS(
   SELECT 1 FROM hollowgate_vtt.dice_formulas WHERE id=x AND owner_id=p_user AND campaign_id=p_campaign))
  THEN RETURN false;END IF;
 IF cardinality(p_ids)=0 THEN RETURN true;END IF;
 FOR i IN 1..cardinality(p_ids) LOOP
  UPDATE hollowgate_vtt.dice_formulas SET sort_order=i-1,updated_at=clock_timestamp()
  WHERE id=p_ids[i] AND owner_id=p_user AND campaign_id=p_campaign;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.dice_library_nodes(uuid,uuid),
 hollowgate_vtt.assert_dice_library_metadata_quota(uuid,uuid),
 hollowgate_vtt.set_dice_library_node_position(uuid,uuid,text,uuid,uuid,integer),
 hollowgate_vtt.reindex_dice_library_level(uuid,uuid,uuid,text,uuid,integer),
 hollowgate_vtt.list_member_dice_folders(uuid,uuid),
 hollowgate_vtt.save_member_dice_folder(uuid,uuid,uuid,boolean,text,text,boolean,uuid),
 hollowgate_vtt.move_member_dice_library_node(uuid,uuid,text,uuid,uuid,integer),
 hollowgate_vtt.delete_member_dice_folder(uuid,uuid,uuid,boolean),
 hollowgate_vtt.save_member_custom_die_core(uuid,uuid,uuid,jsonb,boolean),
 hollowgate_vtt.create_member_custom_die_in_folder(uuid,uuid,uuid,jsonb,uuid),
 hollowgate_vtt.create_dice_formula_in_folder(uuid,uuid,text,jsonb,boolean,text,uuid),
 hollowgate_vtt.create_dice_formula_before_library(uuid,uuid,text,jsonb,boolean,text),
 hollowgate_vtt.create_dice_formula(uuid,uuid,text,jsonb,boolean,text),
 hollowgate_vtt.save_member_custom_die(uuid,uuid,uuid,jsonb,boolean) FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_member_dice_folders(uuid,uuid),
 hollowgate_vtt.save_member_dice_folder(uuid,uuid,uuid,boolean,text,text,boolean,uuid),
 hollowgate_vtt.move_member_dice_library_node(uuid,uuid,text,uuid,uuid,integer),
 hollowgate_vtt.delete_member_dice_folder(uuid,uuid,uuid,boolean),
 hollowgate_vtt.create_member_custom_die_in_folder(uuid,uuid,uuid,jsonb,uuid),
 hollowgate_vtt.create_dice_formula_in_folder(uuid,uuid,text,jsonb,boolean,text,uuid),
 hollowgate_vtt.create_dice_formula(uuid,uuid,text,jsonb,boolean,text),
 hollowgate_vtt.save_member_custom_die(uuid,uuid,uuid,jsonb,boolean) TO hollowgate_api_runtime;
COMMIT;
