-- Private chat entries expose the same recovered avatar reference as public chat.
-- The participant directory is already authorized by campaign membership; each
-- row keeps only the sender/recipient present in the caller's private thread.
BEGIN;
DROP FUNCTION IF EXISTS hollowgate_vtt.list_private_chat(uuid,uuid,uuid);
CREATE FUNCTION hollowgate_vtt.list_private_chat(p_user uuid,p_campaign uuid,p_peer uuid DEFAULT NULL)
RETURNS TABLE(id uuid,campaign_id uuid,kind text,sender_id uuid,sender_name text,
 sender_has_avatar boolean,recipient_id uuid,recipient_name text,
 recipient_has_avatar boolean,content text,payload jsonb,deleted_at timestamptz,
 created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT m.id,m.campaign_id,m.kind,m.sender_id,s.display_name,
  s.avatar_url IS NOT NULL,m.recipient_id,r.display_name,
  r.avatar_url IS NOT NULL,m.content,m.payload,m.deleted_at,m.created_at
 FROM hollowgate_vtt.private_chat_messages m
 JOIN hollowgate_auth.users s ON s.id=m.sender_id
 JOIN hollowgate_auth.users r ON r.id=m.recipient_id
 WHERE m.campaign_id=p_campaign AND hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NOT NULL
  AND (m.sender_id=p_user OR m.recipient_id=p_user)
  AND (p_peer IS NULL OR (m.sender_id=p_peer OR m.recipient_id=p_peer))
 ORDER BY m.created_at,m.id LIMIT 1000
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_private_chat(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_private_chat(uuid,uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
