#!/usr/bin/env bash
# Production fix: chapter map upload stages a draft instead of auto-saving the
# Chapter. Replaces only the map-save SQL function and updates the VTT bundle.
# No API container rebuild or restart; PostgreSQL backup + clone rehearsal.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C

ID=20261224-map-draft-178
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-map-draft-178
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
PG=hollowgate-postgres-1
OLD_INDEX=ce3104bcf381e2ab193197afc4521a973200f91e45379e0bdf12398c9485e301
NEW_INDEX=6ab9d7d38e24b9d5314ae91ef05dd218c7ed65dc84f610c4b3a38d580424dd72
changed=0
sql_changed=0
clone_created=0
CLONE_DB=''

die(){ printf 'MAP_DRAFT_178_STOPPED: %s\n' "$*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
sql_definition(){
 local db=${1:-hollowgate}
 docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \
  "SELECT pg_get_functiondef('hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)'::regprocedure);"
}
chapter_save_definition(){
 local db=${1:-hollowgate}
 docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \
  "SELECT pg_get_functiondef('hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb)'::regprocedure);"
}
verify_map_draft_sql(){
 local db=$1 def
 def=$(sql_definition "$db") || return 1
 [[ $def == *"RETURN v_doc;"* && $def != *"UPDATE hollowgate_vtt.chapter_documents SET payload=v_doc"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)','EXECUTE');") == t ]]
}
verify_save_old_sql(){
 local db=${1:-hollowgate} def
 def=$(chapter_save_definition "$db") || return 1
 [[ $def != *"DELETE FROM hollowgate_vtt.chapter_map_images"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb)','EXECUTE');") == t ]]
}
verify_save_new_sql(){
 local db=$1 def
 def=$(chapter_save_definition "$db") || return 1
 [[ $def == *"DELETE FROM hollowgate_vtt.chapter_map_images"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb)','EXECUTE');") == t ]]
}
cleanup_clone(){
 if (( clone_created )); then
  docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE_DB" >/dev/null 2>&1 || true
  clone_created=0
 fi
}
restore_ui(){
 [[ -f "$BACKUP/index.html" ]] || return 1
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" || return 1
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || return 1
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]]
}
restore_sql(){
 [[ -f "$ROOT/rollback_004_chapter_map_cleanup.sql" ]] || return 1
 docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
  "SELECT 1" >/dev/null || return 1
 verify_save_old_sql hollowgate && return 0
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
  < "$ROOT/rollback_004_chapter_map_cleanup.sql" > "$BACKUP/sql-rollback.log" 2>&1 || return 1
 verify_save_old_sql hollowgate
}
revert_all(){
 local failed=0
 if (( changed )); then
  if restore_ui; then changed=0; else failed=1; fi
 fi
 if (( sql_changed )); then
  if restore_sql; then sql_changed=0; else failed=1; fi
 fi
 return $failed
}
finish(){
 local rc=$?
 trap - EXIT
 cleanup_clone
 if (( rc != 0 && (changed || sql_changed) )); then
  if revert_all; then
   echo 'MAP_DRAFT_178_ROLLBACK_OK: previous frontend and SQL function restored' >&2
  else
   echo "MAP_DRAFT_178_ROLLBACK_INCOMPLETE: inspect $BACKUP" >&2
  fi
 fi
 exit "$rc"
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
  stage=$(mktemp -d /opt/hollowgate/releases/.map-draft-178.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another frontend release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'

 if [[ $mode == --rollback ]]; then
  [[ -d "$BACKUP" ]] || die 'rollback evidence missing'
  local cur
  cur=$(hash "$WEB/index.html")
  [[ $cur == "$NEW_INDEX" || $cur == "$OLD_INDEX" ]] || die 'unknown newer frontend; manual review'
  if [[ $cur == "$NEW_INDEX" ]]; then changed=1; fi
  verify_map_draft_sql hollowgate || die 'database map function differs'
  local def
  def=$(chapter_save_definition hollowgate) || die 'database unavailable'
  if [[ $def == *"DELETE FROM hollowgate_vtt.chapter_map_images"* ]]; then
   sql_changed=1
  fi
  revert_all || die 'ROLLBACK_INCOMPLETE'
  changed=0; sql_changed=0
  echo 'MAP_DRAFT_178_ROLLBACK_OK: previous frontend and SQL function restored'
  return 0
 fi

 [[ ! -e "$BACKUP" ]] || die 'backup path already exists; do not repeat'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'frontend baseline differs'
 [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'public frontend baseline differs'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 local ice
 ice=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'API baseline probe failed'
 [[ $ice == 401 ]] || die "API baseline differs: ice=$ice"
 local path name
 for path in "$ROOT"/vtt/assets/*; do
  [[ -f $path && ! -L $path ]] || die 'invalid bundle asset'
  name=$(basename -- "$path")
  if [[ -e $WEB/assets/$name ]]; then
   cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name"
  fi
 done
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
  "SELECT to_regclass('hollowgate_vtt.chapter_map_images') IS NOT NULL;") == t ]] ||
  die 'chapter_map_images table missing'
 verify_map_draft_sql hollowgate || die 'save_owned_chapter_map draft baseline differs'
 verify_save_old_sql hollowgate || die 'save_owned_chapter_document baseline differs'
 echo MAP_DRAFT_178_PREFLIGHT_OK
 [[ $mode == --apply ]] || return 0

 install -d -m 0700 "$BACKUP"
 docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump" ||
  die 'database backup failed'
 [[ -s $BACKUP/database.dump ]] || die 'database backup empty'
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'

 CLONE_DB="hg_map_draft_178_$$"
 docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE_DB" ||
  die 'rehearsal clone create failed'
 clone_created=1
 docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE_DB" \
  < "$BACKUP/database.dump" > "$BACKUP/rehearsal-restore.log" 2>&1 ||
  die 'backup restore rehearsal failed'
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE_DB" \
  < "$ROOT/004_chapter_map_cleanup.sql" > "$BACKUP/rehearsal-004.log" 2>&1 ||
  die 'migration rehearsal failed'
 verify_map_draft_sql "$CLONE_DB" || die 'rehearsal map schema verification failed'
 verify_save_new_sql "$CLONE_DB" || die 'rehearsal chapter-save verification failed'
 docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE_DB"; clone_created=0
 echo MAP_DRAFT_178_REHEARSAL_OK

 sql_changed=1
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
  < "$ROOT/004_chapter_map_cleanup.sql" > "$BACKUP/004.log" 2>&1 ||
  die 'live SQL 004 failed'
 verify_map_draft_sql hollowgate || die 'live map schema verification failed'
 verify_save_new_sql hollowgate || die 'live chapter-save verification failed'
 echo MAP_DRAFT_178_SQL_OK

 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  if [[ ! -e $WEB/assets/$name ]]; then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 changed=1
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]] || die 'installed index differs'
 [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" ]] || die 'public index differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$path")" ]] ||
   die "public asset differs: $name"
 done
 local status
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'vtt probe failed'
 [[ $status == 200 ]] || die "vtt status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'TURN boundary probe failed'
 [[ $status == 401 ]] || die "TURN boundary differs: $status"
 verify_map_draft_sql hollowgate || die 'final map SQL verification failed'
 verify_save_new_sql hollowgate || die 'final chapter-save verification failed'
 changed=0; sql_changed=0
 echo "MAP_DRAFT_178_RELEASE_OK: backup=$BACKUP"
}
main "$@"
