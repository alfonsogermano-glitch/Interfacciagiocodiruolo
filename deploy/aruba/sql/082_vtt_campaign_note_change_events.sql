-- Campaign Notes and folders use the existing post-commit, payload-free
-- campaign invalidation channel. The authenticated SSE stream rechecks
-- membership; no Note content or private metadata enters NOTIFY.
BEGIN;
CREATE TRIGGER campaign_changed_notes AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.campaign_notes FOR EACH ROW
 EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
CREATE TRIGGER campaign_changed_note_folders AFTER INSERT OR UPDATE OR DELETE
 ON hollowgate_vtt.campaign_note_folders FOR EACH ROW
 EXECUTE FUNCTION hollowgate_vtt.notify_campaign_change();
COMMIT;
