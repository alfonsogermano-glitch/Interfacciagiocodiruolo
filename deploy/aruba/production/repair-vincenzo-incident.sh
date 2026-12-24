#!/usr/bin/env bash
# Single-purpose guarded repair; --preflight is read-only, --apply backs up
# the exact affected rows before running one serializable SQL transaction.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || { echo 'usage: --preflight|--apply' >&2; exit 1; }
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
pg=hollowgate-postgres-1
sql="$root/repair_vincenzo_20261204.sql"
[[ -f $sql && ! -L $sql ]] || { echo 'Repair SQL missing' >&2; exit 1; }
(cd "$root" && sha256sum --quiet --check SHA256SUMS)
exec 9>/run/lock/hollowgate-vincenzo-incident.lock
flock -n 9 || { echo 'Another incident repair is running' >&2; exit 1; }
query(){
 docker exec -i "$pg" psql -X -qAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate
}
state=$(query <<'SQL'
BEGIN READ ONLY;
SELECT
 (SELECT status FROM hollowgate_vtt.campaign_members
  WHERE campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'
   AND user_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'),
 (SELECT count(*) FROM hollowgate_vtt.entity_notes
  WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'
   AND campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'
   AND owner_id='3c298159-e7d1-4507-ad06-b44765968162'),
 (SELECT count(*) FROM hollowgate_vtt.personal_character_campaigns
  WHERE character_id='1dee04ea-65e0-4a55-97e6-2649ca272c3e'),
 (SELECT count(*) FROM hollowgate_vtt.character_claims
  WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f');
ROLLBACK;
SQL
)
[[ $state == 'revoked|1|0|0' ]] || { echo "RECOVERY_STOPPED: state differs ($state)" >&2; exit 1; }
echo 'VINCENZO_RECOVERY_PREFLIGHT_OK: exact membership, note and detached rows'
[[ $mode == --preflight ]] && exit 0
backup=/opt/hollowgate/backups/20261204-vincenzo-incident-repair
[[ ! -e $backup ]] || { echo 'RECOVERY_STOPPED: backup already exists' >&2; exit 1; }
install -d -m 0700 "$backup"
query > "$backup/affected-rows.json" <<'SQL'
BEGIN READ ONLY;
SELECT json_build_object(
 'membership',(SELECT row_to_json(m) FROM hollowgate_vtt.campaign_members m
  WHERE campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'
   AND user_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'),
 'characters',(SELECT json_agg(row_to_json(d)) FROM hollowgate_vtt.character_drafts d
  WHERE id IN ('1dee04ea-65e0-4a55-97e6-2649ca272c3e',
   'b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f')),
 'notes',(SELECT json_agg(row_to_json(n)) FROM hollowgate_vtt.entity_notes n
  WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'),
 'attachments',(SELECT json_agg(row_to_json(a)) FROM hollowgate_vtt.personal_character_campaigns a
  WHERE character_id='1dee04ea-65e0-4a55-97e6-2649ca272c3e'),
 'claims',(SELECT json_agg(row_to_json(cl)) FROM hollowgate_vtt.character_claims cl
  WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'),
 'assignments',(SELECT json_agg(row_to_json(a)) FROM hollowgate_vtt.character_player_assignments a
  WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f')
);
ROLLBACK;
SQL
[[ -s $backup/affected-rows.json ]] || { echo 'RECOVERY_STOPPED: snapshot empty' >&2; exit 1; }
sha256sum "$backup/affected-rows.json" > "$backup/affected-rows.sha256"
docker exec -i "$pg" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$sql"
echo "VINCENZO_RECOVERY_APPLIED: private_backup=$backup"
