-- A claimant may release a GM sheet, but cannot archive the GM's sheet.
-- No existing character, claim, assignment or membership rows are changed.
BEGIN;
DO $guard$
DECLARE v_fn text;v_old text;v_new text;
BEGIN
 v_fn:=pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure);
 v_old:='UPDATE hollowgate_vtt.character_drafts SET status=''archived''';
 v_new:='IF v_entry.original_owner_id IS NOT NULL AND v_entry.owner_id<>p_actor
  AND v_entry.claimable_origin THEN
  RAISE EXCEPTION ''Claimed character archive is not authorized'' USING ERRCODE=''42501'';
 END IF;
 UPDATE hollowgate_vtt.character_drafts SET status=''archived''';
 IF position(v_old IN v_fn)=0 THEN RAISE EXCEPTION 'Claim archive contract changed';END IF;
 EXECUTE replace(v_fn,v_old,v_new);
END $guard$;
COMMIT;
