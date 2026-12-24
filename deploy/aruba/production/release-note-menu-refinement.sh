#!/usr/bin/env bash
# Opt-in bulk restore: verified backup/restore clone before any live SQL.
# No production trash is emptied or restored by this runner.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261126-note-menu-services-15
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
DB=hollowgate
OWNER=hollowgate
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
CLONE=hg_menus_15_qa_$$
CANDIDATE=hollowgate-api:menus-15
BASELINE=hollowgate-api:menus-15-baseline
changed=0
clone_created=0
compose=()
log(){ printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die(){ log "STOP: $*" >&2;exit 1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --retry-all-errors --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
finish(){
 local rc=$?
 trap - EXIT
 if (( rc!=0 && changed==1 ));then
  log 'ROLLBACK: restoring API 14; bulk-restore SQL remains dormant, existing trash-empty capability unchanged'
  if "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api && ready;then
   log 'API_ROLLBACK_OK'
  else log 'API_ROLLBACK_INCOMPLETE: inspect API immediately';fi
 fi
 if (( clone_created==1 ));then
  docker exec "$PG" dropdb -U "$OWNER" "$CLONE" || log "CLONE_CLEANUP_REQUIRED: $CLONE"
 fi
 exit "$rc"
}
secure_bundle(){
 local p mode
 while IFS= read -r -d '' p;do
  [[ ! -L $p && $(stat -c %u "$p") == 0 ]]||die "unsafe bundle path: $p"
  mode=$(stat -c %a "$p")
  (( (8#$mode & 022)==0 ))||die "writable bundle path: $p"
 done < <(find "$ROOT" -print0)
 (cd "$ROOT"&&sha256sum --quiet -c SHA256SUMS)||die 'bundle checksum mismatch'
}
preflight(){
 local project working config service file expected relative actual
 secure_bundle
 [[ ! -e $BACKUP ]]||die 'backup already exists; do not blindly retry'
 if docker image inspect "$BASELINE" >/dev/null 2>&1 || docker image inspect "$CANDIDATE" >/dev/null 2>&1;then
  die 'release image tag already exists; inspect previous attempt'
 fi
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true ]]||die 'API is not running'
 [[ $(docker inspect -f '{{.State.Running}}' "$PG") == true ]]||die 'PostgreSQL is not running'
 service=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$API")
 [[ $service == aruba-api ]]||die 'unexpected API service'
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 config=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ -n $project && -d $working && -n $config ]]||die 'missing compose provenance'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a config_files <<<"$config"
 for file in "${config_files[@]}";do
  [[ -f $file ]]||die 'original compose file is missing'
  compose+=(-f "$file")
 done
 while read -r expected relative;do
  [[ $relative =~ ^src/[a-z-]+\.mjs$ ]]||die 'invalid API baseline path'
  actual=$(docker exec "$API" sha256sum "/app/$relative"|cut -d' ' -f1)
  [[ $actual == "$expected" ]]||die "API source differs from reviewed baseline: $relative"
 done < "$ROOT/API-BASELINE.SHA256SUMS"
 [[ $(docker exec "$PG" psql -XAt -U "$OWNER" -d "$DB" -c \
  "SELECT to_regprocedure('hollowgate_vtt.restore_all_owned_campaign_trash(uuid,uuid)') IS NULL AND to_regprocedure('hollowgate_vtt.empty_owned_campaign_trash(uuid,uuid)') IS NOT NULL") == t ]]||
  die 'SQL 042 already present or prerequisite SQL 041 missing: inspect release state'
 ready||die 'public API not ready'
 log 'NOTE_MENU_PREFLIGHT_OK: no production changes; apply requires backup/clone rehearsal'
}
main(){
 local mode=${1:-} old_image probe
 [[ $EUID == 0 ]]||die 'run with sudo'
 [[ $mode == --preflight || $mode == --apply ]]||die 'usage: --preflight|--apply'
 exec 9>/run/lock/hollowgate-menu-services.lock
 flock -n 9||die 'another menu service release is running'
 trap finish EXIT
 trap 'exit 1' HUP INT TERM
 preflight
 [[ $mode == --apply ]]||return 0
 mkdir -m 700 "$BACKUP"
 old_image=$(docker inspect -f '{{.Image}}' "$API")
 printf '%s\n' "$old_image" > "$BACKUP/previous-image-id"
 docker image tag "$old_image" "$BASELINE"
 printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED: "false"\n' "$BASELINE" > "$BACKUP/rollback.yaml"
 log 'BACKUP: full database dump, root-only'
 docker exec "$PG" pg_dump -Fc -U "$OWNER" -d "$DB" > "$BACKUP/database.dump"
 [[ -s $BACKUP/database.dump ]]||die 'empty database dump'
 sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
 docker exec "$PG" createdb -U "$OWNER" -T template0 "$CLONE"
 clone_created=1
 docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U "$OWNER" -d "$CLONE" < "$BACKUP/database.dump"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/042_vtt_campaign_trash_restore_all.sql"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/campaign-trash-restore-all-clone.sql"
 log 'BACKUP_RESTORE_CLONE_OK: SQL rehearsed; active/foreign/media fingerprints preserved'
 docker build --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$CANDIDATE" "$ROOT/api-overlay"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$DB" < "$ROOT/042_vtt_campaign_trash_restore_all.sql"
 printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED: "true"\n' "$CANDIDATE" > "$ROOT/compose.menu-services.yaml"
 changed=1
 "${compose[@]}" -f "$ROOT/compose.menu-services.yaml" up -d --no-deps --no-build aruba-api
 ready||die 'new API not ready'
 [[ $(docker exec "$API" node -p 'process.env.AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED') == true ]]||
  die 'bulk-restore capability flag is not active in the new API'
 probe=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -X POST \
  -H 'Content-Type: application/json' -d '{"campaignId":"00000000-0000-4000-8000-000000000001","confirmation":"RESTORE_ALL_TRASH"}' \
  "$BASE/vtt/campaign-notes/trash/restore-all")
 [[ $probe == 401 ]]||die 'bulk-restore route does not fail closed without authentication'
 changed=0
 log "NOTE_MENU_SERVICES_RELEASE_OK: $ID; backup=$BACKUP; no production trash restored or deleted"
}
main "$@"
