#!/usr/bin/env bash
# Coordinated release; keep privacy SQL on API/UI rollback. No data restore.
set -Eeuo pipefail
umask 077
ID=20261201-player-sheets-38c
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-player-sheets-38c
BACKUP=/opt/hollowgate/backups/$ID
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
BASE=https://www.hollowgate.quest
OLD=ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c
EXPECTED_IMAGE=sha256:4a8d1c169730a71d6462d69fbb1f760ddc0d5eaaea87e0906b3b6cec35d872cd
IMAGE=hollowgate-api:player-sheets-38c
BASELINE=hollowgate-api:player-sheets-38c-baseline
PROOF=/opt/hollowgate/backups/20261201T114648Z-player-sheets-38-rehearsal
changed=0
compose=()
die(){ echo "STOP: $*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
provenance(){
 local working project configs file
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ "$project" == hollowgate-production-private && -d "$working" ]] || die 'Compose provenance changed'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a files <<< "$configs"
 for file in "${files[@]}";do [[ -f "$file" ]] || die 'Compose file missing';compose+=(-f "$file");done
}
restore(){
 cp -a "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api
 ready || die 'ROLLBACK_INCOMPLETE'
 [[ $(hash "$WEB/index.html") == "$OLD" ]] || die 'Rollback index differs'
 echo 'ROLLBACK_OK: previous API/UI; privacy SQL retained; no data deleted'
}
finish(){
 local rc=$?
 trap - EXIT
 if ((rc && changed));then restore || echo 'ROLLBACK_INCOMPLETE' >&2;fi
 if ((rc));then echo "RELEASE_FAILED: inspect $BACKUP; do not retry blindly" >&2;fi
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ "$mode" == --apply || "$mode" == --preflight || "$mode" == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
# Reject links before taking immutable root-owned copy.
while IFS= read -r -d '' p;do [[ ! -L "$p" ]] || die 'Symlink in bundle';done < <(find "$ROOT" -print0)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'Bundle checksums differ'
if [[ "$ROOT" != "$CANONICAL" ]];then
 if [[ -d "$CANONICAL" ]];then
  cmp -s "$ROOT/SHA256SUMS" "$CANONICAL/SHA256SUMS" || die 'Different frozen bundle exists'
 else
  stage=$(mktemp -d /opt/hollowgate/releases/.sheets38.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'Frozen checksum mismatch'
  mv -T "$stage" "$CANONICAL"
 fi
 exec bash "$CANONICAL/release-player-sheets-38.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
trap 'exit 1' HUP INT TERM
provenance
NEW=$(hash "$ROOT/vtt/index.html")
if [[ "$mode" == --rollback ]];then
 [[ -f "$BACKUP/rollback.yaml" && -f "$BACKUP/index.html" ]] || die 'Rollback evidence missing'
 current=$(docker inspect -f '{{.Image}}' "$API")
 [[ "$current" == "$EXPECTED_IMAGE" || "$current" == "$(docker image inspect -f '{{.Id}}' "$IMAGE")" ]] || die 'Unknown newer API'
 [[ $(hash "$WEB/index.html") == "$NEW" || $(hash "$WEB/index.html") == "$OLD" ]] || die 'Unknown newer UI'
 restore
 exit 0
fi
[[ ! -e "$BACKUP" ]] || die 'Backup exists; inspect previous attempt'
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] || die 'API image changed'
[[ $(hash "$WEB/index.html") == "$OLD" ]] || die 'Frontend changed'
if docker image inspect "$BASELINE" >/dev/null 2>&1;then
 [[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED_IMAGE" ]] || die 'Baseline tag collision'
fi
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate tag exists; inspect before retrying'
grep -qx PLAYER_SHEETS_38_CLONE_QA_OK "$PROOF/result.txt" || die 'Clone proof missing'
cmp "$ROOT/047_vtt_player_sheet_reads.sql" "$PROOF/047_vtt_player_sheet_reads.sql" || die 'SQL differs from clone proof'
cmp "$ROOT/test_vtt_member_sheet_reads.sql" "$PROOF/test_vtt_member_sheet_reads.sql" || die 'SQL test differs from clone proof'
while read -r expected relative;do
 [[ $(docker exec "$API" sha256sum "/app/$relative" | cut -d' ' -f1) == "$expected" ]] || die "API module changed: $relative"
done < "$ROOT/API-BASELINE.SHA256SUMS"
for p in "$ROOT"/vtt/assets/*;do
 [[ -f "$p" ]] || die 'Invalid asset'
 name=$(basename "$p")
 [[ ! -e "$WEB/assets/$name" ]] || cmp -s "$p" "$WEB/assets/$name" || die "Asset collision: $name"
done
ready || die 'API not ready'
echo PLAYER_SHEETS_38_PREFLIGHT_OK
[[ "$mode" == --apply ]] || exit 0
mkdir -m 700 "$BACKUP"
cp -a "$WEB/index.html" "$BACKUP/index.html"
docker inspect "$API" > "$BACKUP/previous-api.json"
"${compose[@]}" config --format json > "$BACKUP/compose.json"
# Never reset or silently change live auth/database/custom feature settings.
python3 - "$BACKUP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
cfg=json.loads((p/'compose.json').read_text())['services']['aruba-api'].get('environment',{})
for k,v in env.items():
 if k.startswith(('AUTH_','PG','TURN_','GOOGLE_','DISCORD_')) and k in cfg and str(cfg[k])!=v:
  raise SystemExit('Compose/live environment mismatch: '+k)
PY
docker image tag "$EXPECTED_IMAGE" "$BASELINE"
[[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED_IMAGE" ]] || die 'Baseline tag mismatch'
printf 'services:\n  aruba-api:\n    image: %s\n' "$BASELINE" > "$BACKUP/rollback.yaml"
printf 'services:\n  aruba-api:\n    image: %s\n' "$IMAGE" > "$BACKUP/candidate.yaml"
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
test -s "$BACKUP/database.dump" || die 'Empty backup'
sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
if ! docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1;then
 tail -n 40 "$BACKUP/build.log" >&2
 die 'Candidate build failed; live unchanged'
fi
for module in auth-http player-character-service character-claim-service;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
done
docker run --rm --network none --entrypoint node "$IMAGE" --input-type=module -e \
 "await import('/app/src/auth-http.mjs'); await import('/app/src/player-character-service.mjs'); await import('/app/src/character-claim-service.mjs'); console.log('CANDIDATE_MODULES_READABLE_AND_IMPORTABLE');"
# Stage immutable assets before switching index.
for p in "$ROOT"/vtt/assets/*;do
 name=$(basename "$p")
 if [[ ! -e "$WEB/assets/$name" ]];then install -o hgadmin -g hgadmin -m 0644 "$p" "$WEB/assets/$name";fi
 cmp -s "$p" "$WEB/assets/$name" || die 'Installed asset differs'
done
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
 < "$ROOT/047_vtt_player_sheet_reads.sql" > "$BACKUP/migration.log" 2>&1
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
for k,v in a.items():
 if k.startswith(('AUTH_','PG','TURN_','GOOGLE_','DISCORD_')) and b.get(k)!=v:
  raise SystemExit('Live setting changed: '+k)
PY
for route in 'player-sheets?campaignId=33333333-3333-4333-8333-333333333333' 'player-claimed-sheet/44444444-4444-4444-8444-444444444444?campaignId=33333333-3333-4333-8333-333333333333';do
 [[ $(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/$route") == 401 ]] || die 'Player route not fail-closed'
done
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
mv -f "$WEB/.index.$ID" "$WEB/index.html"
[[ $(curl -fsS --max-time 30 -H 'Cache-Control: no-cache' "$BASE/vtt/" | sha256sum | cut -d' ' -f1) == "$NEW" ]] || die 'Public index mismatch'
ready || die 'Final readiness failed'
changed=0
echo "PLAYER_SHEETS_38_RELEASE_OK: backup=$BACKUP"
echo 'Real GM/player acceptance still required; Custom settings unchanged.'
