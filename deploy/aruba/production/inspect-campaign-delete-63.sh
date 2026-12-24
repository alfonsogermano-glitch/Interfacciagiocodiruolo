#!/usr/bin/env bash
# All functions read-only diagnostics; production deployment requires user sudo.
set -Eeuo pipefail
export LC_ALL=C
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
BASE=https://www.hollowgate.quest
echo "LIVE_INDEX=$(curl -fsS --max-time 20 "$BASE/vtt/" | sha256sum | cut -d' ' -f1)"
echo "API_IMAGE=$(docker inspect -f '{{.Config.Image}}' "$API")"
docker exec "$API" env | grep -E '^(CAMPAIGN_DELETION_ENABLED|FEATURE_CAMPAIGN_DELETE)=' || true
echo '--- campaign delete function on live DB (read only) ---'
docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
 "SELECT p.oid::regprocedure::text, p.proacl::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='hollowgate_vtt' AND p.proname='delete_owned_campaign'"
echo '--- capability (read only) ---'
curl -fsS --max-time 20 -b /tmp/hg-cookie -H 'Origin: https://www.hollowgate.quest' "$BASE/vtt/bootstrap" | tr ',' '\n' | grep -i 'campaignDelete' || true
