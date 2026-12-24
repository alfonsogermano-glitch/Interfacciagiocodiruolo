#!/usr/bin/env bash
# SQL 053, two-module API overlay and atomic UI switch; no production fixture writes.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
ID=20261202-multiple-claims-46
BACKUP=/opt/hollowgate/backups/$ID
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BASE=https://www.hollowgate.quest
OLD=f569c930cdd3f52fc82202e05e0deea9f1886c18f8be6ab11a5169fab0fb7333
NEW=$(sha256sum "$ROOT/vtt/index.html" | cut -d' ' -f1)
EXPECTED=sha256:cf0aba38451c6abb6ffafcf575e8c74b700c5c686200753676d14f8bd359898f
IMAGE=hollowgate-api:multiple-claims-46
BASELINE=hollowgate-api:multiple-claims-46-baseline
CLONE=hg_claims46_$$
QA_API=hg_claims46_api_$$
clone_created=0
qa_created=0
api_changed=0
ui_changed=0
compose=()
die(){ echo "MULTIPLE_CLAIMS_46_STOP: $*" >&2;exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --max-time 40 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
rollback(){
 if ((ui_changed));then
  install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
  mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 fi
 if ((api_changed));then
  "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api
 fi
 ready && [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] &&
  [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] ||
  die 'ROLLBACK_INCOMPLETE: inspect backup; SQL 053 remains additive'
 echo 'MULTIPLE_CLAIMS_46_ROLLBACK_OK: SQL 053 preserved, prior API/UI restored'
}
finish(){
 rc=$?;trap - EXIT
 if ((qa_created));then docker rm -f "$QA_API" >/dev/null || true;fi
 if ((clone_created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" >/dev/null || true;fi
 if ((rc && (api_changed || ui_changed)));then rollback || true;fi
 if ((rc));then echo "MULTIPLE_CLAIMS_46_FAILED: inspect $BACKUP; do not retry blindly" >&2;fi
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'sudo required'
[[ ${1:-} == --apply || ${1:-} == --preflight ]] || die 'usage: --preflight|--apply'
while IFS= read -r -d '' p;do [[ ! -L "$p" ]] || die 'Symlink in bundle';done < <(find "$ROOT" -print0)
(cd "$ROOT" && sha256sum --quiet -c SHA256SUMS) || die 'Bundle checksum mismatch'
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
[[ "$project" == hollowgate-production-private && -d "$working" ]] || die 'Invalid Compose provenance'
compose=(docker compose --project-directory "$working" -p "$project")
IFS=',' read -r -a config_files <<< "$configs"
for file in "${config_files[@]}";do [[ -f "$file" ]] || die 'Missing compose file';compose+=(-f "$file");done
[[ ! -e "$BACKUP" ]] || die 'Release backup already exists'
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] || die 'API no longer 43d'
[[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'UI no longer 45'
[[ $(docker exec "$API" sha256sum /app/src/auth-http.mjs | cut -d' ' -f1) == a2ba8d67acd7aacbf652c3f1ee88a0fc583d36b0386d4a39bcf146e1387d56c0 ]] || die 'auth-http baseline changed'
[[ $(docker exec "$API" sha256sum /app/src/character-claim-service.mjs | cut -d' ' -f1) == 54089f884c6c493b5d620b23f541deb842d1fc2b88b3c806d95a7e81c1cfba9b ]] || die 'claims baseline changed'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT count(*) FROM pg_constraint WHERE conrelid='hollowgate_vtt.character_claims'::regclass AND conname='character_claims_campaign_id_player_id_key'") == 1 ]] || die 'Unexpected SQL constraint'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT to_regprocedure('hollowgate_vtt.list_player_character_claims(uuid,uuid)') IS NULL") == t ]] || die 'SQL 053 already applied'
ready || die 'API not ready'
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate image tag already exists'
for path in "$ROOT"/vtt/assets/*;do
 [[ -f "$path" && ! -L "$path" ]] || die 'Invalid asset'
 name=$(basename "$path")
 if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die 'Asset collision';fi
done
echo MULTIPLE_CLAIMS_46_PREFLIGHT_OK
[[ $1 == --apply ]] || exit 0
mkdir -m 700 "$BACKUP"
cp "$WEB/index.html" "$BACKUP/index.html"
docker inspect "$API" > "$BACKUP/previous-api.json"
docker image tag "$EXPECTED" "$BASELINE"
python3 - "$BACKUP" "$BASELINE" "$IMAGE" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
for name,image in [('rollback.yaml',sys.argv[2]),('candidate.yaml',sys.argv[3])]:
 (p/name).write_text('services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'+
  ''.join('      '+k+': '+json.dumps(v.replace('$','$$'))+'\n' for k,v in sorted(env.items())))
for k,v in env.items():assert '\n' not in k+v and '\r' not in k+v
(p/'clone-api.env').write_text(''.join(k+'='+v+'\n' for k,v in sorted(env.items())))
PY
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1 ||
 { tail -n 30 "$BACKUP/build.log" >&2;die 'Candidate build failed'; }
for module in auth-http character-claim-service;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
 actual=$(docker run --rm --network none --entrypoint node "$IMAGE" -e \
  "const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync('/app/src/$module.mjs')).digest('hex'))")
 [[ "$actual" == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Candidate module mismatch: $module"
done
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
test -s "$BACKUP/database.dump" || die 'Empty DB backup'
sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
clone_created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" < "$BACKUP/database.dump" > "$BACKUP/clone-restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/053_vtt_multiple_player_claims.sql" > "$BACKUP/clone-053.log" 2>&1
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c "SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.list_player_character_claims(uuid,uuid)','EXECUTE')") == t ]] || die 'Clone SQL grant missing'
runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
[[ -n "$runtime_user" && "$runtime_user" != 0 && "$runtime_user" != root ]] || die 'Invalid API runtime identity'
runtime_identity=(--user "$runtime_user")
while IFS= read -r group;do [[ -z "$group" ]] || runtime_identity+=(--group-add "$group");done < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
docker run -d --name "$QA_API" "${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro \
 --env-file "$BACKUP/clone-api.env" -e PGDATABASE="$CLONE" -e API_BIND_HOST=127.0.0.1 \
 --entrypoint node "$IMAGE" /app/src/index.mjs > "$BACKUP/clone-api-container-id"
qa_created=1
clone_ready=0
for attempt in {1..25};do
 if docker exec "$QA_API" node -e \
  'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/ready").then(async r=>{const b=await r.json();if(!r.ok||b.database!=="ready")process.exit(1)}).catch(()=>process.exit(1))' >/dev/null 2>&1;then clone_ready=1;break;fi
 [[ $(docker inspect -f '{{.State.Running}}' "$QA_API") == true ]] || break
 sleep 1
done
docker logs "$QA_API" > "$BACKUP/clone-api.log" 2>&1
if (( ! clone_ready ));then tail -n 40 "$BACKUP/clone-api.log" >&2;die 'Full candidate API failed clone startup';fi
[[ $(docker exec "$QA_API" node -e \
 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/vtt/my-character-claims?campaignId=b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b").then(r=>process.stdout.write(String(r.status))).catch(()=>process.stdout.write("0"))') == 401 ]] || die 'New route missing or unprotected'
docker rm -f "$QA_API" >/dev/null
qa_created=0
docker exec "$PG" dropdb -U hollowgate "$CLONE"
clone_created=0
echo MULTIPLE_CLAIMS_46_FULL_API_CLONE_OK
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$ROOT/053_vtt_multiple_player_claims.sql" > "$BACKUP/production-053.log" 2>&1
api_changed=1
"${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
candidate_ready=0
for attempt in {1..45};do
 if [[ $(docker inspect -f '{{.State.Running}}' "$API" 2>/dev/null) != true ]];then break;fi
 if docker exec "$API" node -e \
  'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/ready").then(async r=>{const b=await r.json();if(!r.ok||b.database!=="ready")process.exit(1)}).catch(()=>process.exit(1))' >/dev/null 2>&1 &&
 ready;then candidate_ready=1;break;fi
 sleep 2
done
if (( ! candidate_ready ));then docker logs --tail 50 "$API" >&2;die 'Candidate API not ready';fi
[[ $(docker inspect -f '{{.Image}}' "$API") == $(docker image inspect -f '{{.Id}}' "$IMAGE") ]] || die 'Candidate image not active'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.list_player_character_claims(uuid,uuid)','EXECUTE')") == t ]] || die 'Production grant missing'
[[ $(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$BASE/vtt/my-character-claims?campaignId=b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b") == 401 ]] || die 'Production route not protected'
for path in "$ROOT"/vtt/assets/*;do
 name=$(basename "$path")
 if [[ ! -e "$WEB/assets/$name" ]];then install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/$name";fi
 cmp -s "$path" "$WEB/assets/$name" || die 'Installed asset differs'
done
ui_changed=1
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
mv -f "$WEB/.index.$ID" "$WEB/index.html"
[[ $(hash "$WEB/index.html") == "$NEW" && $(public_hash "$BASE/vtt/") == "$NEW" ]] || die 'Public UI mismatch'
ready || die 'Final readiness failed'
api_changed=0
ui_changed=0
echo "MULTIPLE_CLAIMS_46_RELEASE_OK: backup=$BACKUP"
echo 'SQL 053, API and UI active; real-user acceptance after reload required.'
