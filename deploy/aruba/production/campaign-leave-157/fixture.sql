-- Clone only. Never apply this fixture to production.
DO $$ BEGIN
 IF current_database() NOT LIKE 'hg_tinvites157_%' THEN
  RAISE EXCEPTION 'Disposable targeted-invites clone required';
 END IF;
END $$;
INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at)
VALUES
 ('a1570000-0000-4000-8000-000000000001','owner157@fixture.invalid','Owner 157','active',now()),
 ('a1570000-0000-4000-8000-000000000002','invitee157@fixture.invalid','Invitato 157','active',now()),
 ('a1570000-0000-4000-8000-000000000003','stranger157@fixture.invalid','Altro 157','active',now())
ON CONFLICT(id) DO NOTHING;
INSERT INTO hollowgate_auth.sessions(user_id,token_hash,expires_at) VALUES
 ('a1570000-0000-4000-8000-000000000001',decode('942014af03195c97fc8a6121a03e1660b89027a538325a101eba426dacd7e587','hex'),now()+interval '30 minutes'),
 ('a1570000-0000-4000-8000-000000000002',decode('59ae66da6ed3bbc4459e26cbdb0cfff96cfb74742b386dae8bdd429dfe7b1f9c','hex'),now()+interval '30 minutes'),
 ('a1570000-0000-4000-8000-000000000003',decode('3eb0f8ef9faa01942d4a1b1c2653cbd8e073271fb42bddb4cd607c6d7ee650f9','hex'),now()+interval '30 minutes')
ON CONFLICT(token_hash) DO NOTHING;
INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,description,ruleset)
VALUES('a1570000-0000-4000-8000-000000000010','a1570000-0000-4000-8000-000000000001',
 'Campagna invito 157','Fixture invito indirizzato','hsc')
ON CONFLICT(id) DO NOTHING;
INSERT INTO hollowgate_vtt.character_drafts(id,campaign_id,owner_id,logical_owner_id,name,status,ruleset,sheet_data)
VALUES('a1570000-0000-4000-8000-000000000011',
 'a1570000-0000-4000-8000-000000000010',
 'a1570000-0000-4000-8000-000000000002',
 'a1570000-0000-4000-8000-000000000002',
 'PG personale 157','active','hsc','{"name":"PG personale 157"}'::jsonb)
ON CONFLICT(id) DO NOTHING;
