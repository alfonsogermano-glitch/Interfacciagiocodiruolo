#!/usr/bin/env bash
# Chat 30: minimal API overlay for authoritative presence + atomically served UI.
# No SQL, no flag changes, no database writes. Rollback restores image and index.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261130-chat-corrections-30
BACKUP=/opt/hollowgate/backups/$ID
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-chat-corrections-30
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
BASE=https://www.hollowgate.quest
CANDIDATE=hollowgate-api:chat-corrections-30
BASELINE=hollowgate-api:chat-corrections-30-baseline
LIVE_IMAGE=hollowgate-api:custom-dice-27
OLD=3a0ac135c628b986b40fb56fa40241f80a4a8bcd10680169f9691329855f702b
BASE_INDEX=a28768406f28086f627e80529deb182a17ee606893e5b4949271ec4c0ec4fea9
BASE_CHAT=d2a121ad52824421b6ca5b61ca9f8da0a5647d483cf9029eca25313d0b3bebe1
NEW_CHAT=b32bb1f657f053921e631bbf2dad1c379e9a74a678fe499366cd017bd30abd1d
NEW_PRESENCE=3b4099e1353c94b672d60e81b8b039714e0a702628c90c0fb57a938b41adb43e
api_changed=0
ui_changed=0
compose=()
log(){ printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die(){ log "STOP: $*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --max-time 60 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --retry-all-errors --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
verify_bundle(){
 local path
 while IFS= read -r -d '' path;do
  [[ ! -L "$path" ]] || die 'symlink in bundle'
  if [[ -f "$path" ]];then [[ $(stat -c %h "$path") == 1 ]] || die 'hardlink in bundle';fi
 done < <(find "$ROOT" -print0)
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
}
freeze(){
 verify_bundle
 if [[ "$ROOT" != "$CANONICAL" ]];then
  if [[ -d "$CANONICAL" ]];then
   cmp -s "$ROOT/SHA256SUMS" "$CANONICAL/SHA256SUMS" || die 'different immutable candidate already exists'
  else
   install -d -m 700 /opt/hollowgate/releases
   local stage
   stage=$(mktemp -d /opt/hollowgate/releases/.chat-corrections-30.XXXXXX)
   cp -a "$ROOT/." "$stage/"
   chown -R root:root "$stage"
   find "$stage" -type d -exec chmod 700 {} +
   find "$stage" -type f -exec chmod 600 {} +
   (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy checksum mismatch'
   mv -T "$stage" "$CANONICAL"
  fi
  exec bash "$CANONICAL/release-chat-corrections-30.sh" "$@"
 fi
 local path mode
 while IFS= read -r -d '' path;do
  [[ $(stat -c %u "$path") == 0 ]] || die 'candidate is not root-owned'
  mode=$(stat -c %a "$path");(( (8#$mode & 022)==0 )) || die 'candidate is writable by another user'
 done < <(find "$ROOT" -print0)
}
compose_provenance(){
 local project working configs file
 [[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$API") == aruba-api ]] || die 'unexpected API service'
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ -n "$project" && -d "$working" && -n "$configs" ]] || die 'missing compose provenance'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a config_files <<< "$configs"
 for file in "${config_files[@]}";do [[ -f "$file" ]] || die 'original compose file missing';compose+=(-f "$file");done
}
image_hash(){
 docker run --rm --entrypoint node "$1" -e 'const c=require("crypto"),f=require("fs");for(const p of process.argv.slice(1))console.log(c.createHash("sha256").update(f.readFileSync(p)).digest("hex")+"  "+p)' "$2" | cut -d' ' -f1
}
restore(){
 local failed=0
 if (( ui_changed ));then
  cp -a "$BACKUP/index.html" "$WEB/.index.rollback-$ID" &&
   mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" &&
   [[ $(public_hash "$BASE/vtt/") == "$OLD" ]] || failed=1
 fi
 if (( api_changed ));then
  "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api && ready || failed=1
 fi
 if (( failed ));then log "ROLLBACK_INCOMPLETE: inspect $BACKUP immediately";return 1;fi
 log 'ROLLBACK_OK: previous API image and index restored; no data changed'
}
finish(){
 local code=$?
 trap - EXIT
 if (( code && (ui_changed || api_changed) ));then restore || true;fi
 if (( code ));then log "RELEASE_STOPPED: evidence=$BACKUP";fi
 exit "$code"
}
preflight(){
 local path
 [[ ! -e "$BACKUP" ]] || die 'backup exists; inspect previous attempt instead of blindly retrying'
 [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'live frontend baseline changed'
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true && $(docker inspect -f '{{.State.Running}}' "$PG") == true ]] || die 'API/PostgreSQL not running'
 ! docker image inspect "$CANDIDATE" >/dev/null 2>&1 || die 'candidate image tag already exists'
 ! docker image inspect "$BASELINE" >/dev/null 2>&1 || die 'baseline image tag already exists'
 [[ $(docker inspect -f '{{.Image}}' "$API") == $(docker image inspect -f '{{.Id}}' "$LIVE_IMAGE") ]] || die 'live API image is not custom-dice-27'
 [[ $(docker exec "$API" sha256sum /app/src/index.mjs | cut -d' ' -f1) == "$BASE_INDEX" ]] || die 'unexpected live index.mjs'
 [[ $(docker exec "$API" sha256sum /app/src/campaign-chat-service.mjs | cut -d' ' -f1) == "$BASE_CHAT" ]] || die 'unexpected live campaign-chat-service.mjs'
 docker exec "$API" test ! -e /app/src/chat-presence.mjs || die 'chat-presence.mjs unexpectedly present'
 [[ $(docker exec "$API" node -p 'process.env.AUTH_VTT_CAMPAIGN_CHAT_ENABLED') == true ]] || die 'campaign chat is not enabled'
 while read -r expected relative;do
  [[ "$relative" =~ ^src/[a-z-]+\.mjs$ ]] || die 'invalid API baseline path'
  [[ $(docker exec "$API" sha256sum "/app/$relative" | cut -d' ' -f1) == "$expected" ]] || die "API baseline changed: $relative"
 done < "$ROOT/API-BASELINE.SHA256SUMS"
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f "$path" && ! -L "$path" ]] || die 'unexpected frontend asset'
  [[ ! -e "$WEB/assets/$(basename "$path")" ]] || cmp -s "$path" "$WEB/assets/$(basename "$path")" || die 'asset collision'
 done
 ready || die 'public API not ready'
 log 'CHAT_CORRECTIONS_PREFLIGHT_OK'
}
main(){
 local mode=${1:-} old_image path name
 [[ $EUID == 0 ]] || die 'run with sudo'
 [[ "$mode" == --preflight || "$mode" == --apply || "$mode" == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
 freeze "$@"
 exec 8>/run/lock/hollowgate-chat-corrections-30.lock
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 8 && flock -n 9 || die 'another release is running'
 trap finish EXIT
 trap 'exit 1' HUP INT TERM
 compose_provenance
 if [[ "$mode" == --rollback ]];then
  [[ -f "$BACKUP/rollback.yaml" && -f "$BACKUP/index.html" && -f "$BACKUP/previous-image-id" ]] || die 'rollback evidence missing'
  [[ $(hash "$WEB/index.html") == "$OLD" || $(hash "$WEB/index.html") == "$(hash "$ROOT/vtt/index.html")" ]] || die 'unknown newer frontend; refusing to overwrite'
  [[ $(docker inspect -f '{{.Image}}' "$API") == "$(cat "$BACKUP/previous-image-id")" || $(docker inspect -f '{{.Image}}' "$API") == "$(docker image inspect -f '{{.Id}}' "$CANDIDATE")" ]] || die 'unknown newer API; refusing to overwrite'
  api_changed=1;ui_changed=1
  restore
  api_changed=0;ui_changed=0
  return 0
 fi
 preflight
 [[ "$mode" == --apply ]] || return 0
 mkdir -m 700 "$BACKUP"
 cp "$ROOT/SHA256SUMS" "$BACKUP/release.SHA256SUMS"
 cp -a "$WEB/index.html" "$BACKUP/index.html"
 docker inspect "$API" > "$BACKUP/original-api.inspect.json"
 "${compose[@]}" config --format json > "$BACKUP/original-compose.json"
 python3 - "$BACKUP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
old=json.loads((p/'original-api.inspect.json').read_text())[0]
env=dict(v.split('=',1) for v in old['Config']['Env'])
cfg=json.loads((p/'original-compose.json').read_text())['services']['aruba-api'].get('environment',{})
for k,v in env.items():
 if k.startswith(('AUTH_','PG','GOOGLE_','DISCORD_','TURN_')) and k in cfg and str(cfg[k])!=v:
  raise SystemExit('Compose environment differs from live API: '+k)
PY
 old_image=$(docker inspect -f '{{.Image}}' "$API")
 printf '%s\n' "$old_image" > "$BACKUP/previous-image-id"
 docker image tag "$old_image" "$BASELINE"
 printf 'services:\n  aruba-api:\n    image: %s\n' "$BASELINE" > "$BACKUP/rollback.yaml"
 docker build --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$CANDIDATE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1
 [[ $(image_hash "$CANDIDATE" /app/src/campaign-chat-service.mjs) == "$NEW_CHAT" ]] || die 'candidate chat service differs'
 [[ $(image_hash "$CANDIDATE" /app/src/chat-presence.mjs) == "$NEW_PRESENCE" ]] || die 'candidate presence module differs'
 [[ $(image_hash "$CANDIDATE" /app/src/index.mjs) == "$BASE_INDEX" ]] || die 'candidate index.mjs changed unexpectedly'
 printf 'services:\n  aruba-api:\n    image: %s\n' "$CANDIDATE" > "$BACKUP/candidate.yaml"
 api_changed=1
 "${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
 ready || die 'new API did not become ready'
 docker inspect "$API" > "$BACKUP/new-api.inspect.json"
 python3 - "$BACKUP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
def env(name):return dict(v.split('=',1) for v in json.loads((p/name).read_text())[0]['Config']['Env'])
old,new=env('original-api.inspect.json'),env('new-api.inspect.json')
for k,v in old.items():
 if k.startswith(('AUTH_','PG','GOOGLE_','DISCORD_','TURN_')) and new.get(k)!=v:
  raise SystemExit('Existing environment changed: '+k)
if new.get('AUTH_VTT_CAMPAIGN_CHAT_ENABLED')!='true':raise SystemExit('Chat flag not enabled')
PY
 [[ $(docker exec "$API" sha256sum /app/src/campaign-chat-service.mjs | cut -d' ' -f1) == "$NEW_CHAT" ]] || die 'running chat service differs'
 [[ $(docker exec "$API" sha256sum /app/src/chat-presence.mjs | cut -d' ' -f1) == "$NEW_PRESENCE" ]] || die 'running presence module differs'
 [[ $(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/chat/participants") == 401 ]] || die 'chat directory is not fail-closed'
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e "$WEB/assets/$name" ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die 'installed asset differs'
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 ui_changed=1
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$(hash "$ROOT/vtt/index.html")" ]] || die 'public index mismatch'
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die 'public JS/CSS mismatch'
 done
 mapfile -t svgs < <(find "$ROOT/vtt/assets" -maxdepth 1 -name '*.svg' -printf '%f\n' | sort)
 ((${#svgs[@]} > 0)) || die 'no SVG assets in candidate'
 for name in "${svgs[@]:0:8}" "${svgs[@]: -8}";do
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$ROOT/vtt/assets/$name")" ]] || die "public SVG mismatch: $name"
 done
 ready || die 'final API readiness failed'
 api_changed=0;ui_changed=0
 log "CHAT_CORRECTIONS_RELEASE_OK: $ID; backup=$BACKUP; API overlay + frontend live"
 log 'Live two-session acceptance is still required for presence, deletion permissions and 3s refresh.'
}
main "$@"
