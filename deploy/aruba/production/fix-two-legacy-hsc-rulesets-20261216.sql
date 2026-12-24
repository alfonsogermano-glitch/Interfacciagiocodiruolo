BEGIN;
DO $$
DECLARE
  first_row hollowgate_vtt.character_drafts;
  second_row hollowgate_vtt.character_drafts;
BEGIN
  SELECT * INTO first_row FROM hollowgate_vtt.character_drafts
  WHERE id='ea4ebf78-8ab6-4e92-a533-616aa28b9039' FOR UPDATE;
  SELECT * INTO second_row FROM hollowgate_vtt.character_drafts
  WHERE id='f1792b8e-8265-4756-8436-698e36fdea8e' FOR UPDATE;
  IF first_row.id IS NULL OR second_row.id IS NULL
     OR first_row.name IS DISTINCT FROM 'sdf'
     OR second_row.name IS DISTINCT FROM 'Copia di safSFSD'
     OR first_row.ruleset IS NOT NULL OR second_row.ruleset IS NOT NULL
     OR first_row.campaign_id IS NOT NULL OR second_row.campaign_id IS NOT NULL
     OR first_row.status <> 'active' OR second_row.status <> 'active'
     OR first_row.revision <> 2 OR second_row.revision <> 2
     OR first_row.logical_owner_id IS DISTINCT FROM second_row.logical_owner_id
     OR first_row.owner_id IS DISTINCT FROM second_row.owner_id
  THEN RAISE EXCEPTION 'Preflight failed: target character changed'; END IF;
  UPDATE hollowgate_vtt.character_drafts
  SET ruleset='hsc',revision=revision+1,updated_at=clock_timestamp()
  WHERE id IN (first_row.id,second_row.id);
  IF (SELECT count(*) FROM hollowgate_vtt.character_drafts
      WHERE id IN (first_row.id,second_row.id) AND ruleset='hsc' AND revision=3) <> 2
  THEN RAISE EXCEPTION 'Ruleset update not confirmed'; END IF;
END $$;
COMMIT;
