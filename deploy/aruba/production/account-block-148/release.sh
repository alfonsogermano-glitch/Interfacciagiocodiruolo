#!/usr/bin/env bash
# Full account-settings release: SQL functions, API overlay and VTT frontend.
# No Supabase storage-mode choice and no Supabase admin controls.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261212-account-block-148
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-account-block-148
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH=/opt/hollowgate/aruba-source/apps/aruba-auth-web
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
IMAGE=hollowgate-api:account-block-148
BASELINE_IMAGE=hollowgate-api:account-user-overview-146
BASELINE_TAG=hollowgate-api:account-block-148-baseline
OLD_INDEX=b450075796187d905bf63b53bf89353d7097a1439310643ec0ae624b145f36e5
NEW_INDEX=@NEW@
OLD_AUTH=a506c92f2698ad602d60ae1244cce8070ff01103fa6260a2e4477a1960ad36af
OLD_AUTH_HTML=2e3a3e17dff9be5ba5f87a9aebf51548d5bdb79bcb77ab047115ba293ed47ba8
NEW_AUTH=@NEW_AUTH@
NEW_AUTH_HTML=@NEW_AUTH_HTML@
api_changed=0
ui_changed=0
auth_changed=0
sql_changed=0
compose=()
die(){ printf 'ACCOUNT_BLOCK_148_STOPPED: %s\n' "$*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 token
 token="$(date +%s)-$RANDOM"
 [[ $url == *\?* ]] && url="$url&release_check=$token" || url="$url?release_check=$token"
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' "$url" | sha256sum | cut -d' ' -f1
}
ready(){ curl -fsS --retry 12 --retry-delay 2 --retry-all-errors --max-time 10 "$BASE/ready" | grep -q '"database":"ready"'; }
functions_exist(){
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
   "SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='hollowgate_auth' AND p.proname IN ('set_admin_user_block','list_admin_user_statuses','oauth_identity_blocked')") == 3 ]]
}
restore_ui(){
 [[ -f "$BACKUP/index.html" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]]
}
restore_auth(){
  [[ -f "$BACKUP/app.mjs" && -f "$BACKUP/index.trial.html" ]] || return 1
  install -o hgadmin -g hgadmin -m 0644 "$BACKUP/app.mjs" "$AUTH/.app.rollback-$ID"
  mv -f "$AUTH/.app.rollback-$ID" "$AUTH/app.mjs"
  install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.trial.html" "$AUTH/.index.rollback-$ID"
  mv -f "$AUTH/.index.rollback-$ID" "$AUTH/index.trial.html"
  [[ $(hash "$AUTH/app.mjs") == "$OLD_AUTH" && $(hash "$AUTH/index.trial.html") == "$OLD_AUTH_HTML" ]]
}
restore_api(){
 [[ -f "$BACKUP/rollback.yaml" ]] || return 1
 "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api
 ready && [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]]
}
restore_sql(){
 functions_exist || return 0
 [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] || return 1
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate > "$BACKUP/sql-rollback.log" 2>&1 <<'SQL'
BEGIN;
DROP FUNCTION IF EXISTS hollowgate_auth.set_admin_user_block(uuid,uuid,boolean);
DROP FUNCTION IF EXISTS hollowgate_auth.list_admin_user_statuses(uuid);
DROP FUNCTION IF EXISTS hollowgate_auth.oauth_identity_blocked(text,text);
COMMIT;
SQL
 ! functions_exist
}
revert_all(){
 local failed=0
 if ((api_changed));then
  if restore_api;then api_changed=0;else failed=1;fi
 fi
 if ((sql_changed))&&((!failed));then
  if restore_sql;then sql_changed=0;else failed=1;fi
 fi
  if ((ui_changed));then
   if restore_ui;then ui_changed=0;else failed=1;fi
  fi
  if ((auth_changed));then
   if restore_auth;then auth_changed=0;else failed=1;fi
  fi
 return $failed
}
finish(){
 local code=$?
 trap - EXIT
  if ((code && (api_changed||ui_changed||auth_changed||sql_changed)));then
  if revert_all;then echo ACCOUNT_BLOCK_148_ROLLBACK_OK
  else echo ACCOUNT_BLOCK_148_ROLLBACK_INCOMPLETE >&2;fi
 fi
 ((code==0)) || echo "ACCOUNT_BLOCK_148_FAILED: inspect $BACKUP; do not retry blindly" >&2
 exit "$code"
}
main(){
 local mode=${1:-}
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]];then
  [[ ! -e "$CANONICAL" ]] || die 'canonical release already exists; use canonical command'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.account-block-148.XXXXXX)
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
  [[ $(hash "$ROOT/auth-ui/app.mjs") == "$NEW_AUTH" &&
     $(hash "$ROOT/auth-ui/index.trial.html") == "$NEW_AUTH_HTML" ]] || die 'candidate auth UI differs'
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ $project == hollowgate-production-private && -d "$working" ]] || die 'Compose provenance differs'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a files <<< "$configs"
 for f in "${files[@]}";do [[ -f "$f" ]] || die 'Compose file missing';compose+=(-f "$f");done

 if [[ $mode == --rollback ]];then
  [[ -d $BACKUP ]] || die 'rollback evidence missing'
  EXPECTED_IMAGE=$(docker image inspect -f '{{.Id}}' "$BASELINE_TAG" 2>/dev/null) || die 'baseline tag missing'
  [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$IMAGE" || \
     $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_IMAGE" ]] || die 'unknown newer API; manual review'
   [[ $(hash "$WEB/index.html") == "$NEW_INDEX" || $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'unknown newer frontend'
   [[ $(hash "$AUTH/app.mjs") == "$NEW_AUTH" || $(hash "$AUTH/app.mjs") == "$OLD_AUTH" ]] || die 'unknown newer auth UI'
   [[ $(hash "$AUTH/index.trial.html") == "$NEW_AUTH_HTML" || $(hash "$AUTH/index.trial.html") == "$OLD_AUTH_HTML" ]] || die 'unknown newer auth page'
   api_changed=1;sql_changed=1
   if [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]];then ui_changed=1;fi
   if [[ $(hash "$AUTH/app.mjs") == "$NEW_AUTH" || $(hash "$AUTH/index.trial.html") == "$NEW_AUTH_HTML" ]];then auth_changed=1;fi
  revert_all || die 'ROLLBACK_INCOMPLETE'
  echo ACCOUNT_BLOCK_148_ROLLBACK_OK
  return
 fi

 [[ ! -e $BACKUP ]] || die 'backup path already exists; do not repeat'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_IMAGE" ]] || die 'API baseline differs'
 EXPECTED_IMAGE=$(docker inspect -f '{{.Image}}' "$API")
 while read -r expected module;do
  [[ $(docker exec "$API" sha256sum "/app/src/$module" | cut -d' ' -f1) == "$expected" ]] || die "Baseline differs: $module"
 done < "$ROOT/BASELINE"
  [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'Frontend file baseline differs'
  [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'Public frontend baseline differs'
  [[ $(hash "$AUTH/app.mjs") == "$OLD_AUTH" &&
     $(hash "$AUTH/index.trial.html") == "$OLD_AUTH_HTML" &&
     $(public_hash "$BASE/auth-ui/app.mjs") == "$OLD_AUTH" ]] || die 'Auth UI baseline differs'
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f $path && ! -L $path ]] || die 'invalid asset'
  name=$(basename "$path")
  if [[ -e $WEB/assets/$name ]];then cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name";fi
 done
  ! functions_exist || die 'account block SQL functions already installed'
 [[ $(docker exec "$API" node -p 'process.env.PGDATABASE') == hollowgate ]] || die 'unexpected database'
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d postgres -c "SELECT count(*) FROM pg_database WHERE datname LIKE 'hg_account148_%'") == 0 ]] || die 'stale rehearsal clone exists'
 ready || die 'API not ready'
 echo ACCOUNT_BLOCK_148_PREFLIGHT_OK
 [[ $mode == --apply ]] || return 0

  bash "$ROOT/rehearse.sh" --rehearse
 install -d -m 0700 "$BACKUP"
 docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
 [[ -s $BACKUP/database.dump ]] || die 'database backup empty'
 docker inspect "$API" > "$BACKUP/previous-api.json"
  install -o hgadmin -g hgadmin -m 0644 "$WEB/index.html" "$BACKUP/index.html"
  install -m 0600 "$AUTH/app.mjs" "$BACKUP/app.mjs"
  install -m 0600 "$AUTH/index.trial.html" "$BACKUP/index.trial.html"
  [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'
  [[ $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] || die 'auth backup differs'

 # SQL first: functions only, no data tables, with the API still on its baseline.
 for migration in 077_account_block.sql;do
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
   < "$ROOT/$migration" > "$BACKUP/$migration.log" 2>&1
 done
 sql_changed=1
 functions_exist || die 'SQL functions missing after migration'

 docker image tag "$EXPECTED_IMAGE" "$BASELINE_TAG"
 docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE_TAG" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1
 for module in index auth-http account-admin-service login-service oauth-service;do
  actual=$(docker run --rm --network none --entrypoint sha256sum "$IMAGE" "/app/src/$module.mjs" | cut -d' ' -f1)
  [[ $actual == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Candidate module differs: $module"
 done
  docker run --rm --network none --entrypoint node "$IMAGE" \
   --test /app/test/account-admin-service.test.mjs /app/test/account-profile-service.test.mjs \
   /app/test/login-service.test.mjs /app/test/oauth-service.test.mjs /app/test/account-admin-http.test.mjs \
  > "$BACKUP/unit-tests.log" 2>&1
 cat "$BACKUP/unit-tests.log"

 python3 - "$BACKUP" "$IMAGE" "$BASELINE_TAG" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
mounts=live.get('Mounts') or []
for filename,image,extra in [
    ('rollback.yaml',sys.argv[3],{}),
    ('candidate.yaml',sys.argv[2],{}),
]:
    values=dict(env);values.update(extra)
    content='services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'
    content+=''.join('      '+k+': '+json.dumps(v.replace('$','$$'))+'\n' for k,v in sorted(values.items()))
    if mounts:
        content+='    volumes:\n'
        for mount in mounts:
            kind=mount['Type']
            if kind not in ('bind','volume'):
                raise SystemExit('Unsupported mount type: '+kind)
            content+='      - type: '+kind+'\n        source: '+json.dumps(mount.get('Name') if kind=='volume' else mount.get('Source'))+'\n'
            content+='        target: '+json.dumps(mount['Destination'])+'\n'
            if kind=='bind':
                content+='        read_only: '+('true' if not mount.get('RW',True) else 'false')+'\n'
            elif kind=='volume':
                content+='        read_only: '+('true' if not mount.get('RW',True) else 'false')+'\n'
    (p/filename).write_text(content)
PY
  auth_changed=1
  install -o hgadmin -g hgadmin -m 0644 "$ROOT/auth-ui/app.mjs" "$AUTH/.app.$ID"
  mv -f "$AUTH/.app.$ID" "$AUTH/app.mjs"
  install -o hgadmin -g hgadmin -m 0644 "$ROOT/auth-ui/index.trial.html" "$AUTH/.index.$ID"
  mv -f "$AUTH/.index.$ID" "$AUTH/index.trial.html"
  [[ $(hash "$AUTH/app.mjs") == "$NEW_AUTH" &&
     $(hash "$AUTH/index.trial.html") == "$NEW_AUTH_HTML" ]] || die 'auth UI install differs'
  ui_changed=1
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e $WEB/assets/$name ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]] || die 'installed index differs'

 api_changed=1
 "${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
 ready || die 'Candidate not ready'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$IMAGE" ]] || die 'Candidate not active'
  [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" ]] || die 'Public index differs'
  [[ $(public_hash "$BASE/auth-ui/app.mjs") == "$NEW_AUTH" ]] || die 'Public auth UI differs'
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "Public asset differs: $path"
 done
 [[ $(curl -sS -o /dev/null -w '%{http_code}' "$BASE/vtt/admin/users") == 401 ]] || die 'Admin boundary differs'
 [[ $(curl -sS -o /dev/null -w '%{http_code}' -X PATCH -H "Origin: $BASE" \
   -H 'Content-Type: application/json' --data '{"displayName":"x"}' "$BASE/vtt/account/profile") == 401 ]] || die 'Profile boundary differs'
  api_changed=0;ui_changed=0;auth_changed=0;sql_changed=0
 echo "ACCOUNT_BLOCK_148_RELEASE_OK: backup=$BACKUP"
 echo 'Visual and authenticated acceptance still required. No storage-mode or Supabase controls were restored.'
}
main "$@"
