#!/usr/bin/env bash
# Personal archive + narrow narrative visibility; never rewrite imported PGs.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ID=20261201-personal-catalog-40
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-personal-catalog-40
BACKUP=/opt/hollowgate/backups/$ID
PROOF=/opt/hollowgate/backups/20261201T153153Z-personal-catalog-rehearsal
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BASE=https://www.hollowgate.quest
OLD=ddb5d71aedc2c8b011c88a87e26f752520d3a0e63075e7d51d5b0b2bc12f3c41
IMAGE=hollowgate-api:personal-catalog-40
BASELINE=hollowgate-api:personal-catalog-40-baseline
CLONE="hg_personal_qa_$$"
created=0
changed=0
compose=()
die(){ echo "STOP: $*" >&2;exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --retry-all-errors --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
provenance(){
 local project working configs file
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ "$project" == hollowgate-production-private && -d "$working" ]] || die 'Invalid Compose provenance'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a config_files <<< "$configs"
 for file in "${config_files[@]}";do [[ -f "$file" ]] || die 'Compose file missing';compose+=(-f "$file");done
}
restore(){
 cp -a "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api
 ready || die 'ROLLBACK_INCOMPLETE'
 [[ $(hash "$WEB/index.html") == "$OLD" ]] || die 'Rollback frontend differs'
 echo 'ROLLBACK_OK: prior UI/API/flags; additive visibility SQL and all data retained'
}
finish(){
 local rc=$?;trap - EXIT
 if ((created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" || echo "CLONE_CLEANUP_REQUIRED: $CLONE" >&2;fi
 if ((rc && changed));then restore || echo ROLLBACK_INCOMPLETE >&2;fi
 if ((rc));then
  echo "RELEASE_FAILED: inspect $BACKUP; do not retry blindly" >&2
  if [[ -f "$BACKUP/clone-smoke.log" ]];then tail -n 25 "$BACKUP/clone-smoke.log" >&2;fi
 fi
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ "$mode" == --apply || "$mode" == --preflight || "$mode" == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
while IFS= read -r -d '' p;do [[ ! -L "$p" ]] || die 'Symlink in bundle';done < <(find "$ROOT" -print0)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'Bundle checksum mismatch'
if [[ "$ROOT" != "$CANONICAL" ]];then
 if [[ -d "$CANONICAL" ]];then
  cmp -s "$ROOT/SHA256SUMS" "$CANONICAL/SHA256SUMS" || die 'Different frozen bundle exists'
 else
  stage=$(mktemp -d /opt/hollowgate/releases/.personal40.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'Frozen checksum mismatch'
  mv -T "$stage" "$CANONICAL"
 fi
 exec bash "$CANONICAL/release-personal-catalog-40.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
trap 'exit 1' HUP INT TERM
provenance
NEW=$(hash "$ROOT/vtt/index.html")
EXPECTED_IMAGE=$(cat "$PROOF/live-image-id")
[[ "$EXPECTED_IMAGE" =~ ^sha256:[a-f0-9]{64}$ ]] || die 'Invalid proven baseline'
if [[ "$mode" == --rollback ]];then
 [[ -f "$BACKUP/rollback.yaml" && -f "$BACKUP/index.html" ]] || die 'Rollback evidence missing'
 current=$(docker inspect -f '{{.Image}}' "$API")
 [[ "$current" == "$EXPECTED_IMAGE" || "$current" == "$(docker image inspect -f '{{.Id}}' "$IMAGE")" ]] || die 'Unknown newer API'
 [[ $(hash "$WEB/index.html") == "$NEW" || $(hash "$WEB/index.html") == "$OLD" ]] || die 'Unknown newer frontend'
 restore
 exit 0
fi
[[ ! -e "$BACKUP" ]] || die 'Backup exists; inspect previous attempt'
[[ $(stat -c %u "$PROOF") == 0 ]] || die 'Clone proof not root-owned'
grep -qx PERSONAL_CATALOG_REHEARSAL_OK "$PROOF/result.txt" || die 'Personal clone proof missing'
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] || die 'API differs from proven image'
[[ $(hash "$WEB/index.html") == "$OLD" ]] || die 'Frontend baseline changed'
while read -r expected relative;do
 [[ $(docker exec "$API" sha256sum "/app/$relative" | cut -d' ' -f1) == "$expected" ]] || die "API module baseline changed: $relative"
done < "$ROOT/API-BASELINE.SHA256SUMS"
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate tag exists'
if docker image inspect "$BASELINE" >/dev/null 2>&1;then
 [[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED_IMAGE" ]] || die 'Baseline tag collision'
fi
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
 "SELECT to_regprocedure('hollowgate_vtt.set_owned_narrative_visibility(uuid,uuid,text,uuid,boolean)') IS NULL") == t ]] || die 'Visibility SQL already present'
for p in "$ROOT"/vtt/assets/*;do
 [[ -f "$p" ]] || die 'Invalid asset'
 name=$(basename "$p")
 [[ ! -e "$WEB/assets/$name" ]] || cmp -s "$p" "$WEB/assets/$name" || die "Asset collision: $name"
done
ready || die 'API not ready'
echo PERSONAL_CATALOG_40_PREFLIGHT_OK
[[ "$mode" == --apply ]] || exit 0
mkdir -m 700 "$BACKUP"
cp -a "$WEB/index.html" "$BACKUP/index.html"
cp "$ROOT/SHA256SUMS" "$BACKUP/release.SHA256SUMS"
docker inspect "$API" > "$BACKUP/previous-api.json"
"${compose[@]}" config --format json > "$BACKUP/compose.json"
docker image tag "$EXPECTED_IMAGE" "$BASELINE"
[[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED_IMAGE" ]] || die 'Baseline tag mismatch'
python3 - "$BACKUP" "$BASELINE" "$IMAGE" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
cfg=json.loads((p/'compose.json').read_text())['services']['aruba-api'].get('environment',{})
for k,v in env.items():
 if k.startswith(('AUTH_','PG','TURN_','GOOGLE_','DISCORD_')) and k in cfg and str(cfg[k])!=v:
  raise SystemExit('Compose/live configuration mismatch: '+k)
flags=['AUTH_VTT_CHARACTER_LOGIC_ENABLED','AUTH_VTT_CHARACTER_CATALOG_ENABLED','AUTH_VTT_NATIVE_CATALOG_ENABLED']
for name,image,values in [('rollback.yaml',sys.argv[2],{k:env.get(k,'false') for k in flags}),
                          ('candidate.yaml',sys.argv[3],{k:'true' for k in flags})]:
 (p/name).write_text('services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'+
  ''.join('      '+k+': '+json.dumps(v)+'\n' for k,v in values.items()))
# No passwords copied or printed: API already uses its mounted secret file.
keys=['PGHOST','PGPORT','PGUSER','PGDATABASE','POSTGRES_PASSWORD_FILE']
assert all('\n' not in env.get(k,'') for k in keys)
(p/'qa.env').write_text(''.join(k+'='+env[k]+'\n' for k in keys if k in env))
PY
echo 'Building candidate on the verified live image'
if ! docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1;then
 tail -n 35 "$BACKUP/build.log" >&2;die 'Candidate build failed; live unchanged'
fi
for module in auth-http narrative-content-service;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
done
echo 'Backing up and restoring isolated clone'
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
test -s "$BACKUP/database.dump" || die 'Empty database backup'
sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$BACKUP/database.dump" > "$BACKUP/clone-restore.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/048_vtt_narrative_visibility.sql" > "$BACKUP/clone-migration.log" 2>&1
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/test_vtt_narrative_visibility.sql" > "$BACKUP/clone-security.log" 2>&1
echo 'Testing candidate: personal creation, private ownership and imported visibility on clone ONLY'
docker run --rm -i --network hollowgate-db --volumes-from "$API":ro --env-file "$BACKUP/qa.env" \
 --entrypoint node "$IMAGE" --input-type=module - "$CLONE" visibility \
 < "$ROOT/personal-catalog-clone-smoke.mjs" > "$BACKUP/clone-smoke.log" 2>&1
cat "$BACKUP/clone-smoke.log"
grep -q PERSONAL_CATALOG_CLONE_OK "$BACKUP/clone-smoke.log"
grep -q CANDIDATE_VISIBILITY_CLONE_OK "$BACKUP/clone-smoke.log"
docker exec "$PG" dropdb -U hollowgate "$CLONE"
created=0
echo 'CANDIDATE_CLONE_QA_OK: no source data writes'
for p in "$ROOT"/vtt/assets/*;do
 name=$(basename "$p")
 if [[ ! -e "$WEB/assets/$name" ]];then install -o hgadmin -g hgadmin -m 0644 "$p" "$WEB/assets/$name";fi
 cmp -s "$p" "$WEB/assets/$name" || die 'Installed asset differs'
done
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
 < "$ROOT/048_vtt_narrative_visibility.sql" > "$BACKUP/production-migration.log" 2>&1
changed=1
"${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
ready || die 'Candidate API not ready'
docker inspect "$API" > "$BACKUP/candidate-api.json"
python3 - "$BACKUP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
def env(n):return dict(x.split('=',1) for x in json.loads((p/n).read_text())[0]['Config']['Env'])
a,b=env('previous-api.json'),env('candidate-api.json')
allowed={'AUTH_VTT_CHARACTER_LOGIC_ENABLED','AUTH_VTT_CHARACTER_CATALOG_ENABLED','AUTH_VTT_NATIVE_CATALOG_ENABLED'}
for k,v in a.items():
 if k.startswith(('AUTH_','PG','TURN_','GOOGLE_','DISCORD_')) and k not in allowed and b.get(k)!=v:
  raise SystemExit('Existing feature setting changed: '+k)
for k in allowed:
 if b.get(k)!='true':raise SystemExit('Personal catalog setting not enabled: '+k)
PY
for route in catalog/native/characters catalog/logical-characters;do
 [[ $(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/$route") == 401 ]] || die "Catalog route not protected: $route"
done
[[ $(curl -sS --max-time 20 -X PATCH -o /dev/null -w '%{http_code}' \
 "$BASE/vtt/campaigns/b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b/narrative/npcs/5b167116-a59c-410b-823a-084c15276631/visibility") == 401 ]] || die 'Visibility route not protected'
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
mv -f "$WEB/.index.$ID" "$WEB/index.html"
[[ $(curl -fsS --max-time 30 -H 'Cache-Control: no-cache' "$BASE/vtt/" | sha256sum | cut -d' ' -f1) == "$NEW" ]] || die 'Public index mismatch'
for p in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
 [[ $(curl -fsS --retry 3 --max-time 40 "$BASE/vtt/assets/$(basename "$p")" | sha256sum | cut -d' ' -f1) == "$(hash "$p")" ]] || die 'Public asset mismatch'
done
ready || die 'Final readiness failed'
changed=0
echo "PERSONAL_CATALOG_40_RELEASE_OK: backup=$BACKUP"
echo 'Personal PG creation is unassigned; no live character/claim reassignment. Real-user acceptance still required.'
