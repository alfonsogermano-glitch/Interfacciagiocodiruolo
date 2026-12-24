-- Transactional, payload-free invalidation. PostgreSQL delivers NOTIFY only
-- after commit; rolled-back edits never refresh other clients.
BEGIN;
CREATE FUNCTION hollowgate_vtt.notify_campaign_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE before_id uuid;after_id uuid;attached_id uuid;v_character_id uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN before_id:=OLD.campaign_id;END IF;
 IF TG_OP<>'DELETE' THEN after_id:=NEW.campaign_id;END IF;
 IF before_id IS NOT NULL THEN
  PERFORM pg_catalog.pg_notify('hollowgate_campaign_changed',before_id::text);
 END IF;
 IF after_id IS NOT NULL AND after_id IS DISTINCT FROM before_id THEN
  PERFORM pg_catalog.pg_notify('hollowgate_campaign_changed',after_id::text);
 END IF;
 IF TG_TABLE_NAME='character_drafts' THEN
  IF TG_OP='DELETE' THEN v_character_id:=OLD.id;ELSE v_character_id:=NEW.id;END IF;
  SELECT a.campaign_id INTO attached_id
   FROM hollowgate_vtt.personal_character_campaigns a WHERE a.character_id=v_character_id;
  IF attached_id IS NOT NULL AND attached_id IS DISTINCT FROM before_id
   AND attached_id IS DISTINCT FROM after_id THEN
   PERFORM pg_catalog.pg_notify('hollowgate_campaign_changed',attached_id::text);
  END IF;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.notify_campaign_change() FROM PUBLIC,hollowgate_api_runtime;
CREATE TRIGGER campaign_changed_characters AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.character_drafts FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
CREATE TRIGGER campaign_changed_members AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.campaign_members FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
CREATE TRIGGER campaign_changed_assignments AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.character_player_assignments FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
CREATE TRIGGER campaign_changed_claims AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.character_claims FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
CREATE TRIGGER campaign_changed_personal AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.personal_character_campaigns FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
CREATE TRIGGER campaign_changed_narrative AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.narrative_content_documents FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
COMMIT;
