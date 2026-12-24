-- Account suspension is reversible; no account data is removed.
BEGIN;
CREATE FUNCTION hollowgate_auth.list_admin_user_statuses(p_actor uuid)
RETURNS TABLE(user_id uuid,status text) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.id,u.status FROM hollowgate_auth.users u WHERE EXISTS (
  SELECT 1 FROM hollowgate_auth.users actor JOIN hollowgate_auth.user_roles r ON r.user_id=actor.id
  WHERE actor.id=p_actor AND actor.status='active' AND actor.email_verified_at IS NOT NULL AND r.role='admin'
 ) ORDER BY u.created_at DESC,u.id DESC LIMIT 1000
$$;
-- Only an already-linked, provider-authenticated identity can trigger this notice.
CREATE FUNCTION hollowgate_auth.oauth_identity_blocked(p_provider text,p_subject text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM hollowgate_auth.oauth_identities i
 JOIN hollowgate_auth.users u ON u.id=i.user_id
 WHERE i.provider=p_provider AND i.subject=p_subject AND u.status='disabled')
$$;
CREATE FUNCTION hollowgate_auth.set_admin_user_block(p_actor uuid,p_target uuid,p_block boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_role text; v_status text;
BEGIN
 IF p_block IS NULL THEN RAISE EXCEPTION 'Invalid block state' USING ERRCODE='22023'; END IF;
 LOCK TABLE hollowgate_auth.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT EXISTS (
  SELECT 1 FROM hollowgate_auth.users u JOIN hollowgate_auth.user_roles r ON r.user_id=u.id
  WHERE u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL AND r.role='admin'
 ) THEN RAISE EXCEPTION 'Admin role required' USING ERRCODE='42501'; END IF;
 IF p_actor=p_target THEN RAISE EXCEPTION 'Cannot block own account' USING ERRCODE='22023'; END IF;
 SELECT u.status,coalesce(r.role,'standard') INTO v_status,v_role
 FROM hollowgate_auth.users u LEFT JOIN hollowgate_auth.user_roles r ON r.user_id=u.id
 WHERE u.id=p_target FOR UPDATE OF u;
 IF NOT FOUND OR v_status NOT IN ('active','disabled') THEN
  RAISE EXCEPTION 'Account unavailable' USING ERRCODE='22023';
 END IF;
 IF p_block AND v_role='admin' AND v_status='active' AND NOT EXISTS (
  SELECT 1 FROM hollowgate_auth.users u JOIN hollowgate_auth.user_roles r ON r.user_id=u.id
  WHERE u.id<>p_target AND u.status='active' AND u.email_verified_at IS NOT NULL AND r.role='admin'
 ) THEN RAISE EXCEPTION 'Cannot block final administrator' USING ERRCODE='22023'; END IF;
 UPDATE hollowgate_auth.users SET status=CASE WHEN p_block THEN 'disabled' ELSE 'active' END
 WHERE id=p_target;
 RETURN p_block;
END $$;
REVOKE ALL ON FUNCTION hollowgate_auth.set_admin_user_block(uuid,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.set_admin_user_block(uuid,uuid,boolean) TO hollowgate_api_runtime;
REVOKE ALL ON FUNCTION hollowgate_auth.list_admin_user_statuses(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.list_admin_user_statuses(uuid) TO hollowgate_api_runtime;
REVOKE ALL ON FUNCTION hollowgate_auth.oauth_identity_blocked(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.oauth_identity_blocked(text,text) TO hollowgate_api_runtime;
COMMIT;
