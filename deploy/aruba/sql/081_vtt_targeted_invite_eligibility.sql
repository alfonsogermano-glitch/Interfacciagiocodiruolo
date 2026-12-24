-- Campaign-scoped account search and authoritative duplicate prevention.
-- Existing code invitations and other membership flows are unchanged.
BEGIN;
CREATE FUNCTION hollowgate_vtt.list_campaign_invitees_for_campaign(
 p_owner uuid,p_campaign uuid,p_query text)
RETURNS TABLE(id uuid,display_name text,eligibility text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.id,u.display_name,
  CASE WHEN EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_members m
   WHERE m.campaign_id=p_campaign AND m.user_id=u.id AND m.status='active'
  ) THEN 'member'
  WHEN EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaign_targeted_invites i
   WHERE i.campaign_id=p_campaign AND i.invitee_id=u.id AND i.status='pending'
  ) THEN 'pending'
  ELSE 'available' END
 FROM hollowgate_vtt.campaigns c
 JOIN hollowgate_auth.users actor ON actor.id=p_owner
 JOIN hollowgate_auth.users u ON u.id<>p_owner
 WHERE c.id=p_campaign AND c.owner_id=p_owner
  AND actor.status='active' AND actor.email_verified_at IS NOT NULL
  AND u.status='active' AND u.email_verified_at IS NOT NULL
  AND length(btrim(p_query)) BETWEEN 2 AND 100
  AND (u.email ILIKE '%'||p_query||'%' OR u.display_name ILIKE '%'||p_query||'%')
 ORDER BY u.display_name,u.id LIMIT 20
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_campaign_invitees_for_campaign(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_invitees_for_campaign(uuid,uuid,text)
 TO hollowgate_api_runtime;
REVOKE EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_invitees(uuid,text)
 FROM hollowgate_api_runtime;

CREATE OR REPLACE FUNCTION hollowgate_vtt.invite_campaign_account(
 p_owner uuid,p_campaign uuid,p_invitee uuid)
RETURNS TABLE(notification_id uuid,result_campaign_id uuid,campaign_name text,result_invitee_id uuid,
 invitee_email text,invitee_display_name text,result_created_at timestamptz,result_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_campaign_name text;v_email text;v_display text;v_id uuid;v_status text;v_created timestamptz;v_now timestamptz:=now();
BEGIN
 IF p_owner IS NULL OR p_campaign IS NULL OR p_invitee IS NULL OR p_owner=p_invitee THEN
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
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_members m
  WHERE m.campaign_id=p_campaign AND m.user_id=p_invitee AND m.status='active')
 THEN RAISE EXCEPTION 'Already in campaign' USING ERRCODE='P0002';END IF;
 INSERT INTO hollowgate_vtt.campaign_targeted_invites(campaign_id,owner_id,invitee_id,status,created_at,updated_at)
 VALUES(p_campaign,p_owner,p_invitee,'pending',v_now,v_now)
 ON CONFLICT ON CONSTRAINT campaign_targeted_invites_campaign_id_invitee_id_key DO UPDATE SET
  owner_id=EXCLUDED.owner_id,status='pending',
  created_at=v_now,updated_at=v_now,responded_at=NULL
 WHERE hollowgate_vtt.campaign_targeted_invites.status<>'pending'
 RETURNING id,status,created_at INTO v_id,v_status,v_created;
 IF v_id IS NULL THEN
  RAISE EXCEPTION 'Invite already pending' USING ERRCODE='P0003';
 END IF;
 INSERT INTO hollowgate_vtt.notifications(id,user_id,type,data,read,created_at)
 VALUES(v_id,p_invitee,'campaign_invite',
   jsonb_build_object('campaignId',p_campaign,'campaignName',v_campaign_name,
    'inviterUserId',p_owner,'inviteCode',NULL),false,v_created)
 ON CONFLICT(id) DO UPDATE SET type=EXCLUDED.type,data=EXCLUDED.data,
  read=false,created_at=EXCLUDED.created_at;
 PERFORM pg_catalog.pg_notify('hollowgate_notification_changed',p_invitee::text);
 RETURN QUERY SELECT v_id,p_campaign,v_campaign_name,p_invitee,v_email,v_display,v_created,v_status;
END $$;
COMMIT;
