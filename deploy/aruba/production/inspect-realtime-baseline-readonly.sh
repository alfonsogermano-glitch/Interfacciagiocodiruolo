#!/usr/bin/env bash
# Only runtime identity, code hashes, schema metadata and readiness.
# No cookies, credentials, sheets, memberships or environment values.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
docker inspect -f 'image={{.Image}} tag={{.Config.Image}} running={{.State.Running}}' "$API"
sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html
for module in index auth-http campaign-chat-service chat-presence;do
 docker exec "$API" sha256sum "/app/src/$module.mjs"
done
docker exec -i "$PG" psql -X -P pager=off -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate <<'SQL'
BEGIN READ ONLY;
SELECT to_regprocedure('hollowgate_vtt.notify_campaign_change()') AS change_trigger_function;
SELECT c.relname,t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
 JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='hollowgate_vtt' AND t.tgname LIKE 'campaign_changed_%'
 ORDER BY c.relname,t.tgname;
ROLLBACK;
SQL
curl -fsS --max-time 15 https://www.hollowgate.quest/ready
echo
echo REALTIME_BASELINE_READONLY_OK
