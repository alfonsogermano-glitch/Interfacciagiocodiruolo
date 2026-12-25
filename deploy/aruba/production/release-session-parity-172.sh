#!/usr/bin/env bash
# Production Session parity release: API overlay, additive SQL migrations,
# private chapter-map migration, Note revisions and VTT bundle.
# One command: sudo bash release.sh --apply
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C

ID=20261224-session-parity-172
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-session-parity-172
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
IMAGE=hollowgate-api:session-parity-172
BASELINE_IMAGE=hollowgate-api:invite-eligibility-160
BASELINE_IMAGE_ID=sha256:00e77cb2b52c35e0ceed596978fc6236600fab173243599ef3e12c7c188117fd
BASELINE_TAG=hollowgate-api:session-parity-172-baseline
OLD_INDEX=9becf8fd926ef917a985daae1ed36298e6704a4c46d844deaba0bdd0a51a5c84
NEW_INDEX=f8eadf0925bee8c7767171d153a136a5ab37ea79ff399794efa701ea34850895
TURN_SOURCE=/opt/hollowgate/config/turn_api_shared_secret
TURN_PEER=/opt/hollowgate/config/turn_shared_secret
TURN_URLS='turn:turn.hollowgate.quest:3478?transport=udp,turns:turn.hollowgate.quest:5349?transport=tcp'
TESTS=(
 chapter-map-service.test.mjs
 chapter-http.test.mjs
 campaign-notes-service.test.mjs
 campaign-notes-http.test.mjs
 signaling-identity-service.test.mjs
 signaling-session-coordinator.test.mjs
 signaling-websocket-gateway.test.mjs
 turn-credential-service.test.mjs
 turn-credential-http.test.mjs
 game-session-bootstrap.test.mjs
 auth-http.test.mjs
)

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

die(){ printf 'SESSION_PARITY_172_STOPPED: %s\n' "$*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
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
    echo 'SESSION_PARITY_172_ROLLBACK_OK: old API and frontend restored; additive SQL remains compatible' >&2
   else
    echo "SESSION_PARITY_172_ROLLBACK_INCOMPLETE: inspect $BACKUP" >&2
   fi
  elif (( sql_changed )); then
   echo "SESSION_PARITY_172_FAILED_AFTER_SQL: API/frontend unchanged; additive SQL remains; inspect $BACKUP" >&2
  elif [[ -d $BACKUP ]]; then
   local failed
   failed="${BACKUP}.failed-$(date -u +%Y%m%dT%H%M%SZ)"
   if mv -T "$BACKUP" "$failed"; then
    echo "SESSION_PARITY_172_NO_CHANGES: evidence moved to $failed" >&2
   fi
  fi
  echo "SESSION_PARITY_172_FAILED: exit=$rc; inspect $BACKUP; do not retry blindly" >&2
 fi
 exit "$rc"
}
ws_status(){
 docker exec "$1" node --input-type=module -e "
import {WebSocket} from 'ws';
const ws=new WebSocket('ws://127.0.0.1:3000/vtt/signaling?campaignId=00000000-0000-4000-8000-000000000001&role=player',{origin:'https://www.hollowgate.quest'});
const timer=setTimeout(()=>{console.log('TIMEOUT');process.exit(1)},5000);
ws.on('unexpected-response',(req,res)=>{clearTimeout(timer);console.log(String(res.statusCode));process.exit(res.statusCode===401?0:1)});
ws.on('open',()=>{clearTimeout(timer);console.log('OPEN');process.exit(1)});
ws.on('error',()=>{});
"
}
check_protected(){
 local c=$1 label=$2 s
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/ice-credentials',{method:'POST',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label ice-credentials status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label chapter-map status=$s" >&2; return 1; }
 s=$(ws_status "$c") || return 1
 [[ $s == 401 ]] || { echo "$label signaling status=$s" >&2; return 1; }
 echo "$label protected endpoints: ice=401 map=401 signaling=401"
}
schema_preconditions(){
 local out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT
 (to_regclass('hollowgate_vtt.chapter_documents') IS NOT NULL),
 (to_regclass('hollowgate_vtt.chapter_map_images') IS NULL),
 (to_regprocedure('hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)') IS NULL),
 (to_regprocedure('hollowgate_vtt.read_member_chapter_map(uuid,uuid,uuid)') IS NULL),
 (NOT EXISTS(SELECT 1 FROM information_schema.columns
  WHERE table_schema='hollowgate_vtt' AND table_name='campaign_notes' AND column_name='edit_revision')),
 (to_regprocedure('hollowgate_vtt.save_member_campaign_note_if_revision(uuid,uuid,uuid,bigint,text,jsonb,integer,text)') IS NULL),
 (to_regprocedure('hollowgate_vtt.member_campaign_note_revision(uuid,uuid,uuid)') IS NULL),
 (to_regprocedure('hollowgate_vtt.bump_campaign_note_revision()') IS NULL),
 pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER'),
 (to_regprocedure('hollowgate_vtt.notify_campaign_change()') IS NOT NULL);") ||
  return 1
 [[ $out == 't|t|t|t|t|t|t|t|t|t' ]]
}
verify_schema(){
 local db=$1 out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$db" -c "
SELECT
 (to_regclass('hollowgate_vtt.chapter_map_images') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.read_member_chapter_map(uuid,uuid,uuid)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.read_member_chapter_map(uuid,uuid,uuid)','EXECUTE'),
 has_table_privilege('hollowgate_auth_app','hollowgate_vtt.chapter_map_images','SELECT'),
 has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.chapter_map_images','SELECT'),
 EXISTS(SELECT 1 FROM information_schema.columns
  WHERE table_schema='hollowgate_vtt' AND table_name='campaign_notes' AND column_name='edit_revision'),
 (to_regprocedure('hollowgate_vtt.save_member_campaign_note_if_revision(uuid,uuid,uuid,bigint,text,jsonb,integer,text)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.member_campaign_note_revision(uuid,uuid,uuid)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.bump_campaign_note_revision()') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_member_campaign_note_if_revision(uuid,uuid,uuid,bigint,text,jsonb,integer,text)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.member_campaign_note_revision(uuid,uuid,uuid)','EXECUTE'),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.bump_campaign_note_revision()','EXECUTE'),
 (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hollowgate_vtt'
  AND NOT t.tgisinternal AND c.relname='campaign_notes' AND t.tgname='campaign_changed_notes'),
 (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hollowgate_vtt'
  AND NOT t.tgisinternal AND c.relname='campaign_note_folders' AND t.tgname='campaign_changed_note_folders'),
 (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hollowgate_vtt'
  AND NOT t.tgisinternal AND c.relname='campaign_notes' AND t.tgname='campaign_note_revision');") ||
  return 1
 printf '%s\n' "$out"
 [[ $out == 't|t|t|t|t|f|f|t|t|t|t|t|t|f|1|1|1' ]]
}
apply_migrations(){
 local db=$1 prefix=$2
 if (( apply_082 )); then
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$db" \
   < "$ROOT/082_vtt_campaign_note_change_events.sql" > "${prefix}-082.log" 2>&1 || return 1
 fi
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$db" \
  < "$ROOT/083_vtt_campaign_note_revisions.sql" > "${prefix}-083.log" 2>&1 || return 1
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$db" \
  < "$ROOT/002_chapter_map_images.sql" > "${prefix}-002.log" 2>&1 || return 1
}
write_compose_overrides(){
 local dir=$1
 python3 - "$dir" "$IMAGE" "$BASELINE_TAG" "$TURN_SOURCE" "$TURN_URLS" <<'PY'
import json, sys
from pathlib import Path
out = Path(sys.argv[1])
image, baseline_tag, turn_source, turn_urls = sys.argv[2:6]
live = json.loads((out / 'previous-api.json').read_text())[0]
env = dict(item.split('=', 1) for item in live['Config']['Env'])
mounts = live.get('Mounts') or []
def emit(filename, image_name, values, with_turn):
    content = 'services:\n  aruba-api:\n    image: ' + image_name + '\n    environment:\n'
    content += ''.join('      ' + k + ': ' + json.dumps(v.replace('$', '$$')) + '\n'
                       for k, v in sorted(values.items()))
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
    if with_turn:
        content += '      - type: bind\n'
        content += '        source: ' + json.dumps(turn_source) + '\n'
        content += '        target: "/run/secrets/turn_shared_secret"\n'
        content += '        read_only: true\n'
    (out / filename).write_text(content)
candidate_env = dict(env)
candidate_env.update({
    'AUTH_VTT_SIGNALING_ENABLED': 'true',
    'AUTH_VTT_GAME_SESSION_ENABLED': 'true',
    'AUTH_VTT_TURN_ENABLED': 'true',
    'AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED': 'true',
    'TURN_URLS': turn_urls,
    'TURN_SHARED_SECRET_FILE': '/run/secrets/turn_shared_secret',
})
emit('rollback.yaml', baseline_tag, env, False)
emit('candidate.yaml', image, candidate_env, True)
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
  stage=$(mktemp -d /opt/hollowgate/releases/.session-parity-172.XXXXXX)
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
 [[ $project == hollowgate-production-private && $working == /opt/hollowgate-release-20261124 &&
    -d $working ]] || die 'Compose provenance differs'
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
  [[ $EXPECTED_IMAGE == "$BASELINE_IMAGE_ID" ]] || die 'baseline tag image differs'
  local cur_image cur_id cur_idx
  cur_image=$(docker inspect -f '{{.Config.Image}}' "$API")
  cur_id=$(docker inspect -f '{{.Image}}' "$API")
  [[ $cur_image == "$IMAGE" || $cur_id == "$EXPECTED_IMAGE" ]] ||
   die 'unknown newer API; manual review'
  cur_idx=$(hash "$WEB/index.html")
  [[ $cur_idx == "$NEW_INDEX" || $cur_idx == "$OLD_INDEX" ]] ||
   die 'unknown newer frontend; manual review'
  api_changed=1
  if [[ $cur_idx == "$NEW_INDEX" ]]; then ui_changed=1; fi
  revert_all || die 'ROLLBACK_INCOMPLETE'
  api_changed=0; ui_changed=0
  echo 'SESSION_PARITY_172_ROLLBACK_OK: additive SQL remains compatible'
  return 0
 fi

 [[ ! -e $BACKUP ]] || die 'backup path already exists; do not repeat'
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true ]] || die 'production API stopped'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_IMAGE" ]] ||
  die 'API baseline image differs'
 EXPECTED_IMAGE=$(docker inspect -f '{{.Image}}' "$API")
 [[ $EXPECTED_IMAGE == "$BASELINE_IMAGE_ID" ]] || die 'API baseline image id differs'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'Frontend file baseline differs'
 [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'Public frontend baseline differs'
 ready || die 'Production API not ready'
 local flag val
 for flag in AUTH_VTT_SIGNALING_ENABLED AUTH_VTT_GAME_SESSION_ENABLED AUTH_VTT_TURN_ENABLED; do
  [[ $(docker exec "$API" printenv "$flag") == false ]] || die "$flag baseline differs"
 done
 val=$(docker exec "$API" sh -c 'printenv AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED || true')
 [[ -z $val || $val == false ]] || die 'Note revision flag baseline differs'
 for flag in AUTH_VTT_CHAPTERS_ENABLED AUTH_VTT_CAMPAIGN_NOTES_ENABLED AUTH_VTT_CAMPAIGN_NOTE_FOLDERS_ENABLED; do
  [[ $(docker exec "$API" printenv "$flag") == true ]] || die "$flag required baseline differs"
 done
 [[ $(docker exec "$API" node -p 'process.env.PGUSER') == hollowgate_auth_app ]] ||
  die 'production API database role differs'
 [[ $(docker exec "$API" node -p 'process.env.PGDATABASE') == hollowgate ]] ||
  die 'production API database differs'
 [[ $(docker exec "$API" node -p 'process.env.PGHOST') == postgres ]] ||
  die 'production API database host differs'
 schema_preconditions || die 'production schema preconditions differ'

 local note_triggers apply_082
 note_triggers=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \
  "SELECT coalesce(string_agg(t.tgname,',' ORDER BY t.tgname),'') FROM pg_trigger t
   JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='hollowgate_vtt' AND NOT t.tgisinternal
   AND c.relname IN ('campaign_notes','campaign_note_folders')
   AND t.tgname IN ('campaign_changed_notes','campaign_changed_note_folders');") ||
  die 'note trigger query failed'
 case "$note_triggers" in
  '') apply_082=1 ;;
  'campaign_changed_note_folders,campaign_changed_notes') apply_082=0 ;;
  *) die "partial note change triggers: $note_triggers" ;;
 esac

 [[ -f $TURN_SOURCE && ! -L $TURN_SOURCE ]] || die 'TURN secret source missing'
 [[ $(stat -c '%u:%a' "$TURN_SOURCE") == '1001:600' ]] ||
  die 'TURN secret ownership/mode differs'
 [[ -f $TURN_PEER && ! -L $TURN_PEER ]] || die 'TURN coturn secret missing'
 cmp -s "$TURN_SOURCE" "$TURN_PEER" || die 'TURN secret pair differs'
 python3 - "$TURN_SOURCE" <<'PY'
import pathlib, re, sys
raw = pathlib.Path(sys.argv[1]).read_bytes()
if not re.fullmatch(rb'[0-9a-f]{64}\n?', raw):
    raise SystemExit('TURN secret format invalid')
PY
 getent hosts turn.hollowgate.quest | grep -q . || die 'TURN hostname unresolved'
 ss -H -lntu 2>/dev/null | grep -qE ':(3478|5349)\b' || die 'TURN listener missing'

 local status
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST "$BASE/vtt/ice-credentials") ||
  die 'baseline TURN probe failed'
 [[ $status == 404 ]] || die "baseline TURN route status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content") ||
  die 'baseline chapter-map probe failed'
 [[ $status == 404 ]] || die "baseline chapter-map route status differs: $status"

 local path name
 for path in "$ROOT"/vtt/assets/*; do
  [[ -f $path && ! -L $path ]] || die 'invalid bundle asset'
  name=$(basename -- "$path")
  if [[ -e $WEB/assets/$name ]]; then
   cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name"
  fi
 done

 TMP_DIR=$(mktemp -d /tmp/hg-session-parity-172.XXXXXX)
 docker inspect "$API" > "$TMP_DIR/previous-api.json"
 write_compose_overrides "$TMP_DIR"
 "${compose[@]}" -f "$TMP_DIR/candidate.yaml" config --quiet > "$TMP_DIR/compose.log" 2>&1 ||
  { cat "$TMP_DIR/compose.log" >&2; die 'candidate Compose invalid'; }
 "${compose[@]}" -f "$TMP_DIR/rollback.yaml" config --quiet >> "$TMP_DIR/compose.log" 2>&1 ||
  { cat "$TMP_DIR/compose.log" >&2; die 'rollback Compose invalid'; }
 docker image tag "$EXPECTED_IMAGE" "$BASELINE_TAG"
 docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE_TAG" -t "$IMAGE" "$ROOT/api-overlay" \
  > "$TMP_DIR/build.log" 2>&1 || { cat "$TMP_DIR/build.log" >&2; die 'API image build failed'; }
 NEW_IMAGE_ID=$(docker image inspect -f '{{.Id}}' "$IMAGE")
 [[ -n $NEW_IMAGE_ID && $NEW_IMAGE_ID != "$EXPECTED_IMAGE" ]] || die 'new image id invalid'
 if ! diff -u <(awk '{print $1" "$2}' "$ROOT/SRCSHA256" | sort -k2) \
  <(docker run --rm --network none --entrypoint sh "$IMAGE" -c 'cd /app/src && sha256sum *.mjs' |
    awk '{print $1" "$2}' | sort -k2) > "$TMP_DIR/src-diff.log"; then
  cat "$TMP_DIR/src-diff.log" >&2
  die 'image source differs from bundle'
 fi
 [[ $(docker run --rm --network none --entrypoint sh "$IMAGE" -c \
  'find /app/src -maxdepth 1 -type f -name "*.mjs" | wc -l') == $(wc -l < "$ROOT/SRCSHA256") ]] ||
  die 'image source file count differs'
 local image_package_hash
 image_package_hash=$(docker run --rm --network none --entrypoint sha256sum "$IMAGE" /app/package.json | cut -d' ' -f1)
 [[ $image_package_hash == "$(hash "$ROOT/api-overlay/package.json")" ]] || die 'image package.json differs'
 local test_args=() t
 for t in "${TESTS[@]}"; do test_args+=("/app/test/$t"); done
 docker run --rm --network none --entrypoint node "$IMAGE" --test "${test_args[@]}" \
  > "$TMP_DIR/unit-tests.log" 2>&1 || { cat "$TMP_DIR/unit-tests.log" >&2; die 'API unit tests failed'; }
 tail -n 8 "$TMP_DIR/unit-tests.log"
 echo "SESSION_PARITY_172_PREFLIGHT_OK apply082=$apply_082 image=$NEW_IMAGE_ID"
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

 CLONE_DB="hg_session_parity_172_$$"
 QA_NAME="hg-session-parity-172-qa-$$"
 docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE_DB" ||
  die 'rehearsal clone create failed'
 clone_created=1
 docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE_DB" \
  < "$BACKUP/database.dump" > "$BACKUP/rehearsal-restore.log" 2>&1 ||
  die 'backup restore rehearsal failed'
 apply_migrations "$CLONE_DB" "$BACKUP/rehearsal" || die 'migration rehearsal failed'
 verify_schema "$CLONE_DB" > "$BACKUP/rehearsal-schema.log" ||
  { cat "$BACKUP/rehearsal-schema.log" >&2; die 'rehearsal schema verification failed'; }

 QA_ENV=$(mktemp /run/hg-session-parity-172-qa.XXXXXX)
 docker inspect "$API" | python3 -c '
import json, sys
data = json.load(sys.stdin)[0]
env = data["Config"]["Env"]
assert all("\n" not in value and "\r" not in value for value in env)
sys.stdout.write("\n".join(env) + "\n")
' > "$QA_ENV"
 local runtime_user group
 runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
 [[ -n $runtime_user && $runtime_user != 0 && $runtime_user != root ]] ||
  die 'unexpected production API user'
 local identity=(--user "$runtime_user")
 while IFS= read -r group; do
  [[ -z $group ]] || identity+=(--group-add "$group")
 done < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
 docker run -d --name "$QA_NAME" "${identity[@]}" --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges:true \
  --network hollowgate-db --volumes-from "$API":ro \
  -v "$TURN_SOURCE:/run/secrets/turn_shared_secret:ro" \
  --env-file "$QA_ENV" \
  -e PGDATABASE="$CLONE_DB" \
  -e AUTH_VTT_SIGNALING_ENABLED=true \
  -e AUTH_VTT_GAME_SESSION_ENABLED=true \
  -e AUTH_VTT_TURN_ENABLED=true \
  -e AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED=true \
  -e TURN_URLS="$TURN_URLS" \
  -e TURN_SHARED_SECRET_FILE=/run/secrets/turn_shared_secret \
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
 for flag in AUTH_VTT_SIGNALING_ENABLED AUTH_VTT_GAME_SESSION_ENABLED \
  AUTH_VTT_TURN_ENABLED AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED; do
  [[ $(docker exec "$QA_NAME" node -p "process.env.$flag") == true ]] ||
   die "rehearsal flag $flag not true"
 done
 check_protected "$QA_NAME" rehearsal > "$BACKUP/rehearsal-protected.log" ||
  { cat "$BACKUP/rehearsal-protected.log" >&2; die 'rehearsal protected endpoint check failed'; }
 docker logs "$QA_NAME" > "$BACKUP/rehearsal-qa.log" 2>&1 || true
 docker rm -f "$QA_NAME" >/dev/null; qa_created=0
 docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE_DB"; clone_created=0
 rm -f "$QA_ENV"; QA_ENV=''
 echo 'SESSION_PARITY_172_REHEARSAL_OK'

 sql_changed=1
 if (( apply_082 )); then
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
   < "$ROOT/082_vtt_campaign_note_change_events.sql" > "$BACKUP/082.log" 2>&1 ||
   die 'live SQL 082 failed'
 fi
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
  < "$ROOT/083_vtt_campaign_note_revisions.sql" > "$BACKUP/083.log" 2>&1 ||
  die 'live SQL 083 failed'
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
  < "$ROOT/002_chapter_map_images.sql" > "$BACKUP/002.log" 2>&1 ||
  die 'live SQL 002 failed'
 verify_schema hollowgate > "$BACKUP/schema-after.log" ||
  { cat "$BACKUP/schema-after.log" >&2; die 'live schema verification failed'; }
 echo 'SESSION_PARITY_172_SQL_OK'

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
 for flag in AUTH_VTT_SIGNALING_ENABLED AUTH_VTT_GAME_SESSION_ENABLED \
  AUTH_VTT_TURN_ENABLED AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED; do
  [[ $(docker exec "$API" printenv "$flag") == true ]] ||
   die "production flag $flag not enabled"
 done
 docker exec "$API" test -r /run/secrets/turn_shared_secret ||
  die 'TURN secret not readable in production API'
 check_protected "$API" 'production API' > "$BACKUP/protected-internal.log" ||
  { cat "$BACKUP/protected-internal.log" >&2; die 'production protected endpoint check failed'; }
 ready || die 'Public API not ready after API switch'
 echo 'SESSION_PARITY_172_API_OK'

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
 [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" ]] || die 'Public index differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$path")" ]] ||
   die "Public asset differs: $name"
 done
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "public health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'vtt probe failed'
 [[ $status == 200 ]] || die "public vtt status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'public TURN probe failed'
 [[ $status == 401 ]] || die "public TURN status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content") ||
  die 'public chapter-map probe failed'
 [[ $status == 401 ]] || die "public chapter-map status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/bootstrap") ||
  die 'public bootstrap probe failed'
 [[ $status == 401 ]] || die "public bootstrap status differs: $status"
 ready || die 'Public API not ready at end'
 api_changed=0; ui_changed=0; sql_changed=0
 echo "SESSION_PARITY_172_RELEASE_OK: backup=$BACKUP apply082=$apply_082 image=$NEW_IMAGE_ID"
}
main "$@"
