#!/usr/bin/env bash
# Full account-settings release: SQL functions, API overlay and VTT frontend.
# No Supabase storage-mode choice and no Supabase admin controls.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261211-account-settings-142
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-account-settings-142
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
IMAGE=hollowgate-api:account-settings-142
BASELINE_IMAGE=hollowgate-api:bug-mail-135-v3
BASELINE_TAG=hollowgate-api:account-settings-142-baseline
OLD_INDEX=0ed4e2084a82bf5bc039f94fbd0d8c3e0d55aceaec02d7a94aea3465d75003ed
NEW_INDEX=@NEW@
api_changed=0
ui_changed=0
sql_changed=0
compose=()
die(){ printf 'ACCOUNT_SETTINGS_142_STOPPED: %s\n' "$*" >&2; exit 1; }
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
  "SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='hollowgate_auth' AND p.proname IN ('list_admin_users','set_admin_user_role','update_own_profile','change_own_password')") != 0 ]]
}
restore_ui(){
 [[ -f "$BACKUP/index.html" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]]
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
DROP FUNCTION IF EXISTS hollowgate_auth.change_own_password(uuid,text,text,bytea);
DROP FUNCTION IF EXISTS hollowgate_auth.update_own_profile(uuid,text,text);
DROP FUNCTION IF EXISTS hollowgate_auth.set_admin_user_role(uuid,uuid,text);
DROP FUNCTION IF EXISTS hollowgate_auth.list_admin_users(uuid);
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
 return $failed
}
finish(){
 local code=$?
 trap - EXIT
 if ((code && (api_changed||ui_changed||sql_changed)));then
  if revert_all;then echo ACCOUNT_SETTINGS_142_ROLLBACK_OK
  else echo ACCOUNT_SETTINGS_142_ROLLBACK_INCOMPLETE >&2;fi
 fi
 ((code==0)) || echo "ACCOUNT_SETTINGS_142_FAILED: inspect $BACKUP; do not retry blindly" >&2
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
  stage=$(mktemp -d /opt/hollowgate/releases/.account-settings-142.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release-account-settings-142.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 exec 8>/run/lock/hollowgate-menu-services.lock
 flock -n 9 && flock -n 8 || die 'another release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'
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
  api_changed=1;sql_changed=1
  if [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]];then ui_changed=1;fi
  revert_all || die 'ROLLBACK_INCOMPLETE'
  echo ACCOUNT_SETTINGS_142_ROLLBACK_OK
  return
 fi

 [[ ! -e $BACKUP ]] || die 'backup path already exists; do not repeat'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_IMAGE" ]] || die 'API baseline differs'
 EXPECTED_IMAGE=$(docker inspect -f '{{.Image}}' "$API")
 while read -r expected module;do
  [[ $(docker exec "$API" sha256sum "/app/src/$module" | cut -d' ' -f1) == "$expected" ]] || die "Baseline differs: $module"
 done < "$ROOT/BASELINE"
 [[ $(docker exec "$API" sh -c 'ls /app/src/account-admin-service.mjs /app/src/account-profile-service.mjs 2>/dev/null | wc -l') == 0 ]] || die 'Account modules already present'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'Frontend file baseline differs'
 [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'Public frontend baseline differs'
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f $path && ! -L $path ]] || die 'invalid asset'
  name=$(basename "$path")
  if [[ -e $WEB/assets/$name ]];then cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name";fi
 done
 ! functions_exist || die 'account SQL functions already installed'
 [[ -z $(docker exec "$API" node -p "process.env.AUTH_ACCOUNT_ADMIN_ENABLED??''") ]] || die 'admin flag already set'
 [[ -z $(docker exec "$API" node -p "process.env.AUTH_ACCOUNT_PROFILE_ENABLED??''") ]] || die 'profile flag already set'
 [[ $(docker exec "$API" node -p 'process.env.PGDATABASE') == hollowgate ]] || die 'unexpected database'
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d postgres -c "SELECT count(*) FROM pg_database WHERE datname LIKE 'hg_account142_%'") == 0 ]] || die 'stale rehearsal clone exists'
 ready || die 'API not ready'
 echo ACCOUNT_SETTINGS_142_PREFLIGHT_OK
 [[ $mode == --apply ]] || return 0

 bash "$ROOT/rehearse-account-settings-142.sh" --rehearse
 install -d -m 0700 "$BACKUP"
 docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
 [[ -s $BACKUP/database.dump ]] || die 'database backup empty'
 docker inspect "$API" > "$BACKUP/previous-api.json"
 install -o hgadmin -g hgadmin -m 0644 "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'

 # SQL first: functions only, no data tables, with the API still on its baseline.
 for migration in 073_account_settings_admin.sql 074_account_profile.sql;do
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
   < "$ROOT/$migration" > "$BACKUP/$migration.log" 2>&1
 done
 sql_changed=1
 functions_exist || die 'SQL functions missing after migration'

 docker image tag "$EXPECTED_IMAGE" "$BASELINE_TAG"
 docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE_TAG" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1
 for module in index auth-http account-admin-service account-profile-service;do
  actual=$(docker run --rm --network none --entrypoint sha256sum "$IMAGE" "/app/src/$module.mjs" | cut -d' ' -f1)
  [[ $actual == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Candidate module differs: $module"
 done
 docker run --rm --network none --entrypoint node "$IMAGE" \
  --test /app/test/account-admin-service.test.mjs /app/test/account-profile-service.test.mjs \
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
    ('candidate.yaml',sys.argv[2],{
        'AUTH_ACCOUNT_ADMIN_ENABLED':'true',
        'AUTH_ACCOUNT_PROFILE_ENABLED':'true',
    }),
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
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "Public asset differs: $path"
 done
 [[ $(curl -sS -o /dev/null -w '%{http_code}' "$BASE/vtt/admin/users") == 401 ]] || die 'Admin boundary differs'
 [[ $(curl -sS -o /dev/null -w '%{http_code}' -X PATCH -H "Origin: $BASE" \
   -H 'Content-Type: application/json' --data '{"displayName":"x"}' "$BASE/vtt/account/profile") == 401 ]] || die 'Profile boundary differs'
 api_changed=0;ui_changed=0;sql_changed=0
 echo "ACCOUNT_SETTINGS_142_RELEASE_OK: backup=$BACKUP"
 echo 'Visual and authenticated acceptance still required. No storage-mode or Supabase controls were restored.'
}
main "$@"
