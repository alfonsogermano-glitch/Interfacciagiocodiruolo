#!/usr/bin/env bash
# Database clone rehearsal ONLY. Never installs SQL into the production DB.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required'; exit 1; }
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PG=hollowgate-postgres-1
API=hollowgate-production-private-aruba-api-1
EXPECTED_IMAGE=sha256:4a8d1c169730a71d6462d69fbb1f760ddc0d5eaaea87e0906b3b6cec35d872cd
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
EVIDENCE="/opt/hollowgate/backups/$STAMP-player-sheets-38-rehearsal"
CLONE="hg_sheets38_qa_$$"
created=0
cleanup(){
 local rc=$?
 trap - EXIT
 if ((created));then
  docker exec "$PG" dropdb -U hollowgate "$CLONE" ||
   echo "CLONE_CLEANUP_REQUIRED: $CLONE" >&2
 fi
 if ((rc));then echo "REHEARSAL_FAILED: evidence=$EVIDENCE; live unchanged" >&2;fi
 exit "$rc"
}
exec 9>/run/lock/hollowgate-functional-ui.lock
flock -n 9 || { echo 'Another release is running'; exit 1; }
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] ||
 { echo 'API baseline changed'; exit 1; }
install -d -m 0700 "$EVIDENCE"
# Copy verified input bytes into root-owned evidence, then use only that copy.
cp "$ROOT/047_vtt_player_sheet_reads.sql" "$ROOT/test_vtt_member_sheet_reads.sql" "$EVIDENCE/"
cp "$ROOT/SHA256SUMS" "$EVIDENCE/package-SHA256SUMS"
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
echo 'Creating production backup; no live schema changes'
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/database.dump"
test -s "$EVIDENCE/database.dump"
sha256sum "$EVIDENCE/database.dump" > "$EVIDENCE/database.dump.sha256"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
created=1
echo 'Restoring isolated clone'
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/database.dump" > "$EVIDENCE/restore.log" 2>&1
echo 'Applying 047 to clone ONLY'
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/047_vtt_player_sheet_reads.sql" > "$EVIDENCE/migration.log" 2>&1
echo 'Running rolled-back security fixtures on clone ONLY'
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/test_vtt_member_sheet_reads.sql" > "$EVIDENCE/security-test.log" 2>&1
echo 'Exporting only three API code modules (no environment or credentials)'
install -d -m 0700 "$EVIDENCE/api-source"
for name in auth-http player-character-service character-claim-service;do
 docker cp "$API:/app/src/$name.mjs" "$EVIDENCE/api-source/$name.mjs" >/dev/null
done
tar -czf "$EVIDENCE/api-source.tar.gz" -C "$EVIDENCE/api-source" .
install -o hgadmin -g hgadmin -m 0600 "$EVIDENCE/api-source.tar.gz" \
 /home/hgadmin/player-sheets-38-api-source.tar.gz
echo 'PLAYER_SHEETS_38_CLONE_QA_OK' | tee "$EVIDENCE/result.txt"
echo "Evidence: $EVIDENCE"
echo 'Live database, API and frontend unchanged. Clone removed on exit.'
