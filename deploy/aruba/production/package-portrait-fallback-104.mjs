import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-portrait-fallback-104');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const sql=readFileSync('deploy/aruba/sql/063_vtt_character_portrait_personal_fallback.sql');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files={
 '063_vtt_character_portrait_personal_fallback.sql':sql,
 'rehearse-portrait-fallback-104.sh':`#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "\${BASH_SOURCE[0]}")" && pwd)
[[ $EUID == 0 && \${1:-} == --rehearse ]] || { echo 'sudo required; usage: --rehearse' >&2;exit 1; }
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:portrait-presence-103 ]] || { echo 'API baseline changed';exit 1; }
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
CLONE=hg_portrait104_$$
EVIDENCE=/opt/hollowgate/backups/$(date -u +%Y%m%dT%H%M%SZ)-portrait104-$$
created=0
cleanup(){
 rc=$?;trap - EXIT
 if ((created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" >/dev/null || true;fi
 echo "PORTRAIT104_REHEARSAL_EVIDENCE=$EVIDENCE exit=$rc"
 exit "$rc"
}
trap cleanup EXIT
exec 9>/run/lock/hollowgate-realtime85-rehearsal.lock
flock -n 9 || { echo 'Rehearsal already running';exit 1; }
install -d -m 0700 "$EVIDENCE"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$EVIDENCE/private-database.dump"
test -s "$EVIDENCE/private-database.dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" < "$EVIDENCE/private-database.dump" > "$EVIDENCE/restore.log" 2>&1
read_count(){
 docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c \
  "BEGIN READ ONLY;SET LOCAL ROLE hollowgate_api_runtime;SELECT count(*) FROM hollowgate_vtt.read_authorized_character_portrait('$1','b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b','b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f');ROLLBACK;" | grep -E '^[0-9]+$'
}
PLAYER=78e9543f-bb7c-440b-a8fb-bccb4f966295
[[ $(read_count "$PLAYER") == 0 ]] || { echo 'Clone baseline changed';exit 1; }
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/063_vtt_character_portrait_personal_fallback.sql" > "$EVIDENCE/migration.log" 2>&1
[[ $(read_count "$PLAYER") == 1 ]] || { echo 'Liam portrait missing after migration';exit 1; }
[[ $(read_count 'a1000000-0000-4000-8000-000000000003') == 0 ]] || { echo 'Unauthorized read';exit 1; }
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] || { echo 'Live API changed';exit 1; }
echo 'PORTRAIT104_CLONE_OK: Liam personal portrait visible to member, denied to outsider; no live changes'
`,
 'release-portrait-fallback-104.sh':`#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "\${BASH_SOURCE[0]}")" && pwd)
[[ $EUID == 0 ]] || { echo 'sudo required' >&2;exit 1; }
mode=\${1:-}
[[ $mode == --preflight || $mode == --apply ]] || { echo 'usage: --preflight|--apply' >&2;exit 1; }
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
while IFS= read -r -d '' path;do [[ ! -L "$path" ]] || { echo 'Symlink in bundle' >&2;exit 1; };done < <(find "$ROOT" -print0)
CANONICAL=/opt/hollowgate/releases/hg-portrait-fallback-104
if [[ "$ROOT" != "$CANONICAL" ]];then
 [[ ! -e "$CANONICAL" ]] || { echo 'Immutable release already exists' >&2;exit 1; }
 stage=$(mktemp -d /opt/hollowgate/releases/.portrait-fallback-104.XXXXXX)
 cp -a "$ROOT/." "$stage/"
 chown -R root:root "$stage"
 find "$stage" -type d -exec chmod 700 {} +
 find "$stage" -type f -exec chmod 600 {} +
 (cd "$stage" && sha256sum --quiet --check SHA256SUMS)
 mv -T "$stage" "$CANONICAL"
 exec bash "$CANONICAL/release-portrait-fallback-104.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || { echo 'Another release is running' >&2;exit 1; }
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
BASE=https://www.hollowgate.quest
BACKUP=/opt/hollowgate/backups/20261207-portrait-fallback-104
[[ ! -e "$BACKUP" ]] || { echo 'Backup exists' >&2;exit 1; }
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:portrait-presence-103 ]] || { echo 'API baseline changed' >&2;exit 1; }
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
[[ $(docker exec "$API" sha256sum /app/src/character-claim-service.mjs | cut -d' ' -f1) == f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576 ]] || { echo 'API module changed' >&2;exit 1; }
[[ $(curl -fsS --retry 3 -H 'Cache-Control: no-cache' "$BASE/vtt/" | sha256sum | cut -d' ' -f1) == 72440270af402230d2f91e46b0fe806336133efa7cab2331641b76978652a040 ]] || { echo 'UI baseline changed' >&2;exit 1; }
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT to_regprocedure('hollowgate_vtt.read_authorized_character_portrait(uuid,uuid,uuid)') IS NOT NULL" | grep -x t) == t ]] || { echo 'SQL baseline changed' >&2;exit 1; }
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "BEGIN READ ONLY;SELECT (SELECT count(*) FROM hollowgate_vtt.character_portraits WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f'),(SELECT count(*) FROM hollowgate_vtt.personal_character_media WHERE character_id='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f' AND role='portrait');ROLLBACK;" | grep -x '0|1') == '0|1' ]] || { echo 'Portrait storage baseline changed' >&2;exit 1; }
echo PORTRAIT104_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
bash "$ROOT/rehearse-portrait-fallback-104.sh" --rehearse
install -d -m 0700 "$BACKUP"
docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
 "SELECT pg_get_functiondef('hollowgate_vtt.read_authorized_character_portrait(uuid,uuid,uuid)'::regprocedure)" > "$BACKUP/previous-function.sql"
test -s "$BACKUP/previous-function.sql"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/private-database.dump"
test -s "$BACKUP/private-database.dump"
sha256sum "$BACKUP/private-database.dump" > "$BACKUP/private-database.sha256"
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$ROOT/063_vtt_character_portrait_personal_fallback.sql" > "$BACKUP/migration.log" 2>&1
count=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \
 "BEGIN READ ONLY;SET LOCAL ROLE hollowgate_api_runtime;SELECT count(*) FROM hollowgate_vtt.read_authorized_character_portrait('78e9543f-bb7c-440b-a8fb-bccb4f966295','b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b','b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f');ROLLBACK;" | grep -E '^[0-9]+$')
if [[ "$count" != 1 ]];then
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$BACKUP/previous-function.sql" || { echo 'ROLLBACK_INCOMPLETE' >&2;exit 1; }
 echo 'PORTRAIT104_ROLLBACK_OK: previous SQL function restored' >&2
 exit 1
fi
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]] || { echo 'API changed during release; inspect backup' >&2;exit 1; }
echo "PORTRAIT104_RELEASE_OK: backup=$BACKUP"
echo 'Live portrait acceptance from Vincenzo required; no API/frontend switch.'
`
};
for(const [name,bytes] of Object.entries(files))writeFileSync(resolve(out,name),bytes);
writeFileSync(resolve(out,'SHA256SUMS'),Object.keys(files).sort().map(name=>
 `${sha(readFileSync(resolve(out,name)))}  ${name}\n`).join(''));
console.log(`PORTRAIT104_READY sql=${sha(sql)} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
