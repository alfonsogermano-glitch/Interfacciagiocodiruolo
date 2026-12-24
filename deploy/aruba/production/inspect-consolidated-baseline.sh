#!/usr/bin/env bash
# Read-only production baseline for a consolidated release. Never print env values.
set -Eeuo pipefail
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
[[ $EUID == 0 ]] || { echo 'sudo required' >&2;exit 1; }
echo '=== CURRENT IMAGE AND UI ==='
docker inspect -f 'image={{.Image}} tag={{.Config.Image}} running={{.State.Running}}' "$API"
sha256sum "$WEB/index.html"
echo '=== RUNTIME MODULE HASHES ==='
for name in index auth-http campaign-document-service campaign-notes-service character-claim-service \
 dice-formula-service logical-character-catalog-startup narrative-content-service \
 player-character-service personal-campaign-attachment-service personal-character-media-service \
 custom-die-contract custom-die-service dice-face-image-service dice-face-reference \
 dice-library-core-gate dice-library-service note-image-raster note-image-service;do
 docker exec "$API" sh -c "test -f /app/src/$name.mjs && sha256sum /app/src/$name.mjs || echo MISSING:$name"
done
echo '=== ACTIVATED FEATURE FLAGS (names and booleans only) ==='
docker inspect "$API" | python3 -c '
import json,sys
v=json.load(sys.stdin)[0]["Config"]["Env"]
for s in sorted(v):
 if s.startswith("AUTH_VTT_") and s.endswith("_ENABLED=true"):
  print(s.split("=",1)[0]+"=true")
'
echo '=== SQL SIGNATURES ==='
docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "
 SELECT p.oid::regprocedure::text FROM pg_proc p
 JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('hollowgate_vtt','hollowgate_dice')
 AND (p.proname ILIKE '%image%' OR p.proname ILIKE '%visible%' OR
 p.proname ILIKE '%assigned_member%' OR p.proname ILIKE '%custom%')
 ORDER BY 1" | head -n 100
echo '=== READINESS ==='
curl -fsS --max-time 10 https://www.hollowgate.quest/ready
echo
echo CONSOLIDATED_BASELINE_READONLY_OK
