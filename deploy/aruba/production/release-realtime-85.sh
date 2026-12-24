#!/usr/bin/env bash
# Coordinated API/SQL/UI cutover. Rollback restores API/UI; additive event
# triggers remain installed, compatible with the previous API.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BASE=https://www.hollowgate.quest
OLD=6239dddf0aadaaebf6d4ffe8357f3210436c610fc4cd57e490ce0f2990a93b36
EXPECTED=sha256:93e85d590837ea6381ca9be577e81cc0b60df35dc20ff792de404e66bedec69c
NEW=REPLACE_CANDIDATE_INDEX
IMAGE=hollowgate-api:realtime-85
BASELINE=hollowgate-api:realtime-85-baseline
BACKUP=/opt/hollowgate/backups/20261206-realtime-85
api_changed=0
ui_changed=0
compose=()
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
die(){ echo "REALTIME85_STOPPED: $*" >&2;exit 1; }
ready(){ curl -fsS --retry 10 --retry-delay 2 --max-time 10 "$BASE/ready" | grep -q '"database":"ready"'; }
rollback(){
 if ((ui_changed));then
  install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-realtime85"
  mv -f "$WEB/.index.rollback-realtime85" "$WEB/index.html"
 fi
 if ((api_changed));then "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api;fi
 ready && [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] &&
  [[ $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'ROLLBACK_INCOMPLETE'
 echo 'REALTIME85_ROLLBACK_OK: previous API/UI; additive SQL 057 retained'
}
finish(){
 rc=$?;trap - EXIT
 if ((rc && (api_changed || ui_changed)));then rollback || true;fi
 if ((rc));then echo "REALTIME85_FAILED: inspect $BACKUP; do not retry blindly" >&2;fi
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || die 'usage: --preflight|--apply'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
while IFS= read -r -d '' path;do [[ ! -L "$path" ]] || die 'Symlink in bundle';done < <(find "$ROOT" -print0)
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
[[ ! -e "$BACKUP" ]] || die 'Release backup already exists'
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] || die 'API baseline changed'
[[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'UI baseline changed'
[[ $(hash "$ROOT/vtt/index.html") == "$NEW" ]] || die 'Candidate index changed'
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate image already exists'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
 "BEGIN READ ONLY;SELECT to_regprocedure('hollowgate_vtt.notify_campaign_change()') IS NULL;ROLLBACK;" | grep -x t) == t ]] ||
 die 'SQL baseline changed'
project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
[[ $project == hollowgate-production-private && -d "$working" ]] || die 'Compose provenance changed'
compose=(docker compose --project-directory "$working" -p "$project")
IFS=',' read -r -a config_files <<< "$configs"
for file in "${config_files[@]}";do [[ -f "$file" ]] || die 'Compose file missing';compose+=(-f "$file");done
for asset in "$ROOT"/vtt/assets/*;do
 name=$(basename "$asset")
 [[ -f "$asset" ]] || die 'Invalid asset'
 if [[ -e "$WEB/assets/$name" ]];then cmp -s "$asset" "$WEB/assets/$name" || die "Asset collision: $name";fi
done
ready || die 'API not ready'
echo REALTIME85_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
# Re-run the authenticated clone + same-image Caddy rehearsal with THIS payload.
bash "$ROOT/rehearse-realtime-proxy-85.sh" --rehearse
install -d -m 0700 "$BACKUP"
cp "$WEB/index.html" "$BACKUP/index.html"
cp "$ROOT/SHA256SUMS" "$BACKUP/SHA256SUMS"
docker inspect "$API" > "$BACKUP/previous-api.json"
docker image tag "$EXPECTED" "$BASELINE"
python3 - "$BACKUP" "$BASELINE" "$IMAGE" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(value.split('=',1) for value in live['Config']['Env'])
for filename,image in [('rollback.yaml',sys.argv[2]),('candidate.yaml',sys.argv[3])]:
 (p/filename).write_text('services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'+
  ''.join('      '+key+': '+json.dumps(value.replace('$','$$'))+'\n' for key,value in sorted(env.items())))
PY
docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1
for module in index auth-http campaign-chat-service chat-presence campaign-change-bus;do
 actual=$(docker run --rm --network none --entrypoint node "$IMAGE" -e \
 "process.stdout.write(require('crypto').createHash('sha256').update(require('fs').readFileSync('/app/src/$module.mjs')).digest('hex'))")
 [[ $actual == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Image module differs: $module"
done
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/private-database.dump"
test -s "$BACKUP/private-database.dump" || die 'Empty backup'
sha256sum "$BACKUP/private-database.dump" > "$BACKUP/private-database.sha256"
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$ROOT/057_vtt_campaign_change_events.sql"
api_changed=1
"${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
ready || die 'Candidate not ready'
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$IMAGE" ]] || die 'Candidate not active'
code=$(curl -sS -o "$BACKUP/unauthenticated-stream.json" -w '%{http_code}' --max-time 15 \
 "$BASE/vtt/campaigns/a8500000-0000-4000-8000-000000000003/chat/presence-stream")
[[ $code == 401 ]] || die "Public stream boundary differs: $code"
for asset in "$ROOT"/vtt/assets/*;do
 name=$(basename "$asset")
 if [[ ! -e "$WEB/assets/$name" ]];then
  install -o hgadmin -g hgadmin -m 0644 "$asset" "$WEB/assets/.$name.realtime85"
  mv -n "$WEB/assets/.$name.realtime85" "$WEB/assets/$name"
 fi
 cmp -s "$asset" "$WEB/assets/$name" || die "Installed asset differs: $name"
done
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.realtime85"
ui_changed=1
mv -f "$WEB/.index.realtime85" "$WEB/index.html"
[[ $(public_hash "$BASE/vtt/") == "$NEW" ]] || die 'Public index differs'
ready || die 'Postflight not ready'
echo "REALTIME85_RELEASE_OK: backup=$BACKUP"
echo 'Live two-session visual acceptance remains required; separate chat/dice polling is unchanged.'
api_changed=0
ui_changed=0
