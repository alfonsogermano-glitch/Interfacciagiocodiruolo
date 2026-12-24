-- Privacy belongs to the Note author, not to a privileged content editor.
-- Replaces routines only; no existing Note is rewritten or normalized.
BEGIN;
CREATE OR REPLACE FUNCTION hollowgate_vtt.save_member_campaign_note(
 p_actor uuid,p_campaign uuid,p_note uuid,p_title text,
 p_rich jsonb,p_position integer,p_visibility text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_role text;v_id uuid;
BEGIN
 -- privacy-author-only-043
 IF p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 1 AND 120
  OR(p_rich IS NOT NULL AND(jsonb_typeof(p_rich)<>'object' OR octet_length(p_rich::text)>1048576))
  OR p_position IS NULL OR p_position NOT BETWEEN 0 AND 10000
  OR p_visibility IS NULL OR p_visibility NOT IN('private','all')
 THEN RAISE EXCEPTION 'Invalid campaign Note data' USING ERRCODE='22023';END IF;
 v_role:=hollowgate_vtt.campaign_member_role(p_actor,p_campaign);
 IF v_role IS NULL THEN RETURN NULL;END IF;
 UPDATE hollowgate_vtt.campaign_notes n
 SET title=btrim(p_title),content_rich=p_rich,position=p_position,
  visibility=p_visibility,updated_at=now()
 WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.status='active'
  AND(n.scope='shared' OR v_role='gm')
  AND(v_role='gm' OR(n.scope='shared' AND(
   (n.parent_note_id IS NULL AND n.creator_id=p_actor) OR
   (n.parent_note_id IS NOT NULL AND EXISTS(
    SELECT 1 FROM hollowgate_vtt.campaign_notes p
    WHERE p.id=n.parent_note_id AND p.campaign_id=p_campaign AND p.status='active'
     AND p.parent_note_id IS NULL AND p.scope=n.scope AND p.creator_id=p_actor)))))
  AND(n.parent_note_id IS NULL OR EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_notes p
   WHERE p.id=n.parent_note_id AND p.campaign_id=p_campaign AND p.status='active'
    AND p.parent_note_id IS NULL AND p.scope=n.scope))
  -- A GM may still edit permitted content, but not change someone else's
  -- privacy. A stale whole-document save must fail rather than override it.
  AND(p_visibility=n.visibility OR
   (n.parent_note_id IS NULL AND n.creator_id=p_actor) OR
   (n.parent_note_id IS NOT NULL AND EXISTS(
    SELECT 1 FROM hollowgate_vtt.campaign_notes p
    WHERE p.id=n.parent_note_id AND p.campaign_id=p_campaign AND p.creator_id=p_actor
     AND p.status='active' AND p.parent_note_id IS NULL AND p.scope=n.scope)))
 RETURNING n.id INTO v_id;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.move_gm_campaign_note_scope(
 p_actor uuid,p_campaign uuid,p_note uuid,p_target text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;v_current text;
BEGIN
 -- privacy-author-only-043
 IF p_target IS NULL OR p_target NOT IN('shared','gm')
 THEN RAISE EXCEPTION 'Invalid target Note section' USING ERRCODE='22023';END IF;
 IF hollowgate_vtt.campaign_member_role(p_actor,p_campaign) IS DISTINCT FROM 'gm'
 THEN RETURN NULL;END IF;
 SELECT n.id,n.scope INTO v_id,v_current FROM hollowgate_vtt.campaign_notes n
 WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.creator_id=p_actor
  AND n.status='active' AND n.parent_note_id IS NULL FOR UPDATE;
 IF v_id IS NULL THEN RETURN NULL;END IF;
 IF v_current=p_target THEN RETURN v_id;END IF;
 UPDATE hollowgate_vtt.campaign_notes n
 SET scope=p_target,visibility='private',
  folder_id=NULL,updated_at=now()
 WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.status='active';
 -- Child privacy remains conservative; showing a container is not consent
 -- to publish previously private child documents.
 UPDATE hollowgate_vtt.campaign_notes child
 SET scope=p_target,visibility='private',updated_at=now()
 WHERE child.campaign_id=p_campaign AND child.parent_note_id=p_note AND child.status='active';
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text),
 hollowgate_vtt.move_gm_campaign_note_scope(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text),
 hollowgate_vtt.move_gm_campaign_note_scope(uuid,uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
