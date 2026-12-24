-- Read-only post-migration verification for the isolated Session candidate.
-- Prints "key|value" lines that are compared byte-for-byte with
-- expected-schema.txt. It never writes to the database.
-- Run with: psql -X -At -F '|'
SELECT 'auth_functions', count(*)::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'hollowgate_auth'
UNION ALL
SELECT 'auth_tables', count(*)::text
  FROM information_schema.tables WHERE table_schema = 'hollowgate_auth'
UNION ALL
SELECT 'grant_member_role', has_function_privilege(
  'hollowgate_auth_staging_app',
  'hollowgate_vtt.campaign_member_role(uuid,uuid)', 'EXECUTE')::text
UNION ALL
SELECT 'grant_save_if_rev', has_function_privilege(
  'hollowgate_auth_staging_app',
  'hollowgate_vtt.save_member_campaign_note_if_revision(uuid,uuid,uuid,bigint,text,jsonb,integer,text)',
  'EXECUTE')::text
UNION ALL
SELECT 'grant_table_notes_select', has_table_privilege(
  'hollowgate_auth_staging_app', 'hollowgate_vtt.campaign_notes', 'SELECT')::text
UNION ALL
SELECT 'grant_table_users_select', has_table_privilege(
  'hollowgate_auth_staging_app', 'hollowgate_auth.users', 'SELECT')::text
-- The active staging database currently lacks 035's activation helper
-- (measured on the real database), so the clone faithfully lacks it too.
-- This row makes the known gap explicit: it turns red if staging is fixed
-- later and the expectation must be revisited. Password reset is not part of
-- the Session; the gap is a pre-existing staging issue to fix separately.
UNION ALL
SELECT 'oauth_identity_blocked_present',
  (to_regprocedure('hollowgate_auth.oauth_identity_blocked(text,text)') IS NOT NULL)::text
UNION ALL
SELECT 'pending_reset_activation_present',
  (to_regprocedure('hollowgate_auth.activate_pending_reset_user(uuid)') IS NOT NULL)::text
UNION ALL
SELECT 'register_local_user_present',
  (to_regprocedure('hollowgate_auth.register_local_user(text,text,text,bytea)') IS NOT NULL)::text
UNION ALL
SELECT 'note_revision_col', count(*)::text
  FROM information_schema.columns
  WHERE table_schema = 'hollowgate_vtt' AND table_name = 'campaign_notes'
    AND column_name = 'edit_revision'
UNION ALL
SELECT 'runtime_exec_count', count(*)::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
  WHERE n.nspname IN ('hollowgate_auth','hollowgate_vtt') AND p.prokind = 'f'
    AND acl.grantee = 'hollowgate_api_runtime'::regrole
    AND acl.privilege_type = 'EXECUTE'
UNION ALL
SELECT 'staging_app_memberships', count(*)::text
  FROM pg_auth_members m WHERE m.member = 'hollowgate_auth_staging_app'::regrole
UNION ALL
SELECT 'staging_exec_count', count(*)::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
  WHERE n.nspname IN ('hollowgate_auth','hollowgate_vtt') AND p.prokind = 'f'
    AND acl.grantee = 'hollowgate_auth_staging_app'::regrole
    AND acl.privilege_type = 'EXECUTE'
UNION ALL
SELECT 'vtt_functions', count(*)::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'hollowgate_vtt'
UNION ALL
SELECT 'vtt_relations', count(*)::text
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'hollowgate_vtt' AND c.relkind IN ('r','p','v','m')
ORDER BY 1;
