#!/usr/bin/env bash
# Diagnose ownership/attachment only. Never print sheet/Note bodies or secrets.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required';exit 1; }
PG=hollowgate-postgres-1
echo '=== CHARACTER ATTACHMENT AND OWNERSHIP (NO SHEET CONTENT) ==='
docker exec "$PG" psql -X -P pager=off -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
BEGIN READ ONLY;
SELECT d.id,d.name,d.status,d.campaign_id,d.owner_id,
 d.logical_owner_id,d.original_owner_id,d.available_for_players,d.claimable_origin,
 d.sheet_data->>'recoveredPlaceholder' AS placeholder,
 d.sheet_data->'sourceRecord'->>'owner_profile_id' AS imported_owner_id,
 d.sheet_data->'sourceRecord'->>'campaign_id' AS imported_campaign_id,
 d.sheet_data->'sourceRecord'->>'available_for_players' AS imported_available,
 owner_u.display_name AS physical_owner_name,logical_u.display_name AS logical_owner_name
FROM hollowgate_vtt.character_drafts d
LEFT JOIN hollowgate_auth.users owner_u ON owner_u.id=d.owner_id
LEFT JOIN hollowgate_auth.users logical_u ON logical_u.id=d.logical_owner_id
WHERE d.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'::uuid
 OR d.owner_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'::uuid
 OR d.logical_owner_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'::uuid
ORDER BY d.campaign_id NULLS FIRST,d.name,d.id LIMIT 200;
SELECT cl.character_id,cl.campaign_id,cl.player_id,d.name
FROM hollowgate_vtt.character_claims cl
JOIN hollowgate_vtt.character_drafts d ON d.id=cl.character_id
WHERE cl.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'::uuid
 OR cl.player_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'::uuid;
SELECT a.character_id,a.campaign_id,a.player_id,d.name
FROM hollowgate_vtt.character_player_assignments a
JOIN hollowgate_vtt.character_drafts d ON d.id=a.character_id
WHERE a.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'::uuid
 OR a.player_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'::uuid;
SELECT table_schema,table_name FROM information_schema.tables
WHERE table_schema IN ('hollowgate_vtt','hollowgate_auth')
 AND (table_name ILIKE '%catalog%' OR table_name ILIKE '%identity%'
  OR table_name ILIKE '%profile%' OR table_name ILIKE '%migration%')
ORDER BY 1,2;
ROLLBACK;"
echo 'CAMPAIGN_ROSTER_READONLY_OK: no data changed'
