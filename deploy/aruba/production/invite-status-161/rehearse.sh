#!/usr/bin/env bash
# Root-only disposable clone: migration, overlap priority and SQL rollback.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 && ${1:-} == --rehearse ]] || { echo 'sudo required; usage: --rehearse' >&2; exit 1; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
PG=hollowgate-postgres-1
API=hollowgate-production-private-aruba-api-1
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:invite-eligibility-160 ]] || {
 echo 'API baseline changed' >&2;exit 1;
}
[[ $(sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html | cut -d' ' -f1) == a75b0e7e5a7a53161d034b3b1b026822f603a1da875e13480332d584a8f89a83 ]] || {
 echo 'Frontend baseline changed' >&2;exit 1;
}
exec 9>/run/lock/hollowgate-invite161-rehearsal.lock
flock -n 9 || { echo 'Rehearsal already running' >&2;exit 1; }
CLONE=hg_invite161_$$
EVIDENCE=/opt/hollowgate/backups/$(date -u +%Y%m%dT%H%M%SZ)-invite161-rehearsal-$$
created=0
cleanup(){
 rc=$?;trap - EXIT
 if ((created));then docker exec "$PG" dropdb --if-exists -U hollowgate "$CLONE" >/dev/null || true;fi
 echo "INVITE_STATUS_161_REHEARSAL_EVIDENCE=$EVIDENCE exit=$rc"
 exit "$rc"
}
trap cleanup EXIT
install -d -m 0700 "$EVIDENCE"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/private-database.dump"
test -s "$EVIDENCE/private-database.dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$EVIDENCE/private-database.dump" > "$EVIDENCE/restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/082_vtt_invite_status_priority.sql" > "$EVIDENCE/migration.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/fixture.sql" > "$EVIDENCE/fixture.log" 2>&1
status=$(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c \
 "SELECT eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign('a1610000-0000-4000-8000-000000000001','a1610000-0000-4000-8000-000000000010','sovrapposto')")
[[ $status == pending ]] || { echo "Overlapping invite is $status, not pending" >&2;exit 1; }
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/restore-invite-search.sql" > "$EVIDENCE/rollback.log" 2>&1
status=$(docker exec "$PG" psql -XAt -U hollowgate -d "$CLONE" -c \
 "SELECT eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign('a1610000-0000-4000-8000-000000000001','a1610000-0000-4000-8000-000000000010','sovrapposto')")
[[ $status == member ]] || { echo "Clone rollback differs: $status" >&2;exit 1; }
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:invite-eligibility-160 ]]
echo INVITE_STATUS_161_REHEARSAL_OK
