-- A campaign character can have its portrait in the independent personal
-- media store. Preserve the existing campaign authorization on both stores;
-- prefer the original campaign portrait when both are present.
BEGIN;
CREATE OR REPLACE FUNCTION hollowgate_vtt.read_authorized_character_portrait(
 p_user uuid,p_campaign uuid,p_character uuid)
RETURNS TABLE(mime_type text,bytes bytea)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 WITH permitted AS (
  SELECT d.id FROM hollowgate_vtt.character_drafts d
  JOIN hollowgate_vtt.campaigns c ON c.id=d.campaign_id AND c.owner_id=d.owner_id
  JOIN hollowgate_auth.users gm ON gm.id=c.owner_id
   AND gm.status='active' AND gm.email_verified_at IS NOT NULL
  WHERE d.id=p_character AND d.campaign_id=p_campaign
   AND ((d.owner_id=p_user AND d.status IN ('draft','active'))
    OR (d.status='active' AND EXISTS(
     SELECT 1 FROM hollowgate_vtt.campaign_members m
     JOIN hollowgate_auth.users u ON u.id=m.user_id
      AND u.status='active' AND u.email_verified_at IS NOT NULL
     WHERE m.user_id=p_user AND m.campaign_id=d.campaign_id
      AND m.status='active' AND m.member_role='player')))
 ), candidates AS (
  SELECT p.mime_type,p.bytes,0 AS priority FROM permitted d
   JOIN hollowgate_vtt.character_portraits p ON p.character_id=d.id
  UNION ALL
  SELECT m.mime_type,m.bytes,1 AS priority FROM permitted d
   JOIN hollowgate_vtt.personal_character_media m
    ON m.character_id=d.id AND m.role='portrait'
 )
 SELECT c.mime_type,c.bytes FROM candidates c ORDER BY c.priority LIMIT 1
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.read_authorized_character_portrait(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.read_authorized_character_portrait(uuid,uuid,uuid)
 TO hollowgate_api_runtime;
COMMIT;
