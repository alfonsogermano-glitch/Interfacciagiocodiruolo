-- 087: GM PNG/Monster folders inside a campaign plus narrative copy, unassign
-- to the native catalog and complete deletion of entity notes.
-- Additive migration: old narrative read/save functions remain compatible.
BEGIN;

CREATE TABLE hollowgate_vtt.campaign_entity_folders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
 entity_type text NOT NULL CHECK(entity_type IN ('npc','monster')),
 parent_folder_id uuid REFERENCES hollowgate_vtt.campaign_entity_folders(id) ON DELETE SET NULL,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 icon text CHECK(icon IS NULL OR length(icon)<=80),
 position integer NOT NULL DEFAULT 0 CHECK(position BETWEEN 0 AND 10000),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT no_self_entity_folder CHECK(parent_folder_id IS DISTINCT FROM id)
);
CREATE INDEX campaign_entity_folders_by_type
 ON hollowgate_vtt.campaign_entity_folders(campaign_id,entity_type,parent_folder_id,position);
REVOKE ALL ON hollowgate_vtt.campaign_entity_folders FROM PUBLIC,hollowgate_api_runtime;

CREATE TABLE hollowgate_vtt.narrative_content_folder_links (
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('npcs','monsters')),
 entity_id uuid NOT NULL,
 folder_id uuid NOT NULL REFERENCES hollowgate_vtt.campaign_entity_folders(id) ON DELETE CASCADE,
 PRIMARY KEY(campaign_id,kind,entity_id),
 FOREIGN KEY(entity_id,campaign_id,kind)
  REFERENCES hollowgate_vtt.narrative_content_documents(id,campaign_id,kind) ON DELETE CASCADE
);
CREATE INDEX narrative_content_folder_links_by_folder
 ON hollowgate_vtt.narrative_content_folder_links(folder_id,campaign_id);
REVOKE ALL ON hollowgate_vtt.narrative_content_folder_links FROM PUBLIC,hollowgate_api_runtime;

CREATE OR REPLACE FUNCTION hollowgate_vtt.entity_folder_owner_authorized(p_owner uuid,p_campaign uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c
  JOIN hollowgate_auth.users u ON u.id=c.owner_id
  WHERE c.id=p_campaign AND c.owner_id=p_owner AND u.status='active'
   AND u.email_verified_at IS NOT NULL)
$$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.list_owned_entity_folders(
 p_owner uuid,p_campaign uuid,p_entity_type text)
RETURNS TABLE(id uuid,name text,parent_folder_id uuid,icon text,folder_position integer,entity_type text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT f.id,f.name,f.parent_folder_id,f.icon,f.position,f.entity_type
 FROM hollowgate_vtt.campaign_entity_folders f
 WHERE f.campaign_id=p_campaign AND f.entity_type=p_entity_type
  AND p_entity_type IN ('npc','monster')
  AND hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign)
 ORDER BY f.position,f.created_at,f.id LIMIT 500
$$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.create_owned_entity_folder(
 p_owner uuid,p_campaign uuid,p_entity_type text,p_name text,p_parent uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;v_at uuid:=p_parent;v_depth integer:=1;v_position integer;
BEGIN
 IF p_entity_type IS NULL OR p_entity_type NOT IN ('npc','monster')
  OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120
 THEN RAISE EXCEPTION 'Invalid folder input' USING ERRCODE='22023';END IF;
 IF NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 WHILE v_at IS NOT NULL LOOP
  v_depth:=v_depth+1;
  IF v_depth>5 THEN RETURN NULL;END IF;
  SELECT f.parent_folder_id INTO v_at FROM hollowgate_vtt.campaign_entity_folders f
  WHERE f.id=v_at AND f.campaign_id=p_campaign AND f.entity_type=p_entity_type;
  IF NOT FOUND THEN RETURN NULL;END IF;
 END LOOP;
 SELECT count(*) INTO v_position FROM hollowgate_vtt.campaign_entity_folders f
 WHERE f.campaign_id=p_campaign AND f.entity_type=p_entity_type
  AND f.parent_folder_id IS NOT DISTINCT FROM p_parent;
 IF v_position>=500 THEN RAISE EXCEPTION 'Too many folders' USING ERRCODE='22023';END IF;
 INSERT INTO hollowgate_vtt.campaign_entity_folders(campaign_id,entity_type,name,parent_folder_id,position)
 VALUES(p_campaign,p_entity_type,btrim(p_name),p_parent,v_position) RETURNING id INTO v_id;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.update_owned_entity_folder(
 p_owner uuid,p_campaign uuid,p_folder uuid,p_name text,p_parent uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_type text;v_at uuid:=p_parent;v_depth integer:=1;v_max_subtree integer;v_id uuid;
BEGIN
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120
 THEN RAISE EXCEPTION 'Invalid folder name' USING ERRCODE='22023';END IF;
 IF NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 SELECT f.entity_type INTO v_type FROM hollowgate_vtt.campaign_entity_folders f
 WHERE f.id=p_folder AND f.campaign_id=p_campaign FOR UPDATE;
 IF v_type IS NULL THEN RETURN NULL;END IF;
 WHILE v_at IS NOT NULL LOOP
  IF v_at=p_folder THEN RETURN NULL;END IF;
  v_depth:=v_depth+1;
  IF v_depth>5 THEN RETURN NULL;END IF;
  SELECT f.parent_folder_id INTO v_at FROM hollowgate_vtt.campaign_entity_folders f
  WHERE f.id=v_at AND f.campaign_id=p_campaign AND f.entity_type=v_type;
  IF NOT FOUND THEN RETURN NULL;END IF;
 END LOOP;
 WITH RECURSIVE descendants AS (
   SELECT f.id,1 AS depth FROM hollowgate_vtt.campaign_entity_folders f
   WHERE f.id=p_folder
   UNION ALL
   SELECT f.id,d.depth+1 FROM hollowgate_vtt.campaign_entity_folders f
   JOIN descendants d ON f.parent_folder_id=d.id
   WHERE f.campaign_id=p_campaign AND f.entity_type=v_type
 )
 SELECT max(depth) INTO v_max_subtree FROM descendants;
 IF v_depth+v_max_subtree-1>5 THEN RETURN NULL;END IF;
 UPDATE hollowgate_vtt.campaign_entity_folders
 SET name=btrim(p_name),parent_folder_id=p_parent,updated_at=now()
 WHERE id=p_folder AND campaign_id=p_campaign RETURNING id INTO v_id;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.set_owned_entity_folder_presentation(
 p_owner uuid,p_campaign uuid,p_folder uuid,p_icon text,p_position integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;
BEGIN
 IF (p_icon IS NOT NULL AND length(p_icon)>80)
  OR p_position IS NULL OR p_position NOT BETWEEN 0 AND 10000 THEN
  RAISE EXCEPTION 'Invalid folder presentation' USING ERRCODE='22023';END IF;
 UPDATE hollowgate_vtt.campaign_entity_folders f
 SET icon=p_icon,position=p_position,updated_at=now()
 WHERE f.id=p_folder AND f.campaign_id=p_campaign
  AND hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign)
 RETURNING f.id INTO v_id;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.delete_owned_entity_folder(
 p_owner uuid,p_campaign uuid,p_folder uuid,p_cascade boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_type text;v_id uuid;
BEGIN
 IF p_cascade IS NULL THEN RAISE EXCEPTION 'Cascade choice required' USING ERRCODE='22023';END IF;
 IF NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 SELECT f.id,f.entity_type INTO v_id,v_type FROM hollowgate_vtt.campaign_entity_folders f
 WHERE f.id=p_folder AND f.campaign_id=p_campaign FOR UPDATE;
 IF v_id IS NULL THEN RETURN NULL;END IF;
 IF p_cascade THEN
  WITH RECURSIVE subtree(id) AS (
   SELECT f.id FROM hollowgate_vtt.campaign_entity_folders f
   WHERE f.id=p_folder AND f.campaign_id=p_campaign
   UNION ALL
   SELECT f.id FROM hollowgate_vtt.campaign_entity_folders f
   JOIN subtree s ON f.parent_folder_id=s.id
   WHERE f.campaign_id=p_campaign AND f.entity_type=v_type
  ), doomed AS (
   SELECT l.campaign_id,l.kind,l.entity_id FROM hollowgate_vtt.narrative_content_folder_links l
   JOIN subtree s ON s.id=l.folder_id WHERE l.campaign_id=p_campaign
  ), deleted_notes AS (
   DELETE FROM hollowgate_vtt.narrative_entity_notes n USING doomed d
   WHERE n.campaign_id=d.campaign_id AND n.kind=d.kind AND n.entity_id=d.entity_id
   RETURNING n.id
  )
  DELETE FROM hollowgate_vtt.narrative_content_documents doc USING doomed d
  WHERE doc.id=d.entity_id AND doc.campaign_id=d.campaign_id AND doc.kind=d.kind;
  WITH RECURSIVE subtree(id) AS (
   SELECT f.id FROM hollowgate_vtt.campaign_entity_folders f
   WHERE f.id=p_folder AND f.campaign_id=p_campaign
   UNION ALL
   SELECT f.id FROM hollowgate_vtt.campaign_entity_folders f
   JOIN subtree s ON f.parent_folder_id=s.id
   WHERE f.campaign_id=p_campaign AND f.entity_type=v_type
  )
  DELETE FROM hollowgate_vtt.campaign_entity_folders f WHERE f.id IN(SELECT id FROM subtree);
 ELSE
  DELETE FROM hollowgate_vtt.campaign_entity_folders f
  WHERE f.id=p_folder AND f.campaign_id=p_campaign;
 END IF;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.list_owned_narrative_folder_links(
 p_owner uuid,p_campaign uuid,p_kind text)
RETURNS TABLE(entity_id uuid,folder_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT l.entity_id,l.folder_id FROM hollowgate_vtt.narrative_content_folder_links l
 WHERE l.campaign_id=p_campaign AND l.kind=p_kind AND p_kind IN ('npcs','monsters')
  AND hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign)
 ORDER BY l.entity_id LIMIT 1000
$$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.assign_owned_narrative_folder(
 p_owner uuid,p_campaign uuid,p_kind text,p_entity uuid,p_folder uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_type text;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('npcs','monsters')
  OR NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.narrative_content_documents d
  WHERE d.id=p_entity AND d.campaign_id=p_campaign AND d.kind=p_kind) THEN RETURN NULL;END IF;
 IF p_folder IS NULL THEN
  DELETE FROM hollowgate_vtt.narrative_content_folder_links l
  WHERE l.campaign_id=p_campaign AND l.kind=p_kind AND l.entity_id=p_entity;
  RETURN p_entity;
 END IF;
 v_type:=CASE p_kind WHEN 'npcs' THEN 'npc' ELSE 'monster' END;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_entity_folders f
  WHERE f.id=p_folder AND f.campaign_id=p_campaign AND f.entity_type=v_type) THEN RETURN NULL;END IF;
 INSERT INTO hollowgate_vtt.narrative_content_folder_links(campaign_id,kind,entity_id,folder_id)
 VALUES(p_campaign,p_kind,p_entity,p_folder)
 ON CONFLICT(campaign_id,kind,entity_id) DO UPDATE SET folder_id=EXCLUDED.folder_id;
 RETURN p_entity;
END $$;

-- Copy one PNG/Monster into another campaign owned by the same actor.
-- Chapter/Scene placement and folder membership are campaign-local and are
-- deliberately not copied; referenced visual assets are cloned so the target
-- campaign never points at source-campaign binaries.
CREATE OR REPLACE FUNCTION hollowgate_vtt.copy_owned_narrative_content(
 p_owner uuid,p_source_campaign uuid,p_kind text,p_id uuid,p_target_campaign uuid,p_new_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_payload jsonb;v_key text;v_value text;v_url text;v_match text[];
 v_old_asset uuid;v_new_asset uuid;v_asset record;v_asset_map jsonb:='{}'::jsonb;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('npcs','monsters') OR p_new_id IS NULL
  OR NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_source_campaign)
  OR NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_target_campaign)
  OR p_source_campaign=p_target_campaign THEN RETURN NULL;END IF;
 SELECT d.payload INTO v_payload FROM hollowgate_vtt.narrative_content_documents d
 WHERE d.id=p_id AND d.campaign_id=p_source_campaign AND d.kind=p_kind FOR SHARE;
 IF NOT FOUND THEN RETURN NULL;END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.narrative_content_documents d WHERE d.id=p_new_id) THEN
  RETURN NULL;END IF;
 v_payload:=v_payload || jsonb_build_object('id',p_new_id,'campaignId',p_target_campaign);
 v_payload:=v_payload - 'chapterId' - 'sceneId' - 'environmentId' - 'mapLocationId' - 'folderId';
 FOREACH v_key IN ARRAY ARRAY['portraitImageUrl','portraitSourceImageUrl','coverImageUrl','imageUrl'] LOOP
  v_url:=v_payload->>v_key;
  IF v_url IS NULL OR v_url='' THEN CONTINUE;END IF;
  v_match:=regexp_match(v_url,'^/vtt/campaigns/([0-9a-fA-F-]{36})/visual-assets/([0-9a-fA-F-]{36})/content$');
  IF v_match IS NULL OR lower(v_match[1])<>p_source_campaign::text THEN
   v_payload:=v_payload - v_key;CONTINUE;
  END IF;
  v_old_asset:=lower(v_match[2])::uuid;
  IF v_asset_map ? v_old_asset::text THEN
   v_new_asset:=(v_asset_map->>v_old_asset::text)::uuid;
  ELSE
   SELECT a.name,a.asset_type,a.source_mime,a.source_data,a.thumbnail_mime,a.thumbnail_data
    INTO v_asset FROM hollowgate_vtt.visual_assets a
    WHERE a.id=v_old_asset AND a.campaign_id=p_source_campaign;
   IF NOT FOUND THEN v_new_asset:=NULL;
   ELSE
    v_new_asset:=gen_random_uuid();
    INSERT INTO hollowgate_vtt.visual_assets
     (id,campaign_id,name,asset_type,source_mime,source_data,thumbnail_mime,thumbnail_data)
    VALUES(v_new_asset,p_target_campaign,v_asset.name,v_asset.asset_type,v_asset.source_mime,
     v_asset.source_data,v_asset.thumbnail_mime,v_asset.thumbnail_data);
    v_asset_map:=v_asset_map || jsonb_build_object(v_old_asset::text,v_new_asset::text);
   END IF;
  END IF;
  IF v_new_asset IS NULL THEN v_payload:=v_payload - v_key;
  ELSE v_payload:=jsonb_set(v_payload,ARRAY[v_key],
   to_jsonb(format('/vtt/campaigns/%s/visual-assets/%s/content',p_target_campaign,v_new_asset)));
  END IF;
 END LOOP;
 FOREACH v_key IN ARRAY ARRAY['portraitAssetId','portraitFrameAssetId','coverFrameAssetId'] LOOP
  v_value:=v_payload->>v_key;
  IF v_value IS NULL OR v_value='' OR v_value='__none__' THEN CONTINUE;END IF;
  IF v_value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   v_payload:=v_payload - v_key;CONTINUE;
  END IF;
  v_old_asset:=lower(v_value)::uuid;
  IF v_asset_map ? v_old_asset::text THEN
   v_new_asset:=(v_asset_map->>v_old_asset::text)::uuid;
  ELSE
   SELECT a.name,a.asset_type,a.source_mime,a.source_data,a.thumbnail_mime,a.thumbnail_data
    INTO v_asset FROM hollowgate_vtt.visual_assets a
    WHERE a.id=v_old_asset AND a.campaign_id=p_source_campaign;
   IF NOT FOUND THEN v_new_asset:=NULL;
   ELSE
    v_new_asset:=gen_random_uuid();
    INSERT INTO hollowgate_vtt.visual_assets
     (id,campaign_id,name,asset_type,source_mime,source_data,thumbnail_mime,thumbnail_data)
    VALUES(v_new_asset,p_target_campaign,v_asset.name,v_asset.asset_type,v_asset.source_mime,
     v_asset.source_data,v_asset.thumbnail_mime,v_asset.thumbnail_data);
    v_asset_map:=v_asset_map || jsonb_build_object(v_old_asset::text,v_new_asset::text);
   END IF;
  END IF;
  IF v_new_asset IS NULL THEN v_payload:=v_payload - v_key;
  ELSE v_payload:=jsonb_set(v_payload,ARRAY[v_key],to_jsonb(v_new_asset::text));
  END IF;
 END LOOP;
 INSERT INTO hollowgate_vtt.narrative_content_documents(id,campaign_id,kind,payload)
 VALUES(p_new_id,p_target_campaign,p_kind,v_payload);
 RETURN p_new_id;
END $$;

-- Move a PNG/Monster out of its campaign into the owner's native catalog.
-- Preserves notes and valid bounded media; strips campaign-local placement.
CREATE OR REPLACE FUNCTION hollowgate_vtt.unassign_owned_narrative_content(
 p_owner uuid,p_campaign uuid,p_kind text,p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_payload jsonb;v_data jsonb;v_name text;v_ruleset text;v_new_id uuid;
 v_campaign_ruleset text;v_role text;v_key text;v_url text;v_match text[];v_asset record;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('npcs','monsters')
  OR NOT hollowgate_vtt.entity_folder_owner_authorized(p_owner,p_campaign) THEN RETURN NULL;END IF;
 SELECT d.payload INTO v_payload FROM hollowgate_vtt.narrative_content_documents d
 WHERE d.id=p_id AND d.campaign_id=p_campaign AND d.kind=p_kind FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL;END IF;
 v_name:=btrim(coalesce(v_payload->>'name',''));
 IF v_name='' OR length(v_name)>500 THEN RETURN NULL;END IF;
 SELECT c.ruleset INTO v_campaign_ruleset FROM hollowgate_vtt.campaigns c WHERE c.id=p_campaign;
 v_ruleset:=coalesce(nullif(v_payload->>'ruleset',''),v_campaign_ruleset);
 IF v_ruleset IS NOT NULL AND v_ruleset NOT IN ('hsc','dnd5e','pathfinder','coc7e','cocclassic','custom') THEN
  v_ruleset:=NULL;
 END IF;
 v_data:=v_payload - ARRAY['id','kind','name','ruleset','ownerId','ownerProfileId','owner_id','owner_profile_id',
  'campaignId','campaign_id','revision','createdAt','updatedAt','status','sourceRecord','sourceCampaignId',
  'availableForPlayers','claimableOrigin','originalOwnerProfileId','chapterId','sceneId','environmentId',
  'mapLocationId','folderId','portraitImageUrl','portraitSourceImageUrl','coverImageUrl','imageUrl',
  'portraitAssetId','portraitFrameAssetId','coverFrameAssetId'];
 IF octet_length(v_data::text)>100000 THEN
  RAISE EXCEPTION 'Narrative content too large for catalog' USING ERRCODE='22023';
 END IF;
 INSERT INTO hollowgate_vtt.catalog_entities(kind,owner_id,name,ruleset,data)
 VALUES(p_kind,p_owner,v_name,v_ruleset,v_data) RETURNING id INTO v_new_id;
 FOR v_role,v_key IN SELECT * FROM (VALUES
  ('portrait','portraitImageUrl'),('source','portraitSourceImageUrl'),('cover','coverImageUrl')
 ) AS m(role,key) LOOP
  v_url:=v_payload->>v_key;
  IF v_url IS NULL OR v_url='' THEN CONTINUE;END IF;
  v_match:=regexp_match(v_url,'^/vtt/campaigns/([0-9a-fA-F-]{36})/visual-assets/([0-9a-fA-F-]{36})/content$');
  IF v_match IS NULL OR lower(v_match[1])<>p_campaign::text THEN CONTINUE;END IF;
  SELECT a.source_mime,a.source_data INTO v_asset FROM hollowgate_vtt.visual_assets a
   WHERE a.id=lower(v_match[2])::uuid AND a.campaign_id=p_campaign;
  IF NOT FOUND THEN CONTINUE;END IF;
  IF v_asset.source_mime NOT IN ('image/png','image/jpeg','image/webp') THEN CONTINUE;END IF;
  IF octet_length(v_asset.source_data)<12
   OR (v_role='portrait' AND octet_length(v_asset.source_data)>524288)
   OR octet_length(v_asset.source_data)>2097152 THEN CONTINUE;END IF;
  INSERT INTO hollowgate_vtt.catalog_entity_media(kind,entity_id,role,mime_type,bytes)
  VALUES(p_kind,v_new_id,v_role,v_asset.source_mime,v_asset.source_data);
 END LOOP;
 INSERT INTO hollowgate_vtt.catalog_entity_notes
  (id,kind,entity_id,created_by,tab_name,content,content_rich,position,hidden,visibility,tab_order,created_at,updated_at)
 SELECT n.id,p_kind,v_new_id,p_owner,n.tab_name,n.content,n.content_rich,n.position,n.hidden,n.visibility,
  CASE WHEN n.tab_order IS NOT NULL AND octet_length(n.tab_order::text)<=4100 THEN n.tab_order ELSE NULL END,
  n.created_at,n.updated_at
 FROM hollowgate_vtt.narrative_entity_notes n
 WHERE n.campaign_id=p_campaign AND n.kind=p_kind AND n.entity_id=p_id
  AND n.status='active' AND n.parent_note_id IS NULL;
 INSERT INTO hollowgate_vtt.catalog_entity_notes
  (id,kind,entity_id,parent_note_id,created_by,tab_name,content,content_rich,position,hidden,visibility,tab_order,created_at,updated_at)
 SELECT n.id,p_kind,v_new_id,n.parent_note_id,p_owner,n.tab_name,n.content,n.content_rich,n.position,n.hidden,n.visibility,
  CASE WHEN n.tab_order IS NOT NULL AND octet_length(n.tab_order::text)<=4100 THEN n.tab_order ELSE NULL END,
  n.created_at,n.updated_at
 FROM hollowgate_vtt.narrative_entity_notes n
 JOIN hollowgate_vtt.narrative_entity_notes parent ON parent.id=n.parent_note_id
 WHERE n.campaign_id=p_campaign AND n.kind=p_kind AND n.entity_id=p_id
  AND n.status='active' AND n.parent_note_id IS NOT NULL
  AND parent.campaign_id=p_campaign AND parent.kind=p_kind AND parent.entity_id=p_id
  AND parent.status='active' AND parent.parent_note_id IS NULL;
 DELETE FROM hollowgate_vtt.narrative_entity_notes n
 WHERE n.campaign_id=p_campaign AND n.kind=p_kind AND n.entity_id=p_id;
 DELETE FROM hollowgate_vtt.narrative_content_documents d
 WHERE d.id=p_id AND d.campaign_id=p_campaign AND d.kind=p_kind;
 RETURN v_new_id;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.delete_owned_narrative_content(
 p_owner uuid,p_campaign uuid,p_kind text,p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;BEGIN
 IF NOT hollowgate_vtt.narrative_content_owner_authorized(p_owner,p_campaign)
  OR p_kind NOT IN ('npcs','monsters','clues','events') THEN RETURN NULL;END IF;
 DELETE FROM hollowgate_vtt.narrative_entity_notes n
 WHERE n.campaign_id=p_campaign AND n.kind=p_kind AND n.entity_id=p_id;
 DELETE FROM hollowgate_vtt.narrative_content_documents d
 WHERE d.id=p_id AND d.campaign_id=p_campaign AND d.kind=p_kind RETURNING d.id INTO v_id;
 RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION
 hollowgate_vtt.entity_folder_owner_authorized(uuid,uuid),
 hollowgate_vtt.list_owned_entity_folders(uuid,uuid,text),
 hollowgate_vtt.create_owned_entity_folder(uuid,uuid,text,text,uuid),
 hollowgate_vtt.update_owned_entity_folder(uuid,uuid,uuid,text,uuid),
 hollowgate_vtt.set_owned_entity_folder_presentation(uuid,uuid,uuid,text,integer),
 hollowgate_vtt.delete_owned_entity_folder(uuid,uuid,uuid,boolean),
 hollowgate_vtt.list_owned_narrative_folder_links(uuid,uuid,text),
 hollowgate_vtt.assign_owned_narrative_folder(uuid,uuid,text,uuid,uuid),
 hollowgate_vtt.copy_owned_narrative_content(uuid,uuid,text,uuid,uuid,uuid),
 hollowgate_vtt.unassign_owned_narrative_content(uuid,uuid,text,uuid)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 hollowgate_vtt.entity_folder_owner_authorized(uuid,uuid),
 hollowgate_vtt.list_owned_entity_folders(uuid,uuid,text),
 hollowgate_vtt.create_owned_entity_folder(uuid,uuid,text,text,uuid),
 hollowgate_vtt.update_owned_entity_folder(uuid,uuid,uuid,text,uuid),
 hollowgate_vtt.set_owned_entity_folder_presentation(uuid,uuid,uuid,text,integer),
 hollowgate_vtt.delete_owned_entity_folder(uuid,uuid,uuid,boolean),
 hollowgate_vtt.list_owned_narrative_folder_links(uuid,uuid,text),
 hollowgate_vtt.assign_owned_narrative_folder(uuid,uuid,text,uuid,uuid),
 hollowgate_vtt.copy_owned_narrative_content(uuid,uuid,text,uuid,uuid,uuid),
 hollowgate_vtt.unassign_owned_narrative_content(uuid,uuid,text,uuid)
TO hollowgate_api_runtime;
COMMIT;
