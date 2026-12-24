#!/usr/bin/env bash
# Root-only disposable clone rehearsal. Does not switch production services/files.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 && ${1:-} == --rehearse ]] || { echo 'sudo required; usage: --rehearse' >&2; exit 1; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:campaign-leave-157 ]] || {
 echo 'API baseline changed; stop' >&2;exit 1;
}
[[ $(sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html | cut -d' ' -f1) == b898135876dc8d066838555fb31266d3e156c1b67827400858216c287ce454cf ]] || {
 echo 'Frontend baseline changed; stop' >&2;exit 1;
}
exec 9>/run/lock/hollowgate-tinvites158-rehearsal.lock
flock -n 9 || { echo 'Another rehearsal is running' >&2;exit 1; }
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
EVIDENCE=/opt/hollowgate/backups/${STAMP}-notification-live158-rehearsal-$$
CLONE=hg_tinvites158_$$
QA=hg_tinvites158_api_$$
IMAGE=hollowgate-api:tinvites158-qa-$$
BASE=hollowgate-api:tinvites158-base-$$
clone_created=0
qa_created=0
cleanup(){
 rc=$?
 trap - EXIT
 if ((qa_created));then docker rm -f "$QA" >/dev/null || true;fi
 if ((clone_created));then docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE" >/dev/null || true;fi
 echo "NOTIFICATION_LIVE_158_REHEARSAL_EVIDENCE=$EVIDENCE exit=$rc"
 exit "$rc"
}
trap cleanup EXIT
install -d -m 0700 "$EVIDENCE"
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
docker image tag "$EXPECTED" "$BASE"
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASE" -t "$IMAGE" "$ROOT/api-overlay" > "$EVIDENCE/build.log" 2>&1
docker run --rm --network none --entrypoint node "$IMAGE" \
  --test /app/test/campaign-invite-notification-service.test.mjs /app/test/campaign-targeted-invite-http.test.mjs \
  /app/test/campaign-invite-http.test.mjs /app/test/auth-http.test.mjs \
  /app/test/catalog-event-http.test.mjs /app/test/catalog-event-stream.test.mjs > "$EVIDENCE/unit.log" 2>&1
cat "$EVIDENCE/unit.log"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/private-database.dump"
test -s "$EVIDENCE/private-database.dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
clone_created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/private-database.dump" > "$EVIDENCE/restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
  < "$ROOT/080_vtt_targeted_invite_notification_events.sql" > "$EVIDENCE/migration.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/fixture.sql" > "$EVIDENCE/fixture.log" 2>&1
grants=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c \
   "SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.invite_campaign_account(uuid,uuid,uuid)','EXECUTE'),
    position('hollowgate_notification_changed' in pg_get_functiondef('hollowgate_vtt.invite_campaign_account(uuid,uuid,uuid)'::regprocedure))>0;")
[[ $grants == 't|t' ]] || { echo "Runtime grants or event function differ: $grants" >&2;exit 1; }
docker inspect "$API" | python3 -c '
import json,sys
from pathlib import Path
env=json.load(sys.stdin)[0]["Config"]["Env"]
assert all("\n" not in value and "\r" not in value for value in env)
Path(sys.argv[1]).write_text("\n".join(env)+"\n")
' "$EVIDENCE/private-api.env"
runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
[[ -n "$runtime_user" && "$runtime_user" != 0 && "$runtime_user" != root ]]
identity=(--user "$runtime_user")
while IFS= read -r group;do [[ -z "$group" ]] || identity+=(--group-add "$group");done \
 < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
docker run -d --name "$QA" "${identity[@]}" --network hollowgate-db --volumes-from "$API":ro \
 --env-file "$EVIDENCE/private-api.env" -e PGDATABASE="$CLONE" \
 -e AUTH_VTT_CAMPAIGN_TARGETED_INVITES_ENABLED=true \
 -e API_BIND_HOST=127.0.0.1 \
 --entrypoint node "$IMAGE" /app/src/index.mjs > "$EVIDENCE/container-id"
qa_created=1
docker exec -i "$QA" node --input-type=module < "$ROOT/clone-http.mjs" | tee "$EVIDENCE/http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1
member=$(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c \
 "SELECT count(*) FROM hollowgate_vtt.campaign_members WHERE campaign_id='a1580000-0000-4000-8000-000000000010' AND user_id='a1580000-0000-4000-8000-000000000002' AND status='revoked'")
declined=$(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c \
 "SELECT count(*) FROM hollowgate_vtt.campaign_members WHERE user_id='a1580000-0000-4000-8000-000000000003'")
[[ $member == 1 && $declined == 0 ]] || { echo "Membership differs: accept=$member decline=$declined" >&2;exit 1; }
personal=$(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c \
 "SELECT count(*) FROM hollowgate_vtt.character_drafts WHERE id='a1580000-0000-4000-8000-000000000011' AND campaign_id IS NULL AND status='active'")
[[ $personal == 1 ]] || { echo 'Personal character was not preserved as available' >&2;exit 1; }
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]]
echo 'NOTIFICATION_LIVE_158_REHEARSAL_OK: recipient-only SSE, notification, join, leave and preserved PG on clone; no live switch'
