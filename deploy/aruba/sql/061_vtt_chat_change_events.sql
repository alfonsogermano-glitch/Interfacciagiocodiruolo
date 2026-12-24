-- Post-commit invalidation only: never publish message bodies or dice payloads.
BEGIN;
CREATE FUNCTION hollowgate_vtt.notify_chat_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE previous jsonb;current_row jsonb;scope_id uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN previous:=to_jsonb(OLD);END IF;
 IF TG_OP<>'DELETE' THEN current_row:=to_jsonb(NEW);END IF;
 IF TG_TABLE_NAME='campaign_chat_messages' THEN
  FOR scope_id IN SELECT DISTINCT value::uuid
   FROM (VALUES(previous->>'campaign_id'),(current_row->>'campaign_id')) scopes(value)
   WHERE value IS NOT NULL
  LOOP
   PERFORM pg_catalog.pg_notify('hollowgate_chat_changed',scope_id::text);
  END LOOP;
 ELSE
  -- Private events go only to sender/recipient subscriptions, not the room.
  FOR scope_id IN SELECT DISTINCT value::uuid FROM (VALUES
   (previous->>'sender_id'),(previous->>'recipient_id'),
   (current_row->>'sender_id'),(current_row->>'recipient_id')) scopes(value)
   WHERE value IS NOT NULL
  LOOP
   PERFORM pg_catalog.pg_notify('hollowgate_private_chat_changed',scope_id::text);
  END LOOP;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.notify_chat_change() FROM PUBLIC,hollowgate_api_runtime;
CREATE TRIGGER public_chat_changed AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.campaign_chat_messages FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_chat_change();
CREATE TRIGGER private_chat_changed AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.private_chat_messages FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_chat_change();
COMMIT;
