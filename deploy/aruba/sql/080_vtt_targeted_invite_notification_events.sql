-- User-scoped invalidation after commit; the SSE stream contains no invite data.
-- Existing targeted invite and code-invite semantics remain unchanged.
BEGIN;
CREATE OR REPLACE FUNCTION hollowgate_vtt.invite_campaign_account(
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
 PERFORM pg_catalog.pg_notify('hollowgate_notification_changed',p_invitee::text);
 RETURN QUERY SELECT v_id,p_campaign,v_campaign_name,p_invitee,v_email,v_display,v_created,v_status;
END $$;
COMMIT;
