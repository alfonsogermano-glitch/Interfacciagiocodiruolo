-- Authenticated profile updates and password change for the account itself.
-- Rehearse on an isolated database before any production application.
BEGIN;
CREATE FUNCTION hollowgate_auth.update_own_profile(p_actor uuid,p_name text,p_avatar text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 100
  OR p_avatar IS NOT NULL AND (
   length(p_avatar)>700000 OR p_avatar !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'
  ) THEN RAISE EXCEPTION 'Invalid profile data' USING ERRCODE='22023';END IF;
 -- Serialize name changes without requiring an index over potentially
 -- duplicate historical names imported before this feature existed.
 LOCK TABLE hollowgate_auth.users IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM hollowgate_auth.users actor_row
   WHERE actor_row.id=p_actor AND lower(actor_row.display_name)<>lower(btrim(p_name)))
  AND EXISTS(SELECT 1 FROM hollowgate_auth.users u
   WHERE u.id<>p_actor AND lower(u.display_name)=lower(btrim(p_name))) THEN
  RAISE EXCEPTION 'Display name in use' USING ERRCODE='23505';
 END IF;
 UPDATE hollowgate_auth.users SET display_name=btrim(p_name),
  avatar_url=coalesce(p_avatar,avatar_url),updated_at=now()
 WHERE id=p_actor AND status='active' AND email_verified_at IS NOT NULL;
 RETURN FOUND;
END $$;
CREATE FUNCTION hollowgate_auth.change_own_password(p_actor uuid,p_current_hash text,p_new_hash text,p_current_session bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF p_new_hash IS NULL OR p_new_hash NOT LIKE '$argon2id$%'
  OR length(p_new_hash) NOT BETWEEN 40 AND 512 OR
  p_current_hash IS NULL OR octet_length(p_current_session)<>32
  THEN RAISE EXCEPTION 'Invalid password data' USING ERRCODE='22023';END IF;
 UPDATE hollowgate_auth.password_credentials c
 SET password_hash=p_new_hash,changed_at=now()
 FROM hollowgate_auth.users u
 WHERE c.user_id=p_actor AND u.id=p_actor AND u.status='active'
  AND u.email_verified_at IS NOT NULL AND c.password_hash=p_current_hash
  AND EXISTS(SELECT 1 FROM hollowgate_auth.sessions s
   WHERE s.user_id=p_actor AND s.token_hash=p_current_session
    AND s.revoked_at IS NULL AND s.expires_at>now());
 IF NOT FOUND THEN RETURN false;END IF;
 UPDATE hollowgate_auth.sessions SET revoked_at=now()
 WHERE user_id=p_actor AND token_hash<>p_current_session AND revoked_at IS NULL;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION hollowgate_auth.update_own_profile(uuid,text,text),
 hollowgate_auth.change_own_password(uuid,text,text,bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.update_own_profile(uuid,text,text),
 hollowgate_auth.change_own_password(uuid,text,text,bytea) TO hollowgate_api_runtime;
COMMIT;
