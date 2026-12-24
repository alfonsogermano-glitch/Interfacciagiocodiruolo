#!/usr/bin/env bash
# Read-only recovery preflight; checks identities, flags and dependent references.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
docker exec -i hollowgate-postgres-1 psql -X -P pager=off -v ON_ERROR_STOP=1 \
 -U hollowgate -d hollowgate <<'SQL'
BEGIN READ ONLY;
SELECT enabled AS personal_attachments_enabled
FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton;
SELECT u.id,u.display_name,u.status,u.email_verified_at IS NOT NULL AS verified
FROM hollowgate_auth.users u WHERE u.id IN
 ('78e9543f-bb7c-440b-a8fb-bccb4f966295','3c298159-e7d1-4507-ad06-b44765968162');
SELECT id,name,ruleset,status,campaign_id,owner_id,logical_owner_id,
 original_owner_id,claimable_origin,available_for_players
FROM hollowgate_vtt.character_drafts WHERE id IN
 ('1dee04ea-65e0-4a55-97e6-2649ca272c3e','b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f');
SELECT c.id,c.owner_id,c.ruleset,m.status AS membership_status
FROM hollowgate_vtt.campaigns c LEFT JOIN hollowgate_vtt.campaign_members m
 ON m.campaign_id=c.id AND m.user_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'
WHERE c.id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
SELECT 'notes' AS kind,count(*) AS total FROM hollowgate_vtt.entity_notes
 WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'
UNION ALL SELECT 'portraits',count(*) FROM hollowgate_vtt.character_portraits
 WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'
UNION ALL SELECT 'portrait_sources',count(*) FROM hollowgate_vtt.character_portrait_sources
 WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f';
SELECT key FROM hollowgate_vtt.character_drafts d,
 LATERAL jsonb_each(d.sheet_data) AS field(key,value)
WHERE d.id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'
 AND key IN ('chapterId','sceneId','environmentId','mapLocationId','folderId','linkedCharacterId',
 'portraitImageUrl','portraitSourceImageUrl','coverImageUrl','imageUrl',
 'portraitAssetId','portraitFrameAssetId','coverFrameAssetId')
 AND value NOT IN ('null'::jsonb,'""'::jsonb,'"__none__"'::jsonb);
ROLLBACK;
SQL
echo 'VINCENZO_RECOVERY_PREFLIGHT_READONLY_OK: no data changed'
