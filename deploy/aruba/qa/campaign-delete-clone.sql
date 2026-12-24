BEGIN;
DO $$
DECLARE
 gm uuid := '4a3465ec-47d7-4021-9f0d-e70da8cbd001';
 other uuid := '5a3465ec-47d7-4021-9f0d-e70da8cbd001';
 target uuid; survivor uuid; personal uuid; campaign_name text;
 BEGIN
  SELECT c.id,c.name INTO target,campaign_name FROM hollowgate_vtt.campaigns c WHERE c.owner_id=gm ORDER BY c.created_at LIMIT 1;
  SELECT id INTO survivor FROM hollowgate_vtt.campaigns WHERE owner_id=gm AND id<>target ORDER BY created_at LIMIT 1;
  IF target IS NULL OR survivor IS NULL OR campaign_name IS NULL THEN
   RAISE EXCEPTION 'Fixture campaigns insufficient';
  END IF;
  INSERT INTO hollowgate_vtt.character_drafts(campaign_id,owner_id,name,status,sheet_data)
   VALUES(target,other,'PG personale QA', 'active', '{}'::jsonb) RETURNING id INTO personal;
  IF hollowgate_vtt.delete_owned_campaign(other,target,campaign_name) IS NOT NULL THEN
   RAISE EXCEPTION 'Non-owner was allowed to delete';
  END IF;
  IF hollowgate_vtt.delete_owned_campaign(gm,target,campaign_name||' ' ) IS NOT NULL THEN
   RAISE EXCEPTION 'Wrong confirmation was accepted';
  END IF;
  IF hollowgate_vtt.delete_owned_campaign(gm,target,campaign_name) IS DISTINCT FROM target THEN
   RAISE EXCEPTION 'Valid deletion was refused';
  END IF;
  IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=target) THEN
   RAISE EXCEPTION 'Campaign still exists';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts WHERE id=personal
   AND campaign_id='00000000-0000-4000-8000-000000000001' AND status='archived') THEN
   RAISE EXCEPTION 'Personal character was not detached and archived';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=survivor) THEN
   RAISE EXCEPTION 'Another campaign was modified';
  END IF;
  RAISE NOTICE 'CAMPAIGN_DELETE_CLONE_OK: authorization, exact name, detach, deletion';
 END $$;
ROLLBACK;
