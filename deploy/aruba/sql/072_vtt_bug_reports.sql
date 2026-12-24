-- Bug reports from authenticated users, readable by administrators only.
BEGIN;
CREATE TABLE IF NOT EXISTS hollowgate_vtt.bug_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 display_name text NOT NULL,
 contact_email text,
 message text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(length(btrim(message)) BETWEEN 1 AND 5000),
 CHECK(length(display_name) BETWEEN 1 AND 100)
);
REVOKE ALL ON hollowgate_vtt.bug_reports FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.insert_bug_report(p_user uuid,p_display text,p_email text,p_message text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM hollowgate_auth.users u
  WHERE u.id=p_user AND u.status='active' AND u.email_verified_at IS NOT NULL) THEN RETURN NULL;END IF;
 IF p_message IS NULL OR length(btrim(p_message))<1 OR length(p_message)>5000
  OR p_display IS NULL OR length(btrim(p_display))<1 THEN RETURN NULL;END IF;
 INSERT INTO hollowgate_vtt.bug_reports(user_id,display_name,contact_email,message)
 VALUES(p_user,btrim(p_display),nullif(btrim(coalesce(p_email,'')),''),btrim(p_message))
 RETURNING id INTO v_id;
 RETURN v_id;
END $$;

CREATE FUNCTION hollowgate_vtt.list_bug_reports(p_admin uuid)
RETURNS TABLE(id uuid,display_name text,contact_email text,message text,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT b.id,b.display_name,b.contact_email,b.message,b.created_at
 FROM hollowgate_vtt.bug_reports b
 JOIN hollowgate_auth.users u ON u.id=p_admin AND u.status='active' AND u.email_verified_at IS NOT NULL
 JOIN hollowgate_auth.user_roles r ON r.user_id=u.id AND r.role='admin'
 ORDER BY b.created_at DESC,b.id DESC LIMIT 500
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.insert_bug_report(uuid,text,text,text),
 hollowgate_vtt.list_bug_reports(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.insert_bug_report(uuid,text,text,text),
 hollowgate_vtt.list_bug_reports(uuid) TO hollowgate_api_runtime;
COMMIT;
