#!/usr/bin/env bash
# SQL-only protective guard. Does not repair or modify any character rows.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || { echo 'usage: --preflight|--apply' >&2; exit 1; }
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
(cd "$root" && sha256sum --quiet --check SHA256SUMS)
exec 9>/run/lock/hollowgate-claimed-detach-guard.lock
flock -n 9 || { echo 'Guard release already running' >&2; exit 1; }
pg=hollowgate-postgres-1
psqlq(){
 docker exec -i "$pg" psql -X -qAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate
}
state=$(psqlq <<'SQL'
BEGIN READ ONLY;
SELECT
 to_regprocedure('hollowgate_vtt.assign_legacy_logical_character_to_campaign(uuid,uuid,uuid)') IS NOT NULL,
 to_regprocedure('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)') IS NOT NULL,
 to_regclass('hollowgate_vtt.personal_character_campaigns') IS NOT NULL,
 position('WHERE cl.character_id=p_character AND cl.player_id=p_actor' IN
  pg_get_functiondef('hollowgate_vtt.assign_legacy_logical_character_to_campaign(uuid,uuid,uuid)'::regprocedure))=0;
ROLLBACK;
SQL
)
[[ $state == 't|t|t|t' ]] || { echo "GUARD_STOPPED: SQL baseline differs ($state)" >&2; exit 1; }
[[ $(curl -fsS --max-time 15 https://www.hollowgate.quest/ready) == *'"database":"ready"'* ]] ||
 { echo 'GUARD_STOPPED: database is not ready' >&2; exit 1; }
echo 'CLAIMED_DETACH_GUARD_PREFLIGHT_OK'
[[ $mode == --preflight ]] && exit 0
backup=/opt/hollowgate/backups/20261204-claimed-detach-guard
[[ ! -e $backup ]] || { echo 'GUARD_STOPPED: backup already exists' >&2; exit 1; }
install -d -m 0700 "$backup"
psqlq > "$backup/previous-functions.sql" <<'SQL'
BEGIN READ ONLY;
SELECT pg_get_functiondef('hollowgate_vtt.assign_legacy_logical_character_to_campaign(uuid,uuid,uuid)'::regprocedure);
SELECT pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure);
ROLLBACK;
SQL
[[ -s $backup/previous-functions.sql ]] || { echo 'GUARD_STOPPED: function backup empty' >&2; exit 1; }
sha256sum "$backup/previous-functions.sql" > "$backup/previous-functions.sha256"
docker exec -i "$pg" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
 < "$root/055_vtt_claimed_detach_membership_guard.sql"
verified=$(psqlq <<'SQL'
BEGIN READ ONLY;
SELECT
 position('WHERE cl.character_id=p_character AND cl.player_id=p_actor' IN
  pg_get_functiondef('hollowgate_vtt.assign_legacy_logical_character_to_campaign(uuid,uuid,uuid)'::regprocedure))>0,
 position('a.campaign_id=v_entry.campaign_id AND a.player_id=p_actor' IN
  pg_get_functiondef('hollowgate_vtt.archive_logical_character_catalog_entry(uuid,uuid,integer)'::regprocedure))>0;
ROLLBACK;
SQL
)
[[ $verified == 't|t' ]] || { echo 'GUARD_STOPPED: postflight differs; inspect SQL' >&2; exit 1; }
echo "CLAIMED_DETACH_GUARD_APPLIED: function_backup=$backup"
