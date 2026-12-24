#!/usr/bin/env bash
# Read-only production inventory. No env dump, credentials, data rows or writes.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'Run with sudo'; exit 1; }
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
echo '=== CURRENT IMAGE AND COMPOSE PROVENANCE ==='
docker inspect -f 'image={{.Image}}
project={{index .Config.Labels "com.docker.compose.project"}}
working_dir={{index .Config.Labels "com.docker.compose.project.working_dir"}}
config_files={{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API"
echo '=== API SOURCE HASHES ==='
docker exec "$API" sh -c 'sha256sum /app/src/auth-http.mjs /app/src/player-character-service.mjs /app/src/character-claim-service.mjs'
echo '=== SCHEMA ROUTINE INVENTORY (NO DATA) ==='
docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='hollowgate_vtt'
AND p.proname IN (
'list_member_player_character_sheets','list_member_visible_narrative_sheets',
'read_claimed_player_character_sheet','save_claimed_character_sheet',
'read_authorized_character_portrait','list_assigned_player_visual_assets',
'player_visual_asset_referenced','read_authorized_visual_asset',
'list_assigned_player_character_sheets','list_claimable_characters')
ORDER BY 1;"
echo '=== TABLE COLUMN INVENTORY (NO DATA) ==='
docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT table_name||'.'||column_name||':'||data_type
FROM information_schema.columns WHERE table_schema='hollowgate_vtt'
AND table_name IN ('character_drafts','character_claims',
'character_player_assignments','campaign_members','narrative_content_documents',
'visual_assets','character_portraits') ORDER BY table_name,ordinal_position;"
echo '=== FRONTEND HASH ==='
sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html
echo 'READONLY_INVENTORY_OK: no release applied'
