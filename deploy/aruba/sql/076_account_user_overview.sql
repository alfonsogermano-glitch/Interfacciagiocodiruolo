-- Admin user overview: activity counts and server-side media bytes.
-- Adds a separate function; the 073 user list stays untouched for rollback.
BEGIN;
CREATE FUNCTION hollowgate_auth.list_admin_user_overview(p_actor uuid)
RETURNS TABLE(user_id uuid,campaigns bigint,joined_campaigns bigint,characters bigint,
 npcs bigint,monsters bigint,storage_bytes bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
WITH owned AS (SELECT id,owner_id FROM hollowgate_vtt.campaigns),
 media AS (
  SELECT u.id AS user_id,coalesce(octet_length(u.avatar_url),0)::bigint AS bytes
  FROM hollowgate_auth.users u
  UNION ALL
  SELECT o.owner_id,coalesce(octet_length(v.source_data),0)+coalesce(octet_length(v.thumbnail_data),0)
  FROM hollowgate_vtt.visual_assets v JOIN owned o ON o.id=v.campaign_id
  UNION ALL
  SELECT o.owner_id,octet_length(p.bytes)
  FROM hollowgate_vtt.character_portraits p
  JOIN hollowgate_vtt.character_drafts d ON d.id=p.character_id
  JOIN owned o ON o.id=d.campaign_id
  UNION ALL
  SELECT o.owner_id,octet_length(s.bytes)
  FROM hollowgate_vtt.character_portrait_sources s
  JOIN hollowgate_vtt.character_drafts d ON d.id=s.character_id
  JOIN owned o ON o.id=d.campaign_id
  UNION ALL
  SELECT d.owner_id,octet_length(m.bytes)
  FROM hollowgate_vtt.personal_character_media m
  JOIN hollowgate_vtt.character_drafts d ON d.id=m.character_id
  UNION ALL
  SELECT o.owner_id,octet_length(n.bytes)
  FROM hollowgate_vtt.note_image_blobs n JOIN owned o ON o.id=n.campaign_id
  UNION ALL
  SELECT o.owner_id,octet_length(f.bytes)
  FROM hollowgate_vtt.dice_face_blobs f JOIN owned o ON o.id=f.campaign_id
  UNION ALL
  SELECT a.uploader_id,octet_length(a.bytes)
  FROM hollowgate_vtt.chat_attachments a
  UNION ALL
  SELECT e.owner_id,octet_length(em.bytes)
  FROM hollowgate_vtt.catalog_entity_media em
  JOIN hollowgate_vtt.catalog_entities e ON e.kind=em.kind AND e.id=em.entity_id
 ), media_total AS (SELECT user_id,sum(bytes) AS bytes FROM media GROUP BY user_id),
 campaigns_total AS (SELECT owner_id,count(*) AS n FROM hollowgate_vtt.campaigns GROUP BY owner_id),
 joined_total AS (
  SELECT m.user_id,count(*) AS n FROM hollowgate_vtt.campaign_members m
  JOIN hollowgate_vtt.campaigns c ON c.id=m.campaign_id
  WHERE m.member_role='player' AND c.owner_id<>m.user_id GROUP BY m.user_id),
 characters_total AS (SELECT owner_id,count(*) AS n FROM hollowgate_vtt.character_drafts GROUP BY owner_id),
 narrative_total AS (
  SELECT o.owner_id,d.kind,count(*) AS n
  FROM hollowgate_vtt.narrative_content_documents d JOIN owned o ON o.id=d.campaign_id
  WHERE d.kind IN ('npcs','monsters') GROUP BY o.owner_id,d.kind)
SELECT u.id,
 coalesce(ct.n,0),coalesce(jt.n,0),coalesce(ch.n,0),
 coalesce((SELECT n FROM narrative_total nt WHERE nt.owner_id=u.id AND nt.kind='npcs'),0),
 coalesce((SELECT n FROM narrative_total nt WHERE nt.owner_id=u.id AND nt.kind='monsters'),0),
 coalesce(mt.bytes,0)
FROM hollowgate_auth.users u
LEFT JOIN campaigns_total ct ON ct.owner_id=u.id
LEFT JOIN joined_total jt ON jt.user_id=u.id
LEFT JOIN characters_total ch ON ch.owner_id=u.id
LEFT JOIN media_total mt ON mt.user_id=u.id
WHERE EXISTS(
 SELECT 1 FROM hollowgate_auth.users actor
 JOIN hollowgate_auth.user_roles ar ON ar.user_id=actor.id AND ar.role='admin'
 WHERE actor.id=p_actor AND actor.status='active' AND actor.email_verified_at IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION hollowgate_auth.list_admin_user_overview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.list_admin_user_overview(uuid) TO hollowgate_api_runtime;
COMMIT;
