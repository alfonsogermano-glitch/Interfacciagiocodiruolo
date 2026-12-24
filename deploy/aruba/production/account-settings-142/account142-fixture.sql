-- Disposable clone ONLY. Never apply to the production database.
DO $$ BEGIN
 IF current_database() NOT LIKE 'hg_account142_%' THEN
  RAISE EXCEPTION 'Disposable account-settings clone required';
 END IF;
END $$;
-- Make the fixture the only administrator so the final-admin guard is deterministic.
UPDATE hollowgate_auth.user_roles SET role='standard' WHERE role='admin';
INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at)
VALUES
 ('a1420000-0000-4000-8000-000000000001','account142-admin@fixture.invalid','Account QA Admin','active',now()),
 ('a1420000-0000-4000-8000-000000000002','account142-other@fixture.invalid','Account QA Other','active',now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO hollowgate_auth.user_roles(user_id,role) VALUES
 ('a1420000-0000-4000-8000-000000000001','admin'),
 ('a1420000-0000-4000-8000-000000000002','standard')
ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role;
INSERT INTO hollowgate_auth.password_credentials(user_id,password_hash) VALUES(
 'a1420000-0000-4000-8000-000000000001',
 '$argon2id$v=19$m=19456,t=2,p=1$RbIkansPI+dV4nTKsU15Gg$37CeJDRVqg0HBLYbFvtwMtqvPMPvYf2g9CxG+nVWW6M')
ON CONFLICT (user_id) DO UPDATE SET password_hash=EXCLUDED.password_hash,changed_at=now();
INSERT INTO hollowgate_auth.sessions(user_id,token_hash,expires_at) VALUES
 ('a1420000-0000-4000-8000-000000000001',decode('412dc46cc9e3cb26f29f7c1415c556349af62904c5d15b0a2d8cfdc5cfa22b34','hex'),now()+interval '30 minutes'),
 ('a1420000-0000-4000-8000-000000000001',decode('942014af03195c97fc8a6121a03e1660b89027a538325a101eba426dacd7e587','hex'),now()+interval '30 minutes'),
 ('a1420000-0000-4000-8000-000000000002',decode('391ab01bf8d16cd248fe06202b6e6dfc149cb16c96d6163b34ec399297ab765b','hex'),now()+interval '30 minutes')
ON CONFLICT (token_hash) DO NOTHING;
