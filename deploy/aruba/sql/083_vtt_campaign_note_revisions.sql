-- Monotonic Note revisions. This migration adds the database contract only;
-- HTTP and UI must switch together before guarded saves are used.
BEGIN;
ALTER TABLE hollowgate_vtt.campaign_notes
 ADD COLUMN edit_revision bigint NOT NULL DEFAULT 0
 CHECK (edit_revision >= 0);

CREATE FUNCTION hollowgate_vtt.bump_campaign_note_revision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF OLD.edit_revision = 9223372036854775807 THEN
  RAISE EXCEPTION 'Note revision exhausted' USING ERRCODE='22003';
 END IF;
 NEW.edit_revision := OLD.edit_revision + 1;
 RETURN NEW;
END $$;
CREATE TRIGGER campaign_note_revision BEFORE UPDATE
 ON hollowgate_vtt.campaign_notes FOR EACH ROW
 EXECUTE FUNCTION hollowgate_vtt.bump_campaign_note_revision();

-- A revision is visible only if the existing member-scoped list would return
-- this exact Note. The runtime role still has no direct table SELECT.
CREATE FUNCTION hollowgate_vtt.member_campaign_note_revision(
 p_actor uuid,p_campaign uuid,p_note uuid)
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT n.edit_revision FROM hollowgate_vtt.campaign_notes n
 WHERE n.id=p_note AND n.campaign_id=p_campaign AND n.status='active'
  AND EXISTS(
   SELECT 1 FROM hollowgate_vtt.list_member_campaign_notes_ui(
    p_actor,p_campaign,n.parent_note_id) visible WHERE visible.id=n.id)
$$;

-- Delegate the full author/GM/privacy, image and dice rules to the existing
-- save routine. If the expected revision is stale, raising rolls back the
-- entire statement, including its triggers, image/dice links and NOTIFY.
-- Taking the row lock before that routine serializes concurrent writers.
CREATE FUNCTION hollowgate_vtt.save_member_campaign_note_if_revision(
 p_actor uuid,p_campaign uuid,p_note uuid,p_expected bigint,
 p_title text,p_rich jsonb,p_position integer,p_visibility text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE before_revision bigint;saved uuid;after_revision bigint;
BEGIN
 IF p_expected IS NULL OR p_expected < 0 THEN
  RAISE EXCEPTION 'Invalid Note revision' USING ERRCODE='22023';
 END IF;
 SELECT n.edit_revision INTO before_revision
  FROM hollowgate_vtt.campaign_notes n
  WHERE n.id=p_note AND n.campaign_id=p_campaign FOR UPDATE;
 saved:=hollowgate_vtt.save_member_campaign_note(
  p_actor,p_campaign,p_note,p_title,p_rich,p_position,p_visibility);
 IF saved IS NULL THEN RETURN NULL;END IF;
 IF before_revision IS DISTINCT FROM p_expected THEN
  RAISE EXCEPTION 'Note revision conflict' USING ERRCODE='HG001';
 END IF;
 SELECT n.edit_revision INTO after_revision FROM hollowgate_vtt.campaign_notes n
  WHERE n.id=p_note AND n.campaign_id=p_campaign;
 RETURN after_revision;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.bump_campaign_note_revision(),
 hollowgate_vtt.member_campaign_note_revision(uuid,uuid,uuid),
 hollowgate_vtt.save_member_campaign_note_if_revision(uuid,uuid,uuid,bigint,text,jsonb,integer,text)
 FROM PUBLIC,hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.member_campaign_note_revision(uuid,uuid,uuid),
 hollowgate_vtt.save_member_campaign_note_if_revision(uuid,uuid,uuid,bigint,text,jsonb,integer,text)
 TO hollowgate_api_runtime;
COMMIT;
