-- Account settings: admin-only user listing and role changes.
-- Apply only after a verified clone rehearsal and separate release approval.
BEGIN;
CREATE FUNCTION hollowgate_auth.list_admin_users(p_actor uuid)
RETURNS TABLE(id uuid,email text,display_name text,role text,registered_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.id,u.email,u.display_name,coalesce(r.role,'standard'),u.created_at
 FROM hollowgate_auth.users u
 LEFT JOIN hollowgate_auth.user_roles r ON r.user_id=u.id
 WHERE EXISTS(
  SELECT 1 FROM hollowgate_auth.users actor
  JOIN hollowgate_auth.user_roles ar ON ar.user_id=actor.id AND ar.role='admin'
  WHERE actor.id=p_actor AND actor.status='active' AND actor.email_verified_at IS NOT NULL
 )
 ORDER BY u.created_at DESC,u.id DESC LIMIT 1000
$$;
CREATE FUNCTION hollowgate_auth.set_admin_user_role(p_actor uuid,p_target uuid,p_role text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_current text;v_count integer;
BEGIN
 IF p_role NOT IN ('admin','standard') OR p_role IS NULL THEN
  RAISE EXCEPTION 'Invalid account role' USING ERRCODE='22023';
 END IF;
 -- Serialize all role transitions, including concurrent attempts to remove
 -- different administrators. The runtime has no direct role table writes.
 LOCK TABLE hollowgate_auth.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT EXISTS(
  SELECT 1 FROM hollowgate_auth.users u
  JOIN hollowgate_auth.user_roles r ON r.user_id=u.id AND r.role='admin'
  WHERE u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Admin role required' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_auth.users u WHERE u.id=p_target AND u.status='active') THEN
  RAISE EXCEPTION 'Account unavailable' USING ERRCODE='22023';
 END IF;
 SELECT role INTO v_current FROM hollowgate_auth.user_roles WHERE user_id=p_target;
 IF v_current='admin' AND p_role='standard' THEN
  SELECT count(*) INTO v_count FROM hollowgate_auth.user_roles r
  JOIN hollowgate_auth.users u ON u.id=r.user_id
  WHERE r.role='admin' AND u.status='active' AND u.email_verified_at IS NOT NULL;
  IF v_count<=1 THEN RAISE EXCEPTION 'Cannot remove final administrator' USING ERRCODE='22023';END IF;
 END IF;
 INSERT INTO hollowgate_auth.user_roles(user_id,role) VALUES(p_target,p_role)
 ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role;
 RETURN p_role;
END $$;
REVOKE ALL ON FUNCTION hollowgate_auth.list_admin_users(uuid),
 hollowgate_auth.set_admin_user_role(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.list_admin_users(uuid),
 hollowgate_auth.set_admin_user_role(uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
