#!/usr/bin/env bash
# Invitation status priority and compact account dialog. API image unchanged.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-invite-status-161
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/20261213-invite-status-161
BASE=https://www.hollowgate.quest
OLD=a75b0e7e5a7a53161d034b3b1b026822f603a1da875e13480332d584a8f89a83
NEW=@NEW@
changed=0
sql_changed=0
PG=hollowgate-postgres-1
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \
  "$url?release_check=$(date +%s)-$RANDOM" | sha256sum | cut -d' ' -f1
}
die(){ printf 'INVITE_STATUS_161_STOPPED: %s\n' "$*" >&2;exit 1; }
priority(){
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
  "SELECT strpos(lower(pg_get_functiondef('hollowgate_vtt.list_campaign_invitees_for_campaign(uuid,uuid,text)'::regprocedure)),'from hollowgate_vtt.campaign_targeted_invites') <
   strpos(lower(pg_get_functiondef('hollowgate_vtt.list_campaign_invitees_for_campaign(uuid,uuid,text)'::regprocedure)),'from hollowgate_vtt.campaign_members')") == t ]]
}
restore_sql(){
 priority || return 0
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
  < "$ROOT/restore-invite-search.sql" > "$BACKUP/sql-rollback.log" 2>&1
 ! priority
}
restore(){
 [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-invite-status-161"
 mv -f "$WEB/.index.rollback-invite-status-161" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$OLD" ]]
}
finish(){
 local rc=$?
 trap - EXIT
  if ((rc && (changed||sql_changed)));then
   local failed=0
   if ((changed));then restore || failed=1;fi
   if ((sql_changed));then restore_sql || failed=1;fi
   if ((failed));then echo INVITE_STATUS_161_ROLLBACK_INCOMPLETE >&2
   else echo INVITE_STATUS_161_ROLLBACK_OK;fi
 fi
 exit "$rc"
}
main(){
 local mode=${1:-} path name
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]];then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.invite-status-161.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another UI release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW" ]] || die 'candidate index differs'
  if [[ $mode == --rollback ]];then
   [[ -d "$BACKUP" ]] || die 'backup missing'
   [[ $(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1) == hollowgate-api:invite-eligibility-160 ]] || die 'unknown API baseline'
   [[ $(hash "$WEB/index.html") == "$NEW" || $(hash "$WEB/index.html") == "$OLD" ]] || die 'unknown newer frontend'
   restore || die 'rollback incomplete'
   restore_sql || die 'SQL rollback incomplete'
  echo INVITE_STATUS_161_ROLLBACK_OK
  return
 fi
 [[ ! -e "$BACKUP" ]] || die 'backup already exists'
 [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'frontend baseline changed'
  [[ $(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1) == hollowgate-api:invite-eligibility-160 ]] || die 'API baseline changed'
  ! priority || die 'status-priority migration already installed'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f "$path" && ! -L "$path" ]] || die 'invalid asset'
  name=$(basename "$path")
  if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name";fi
 done
  echo INVITE_STATUS_161_PREFLIGHT_OK
  [[ $mode == --apply ]] || return
  bash "$ROOT/rehearse.sh" --rehearse
  install -d -m 0700 "$BACKUP"
  docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
  [[ -s "$BACKUP/database.dump" ]] || die 'database backup empty'
  cp -a "$WEB/index.html" "$BACKUP/index.html"
  [[ $(hash "$BACKUP/index.html") == "$OLD" ]] || die 'backup differs'
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
   < "$ROOT/082_vtt_invite_status_priority.sql" > "$BACKUP/082.log" 2>&1
  sql_changed=1
  priority || die 'status priority not installed'
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e "$WEB/assets/$name" ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.invite-status-161"
   mv -n "$WEB/assets/.$name.invite-status-161" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.invite-status-161"
 changed=1
 mv -f "$WEB/.index.invite-status-161" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$NEW" ]] || die 'public frontend differs'
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "public asset differs: $path"
 done
  changed=0;sql_changed=0
  echo "INVITE_STATUS_161_RELEASE_OK: backup=$BACKUP"
  echo 'SQL and frontend only; API image and auth UI untouched.'
}
main "$@"
