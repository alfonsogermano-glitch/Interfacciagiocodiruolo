-- Personal standard-dice appearance per campaign member. Mirrors the original
-- campaign+owner+sides rows so styles follow the user across browsers.
BEGIN;
CREATE TABLE hollowgate_vtt.dice_standard_styles(
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
 owner_profile_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE CASCADE,
 sides integer NOT NULL CHECK(sides IN (4,6,8,10,12,20,100)),
 body_color text NOT NULL CHECK(char_length(body_color) BETWEEN 1 AND 64),
 symbol_color text NOT NULL CHECK(char_length(symbol_color) BETWEEN 1 AND 64),
 skin_id text NOT NULL CHECK(skin_id IN('none','fire','ice','lightning','poison','stone','metal','obsidian','arcane')),
 effects_enabled boolean NOT NULL DEFAULT false,
 texture_scale integer NOT NULL CHECK(texture_scale BETWEEN 100 AND 200),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(campaign_id,owner_profile_id,sides)
);
REVOKE ALL ON TABLE hollowgate_vtt.dice_standard_styles FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.list_member_dice_standard_styles(
 p_actor uuid,p_campaign uuid)
RETURNS TABLE(sides integer,body_color text,symbol_color text,skin_id text,
 effects_enabled boolean,texture_scale integer)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.sides,s.body_color,s.symbol_color,s.skin_id,s.effects_enabled,s.texture_scale
 FROM hollowgate_vtt.dice_standard_styles s
 WHERE s.campaign_id=p_campaign AND s.owner_profile_id=p_actor
  AND hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NOT NULL
 ORDER BY s.sides
$$;
CREATE FUNCTION hollowgate_vtt.save_member_dice_standard_styles(
 p_actor uuid,p_campaign uuid,p_styles jsonb)
RETURNS TABLE(sides integer,body_color text,symbol_color text,skin_id text,
 effects_enabled boolean,texture_scale integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
#variable_conflict use_column
DECLARE v_item jsonb;v_count integer:=0;v_seen integer[]:='{}';
BEGIN
 IF p_actor IS NULL OR p_campaign IS NULL OR p_styles IS NULL OR
  jsonb_typeof(p_styles)<>'array' OR jsonb_array_length(p_styles)<>7 OR
  hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS NULL
 THEN RAISE EXCEPTION 'Dice standard styles not authorized' USING ERRCODE='42501';END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_styles) LOOP
  IF jsonb_typeof(v_item)<>'object' OR
   jsonb_typeof(v_item->'sides')<>'number' OR jsonb_typeof(v_item->'bodyColor')<>'string' OR
   jsonb_typeof(v_item->'symbolColor')<>'string' OR jsonb_typeof(v_item->'skinId')<>'string' OR
   jsonb_typeof(v_item->'effectsEnabled')<>'boolean' OR
   jsonb_typeof(v_item->'textureScale')<>'number'
  THEN RAISE EXCEPTION 'Dice standard style invalid' USING ERRCODE='22023';END IF;
  IF (v_item->>'sides')::integer NOT IN (4,6,8,10,12,20,100) OR
   (v_item->>'sides')::integer=ANY(v_seen) OR
   char_length(v_item->>'bodyColor') NOT BETWEEN 1 AND 64 OR
   char_length(v_item->>'symbolColor') NOT BETWEEN 1 AND 64 OR
   v_item->>'skinId' NOT IN('none','fire','ice','lightning','poison','stone','metal','obsidian','arcane') OR
   (v_item->>'textureScale')::integer NOT BETWEEN 100 AND 200
  THEN RAISE EXCEPTION 'Dice standard style invalid' USING ERRCODE='22023';END IF;
  v_seen:=array_append(v_seen,(v_item->>'sides')::integer);
  v_count:=v_count+1;
 END LOOP;
 IF v_count<>7 THEN RAISE EXCEPTION 'Dice standard styles incomplete' USING ERRCODE='22023';END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_styles) LOOP
  INSERT INTO hollowgate_vtt.dice_standard_styles
   (campaign_id,owner_profile_id,sides,body_color,symbol_color,skin_id,effects_enabled,texture_scale,updated_at)
  VALUES(p_campaign,p_actor,(v_item->>'sides')::integer,
   v_item->>'bodyColor',v_item->>'symbolColor',v_item->>'skinId',
   (v_item->>'effectsEnabled')::boolean,(v_item->>'textureScale')::integer,now())
  ON CONFLICT(campaign_id,owner_profile_id,sides) DO UPDATE SET
   body_color=EXCLUDED.body_color,symbol_color=EXCLUDED.symbol_color,
   skin_id=EXCLUDED.skin_id,effects_enabled=EXCLUDED.effects_enabled,
   texture_scale=EXCLUDED.texture_scale,updated_at=now();
 END LOOP;
 RETURN QUERY SELECT s.sides,s.body_color,s.symbol_color,s.skin_id,s.effects_enabled,s.texture_scale
  FROM hollowgate_vtt.dice_standard_styles s
  WHERE s.campaign_id=p_campaign AND s.owner_profile_id=p_actor
  ORDER BY s.sides;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_member_dice_standard_styles(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_member_dice_standard_styles(uuid,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_member_dice_standard_styles(uuid,uuid) TO hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_member_dice_standard_styles(uuid,uuid,jsonb) TO hollowgate_api_runtime;
COMMIT;
