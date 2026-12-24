#!/usr/bin/env bash
# Operator-run only: backup production, restore NEW clone, migrate/test clone.
# NEVER deploys files, changes flags, applies source DB migrations or drops DBs.
set -euo pipefail
umask 077
[[ ${EUID} -eq 0 ]] || { echo "Run with sudo (backup/clone only)."; exit 1; }
package="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$package"
sha256sum --check SHA256SUMS
pg_container=hollowgate-postgres-1
source_db=hollowgate
source_bytes="$(docker exec "$pg_container" psql -X -qAt -U hollowgate -d "$source_db" -v ON_ERROR_STOP=1 -c "SELECT pg_database_size(current_database())")"
[[ "$source_bytes" =~ ^[0-9]+$ ]] || exit 1
# Conservative headroom for dump + restored clone + PostgreSQL/WAL overhead.
required_bytes=$((source_bytes * 3 + 536870912))
backup_free="$(df -PB1 /opt/hollowgate | awk 'NR==2 {print $4}')"
postgres_free="$(docker exec "$pg_container" sh -c 'df -PB1 "$PGDATA"' | awk 'NR==2 {print $4}')"
[[ "$backup_free" =~ ^[0-9]+$ && "$postgres_free" =~ ^[0-9]+$ ]] || exit 1
if (( backup_free < required_bytes || postgres_free < required_bytes )); then
 printf '%s\n' "Insufficient safe disk headroom. No dump/clone created." "Required free bytes: $required_bytes"
 exit 1
fi
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
clone_db="hg_dice_clone_${stamp,,}"
[[ "$clone_db" =~ ^hg_dice_clone_[0-9]{8}t[0-9]{6}z$ ]] || exit 1
backup="/opt/hollowgate/backups/${stamp}-custom-dice-rehearsal"
trap 'status=$?; if (( status != 0 )); then printf "%s\n" "REHEARSAL STOPPED (exit $status). Evidence: $backup" "No production migration, application swap or flag change was requested."; fi' EXIT
[[ ! -e "$backup" ]] || { echo "Backup destination already exists"; exit 1; }
mkdir -m 700 "$backup"
cp SHA256SUMS "$backup/package-SHA256SUMS"
printf '%s\n' "$clone_db" > "$backup/clone-database.txt"
docker exec "$pg_container" pg_dump -U hollowgate -d "$source_db" --format=custom > "$backup/database.dump"
test -s "$backup/database.dump"
sha256sum "$backup/database.dump" > "$backup/database.dump.sha256"
# Restore always precedes clone migrations; a failed rehearsal keeps all evidence.
docker exec "$pg_container" createdb -U hollowgate -T template0 -O hollowgate "$clone_db"
docker exec -i "$pg_container" pg_restore -U hollowgate -d "$clone_db" --exit-on-error < "$backup/database.dump"
clone_psql() {
 docker exec -i "$pg_container" psql -X -U hollowgate -d "$clone_db" -v ON_ERROR_STOP=1 "$@"
}
[[ "$(clone_psql -Atc 'SELECT current_database()')" == "$clone_db" ]] || exit 1
baseline="SELECT encode(sha256(convert_to(coalesce(string_agg(row_hash,',' ORDER BY row_hash),''),'UTF8')),'hex') FROM(
 SELECT 'u:'||id::text||':'||encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') row_hash FROM hollowgate_auth.users t
 UNION ALL SELECT 'c:'||id::text||':'||encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') FROM hollowgate_vtt.campaigns t
 UNION ALL SELECT 'n:'||id::text||':'||encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') FROM hollowgate_vtt.campaign_notes t
 UNION ALL SELECT 'f:'||id::text||':'||encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') FROM hollowgate_vtt.dice_formulas t
) existing_data"
clone_psql -Atc "$baseline" > "$backup/existing-data.before.sha256"
for migration in 002_custom_dice_core.sql 003_custom_dice_library_folders.sql 004_custom_dice_face_storage.sql 005_published_dice_faces.sql 006_note_dice_face_references.sql; do
 clone_psql < "$migration" > "$backup/$migration.log" 2>&1
done
clone_psql < custom-dice-clone.sql > "$backup/smoke.log" 2>&1
grep -q CUSTOM_DICE_CLONE_SMOKE_OK "$backup/smoke.log"
bash custom-dice-clone-concurrency.sh "$clone_db" "$backup" > "$backup/concurrency.log" 2>&1
grep -q CUSTOM_DICE_POSTGRES_CONCURRENCY_OK "$backup/concurrency.log"
clone_psql -Atc "$baseline" > "$backup/existing-data.after.sha256"
cmp "$backup/existing-data.before.sha256" "$backup/existing-data.after.sha256"
printf '%s\n' "CUSTOM_DICE_RESTORE_CLONE_SMOKE_OK" "Clone: $clone_db" "Evidence: $backup" \
 "Production code, flags and schema unchanged. No release has been applied."
