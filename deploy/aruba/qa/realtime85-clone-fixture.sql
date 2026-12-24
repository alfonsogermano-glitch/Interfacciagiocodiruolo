-- Disposable clone ONLY. Never apply to the production database.
DO $$ BEGIN
 IF current_database() NOT LIKE 'hg_realtime85_%' THEN
  RAISE EXCEPTION 'Disposable realtime clone required';
 END IF;
END $$;
INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at)
VALUES
 ('a8500000-0000-4000-8000-000000000001','realtime85-gm@fixture.invalid','Realtime QA GM','active',now()),
 ('a8500000-0000-4000-8000-000000000002','realtime85-player@fixture.invalid','Realtime QA Player','active',now());
INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset)
VALUES('a8500000-0000-4000-8000-000000000003','a8500000-0000-4000-8000-000000000001','Realtime QA','hsc');
SELECT hollowgate_vtt.set_campaign_membership(
 'a8500000-0000-4000-8000-000000000001','a8500000-0000-4000-8000-000000000003',
 'a8500000-0000-4000-8000-000000000002','player',true);
