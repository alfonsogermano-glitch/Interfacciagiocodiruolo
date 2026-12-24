-- 078: account-targeted campaign invites and inbox notifications.
-- Runtime access only through SECURITY DEFINER functions; the invitation code
-- flow from 033 remains separate and unchanged. Accepting merely joins the
-- campaign: character assignment happens later through the existing flows.
BEGIN;
CREATE TABLE IF NOT EXISTS hollowgate_vtt.notifications (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 type text NOT NULL,
 data jsonb NOT NULL DEFAULT '{}'::jsonb,
 read boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx
 ON hollowgate_vtt.notifications(user_id,created_at DESC);
REVOKE ALL ON hollowgate_vtt.notifications FROM PUBLIC,hollowgate_api_runtime;
CREATE TABLE hollowgate_vtt.campaign_targeted_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL,
 invitee_id uuid NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 responded_at timestamptz,
 UNIQUE(campaign_id,invitee_id)
);
CREATE INDEX campaign_targeted_invites_invitee_idx
 ON hollowgate_vtt.campaign_targeted_invites(invitee_id,status,created_at DESC);
REVOKE ALL ON hollowgate_vtt.campaign_targeted_invites FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.list_campaign_invitees(p_owner uuid,p_query text)
RETURNS TABLE(id uuid,email text,display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.id,u.email,u.display_name FROM hollowgate_auth.users u
 JOIN hollowgate_auth.users actor ON actor.id=p_owner
 WHERE actor.status='active' AND actor.email_verified_at IS NOT NULL
  AND EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c WHERE c.owner_id=p_owner)
  AND u.id<>p_owner AND u.status='active' AND u.email_verified_at IS NOT NULL
  AND (u.email ILIKE '%'||p_query||'%' OR u.display_name ILIKE '%'||p_query||'%')
 ORDER BY u.display_name,u.id LIMIT 20
$$;

CREATE FUNCTION hollowgate_vtt.invite_campaign_account(
 p_owner uuid,p_campaign uuid,p_invitee uuid)
RETURNS TABLE(notification_id uuid,result_campaign_id uuid,campaign_name text,result_invitee_id uuid,
 invitee_email text,invitee_display_name text,result_created_at timestamptz,result_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_campaign_name text;v_email text;v_display text;v_id uuid;v_status text;v_created timestamptz;v_now timestamptz:=now();
BEGIN
 IF p_owner IS NULL OR p_campaign IS NULL OR p_invitee IS NULL
    OR p_owner=p_invitee THEN
  RAISE EXCEPTION 'Invalid targeted invite' USING ERRCODE='22023';
 END IF;
 SELECT c.name INTO v_campaign_name FROM hollowgate_vtt.campaigns c
  JOIN hollowgate_auth.users actor ON actor.id=p_owner
  WHERE c.id=p_campaign AND c.owner_id=p_owner AND actor.status='active'
   AND actor.email_verified_at IS NOT NULL;
 IF v_campaign_name IS NULL THEN
  RAISE EXCEPTION 'Campaign unauthorized' USING ERRCODE='42501';
 END IF;
 SELECT u.email,u.display_name INTO v_email,v_display FROM hollowgate_auth.users u
  WHERE u.id=p_invitee AND u.status='active' AND u.email_verified_at IS NOT NULL;
 IF v_email IS NULL THEN
  RAISE EXCEPTION 'Invitee unavailable' USING ERRCODE='22023';
 END IF;
 INSERT INTO hollowgate_vtt.campaign_targeted_invites(campaign_id,owner_id,invitee_id,status,created_at,updated_at)
 VALUES(p_campaign,p_owner,p_invitee,'pending',v_now,v_now)
 ON CONFLICT ON CONSTRAINT campaign_targeted_invites_campaign_id_invitee_id_key DO UPDATE SET
  owner_id=EXCLUDED.owner_id,
  status='pending',
  created_at=v_now,updated_at=v_now,responded_at=NULL
 RETURNING id,status,created_at INTO v_id,v_status,v_created;
 INSERT INTO hollowgate_vtt.notifications(id,user_id,type,data,read,created_at)
 VALUES(v_id,p_invitee,'campaign_invite',
   jsonb_build_object('campaignId',p_campaign,'campaignName',v_campaign_name,
    'inviterUserId',p_owner,'inviteCode',NULL),false,v_created)
 ON CONFLICT(id) DO UPDATE SET type=EXCLUDED.type,data=EXCLUDED.data,
  read=false,created_at=EXCLUDED.created_at;
 RETURN QUERY SELECT v_id,p_campaign,v_campaign_name,p_invitee,v_email,v_display,v_created,v_status;
END $$;

CREATE FUNCTION hollowgate_vtt.list_campaign_targeted_invites(p_user uuid)
RETURNS TABLE(notification_id uuid,campaign_id uuid,campaign_name text,owner_id uuid,
 owner_display_name text,status text,created_at timestamptz,read boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT n.id,i.campaign_id,c.name,i.owner_id,owner_u.display_name,i.status,n.created_at,n.read
 FROM hollowgate_vtt.campaign_targeted_invites i
 JOIN hollowgate_vtt.notifications n ON n.id=i.id AND n.user_id=p_user
 JOIN hollowgate_vtt.campaigns c ON c.id=i.campaign_id
 JOIN hollowgate_auth.users owner_u ON owner_u.id=i.owner_id
 WHERE i.invitee_id=p_user AND n.type='campaign_invite'
 ORDER BY n.created_at DESC,n.id DESC LIMIT 100
$$;

CREATE FUNCTION hollowgate_vtt.respond_campaign_targeted_invite(
 p_user uuid,p_notification uuid,p_action text)
RETURNS TABLE(notification_id uuid,result_campaign_id uuid,campaign_name text,result_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_campaign uuid;v_name text;v_status text;v_now timestamptz:=now();
BEGIN
 IF p_action NOT IN ('accept','decline') THEN
  RAISE EXCEPTION 'Invalid invite response' USING ERRCODE='22023';
 END IF;
 SELECT i.campaign_id,c.name,i.status INTO v_campaign,v_name,v_status
 FROM hollowgate_vtt.campaign_targeted_invites i
 JOIN hollowgate_vtt.notifications n ON n.id=i.id AND n.user_id=p_user AND n.type='campaign_invite'
 JOIN hollowgate_vtt.campaigns c ON c.id=i.campaign_id
 JOIN hollowgate_auth.users actor ON actor.id=p_user
 JOIN hollowgate_auth.users owner_u ON owner_u.id=i.owner_id
 WHERE i.id=p_notification AND i.invitee_id=p_user AND i.status='pending'
  AND actor.status='active' AND actor.email_verified_at IS NOT NULL
  AND owner_u.status='active' AND owner_u.email_verified_at IS NOT NULL
 FOR UPDATE OF i,n;
 IF v_campaign IS NULL THEN RETURN;END IF;
 IF p_action='accept' THEN
  INSERT INTO hollowgate_vtt.campaign_members(campaign_id,user_id,member_role,status)
  VALUES(v_campaign,p_user,'player','active')
  ON CONFLICT(campaign_id,user_id) DO UPDATE SET member_role='player',status='active',updated_at=v_now;
  v_status:='accepted';
 ELSE
  v_status:='declined';
 END IF;
 UPDATE hollowgate_vtt.campaign_targeted_invites
  SET status=v_status,updated_at=v_now,responded_at=v_now
  WHERE id=p_notification;
 UPDATE hollowgate_vtt.notifications SET read=true WHERE id=p_notification;
 RETURN QUERY SELECT p_notification,v_campaign,v_name,v_status;
END $$;

REVOKE ALL ON FUNCTION hollowgate_vtt.list_campaign_invitees(uuid,text),
 hollowgate_vtt.invite_campaign_account(uuid,uuid,uuid),
 hollowgate_vtt.list_campaign_targeted_invites(uuid),
 hollowgate_vtt.respond_campaign_targeted_invite(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_invitees(uuid,text),
 hollowgate_vtt.invite_campaign_account(uuid,uuid,uuid),
 hollowgate_vtt.list_campaign_targeted_invites(uuid),
 hollowgate_vtt.respond_campaign_targeted_invite(uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
