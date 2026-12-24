-- The chat directory already authorizes every participant; expose the same
-- recovered legacy avatar consumed by the original chat interface.
BEGIN;
DROP FUNCTION IF EXISTS hollowgate_vtt.list_campaign_chat_participants(uuid,uuid);
CREATE FUNCTION hollowgate_vtt.list_campaign_chat_participants(p_user uuid,p_campaign uuid)
RETURNS TABLE(profile_id uuid,display_name text,is_gm boolean,avatar_url text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT u.id,u.display_name,hollowgate_vtt.campaign_member_role(u.id,p_campaign)='gm',u.avatar_url
 FROM hollowgate_auth.users u
 WHERE hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NOT NULL
  AND hollowgate_vtt.campaign_member_role(u.id,p_campaign) IS NOT NULL
 ORDER BY u.display_name,u.id LIMIT 500
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_campaign_chat_participants(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_chat_participants(uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
