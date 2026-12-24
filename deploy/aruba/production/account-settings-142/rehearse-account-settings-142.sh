#!/usr/bin/env bash
# Candidate build/startup rehearsal ONLY. Never switches live API/UI or
# applies SQL to hollowgate. Clone and transient container are removed.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 && ${1:-} == --rehearse ]] || { echo 'sudo required; usage: --rehearse' >&2; exit 1; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:bug-mail-135-v3 ]] || { echo 'API baseline changed';exit 1; }
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
while read -r expected module;do
 [[ $(docker exec "$API" sha256sum "/app/src/$module" | cut -d' ' -f1) == "$expected" ]] || { echo "Baseline module changed: $module";exit 1; }
done < "$ROOT/BASELINE"
[[ $(docker exec "$API" sh -c 'ls /app/src/account-admin-service.mjs /app/src/account-profile-service.mjs 2>/dev/null | wc -l') == 0 ]] || { echo 'Account modules already present';exit 1; }
ID="$(date -u +%Y%m%dT%H%M%SZ)-account142-$-"
EVIDENCE=/opt/hollowgate/backups/$ID
CLONE=hg_account142_$$
QA=hg_account142_api_$$
IMAGE=hollowgate-api:account142-qa-$$
BASE=hollowgate-api:account142-base-$$
clone_created=0
qa_created=0
cleanup(){
 rc=$?
 trap - EXIT
 if ((qa_created));then docker rm -f "$QA" >/dev/null || true;fi
 if ((clone_created));then docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE" >/dev/null || true;fi
 echo "ACCOUNT142_REHEARSAL_EVIDENCE=$EVIDENCE exit=$rc"
 exit "$rc"
}
trap cleanup EXIT
exec 9>/run/lock/hollowgate-account142-rehearsal.lock
flock -n 9 || { echo 'Rehearsal already running';exit 1; }
install -d -m 0700 "$EVIDENCE"
docker image tag "$EXPECTED" "$BASE"
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASE" -t "$IMAGE" "$ROOT/api-overlay" > "$EVIDENCE/build.log" 2>&1
for module in index auth-http account-admin-service account-profile-service;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
done
docker run --rm --network none --entrypoint node "$IMAGE" \
 --test /app/test/account-admin-service.test.mjs /app/test/account-profile-service.test.mjs \
 > "$EVIDENCE/unit-tests.log" 2>&1
cat "$EVIDENCE/unit-tests.log"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/private-database.dump"
test -s "$EVIDENCE/private-database.dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
clone_created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/private-database.dump" > "$EVIDENCE/restore.log" 2>&1
for migration in 073_account_settings_admin.sql 074_account_profile.sql;do
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
  < "$ROOT/$migration" > "$EVIDENCE/$migration.log" 2>&1
done
grants=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c "SELECT
 has_function_privilege('hollowgate_auth_app','hollowgate_auth.list_admin_users(uuid)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_auth.set_admin_user_role(uuid,uuid,text)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_auth.update_own_profile(uuid,text,text)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_auth.change_own_password(uuid,text,text,bytea)','EXECUTE'),
 has_column_privilege('hollowgate_auth_app','hollowgate_auth.password_credentials','password_hash','SELECT');")
[[ $grants == 't|t|t|t|t' ]] || { echo "Runtime grants differ: $grants";exit 1; }
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/account142-fixture.sql" > "$EVIDENCE/fixture.log" 2>&1
docker inspect "$API" | python3 -c '
import json,sys
from pathlib import Path
config=json.load(sys.stdin)[0]["Config"]
env=config["Env"]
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
docker exec -i "$QA" node --input-type=module < "$ROOT/account142-http.mjs" \
 | tee "$EVIDENCE/http-checks.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]]
echo 'ACCOUNT142_REHEARSAL_OK: candidate startup, clone SQL, grants and authenticated HTTP; no live switch'
