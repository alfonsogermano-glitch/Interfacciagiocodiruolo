#!/usr/bin/env bash
# Root-only disposable clone rehearsal. Does not switch production services/files.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 && ${1:-} == --rehearse ]] || { echo 'sudo required; usage: --rehearse' >&2; exit 1; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:account-user-overview-146 ]] || {
 echo 'API baseline changed; stop' >&2;exit 1;
}
[[ $(sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html | cut -d' ' -f1) == b450075796187d905bf63b53bf89353d7097a1439310643ec0ae624b145f36e5 ]] || {
 echo 'Frontend baseline changed; stop' >&2;exit 1;
}
exec 9>/run/lock/hollowgate-account148-rehearsal.lock
flock -n 9 || { echo 'Another rehearsal is running' >&2;exit 1; }
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
EVIDENCE=/opt/hollowgate/backups/${STAMP}-account148-rehearsal-$$
CLONE=hg_account148_$$
QA=hg_account148_api_$$
IMAGE=hollowgate-api:account148-qa-$$
BASE=hollowgate-api:account148-base-$$
clone_created=0
qa_created=0
cleanup(){
 rc=$?
 trap - EXIT
 if ((qa_created));then docker rm -f "$QA" >/dev/null || true;fi
 if ((clone_created));then docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE" >/dev/null || true;fi
 echo "ACCOUNT_BLOCK_148_REHEARSAL_EVIDENCE=$EVIDENCE exit=$rc"
 exit "$rc"
}
trap cleanup EXIT
install -d -m 0700 "$EVIDENCE"
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
docker image tag "$EXPECTED" "$BASE"
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASE" -t "$IMAGE" "$ROOT/api-overlay" > "$EVIDENCE/build.log" 2>&1
docker run --rm --network none --entrypoint node "$IMAGE" \
 --test /app/test/account-admin-service.test.mjs /app/test/account-profile-service.test.mjs \
 /app/test/login-service.test.mjs /app/test/oauth-service.test.mjs \
 /app/test/account-admin-http.test.mjs > "$EVIDENCE/unit.log" 2>&1
cat "$EVIDENCE/unit.log"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/private-database.dump"
test -s "$EVIDENCE/private-database.dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
clone_created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/private-database.dump" > "$EVIDENCE/restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/077_account_block.sql" > "$EVIDENCE/migration.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/fixture.sql" > "$EVIDENCE/fixture.log" 2>&1
grants=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c \
 "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_auth.set_admin_user_block(uuid,uuid,boolean)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_auth.list_admin_user_statuses(uuid)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_auth.oauth_identity_blocked(text,text)','EXECUTE');")
[[ $grants == 't|t|t' ]] || { echo "Runtime grants differ: $grants" >&2;exit 1; }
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
 -e AUTH_ACCOUNT_ADMIN_ENABLED=true -e AUTH_ACCOUNT_PROFILE_ENABLED=true \
 -e API_BIND_HOST=127.0.0.1 \
 --entrypoint node "$IMAGE" /app/src/index.mjs > "$EVIDENCE/container-id"
qa_created=1
docker exec -i "$QA" node --input-type=module < "$ROOT/clone-http.mjs" | tee "$EVIDENCE/http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]]
echo 'ACCOUNT_BLOCK_148_REHEARSAL_OK: full candidate API, SQL, auth; no live switch'
