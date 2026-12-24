#!/usr/bin/env bash
# Only changes the archive routine; no character rows are changed.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || { echo 'usage: --preflight|--apply' >&2; exit 1; }
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
(cd "$root" && sha256sum --quiet --check SHA256SUMS)
exec 9>/run/lock/hollowgate-claimed-archive-guard.lock
flock -n 9 || { echo 'Archive guard already running' >&2; exit 1; }
pg=hollowgate-postgres-1
psqlq(){ docker exec -i "$pg" psql -X -qAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate; }
state=$(psqlq <<'SQL'
BEGIN READ ONLY;
SELECT position('Claimed character archive is not authorized' IN
 pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure))=0,
 position('a.campaign_id=v_entry.campaign_id AND a.player_id=p_actor' IN
 pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure))>0;
ROLLBACK;
SQL
)
[[ $state == 't|t' ]] || { echo "ARCHIVE_GUARD_STOPPED: SQL baseline differs ($state)" >&2; exit 1; }
[[ $(curl -fsS --max-time 15 https://www.hollowgate.quest/ready) == *'"database":"ready"'* ]] ||
 { echo 'ARCHIVE_GUARD_STOPPED: database not ready' >&2; exit 1; }
echo 'CLAIMED_ARCHIVE_GUARD_PREFLIGHT_OK'
[[ $mode == --preflight ]] && exit 0
backup=/opt/hollowgate/backups/20261204-claimed-archive-guard
[[ ! -e $backup ]] || { echo 'ARCHIVE_GUARD_STOPPED: backup already exists' >&2; exit 1; }
install -d -m 0700 "$backup"
psqlq > "$backup/previous-function.sql" <<'SQL'
BEGIN READ ONLY;
SELECT pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure);
ROLLBACK;
SQL
[[ -s $backup/previous-function.sql ]] || { echo 'ARCHIVE_GUARD_STOPPED: backup empty' >&2; exit 1; }
sha256sum "$backup/previous-function.sql" > "$backup/previous-function.sha256"
docker exec -i "$pg" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$root/056_vtt_claimed_archive_guard.sql"
verified=$(psqlq <<'SQL'
BEGIN READ ONLY;
SELECT position('Claimed character archive is not authorized' IN
 pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure))>0;
ROLLBACK;
SQL
)
[[ $verified == t ]] || { echo 'ARCHIVE_GUARD_STOPPED: postflight differs' >&2; exit 1; }
echo "CLAIMED_ARCHIVE_GUARD_APPLIED: function_backup=$backup"
