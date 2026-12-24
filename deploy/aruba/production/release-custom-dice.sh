#!/usr/bin/env bash
# Custom 27: additive SQL, baseline-image API overlay, atomic frontend index.
# No production fixture writes and NEVER an automatic destructive DB restore.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261128-custom-dice-27
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-custom-dice-27
BACKUP=/opt/hollowgate/backups/$ID
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BASE=https://www.hollowgate.quest
CANDIDATE=hollowgate-api:custom-dice-27
BASELINE=hollowgate-api:custom-dice-27-baseline
OLD=3c54dd5e8f7e1f8fecd37972e2f49c0bb2afe18d29f1f620e614f970894e197d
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
  [[ ! -L "$path" ]] || die "symlink in bundle"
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
   stage=$(mktemp -d /opt/hollowgate/releases/.custom-dice-27.XXXXXX)
   cp -a "$ROOT/." "$stage/"
   chown -R root:root "$stage"
   find "$stage" -type d -exec chmod 700 {} +
   find "$stage" -type f -exec chmod 600 {} +
   (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy checksum mismatch'
   mv -T "$stage" "$CANONICAL"
  fi
  exec bash "$CANONICAL/release-custom-dice.sh" "$@"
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
 log 'ROLLBACK_OK: previous API/index restored; additive SQL and all data preserved'
}
finish(){
 local code=$?
 trap - EXIT
 if (( code && (ui_changed || api_changed) ));then restore || true;fi
 if (( code ));then log "RELEASE_STOPPED: evidence=$BACKUP; never blindly retry or restore the database";fi
 exit "$code"
}
preflight(){
 local expected relative actual flag path
 [[ ! -e "$BACKUP" ]] || die 'backup exists; inspect previous attempt instead of blindly retrying'
 [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'live frontend baseline changed'
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true && $(docker inspect -f '{{.State.Running}}' "$PG") == true ]] || die 'API/PostgreSQL not running'
 for image in "$CANDIDATE" "$BASELINE";do
  ! docker image inspect "$image" >/dev/null 2>&1 || die 'release image tag already exists'
 done
 while read -r expected relative;do
  [[ "$relative" =~ ^src/[a-z-]+\.mjs$ ]] || die 'invalid API baseline path'
  actual=$(docker exec "$API" sha256sum "/app/$relative" | cut -d' ' -f1)
  [[ "$actual" == "$expected" ]] || die "API baseline changed: $relative"
 done < "$ROOT/API-BASELINE.SHA256SUMS"
 while read -r relative;do docker exec "$API" test ! -e "/app/$relative" || die "unexpected new API module: $relative";done < "$ROOT/API-NEW-FILES"
 for flag in AUTH_VTT_CAMPAIGNS_ENABLED AUTH_VTT_DICE_FORMULAS_ENABLED AUTH_VTT_CAMPAIGN_CHAT_ENABLED AUTH_VTT_NOTE_IMAGES_ENABLED AUTH_VTT_NOTE_IMAGE_MAP_ENABLED;do
  [[ $(docker exec "$API" node -p "process.env.$flag") == true ]] || die "required live feature missing: $flag"
 done
 for flag in AUTH_VTT_DICE_LIBRARY_CORE_ENABLED AUTH_VTT_DICE_FACE_IMAGES_ENABLED;do
  [[ $(docker exec "$API" node -p "process.env.$flag??'false'") == false ]] || die "Custom flag already enabled: $flag"
 done
 [[ $(docker exec "$PG" psql -XqAt -U hollowgate -d hollowgate -v ON_ERROR_STOP=1 -c \
  "SELECT to_regclass('hollowgate_vtt.custom_dice') IS NULL AND to_regclass('hollowgate_vtt.dice_library_folders') IS NULL AND to_regclass('hollowgate_vtt.dice_face_blobs') IS NULL AND to_regclass('hollowgate_vtt.note_dice_face_links') IS NULL") == t ]] || die 'unexpected existing Custom schema'
 # Require the exact successful operator rehearsal, not an unverified boolean.
 local proof=/opt/hollowgate/backups/20261128T181657Z-custom-dice-rehearsal
 [[ $(stat -c %u "$proof") == 0 ]] || die 'rehearsal evidence not root-owned'
 grep -q CUSTOM_DICE_CLONE_SMOKE_OK "$proof/smoke.log"
 grep -q CUSTOM_DICE_POSTGRES_CONCURRENCY_OK "$proof/concurrency.log"
 cmp "$proof/existing-data.before.sha256" "$proof/existing-data.after.sha256"
 while read -r expected relative;do
  if [[ "$relative" =~ ^00[2-6]_.*\.sql$ ]];then
   grep -Fxq "$expected  $relative" "$proof/package-SHA256SUMS" || die 'SQL differs from operator rehearsal'
  fi
 done < "$ROOT/SHA256SUMS"
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f "$path" && ! -L "$path" ]] || die 'unexpected frontend asset'
  [[ ! -e "$WEB/assets/$(basename "$path")" ]] || cmp -s "$path" "$WEB/assets/$(basename "$path")" || die 'asset collision'
 done
 ready || die 'public API not ready'
 log 'CUSTOM_DICE_PREFLIGHT_OK'
}
main(){
 local mode=${1:-} old_image evidence clone probe flag path name
 [[ $EUID == 0 ]] || die 'run with sudo'
 [[ "$mode" == --preflight || "$mode" == --apply || "$mode" == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
 freeze "$@"
 exec 8>/run/lock/hollowgate-custom-dice-27.lock
 exec 9>/run/lock/hollowgate-menu-services.lock
 exec 7>/run/lock/hollowgate-functional-ui.lock
 flock -n 8 && flock -n 9 && flock -n 7 || die 'another release is running'
 trap finish EXIT
 trap 'exit 1' HUP INT TERM
 compose_provenance
 if [[ "$mode" == --rollback ]];then
  [[ -f "$BACKUP/rollback.yaml" && -f "$BACKUP/index.html" && -f "$BACKUP/previous-image-id" ]] || die 'rollback evidence missing'
  local current_index current_image
  current_index=$(hash "$WEB/index.html")
  [[ "$current_index" == "$OLD" || "$current_index" == "$(hash "$ROOT/vtt/index.html")" ]] || die 'unknown newer frontend; refusing to overwrite'
  current_image=$(docker inspect -f '{{.Image}}' "$API")
  [[ "$current_image" == "$(cat "$BACKUP/previous-image-id")" || "$current_image" == "$(docker image inspect -f '{{.Id}}' "$CANDIDATE")" ]] || die 'unknown newer API; refusing to overwrite'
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
 # Detect edited env/compose files BEFORE touching runtime; do not discard them.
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
 printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_DICE_LIBRARY_CORE_ENABLED: "false"\n      AUTH_VTT_DICE_FACE_IMAGES_ENABLED: "false"\n' "$BASELINE" > "$BACKUP/rollback.yaml"
 docker build --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$CANDIDATE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1
 # Fresh full backup/restore + migrations + concurrent SQL tests, clone only.
 bash "$ROOT/rehearse-custom-dice-clone.sh" > "$BACKUP/rehearsal.log" 2>&1
 grep -q CUSTOM_DICE_RESTORE_CLONE_SMOKE_OK "$BACKUP/rehearsal.log"
 evidence=$(awk '/^Evidence: / {print $2}' "$BACKUP/rehearsal.log")
 [[ "$evidence" =~ ^/opt/hollowgate/backups/[0-9]{8}T[0-9]{6}Z-custom-dice-rehearsal$ ]] || die 'unexpected clone evidence path'
 clone=$(cat "$evidence/clone-database.txt")
 python3 "$ROOT/custom-dice-candidate-qa.py" "$clone" "$CANDIDATE" "$BACKUP" hg-custom-dice-27-qa
 # No source DB writes have occurred up to here.
 log 'CANDIDATE_CLONE_QA_OK: actual API image, real cloned auth sessions and PostgreSQL'
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e "$WEB/assets/$name" ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die 'installed asset differs'
 done
 # One transaction for ALL five migrations; failure leaves source schema intact.
 docker exec -i "$PG" psql -X -U hollowgate -d hollowgate -v ON_ERROR_STOP=1 < "$ROOT/custom-dice-all.sql" > "$BACKUP/production-schema.log" 2>&1
 printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_DICE_LIBRARY_CORE_ENABLED: "true"\n      AUTH_VTT_DICE_FACE_IMAGES_ENABLED: "true"\n' "$CANDIDATE" > "$BACKUP/candidate.yaml"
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
allowed={'AUTH_VTT_DICE_LIBRARY_CORE_ENABLED','AUTH_VTT_DICE_FACE_IMAGES_ENABLED'}
for k,v in old.items():
 if k.startswith('AUTH_') and k not in allowed and new.get(k)!=v:raise SystemExit('Existing feature flag changed: '+k)
for k in allowed:
 if new.get(k)!='true':raise SystemExit('Custom flag not enabled: '+k)
PY
 for path in custom-dice dice-folders dice-face-images/00000000-0000-4000-8000-000000000002/content;do
  probe=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/$path")
  [[ "$probe" == 401 ]] || die "native route is not fail-closed: $path"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 ui_changed=1
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$(hash "$ROOT/vtt/index.html")" ]] || die 'public index differs from candidate'
 for path in "$ROOT"/vtt/assets/*;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die 'public asset differs'
 done
 ready || die 'final API readiness failed'
 api_changed=0;ui_changed=0
 log "CUSTOM_DICE_RELEASE_OK: $ID; backup=$BACKUP; previous assets and all data preserved"
 log 'Authenticated browser/multiplayer acceptance remains separate from public readiness.'
}
main "$@"
