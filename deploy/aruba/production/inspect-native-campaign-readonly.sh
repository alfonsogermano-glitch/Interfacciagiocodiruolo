#!/usr/bin/env bash
# Read only authoritative catalog metadata, never entity data/notes/media bytes.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required';exit 1; }
docker exec hollowgate-postgres-1 psql -X -P pager=off -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
BEGIN READ ONLY;
SELECT e.kind,e.id,e.name,e.owner_id,u.display_name AS owner_name,
 e.campaign_id,to_jsonb(e)->>'status' AS status,e.revision,e.created_at,e.updated_at,
 EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts d WHERE d.id=e.id) AS also_in_character_drafts
FROM hollowgate_vtt.catalog_entities e
LEFT JOIN hollowgate_auth.users u ON u.id=e.owner_id
WHERE e.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'::uuid
 OR e.owner_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'::uuid
 OR (e.owner_id='3c298159-e7d1-4507-ad06-b44765968162'::uuid AND e.campaign_id IS NULL)
ORDER BY e.kind,e.campaign_id NULLS FIRST,e.name,e.id LIMIT 200;
SELECT n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' AS routine
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='hollowgate_vtt'
 AND (p.proname ILIKE '%catalog%campaign%' OR p.proname ILIKE '%assign%catalog%'
  OR p.proname ILIKE '%claim%' OR p.proname ILIKE '%attach%')
ORDER BY 1;
SELECT d.id,d.name,d.created_at,d.updated_at,
 d.sheet_data->'sourceRecord'->>'updated_at' AS imported_updated_at,
 m.migrated_at
FROM hollowgate_vtt.character_drafts d
LEFT JOIN hollowgate_vtt.migration_source_records m ON m.source_id=d.id::text
 AND m.source_table='characters'
WHERE d.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'::uuid
ORDER BY d.name;
ROLLBACK;"
echo 'NATIVE_CAMPAIGN_READONLY_OK: no data changed'
