-- Avatars leave the presence/chat payloads: those carry only a short stable
-- content URL. The binary is served by an authorized endpoint after checking
-- that the requester is the same user or shares an active campaign.
BEGIN;
CREATE FUNCTION hollowgate_vtt.read_authorized_user_avatar(p_actor uuid,p_user uuid)
RETURNS TABLE(avatar_url text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.avatar_url FROM hollowgate_auth.users u
 WHERE u.id=p_user AND u.status='active' AND u.email_verified_at IS NOT NULL
  AND u.avatar_url IS NOT NULL
  AND (p_user=p_actor OR EXISTS(
   SELECT 1 FROM hollowgate_vtt.campaigns c
   WHERE ((c.owner_id=p_actor) OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_members m
     WHERE m.campaign_id=c.id AND m.user_id=p_actor AND m.status='active'))
    AND ((c.owner_id=p_user) OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaign_members m2
     WHERE m2.campaign_id=c.id AND m2.user_id=p_user AND m2.status='active'))))
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.read_authorized_user_avatar(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.read_authorized_user_avatar(uuid,uuid) TO hollowgate_api_runtime;

DROP FUNCTION IF EXISTS hollowgate_vtt.list_campaign_chat_participants(uuid,uuid);
CREATE FUNCTION hollowgate_vtt.list_campaign_chat_participants(p_user uuid,p_campaign uuid)
RETURNS TABLE(profile_id uuid,display_name text,is_gm boolean,has_avatar boolean)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.id,u.display_name,hollowgate_vtt.campaign_member_role(u.id,p_campaign)='gm',
  u.avatar_url IS NOT NULL
 FROM hollowgate_auth.users u
 WHERE hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NOT NULL
  AND hollowgate_vtt.campaign_member_role(u.id,p_campaign) IS NOT NULL
 ORDER BY u.display_name,u.id LIMIT 500
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_campaign_chat_participants(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_chat_participants(uuid,uuid) TO hollowgate_api_runtime;

DROP FUNCTION IF EXISTS hollowgate_vtt.list_campaign_chat(uuid,uuid);
CREATE FUNCTION hollowgate_vtt.list_campaign_chat(p_user uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,kind text,sender_id uuid,sender_name text,
 sender_has_avatar boolean,content text,payload jsonb,reactions jsonb,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT m.id,m.campaign_id,m.kind,m.sender_id,u.display_name,u.avatar_url IS NOT NULL,
  m.content,m.payload,m.reactions,m.created_at
 FROM hollowgate_vtt.campaign_chat_messages m
 JOIN hollowgate_auth.users u ON u.id=m.sender_id
 WHERE m.campaign_id=p_campaign AND hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NOT NULL
 ORDER BY m.created_at,m.id LIMIT 1000
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_campaign_chat(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_chat(uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
