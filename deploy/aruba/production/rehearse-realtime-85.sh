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
EXPECTED=sha256:93e85d590837ea6381ca9be577e81cc0b60df35dc20ff792de404e66bedec69c
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] || { echo 'Baseline changed; stop' >&2; exit 1; }
ID="$(date -u +%Y%m%dT%H%M%SZ)-realtime85-$$"
EVIDENCE=/opt/hollowgate/backups/$ID
CLONE=hg_realtime85_$$
QA=hg_realtime85_api_$$
IMAGE=hollowgate-api:realtime85-qa-$$
BASE=hollowgate-api:realtime85-base-$$
clone_created=0
qa_created=0
cleanup(){
 rc=$?
 trap - EXIT
 if ((qa_created));then docker rm -f "$QA" >/dev/null || true;fi
 if ((clone_created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" >/dev/null || true;fi
 echo "REALTIME85_REHEARSAL_EVIDENCE=$EVIDENCE exit=$rc"
 exit "$rc"
}
trap cleanup EXIT
exec 9>/run/lock/hollowgate-realtime85-rehearsal.lock
flock -n 9 || { echo 'Rehearsal already running';exit 1; }
install -d -m 0700 "$EVIDENCE"
docker image tag "$EXPECTED" "$BASE"
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASE" -t "$IMAGE" "$ROOT/api-overlay" > "$EVIDENCE/build.log" 2>&1
for module in index auth-http campaign-chat-service chat-presence campaign-change-bus;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
done
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/private-database.dump"
test -s "$EVIDENCE/private-database.dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
clone_created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/private-database.dump" > "$EVIDENCE/restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/057_vtt_campaign_change_events.sql" > "$EVIDENCE/migration.log" 2>&1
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
 --env-file "$EVIDENCE/private-api.env" -e PGDATABASE="$CLONE" -e API_BIND_HOST=127.0.0.1 \
 --entrypoint node "$IMAGE" /app/src/index.mjs > "$EVIDENCE/container-id"
qa_created=1
docker exec -i "$QA" node --input-type=module > "$EVIDENCE/http-checks.log" 2>&1 <<'JS'
import {setTimeout} from 'node:timers/promises';
const root='http://127.0.0.1:'+(process.env.PORT||3000);
let ready=false;
for(let attempt=0;attempt<30;attempt++){
 try{const r=await fetch(root+'/ready');if(r.ok&&(await r.json()).database==='ready'){ready=true;break;}}catch{}
 await setTimeout(1000);
}
if(!ready)throw Error('Candidate startup failed');
const id='a1000000-0000-4000-8000-000000000003';
for(const suffix of ['','?watch=1']){
 const r=await fetch(root+`/vtt/campaigns/${id}/chat/presence-stream`+suffix);
 if(r.status!==401)throw Error('Stream route missing or unprotected: '+r.status);
}
console.log('CANDIDATE_STARTUP_AND_UNAUTHENTICATED_BOUNDARY_OK');
JS
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]]
echo 'REALTIME85_REHEARSAL_OK: candidate startup and protected routes; no live switch or SQL'
echo 'Authenticated candidate/proxy acceptance remains required.'
