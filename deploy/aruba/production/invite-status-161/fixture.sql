-- Disposable clone only; never use on production.
DO $$ BEGIN
 IF current_database() NOT LIKE 'hg_invite161_%' THEN
  RAISE EXCEPTION 'Disposable invite-status clone required';
 END IF;
END $$;
INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at)
VALUES
 ('a1610000-0000-4000-8000-000000000001','owner161@fixture.invalid','Owner 161','active',now()),
 ('a1610000-0000-4000-8000-000000000002','overlap161@fixture.invalid','Sovrapposto 161','active',now())
ON CONFLICT(id) DO NOTHING;
INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,description,ruleset)
VALUES('a1610000-0000-4000-8000-000000000010',
 'a1610000-0000-4000-8000-000000000001','Campagna 161','Fixture','hsc')
ON CONFLICT(id) DO NOTHING;
INSERT INTO hollowgate_vtt.campaign_members(campaign_id,user_id,member_role,status)
VALUES('a1610000-0000-4000-8000-000000000010',
 'a1610000-0000-4000-8000-000000000002','player','active')
ON CONFLICT(campaign_id,user_id) DO UPDATE SET status='active';
INSERT INTO hollowgate_vtt.campaign_targeted_invites(campaign_id,owner_id,invitee_id,status)
VALUES('a1610000-0000-4000-8000-000000000010',
 'a1610000-0000-4000-8000-000000000001',
 'a1610000-0000-4000-8000-000000000002','pending')
ON CONFLICT(campaign_id,invitee_id) DO UPDATE SET status='pending';
