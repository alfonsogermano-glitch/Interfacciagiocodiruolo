#!/usr/bin/env bash
# Production parity release 193b: owner remove-player API route and Schede
# character/PNG/monster three-dot action menu parity. No SQL migration.
# One command: sudo bash release.sh --apply
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C

ID=20261225-parity-193b
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-parity-193b
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
AUTH=/opt/hollowgate/aruba-source/apps/aruba-auth-web/app.mjs
CADDYFILE=/opt/hollowgate/aruba-source/deploy/aruba/Caddyfile.auth-trial
CSS_SHA=39537dd4f8c6e02706b480541b29c61f8df2bcb790862bd5ffef6dd587aa82f0
AUTH_SHA=aecfa9dde9e572018cd69f7eff362bc478379a5c515103b42644b36488cc57af
CADDY_SHA=9f420054c25d22f4eadcc8d59888b56360a97386d7f4f69c4ac4d860e78159d4
FAKE_COOKIE=$(printf 'A%.0s' {1..43})
PG=hollowgate-postgres-1
IMAGE=hollowgate-api:parity-193b
BASELINE_TAG=hollowgate-api:parity-193b-baseline
BASELINE_API_TAG=hollowgate-api:parity-188b
OLD_INDEX=a5d8ebbe2f5a45936e77a3856bd801189942805221b6e9c3ee0c1c02bb87e939
NEW_INDEX=3b20127930d9ead8f928f6c15641d3a79647d3d43b79513bb502294addf2ee74
SQL_FILES=()

compose=()
EXPECTED_IMAGE=''
NEW_IMAGE_ID=''
api_changed=0
ui_changed=0
sql_changed=0
clone_created=0
qa_created=0
CLONE_DB=''
QA_NAME=''
QA_ENV=''
TMP_DIR=''

die(){ printf 'PARITY_193B_STOPPED: %s\n' "$*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
app_hash(){
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  -H "Cookie: __Host-hg_session=$FAKE_COOKIE" \
  "${BASE}/?release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
ready(){
 curl -fsS --retry 8 --retry-delay 2 --retry-all-errors --max-time 10 \
  "$BASE/ready" | grep -q '"database":"ready"'
}
local_ready(){
 docker exec "$1" node -e \
  "fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
  >/dev/null 2>&1
}
cleanup_resources(){
 if (( qa_created )); then
  docker rm -f "$QA_NAME" >/dev/null 2>&1 || true
  qa_created=0
 fi
 if (( clone_created )); then
  docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE_DB" >/dev/null 2>&1 || true
  clone_created=0
 fi
 if [[ -n ${QA_ENV:-} && -e $QA_ENV ]]; then rm -f "$QA_ENV"; QA_ENV=''; fi
 if [[ -n ${TMP_DIR:-} && -d $TMP_DIR ]]; then rm -rf "$TMP_DIR"; TMP_DIR=''; fi
}
restore_ui(){
 [[ -f "$BACKUP/index.html" ]] || return 1
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" || return 1
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || return 1
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]]
}
restore_api(){
 [[ -f "$BACKUP/rollback.yaml" ]] || return 1
 "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api >/dev/null 2>&1 || return 1
 local n ready_ok=0
 for n in {1..60}; do
  if local_ready "$API"; then ready_ok=1; break; fi
  sleep 1
 done
 [[ $ready_ok == 1 ]] || return 1
 [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] || return 1
 local n2
 for n2 in {1..20}; do if ready; then break; fi; sleep 2; done
 ready || return 1
}
revert_all(){
 local failed=0
 if (( api_changed )); then
  if restore_api; then api_changed=0; else failed=1; fi
 fi
 if (( ui_changed )); then
  if restore_ui; then ui_changed=0; else failed=1; fi
 fi
 return $failed
}
finish(){
 local rc=$?
 trap - EXIT
 cleanup_resources
 if (( rc != 0 )); then
  if (( api_changed || ui_changed )); then
   if revert_all; then
    echo 'PARITY_193B_ROLLBACK_OK: old API and frontend restored; additive SQL remains compatible' >&2
   else
    echo "PARITY_193B_ROLLBACK_INCOMPLETE: inspect $BACKUP" >&2
   fi
  elif (( sql_changed )); then
   echo "PARITY_193B_FAILED_AFTER_SQL: API/frontend unchanged; additive SQL remains; inspect $BACKUP" >&2
  elif [[ -d $BACKUP ]]; then
   local failed
   failed="${BACKUP}.failed-$(date -u +%Y%m%dT%H%M%SZ)"
   if mv -T "$BACKUP" "$failed"; then
    echo "PARITY_193B_NO_CHANGES: evidence moved to $failed" >&2
   fi
  fi
  echo "PARITY_193B_FAILED: exit=$rc; inspect $BACKUP; do not retry blindly" >&2
 fi
 exit "$rc"
}
check_protected(){
 local c=$1 label=$2 s
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/ice-credentials',{method:'POST',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label ice-credentials status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label chapter-map status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaign-entity-folders?campaignId=00000000-0000-4000-8000-000000000001&entityType=npc').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label entity folders status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/locations').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative locations status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/catalog/native/npcs/00000000-0000-4000-8000-000000000002/media/portrait',{method:'DELETE',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{\"revision\":1}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label catalog media delete status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/folder',{method:'PATCH',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{\"folderId\":null}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative folder status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/unassign',{method:'POST',headers:{origin:'https://www.hollowgate.quest'}}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative unassign status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/dice-standard-styles').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label dice styles status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaign-notes/trash/purge',{method:'POST',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label note purge status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/bootstrap').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label bootstrap status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/remove-player',{method:'POST',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{\"playerId\":\"00000000-0000-4000-8000-000000000003\"}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label remove-player status=$s" >&2; return 1; }
 echo "$label protected endpoints: ice=401 map=401 entity-folders=401 locations=401 narrative-folder=401 unassign=401 catalog-media=401 styles=401 purge=401 bootstrap=401 remove-player=401"
}
sql_preconditions(){
 local out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT
 (to_regprocedure('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)') IS NULL),
 (to_regprocedure('hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)') IS NOT NULL),
 (position('sync_map_note_images' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)'::regprocedure))>0),
 (to_regprocedure('hollowgate_vtt.assign_native_catalog_entry(uuid,text,uuid,integer,uuid)') IS NOT NULL),
 (to_regclass('hollowgate_vtt.campaign_documents') IS NOT NULL),
 (to_regclass('hollowgate_vtt.catalog_entity_media') IS NOT NULL),
 pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER');") || return 1
 [[ $out == 't|t|t|t|t|t|t' ]]
}
verify_schema(){
 local db=$1 out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$db" -c "
SELECT
 (to_regprocedure('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)','EXECUTE'),
 (position('notes-order' in pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname='campaign_documents_document_key_check' LIMIT 1)))>0),
 (position('notes-order' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)'::regprocedure))>0),
 (position('sync_map_note_images' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)'::regprocedure))>0),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)','EXECUTE');") || return 1
 [[ $out == 't|t|t|t|t|t' ]]
}
apply_migrations(){
 local db=$1 prefix=$2 file
 for file in "${SQL_FILES[@]}"; do
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$db" \
   < "$ROOT/$file" > "${prefix}-${file}.log" 2>&1 || return 1
 done
}
write_compose_overrides(){
 local dir=$1
 python3 - "$dir" "$IMAGE" "$BASELINE_TAG" <<'PY'
import json, sys
from pathlib import Path
out = Path(sys.argv[1])
image, baseline_tag = sys.argv[2:4]
live = json.loads((out / 'previous-api.json').read_text())[0]
env = dict(item.split('=', 1) for item in live['Config']['Env'])
mounts = live.get('Mounts') or []
def emit(filename, image_name):
    content = 'services:\n  aruba-api:\n    image: ' + image_name + '\n    environment:\n'
    content += ''.join('      ' + k + ': ' + json.dumps(v.replace('$', '$$')) + '\n'
                       for k, v in sorted(env.items()))
    content += '    volumes:\n'
    for mount in mounts:
        kind = mount['Type']
        if kind not in ('bind', 'volume'):
            raise SystemExit('Unsupported mount type: ' + kind)
        source = mount.get('Name') if kind == 'volume' else mount.get('Source')
        content += '      - type: ' + kind + '\n'
        content += '        source: ' + json.dumps(source) + '\n'
        content += '        target: ' + json.dumps(mount['Destination']) + '\n'
        content += '        read_only: ' + ('true' if not mount.get('RW', True) else 'false') + '\n'
    (out / filename).write_text(content)
emit('candidate.yaml', image)
emit('rollback.yaml', baseline_tag)
PY
}
main(){
 local mode=${1:-}
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]]; then
  [[ ! -e "$CANONICAL" ]] || die 'canonical release already exists; use canonical command'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.parity-193b.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release.sh" "$@" 
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 exec 8>/run/lock/hollowgate-menu-services.lock
 flock -n 9 && flock -n 8 || die 'another release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'

 local project working configs files file
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ $project == hollowgate-production-private && -n $working && -d $working ]] ||
  die 'Compose provenance differs'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a files <<< "$configs"
 for file in "${files[@]}"; do
  [[ -f $file ]] || die 'Compose file missing'
  compose+=(-f "$file")
 done

 if [[ $mode == --rollback ]]; then
  [[ -d $BACKUP ]] || die 'rollback evidence missing'
  EXPECTED_IMAGE=$(docker image inspect -f '{{.Id}}' "$BASELINE_TAG" 2>/dev/null) ||
   die 'baseline tag missing'
  [[ -n $EXPECTED_IMAGE ]] || die 'baseline tag image missing'
  local cur_id cur_idx
  cur_id=$(docker inspect -f '{{.Image}}' "$API")
  [[ $cur_id == "$EXPECTED_IMAGE" || $(docker inspect -f '{{.Config.Image}}' "$API") == "$IMAGE" ]] ||
   die 'unknown newer API; manual review'
  cur_idx=$(hash "$WEB/index.html")
  [[ $cur_idx == "$NEW_INDEX" || $cur_idx == "$OLD_INDEX" ]] ||
   die 'unknown newer frontend; manual review'
  api_changed=1
  if [[ $cur_idx == "$NEW_INDEX" ]]; then ui_changed=1; fi
  revert_all || die 'ROLLBACK_INCOMPLETE'
  api_changed=0; ui_changed=0
  echo 'PARITY_193B_ROLLBACK_OK: additive SQL remains compatible'
  return 0
 fi

 [[ ! -e $BACKUP ]] || die 'backup path already exists; do not repeat'
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true ]] || die 'production API stopped'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_API_TAG" ]] ||
  die 'production API baseline tag differs'
 [[ $(docker inspect -f '{{.Config.User}}' "$API") != root && -n $(docker inspect -f '{{.Config.User}}' "$API") ]] ||
  die 'unexpected production API user'
 [[ $(docker exec "$API" node -p 'process.env.PGUSER') == hollowgate_auth_app ]] ||
  die 'production API database role differs'
 [[ $(docker exec "$API" node -p 'process.env.PGDATABASE') == hollowgate ]] ||
  die 'production API database differs'
 [[ $(docker exec "$API" node -p 'process.env.PGHOST') == postgres ]] ||
  die 'production API database host differs'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'Frontend file baseline differs'
 [[ $(app_hash) == "$OLD_INDEX" ]] || die 'Public frontend baseline differs'
 [[ $(hash "$AUTH") == "$AUTH_SHA" ]] || die 'auth app baseline differs'
 [[ $(hash "$CADDYFILE") == "$CADDY_SHA" ]] || die 'edge baseline differs'
 [[ $(hash "$WEB/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] || die 'CSS baseline differs'
 ready || die 'Production API not ready'
 verify_schema hollowgate >/dev/null || die 'live schema preconditions differ'

 local path name
 for path in "$ROOT"/vtt/assets/*; do
  [[ -f $path && ! -L $path ]] || die 'invalid bundle asset'
  name=$(basename -- "$path")
  if [[ -e $WEB/assets/$name ]]; then
   cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name"
  fi
 done

 TMP_DIR=$(mktemp -d /tmp/hg-parity-193b.XXXXXX)
 docker inspect "$API" > "$TMP_DIR/previous-api.json"
 write_compose_overrides "$TMP_DIR"
 "${compose[@]}" -f "$TMP_DIR/candidate.yaml" config --quiet > "$TMP_DIR/compose.log" 2>&1 ||
  { cat "$TMP_DIR/compose.log" >&2; die 'candidate Compose invalid'; }
 "${compose[@]}" -f "$TMP_DIR/rollback.yaml" config --quiet >> "$TMP_DIR/compose.log" 2>&1 ||
  { cat "$TMP_DIR/compose.log" >&2; die 'rollback Compose invalid'; }
 local live_image
 live_image=$(docker inspect -f '{{.Image}}' "$API")
 if docker image inspect "$BASELINE_TAG" >/dev/null 2>&1; then
  [[ $(docker image inspect -f '{{.Id}}' "$BASELINE_TAG") == "$live_image" ]] ||
   die 'baseline tag differs from current API image'
 else
  docker image tag "$live_image" "$BASELINE_TAG"
 fi
 docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE_TAG" -t "$IMAGE" "$ROOT/api-overlay" \
  > "$TMP_DIR/build.log" 2>&1 || { cat "$TMP_DIR/build.log" >&2; die 'API image build failed'; }
 NEW_IMAGE_ID=$(docker image inspect -f '{{.Id}}' "$IMAGE")
 [[ -n $NEW_IMAGE_ID && $NEW_IMAGE_ID != "$live_image" ]] || die 'new image id invalid'
 if ! diff -u <(awk '{print $1" "$2}' "$ROOT/SRCSHA256" | sort -k2) \
  <(docker run --rm --network none --entrypoint sh "$IMAGE" -c 'cd /app/src && sha256sum *.mjs' |
    awk '{print $1" "$2}' | sort -k2) > "$TMP_DIR/src-diff.log"; then
  cat "$TMP_DIR/src-diff.log" >&2
  die 'image source differs from bundle'
 fi
 [[ $(docker run --rm --network none --entrypoint sh "$IMAGE" -c \
  'find /app/src -maxdepth 1 -type f -name "*.mjs" | wc -l') == $(wc -l < "$ROOT/SRCSHA256") ]] ||
  die 'image source file count differs'
 local test_args=() t
 for t in parity-193.test.mjs parity-188.test.mjs parity-187.test.mjs parity-186.test.mjs parity-185.test.mjs \
  narrative-content-service.test.mjs narrative-content-contract.test.mjs narrative-content-http.test.mjs \
  campaign-chat-service.test.mjs campaign-notes-http.test.mjs campaign-notes-service.test.mjs \
  auth-http.test.mjs chapter-http-contract.test.mjs campaign-folders-http.test.mjs; do
  test_args+=("/app/test/$t")
 done
 docker run --rm --network none --entrypoint node "$IMAGE" --test "${test_args[@]}" \
  > "$TMP_DIR/unit-tests.log" 2>&1 ||
  { tail -n 80 "$TMP_DIR/unit-tests.log" >&2; die 'API unit tests failed'; }
 tail -n 8 "$TMP_DIR/unit-tests.log"
 echo "PARITY_193B_PREFLIGHT_OK image=$NEW_IMAGE_ID"
 if [[ $mode == --preflight ]]; then
  trap - EXIT
  cleanup_resources
  return 0
 fi

 install -d -m 0700 "$BACKUP"
 cp "$TMP_DIR/previous-api.json" "$BACKUP/previous-api.json"
 cp "$TMP_DIR/candidate.yaml" "$BACKUP/candidate.yaml"
 cp "$TMP_DIR/rollback.yaml" "$BACKUP/rollback.yaml"
 cp "$TMP_DIR/compose.log" "$BACKUP/compose.log"
 cp "$TMP_DIR/build.log" "$BACKUP/build.log"
 cp "$TMP_DIR/unit-tests.log" "$BACKUP/unit-tests.log"
 rm -rf "$TMP_DIR"; TMP_DIR=''
 docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump" ||
  die 'database backup failed'
 [[ -s $BACKUP/database.dump ]] || die 'database backup empty'
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'

 CLONE_DB="hg_parity_193b_$$"
 QA_NAME="hg-parity-193b-qa-$$"
 docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE_DB" ||
  die 'rehearsal clone create failed'
 clone_created=1
 docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE_DB" \
  < "$BACKUP/database.dump" > "$BACKUP/rehearsal-restore.log" 2>&1 ||
  die 'backup restore rehearsal failed'
 apply_migrations "$CLONE_DB" "$BACKUP/rehearsal" ||
  die 'SQL rehearsal failed'
 verify_schema "$CLONE_DB" > "$BACKUP/rehearsal-schema.log" ||
  { cat "$BACKUP/rehearsal-schema.log" >&2; die 'rehearsal schema verification failed'; }

 QA_ENV=$(mktemp /run/hg-parity-193b-qa.XXXXXX)
 docker inspect "$API" | python3 -c '
import json, sys
data = json.load(sys.stdin)[0]
env = data["Config"]["Env"]
assert all("\n" not in value and "\r" not in value for value in env)
sys.stdout.write("\n".join(env) + "\n")
' > "$QA_ENV"
 local runtime_user group
 runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
 local identity=(--user "$runtime_user")
 while IFS= read -r group; do
  [[ -z $group ]] || identity+=(--group-add "$group")
 done < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
 docker run -d --name "$QA_NAME" "${identity[@]}" --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges:true \
  --network hollowgate-db --volumes-from "$API":ro \
  --env-file "$QA_ENV" -e PGDATABASE="$CLONE_DB" \
  --entrypoint node "$IMAGE" /app/src/index.mjs > "$BACKUP/qa-container-id" ||
  die 'rehearsal API container start failed'
 qa_created=1
 local n qa_ready=0
 for n in {1..60}; do
  if local_ready "$QA_NAME"; then qa_ready=1; break; fi
  sleep 1
 done
 if [[ $qa_ready != 1 ]]; then
  docker logs "$QA_NAME" > "$BACKUP/rehearsal-qa.log" 2>&1 || true
  die 'rehearsal API not ready'
 fi
 check_protected "$QA_NAME" rehearsal > "$BACKUP/rehearsal-protected.log" ||
  { cat "$BACKUP/rehearsal-protected.log" >&2; die 'rehearsal protected endpoint check failed'; }
 docker logs "$QA_NAME" > "$BACKUP/rehearsal-qa.log" 2>&1 || true
 docker rm -f "$QA_NAME" >/dev/null; qa_created=0
 docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE_DB"; clone_created=0
 rm -f "$QA_ENV"; QA_ENV=''
 echo 'PARITY_193B_REHEARSAL_OK'

 apply_migrations hollowgate "$BACKUP/live" ||
  die 'live SQL apply failed'
 sql_changed=1
 verify_schema hollowgate > "$BACKUP/schema-before-api.log" ||
  { cat "$BACKUP/schema-before-api.log" >&2; die 'live schema verification failed'; }
 echo 'PARITY_193B_SCHEMA_OK'

 api_changed=1
 "${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api \
  > "$BACKUP/compose-up.log" 2>&1 ||
  { cat "$BACKUP/compose-up.log" >&2; die 'production API recreate failed'; }
 local api_ready=0
 for n in {1..60}; do
  if local_ready "$API"; then api_ready=1; break; fi
  sleep 1
 done
 [[ $api_ready == 1 ]] || die 'production API not ready after recreate'
 [[ $(docker inspect -f '{{.Image}}' "$API") == "$NEW_IMAGE_ID" ]] ||
  die 'new API image not active'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$IMAGE" ]] ||
  die 'new API tag not active'
 check_protected "$API" 'production API' > "$BACKUP/protected-internal.log" ||
  { cat "$BACKUP/protected-internal.log" >&2; die 'production protected endpoint check failed'; }
 ready || die 'Public API not ready after API switch'
 echo 'PARITY_193B_API_OK'

 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  if [[ ! -e $WEB/assets/$name ]]; then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 ui_changed=1
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]] || die 'installed index differs'
 [[ $(app_hash) == "$NEW_INDEX" ]] || die 'Public index differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$path")" ]] ||
   die "Public asset differs: $name"
 done
 local status
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "public health status differs: $status"
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \
  "$BASE/?release_check=$(date +%s%N)-$RANDOM" | grep -q 'id="landing"' ||
  die 'public landing differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'legacy vtt redirect probe failed'
 [[ $status =~ ^30[1278]$ ]] || die "legacy vtt redirect status differs: $status"
 local final
 final=$(curl -fsSL --max-time 30 -o /dev/null -w '%{url_effective}' "$BASE/vtt/?release_check=$(date +%s%N)") ||
  die 'legacy vtt redirect follow failed'
 [[ $final == "$BASE/" ]] || die "legacy vtt redirect target differs: $final"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'public TURN probe failed'
 [[ $status == 401 ]] || die "public TURN status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content") ||
  die 'public chapter-map probe failed'
 [[ $status == 401 ]] || die "public chapter-map status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/dice-standard-styles") ||
  die 'public dice styles probe failed'
 [[ $status == 401 ]] || die "public dice styles status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  "$BASE/vtt/campaign-entity-folders?campaignId=00000000-0000-4000-8000-000000000001&entityType=npc") ||
  die 'public entity folders probe failed'
 [[ $status == 401 ]] || die "public entity folders status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/locations") ||
  die 'public narrative locations probe failed'
 [[ $status == 401 ]] || die "public narrative locations status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X DELETE \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{"revision":1}' \
  "$BASE/vtt/catalog/native/npcs/00000000-0000-4000-8000-000000000002/media/portrait") ||
  die 'public catalog media delete probe failed'
 [[ $status == 401 ]] || die "public catalog media delete status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X PATCH \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{"folderId":null}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/folder") ||
  die 'public narrative folder probe failed'
 [[ $status == 401 ]] || die "public narrative folder status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/unassign") ||
  die 'public narrative unassign probe failed'
 [[ $status == 401 ]] || die "public narrative unassign status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  -X POST -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/campaign-notes/trash/purge") ||
  die 'public note purge probe failed'
 [[ $status == 401 ]] || die "public note purge status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/bootstrap") ||
  die 'public bootstrap probe failed'
 [[ $status == 401 ]] || die "public bootstrap status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{"playerId":"00000000-0000-4000-8000-000000000003"}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/remove-player") ||
  die 'public remove-player probe failed'
 [[ $status == 401 ]] || die "public remove-player status differs: $status"
 ready || die 'Public API not ready at end'
 api_changed=0; ui_changed=0; sql_changed=0
 echo "PARITY_193B_RELEASE_OK: backup=$BACKUP image=$NEW_IMAGE_ID"
}
main "$@"
