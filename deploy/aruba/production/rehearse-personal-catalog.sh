#!/usr/bin/env bash
# Only a disposable clone is written. Production API settings are unchanged.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required';exit 1; }
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PG=hollowgate-postgres-1
API=hollowgate-production-private-aruba-api-1
CLONE="hg_personal_qa_$$"
EVIDENCE="/opt/hollowgate/backups/$(date -u +%Y%m%dT%H%M%SZ)-personal-catalog-rehearsal"
created=0
finish(){
 local rc=$?;trap - EXIT
 if ((created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" || echo "CLONE_CLEANUP_REQUIRED: $CLONE" >&2;fi
 if ((rc));then
  echo "PERSONAL_CATALOG_REHEARSAL_FAILED: evidence=$EVIDENCE; live unchanged" >&2
  [[ ! -f "$EVIDENCE/smoke.log" ]] || tail -n 35 "$EVIDENCE/smoke.log" >&2
 fi
 exit "$rc"
}
exec 9>/run/lock/hollowgate-functional-ui.lock
flock -n 9 || { echo 'Another release is running';exit 1; }
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
install -d -m 0700 "$EVIDENCE"
install -m 0600 "$ROOT/personal-catalog-clone-smoke.mjs" "$EVIDENCE/smoke.mjs"
docker inspect -f '{{.Image}}' "$API" > "$EVIDENCE/live-image-id"
trap finish EXIT
trap 'exit 1' HUP INT TERM
echo 'Backing up production; no live writes'
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/database.dump"
test -s "$EVIDENCE/database.dump"
sha256sum "$EVIDENCE/database.dump" > "$EVIDENCE/database.dump.sha256"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
created=1
echo 'Restoring isolated clone'
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/database.dump" > "$EVIDENCE/restore.log" 2>&1
echo 'Testing personal creation with the current API modules and restricted runtime user'
docker exec -i -w /app "$API" node --input-type=module - "$CLONE" \
 < "$EVIDENCE/smoke.mjs" > "$EVIDENCE/smoke.log" 2>&1
cat "$EVIDENCE/smoke.log"
grep -q PERSONAL_CATALOG_CLONE_OK "$EVIDENCE/smoke.log"
echo PERSONAL_CATALOG_REHEARSAL_OK | tee "$EVIDENCE/result.txt"
echo "Evidence: $EVIDENCE"
echo 'Live settings, data, API and frontend unchanged. Clone removed on exit.'
