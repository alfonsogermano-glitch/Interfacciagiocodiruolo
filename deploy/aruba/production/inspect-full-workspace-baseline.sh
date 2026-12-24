#!/usr/bin/env bash
# Read-only inventory for the consolidated workspace release; prints no env values.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
echo '=== API SOURCE HASHES ==='
docker exec "$API" sh -c 'find /app/src -maxdepth 1 -type f -name "*.mjs" -exec sha256sum {} + | sort -k2'
echo '=== SQL MIGRATION OBJECTS ==='
docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "
 SELECT n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('hollowgate_vtt','hollowgate_dice')
 ORDER BY 1"
echo '=== API IMAGE / FRONTEND ==='
docker inspect -f 'image={{.Image}} tag={{.Config.Image}} running={{.State.Running}}' "$API"
sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html
echo FULL_WORKSPACE_BASELINE_READONLY_OK
