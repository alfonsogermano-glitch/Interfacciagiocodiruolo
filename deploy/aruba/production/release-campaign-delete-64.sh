#!/usr/bin/env bash
# Coordinated release: SQL 054, campaign-delete API overlay, dialog UI.
# Personal player sheets stay active and free; NPCs/monsters are deleted with
# the campaign. No data restored, no other campaigns touched.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
ID=20261203-campaign-delete-64
BACKUP=/opt/hollowgate/backups/$ID
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BASE=https://www.hollowgate.quest
OLD62=7c7e336d0e2e820d3dbf3b2187c46421b302db17e428167309c475a8a7db24a7
OLD63=1899c715c8111c26ee926d8f7932672dadf3ab64a519befd047ac330d5878f70
NEW=$OLD63
IMAGE=hollowgate-api:campaign-delete-64
BASELINE=hollowgate-api:campaign-delete-64-baseline
CLONE=hg_delete64_$$
QA_API=hg_delete64_api_$$
clone_created=0
qa_created=0
api_changed=0
ui_changed=0
compose=()
die(){ echo "CAMPAIGN_DELETE_64_STOP: $*" >&2;exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --retry 3 --retry-delay 1 --max-time 40 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
rollback(){
 if ((ui_changed));then
  install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
  mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 fi
 if ((api_changed));then "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api;fi
 ready && [[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:multiple-claims-46 ]] &&
  [[ $(hash "$WEB/index.html") == "$OLD62" || $(hash "$WEB/index.html") == "$OLD63" ]] ||
  die 'ROLLBACK_INCOMPLETE: inspect backup; SQL 054 remains additive'
 echo 'CAMPAIGN_DELETE_64_ROLLBACK_OK: previous API/UI; SQL 054 preserved'
}
finish(){
 rc=$?;trap - EXIT
 if ((qa_created));then docker rm -f "$QA_API" >/dev/null || true;fi
 if ((clone_created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" >/dev/null || true;fi
 if ((rc && (api_changed || ui_changed)));then rollback || true;fi
 if ((rc));then echo "CAMPAIGN_DELETE_64_FAILED: inspect $BACKUP; do not retry blindly" >&2;fi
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
[[ $(hash "$ROOT/vtt/index.html") == "$NEW" ]] || die 'Candidate index differs'
project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
[[ "$project" == hollowgate-production-private && -d "$working" ]] || die 'Invalid Compose provenance'
compose=(docker compose --project-directory "$working" -p "$project")
IFS=',' read -r -a config_files <<< "$configs"
for file in "${config_files[@]}";do [[ -f "$file" ]] || die 'Missing compose file';compose+=(-f "$file");done
[[ ! -e "$BACKUP" ]] || die 'Release backup already exists'
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:multiple-claims-46 ]] || die 'Unexpected API image tag'
LIVE_HASH=$(hash "$WEB/index.html")
[[ "$LIVE_HASH" == "$OLD62" || "$LIVE_HASH" == "$OLD63" ]] || die 'UI baseline changed'
[[ $(public_hash "$BASE/vtt/") == "$LIVE_HASH" ]] || die 'Public UI baseline changed'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT to_regprocedure('hollowgate_vtt.delete_owned_campaign(uuid,uuid,text)') IS NULL") == t ]] || die 'SQL 054 already applied'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT is_nullable FROM information_schema.columns WHERE table_schema='hollowgate_vtt' AND table_name='character_drafts' AND column_name='campaign_id'") == YES ]] || die 'Personal sheets cannot be detached'
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate image tag exists'
if docker image inspect "$BASELINE" >/dev/null 2>&1;then
 [[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED" ]] || die 'Baseline tag collision'
fi
ready || die 'API not ready'
for path in "$ROOT"/vtt/assets/*;do
 [[ -f "$path" && ! -L "$path" ]] || die 'Invalid asset'
 name=$(basename "$path")
 if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die "Asset collision: $name";fi
done
echo CAMPAIGN_DELETE_64_PREFLIGHT_OK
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
for name,image,enable in [('rollback.yaml',sys.argv[2],False),('candidate.yaml',sys.argv[3],True)]:
 e=dict(env)
 if enable:e['AUTH_VTT_CAMPAIGN_DELETE_ENABLED']='true'
 (p/name).write_text('services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'+
  ''.join('      '+k+': '+json.dumps(v.replace('$','$$'))+'\n' for k,v in sorted(e.items())))
for k,v in env.items():assert '\n' not in k+v and '\r' not in k+v
(p/'clone-api.env').write_text(''.join(k+'='+v+'\n' for k,v in sorted(env.items()))+'\nAUTH_VTT_CAMPAIGN_DELETE_ENABLED=true\n')
PY
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1 ||
 { tail -n 35 "$BACKUP/build.log" >&2;die 'Candidate build failed'; }
for module in auth-http campaign-service index;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
 actual=$(docker run --rm --network none --entrypoint node "$IMAGE" -e \
  "const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync('/app/src/$module.mjs')).digest('hex'))")
 [[ "$actual" == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Candidate module mismatch: $module"
done
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
test -s "$BACKUP/database.dump" || die 'Empty database backup'
sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
clone_created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" < "$BACKUP/database.dump" > "$BACKUP/clone-restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/054_vtt_delete_owned_campaign.sql" > "$BACKUP/clone-054.log" 2>&1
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
if (( ! clone_ready ));then tail -n 40 "$BACKUP/clone-api.log" >&2;die 'Candidate API failed clone startup';fi
TARGET=$(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c "SELECT id FROM hollowgate_vtt.campaigns LIMIT 1")
[[ $(docker exec "$QA_API" node -e \
 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/vtt/campaigns/'"$TARGET"'",{method:"DELETE"}).then(r=>process.stdout.write(String(r.status))).catch(()=>process.stdout.write("0"))') == 401 ]] ||
 die 'Delete route missing or unprotected on clone'
docker rm -f "$QA_API" >/dev/null
qa_created=0
docker exec "$PG" dropdb -U hollowgate "$CLONE"
clone_created=0
echo CAMPAIGN_DELETE_64_API_CLONE_OK
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$ROOT/054_vtt_delete_owned_campaign.sql" > "$BACKUP/production-054.log" 2>&1
api_changed=1
"${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
candidate_ready=0
for attempt in {1..45};do
 if [[ $(docker inspect -f '{{.State.Running}}' "$API" 2>/dev/null) != true ]];then break;fi
 if docker exec "$API" node -e \
  'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/ready").then(async r=>{const b=await r.json();if(!r.ok||b.database!=="ready")process.exit(1)}).catch(()=>process.exit(1))' >/dev/null 2>&1 && ready;then candidate_ready=1;break;fi
 sleep 2
done
if (( ! candidate_ready ));then docker logs --tail 50 "$API" >&2;die 'Candidate API not ready';fi
[[ $(docker inspect -f '{{.Image}}' "$API") == $(docker image inspect -f '{{.Id}}' "$IMAGE") ]] || die 'Candidate image not active'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.delete_owned_campaign(uuid,uuid,text)','EXECUTE')") == t ]] || die 'Production grant missing'
LIVE_CAMPAIGN=$(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT id FROM hollowgate_vtt.campaigns LIMIT 1")
[[ $(curl -sS --max-time 15 -X DELETE -o /dev/null -w '%{http_code}' "$BASE/vtt/campaigns/$LIVE_CAMPAIGN") == 401 ]] || die 'Production delete route not protected'
for path in "$ROOT"/vtt/assets/*;do
 name=$(basename "$path")
 if [[ ! -e "$WEB/assets/$name" ]];then install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/$name";fi
 cmp -s "$path" "$WEB/assets/$name" || die 'Installed asset differs'
done
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
mv -f "$WEB/.index.$ID" "$WEB/index.html"
[[ $(hash "$WEB/index.html") == "$NEW" && $(public_hash "$BASE/vtt/") == "$NEW" ]] || die 'Public UI mismatch'
api_changed=0;ui_changed=0
echo "CAMPAIGN_DELETE_64_RELEASE_OK: backup=$BACKUP"
echo 'SQL 054, API and dialog active; two-session acceptance required.'
