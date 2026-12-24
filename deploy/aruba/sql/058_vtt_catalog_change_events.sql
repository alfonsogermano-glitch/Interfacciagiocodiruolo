-- User-scoped catalog invalidation after commit. No historical data changes.
BEGIN;
CREATE FUNCTION hollowgate_vtt.notify_catalog_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE old_row jsonb;new_row jsonb;actor_id uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN old_row:=to_jsonb(OLD);END IF;
 IF TG_OP<>'DELETE' THEN new_row:=to_jsonb(NEW);END IF;
 FOR actor_id IN
  SELECT DISTINCT value::uuid
  FROM (VALUES(old_row->>'owner_id'),(old_row->>'logical_owner_id'),
   (new_row->>'owner_id'),(new_row->>'logical_owner_id')) actors(value)
  WHERE value IS NOT NULL
 LOOP
  PERFORM pg_catalog.pg_notify('hollowgate_catalog_changed',actor_id::text);
 END LOOP;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION hollowgate_vtt.notify_catalog_change() FROM PUBLIC,hollowgate_api_runtime;
CREATE TRIGGER catalog_changed_characters AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.character_drafts FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_catalog_change();
CREATE TRIGGER catalog_changed_native AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.catalog_entities FOR EACH ROW EXECUTE FUNCTION hollowgate_vtt.notify_catalog_change();
COMMIT;
