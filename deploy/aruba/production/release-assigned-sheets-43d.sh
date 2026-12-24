#!/usr/bin/env bash
# Hide unassigned campaign-native PGs from the player session sheet list.
# Additive SQL/API only: assignments, ownership, Notes and media are untouched.
# 43d: keep bounded readiness; attach stdin to production smoke.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ID=20261201-assigned-sheets-43d
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-assigned-sheets-43d
BACKUP=/opt/hollowgate/backups/$ID
PROOF=/opt/hollowgate/backups/20261201-personal-flow-42b
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BASE=https://www.hollowgate.quest
LIVE_UI=a930e6cb6845924c6ec66969391b1dd9eba60f6aa371fa1da4f1ca4a5f91a9a3
IMAGE=hollowgate-api:assigned-sheets-43d
BASELINE=hollowgate-api:assigned-sheets-43d-baseline
CLONE="hg_assigned_qa_$$"
QA_API="hg_assigned_api_$$"
PLAYER=78e9543f-bb7c-440b-a8fb-bccb4f966295
CAMPAIGN=b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b
created=0
qa_created=0
changed=0
compose=()
die(){ echo "STOP: $*" >&2;exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --retry-all-errors --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
candidate_ready(){
 local attempt public local_ready
 for attempt in {1..45};do
  if [[ $(docker inspect -f '{{.State.Running}}' "$API" 2>/dev/null) != true ]];then
   echo 'Candidate API container stopped during readiness' >&2
   break
  fi
  if docker exec "$API" node -e \
   'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/ready").then(async r=>{const b=await r.json();if(!r.ok||b.database!=="ready")process.exit(1)}).catch(()=>process.exit(1))' \
   >/dev/null 2>&1;then
   public=$(curl -fsS --max-time 3 "$BASE/ready" 2>/dev/null || true)
   if [[ "$public" == *'"database":"ready"'* ]];then
    echo "CANDIDATE_READY: local and public after attempt $attempt"
    return 0
   fi
  fi
  sleep 2
 done
 echo 'Candidate readiness failed; capturing API state and logs before rollback' >&2
 docker inspect -f 'state={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} restarts={{.RestartCount}}' "$API" >&2 || true
 docker logs --tail 100 "$API" > "$BACKUP/failed-candidate-api.log" 2>&1 || true
 tail -n 40 "$BACKUP/failed-candidate-api.log" >&2 || true
 return 1
}
psqlq(){ docker exec "$PG" psql -XAt -F' ' -U hollowgate -d "$1" -c "$2"; }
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
 "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api
 ready || die 'ROLLBACK_INCOMPLETE: prior API not ready'
 [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] || die 'ROLLBACK_INCOMPLETE: prior image not active'
 if [[ $(psqlq hollowgate "SELECT to_regprocedure('hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)') IS NOT NULL") == t ]];then
  docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \
   'DROP FUNCTION hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)' >/dev/null
 fi
 [[ $(hash "$WEB/index.html") == "$LIVE_UI" ]] || die 'ROLLBACK_INCOMPLETE: frontend differs'
 echo 'ROLLBACK_OK: prior API restored, additive 052 removed, all characters/Notes/media/links retained'
}
finish(){
 local rc=$?;trap - EXIT
 if ((qa_created));then docker rm -f "$QA_API" >/dev/null || echo "QA_CONTAINER_CLEANUP_REQUIRED: $QA_API" >&2;fi
 if ((created));then docker exec "$PG" dropdb -U hollowgate "$CLONE" || echo "CLONE_CLEANUP_REQUIRED: $CLONE" >&2;fi
 if ((rc && changed));then restore || echo ROLLBACK_INCOMPLETE >&2;fi
 if ((rc));then
  echo "RELEASE_FAILED: inspect $BACKUP; do not retry blindly" >&2
  [[ ! -f "$BACKUP/clone-smoke.log" ]] || tail -n 25 "$BACKUP/clone-smoke.log" >&2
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
  stage=$(mktemp -d /opt/hollowgate/releases/.assigned43d.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'Frozen checksum mismatch'
  mv -T "$stage" "$CANONICAL"
 fi
 exec bash "$CANONICAL/release-assigned-sheets-43d.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
trap 'exit 1' HUP INT TERM
provenance
EXPECTED_IMAGE=$(python3 - "$PROOF/candidate-api.json" <<'PY'
import json,sys
print(json.load(open(sys.argv[1]))[0]['Image'])
PY
)
[[ "$EXPECTED_IMAGE" =~ ^sha256:[a-f0-9]{64}$ ]] || die 'Invalid proven 42b baseline'
if [[ "$mode" == --rollback ]];then
 [[ -f "$BACKUP/rollback.yaml" ]] || die 'Rollback evidence missing'
 current=$(docker inspect -f '{{.Image}}' "$API")
 [[ "$current" == "$EXPECTED_IMAGE" || "$current" == "$(docker image inspect -f '{{.Id}}' "$IMAGE" 2>/dev/null || true)" ]] || die 'Unknown newer API'
 [[ $(hash "$WEB/index.html") == "$LIVE_UI" ]] || die 'Unknown newer frontend'
 restore
 exit 0
fi
[[ ! -e "$BACKUP" ]] || die 'Backup exists; inspect previous attempt'
[[ $(stat -c %u "$PROOF") == 0 ]] || die '42b proof not root-owned'
[[ -f "$PROOF/candidate-api.json" ]] || die 'Successful 42b evidence missing'
[[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED_IMAGE" ]] || die 'API differs from proven 42b image'
[[ $(hash "$WEB/index.html") == "$LIVE_UI" ]] || die 'Frontend baseline changed'
runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
[[ "$runtime_user" != 0 && "$runtime_user" != 0:* && "$runtime_user" != root && "$runtime_user" != root:* ]] || die 'Live runtime identity is root; refuse'
[[ -n "$runtime_user" ]] || die 'Missing explicit live runtime identity'
while read -r expected relative;do
 [[ $(docker exec "$API" sha256sum "/app/$relative" | cut -d' ' -f1) == "$expected" ]] || die "API module baseline changed: $relative"
done < "$ROOT/API-UNCHANGED.SHA256SUMS"
docker exec "$API" node -e \
 'const s=require("fs").readFileSync("/app/src/player-character-service.mjs","utf8");if(!s.includes("list_member_player_character_sheets")||s.includes("list_assigned_member_player_character_sheets"))process.exit(1)'
docker exec "$API" node -e \
 'const s=require("fs").readFileSync("/app/src/personal-campaign-attachment-service.mjs","utf8");if(s.includes("assigned_sheets_ready"))process.exit(1)'
[[ $(psqlq hollowgate "SELECT to_regprocedure('hollowgate_vtt.save_character_wizard(uuid,uuid,integer,uuid,text,text,jsonb,jsonb)') IS NOT NULL AND to_regclass('hollowgate_vtt.personal_character_campaigns') IS NOT NULL AND to_regprocedure('hollowgate_vtt.list_personal_campaign_sheets(uuid,uuid)') IS NOT NULL") == t ]] || die 'SQL 050/051 baseline missing'
[[ $(psqlq hollowgate "SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton") == t ]] || die 'Personal attachment gate is not enabled'
[[ $(psqlq hollowgate "SELECT to_regprocedure('hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)') IS NULL") == t ]] || die 'SQL 052 already present; inspect previous attempt'
baseline=$(psqlq hollowgate "
WITH base AS (SELECT * FROM hollowgate_vtt.list_member_player_character_sheets('$PLAYER','$CAMPAIGN')),
assigned AS (SELECT s.id FROM base s WHERE EXISTS(
 SELECT 1 FROM hollowgate_vtt.character_player_assignments a
 JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=a.campaign_id
  AND m.user_id=a.player_id AND m.status='active' AND m.member_role='player'
 JOIN hollowgate_auth.users u ON u.id=a.player_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE a.character_id=s.id AND a.campaign_id=s.campaign_id)),
personal AS (SELECT x FROM hollowgate_vtt.list_personal_campaign_sheets('$PLAYER','$CAMPAIGN') x)
SELECT (SELECT count(*) FROM base),(SELECT count(*) FROM assigned),
 (SELECT count(*) FROM hollowgate_vtt.list_claimable_characters('$PLAYER','$CAMPAIGN')),
 (SELECT count(*) FROM personal),
 (SELECT count(*) FROM personal WHERE x->>'canEditPersonal'='true')")
read -r OLD_COUNT ASSIGNED_COUNT CLAIMABLE_COUNT PERSONAL_COUNT PERSONAL_EDITABLE <<< "$baseline"
for n in OLD_COUNT ASSIGNED_COUNT CLAIMABLE_COUNT PERSONAL_COUNT PERSONAL_EDITABLE;do
 [[ ${!n} =~ ^[0-9]+$ ]] || die "Invalid baseline count: $n"
done
(( OLD_COUNT > ASSIGNED_COUNT )) || die 'No unassigned native PG found; refusing unrelated release'
(( PERSONAL_COUNT > 0 && PERSONAL_EDITABLE > 0 )) || die 'No editable personal attachment found for Vincenzo'
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate tag exists'
if docker image inspect "$BASELINE" >/dev/null 2>&1;then
 [[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED_IMAGE" ]] || die 'Baseline tag collision'
fi
! docker inspect "$QA_API" >/dev/null 2>&1 || die 'QA container name collision'
[[ -z $(psqlq hollowgate "SELECT 1 FROM pg_database WHERE datname='$CLONE'") ]] || die 'Clone database name collision'
ready || die 'API not ready'
[[ $(curl -fsS --max-time 30 -H 'Cache-Control: no-cache' "$BASE/vtt/" | sha256sum | cut -d' ' -f1) == "$LIVE_UI" ]] || die 'Public frontend differs from 42b baseline'
echo "ASSIGNED_SHEETS_43D_PREFLIGHT_OK: full=$OLD_COUNT assigned=$ASSIGNED_COUNT hidden=$((OLD_COUNT-ASSIGNED_COUNT)) claimable=$CLAIMABLE_COUNT personal=$PERSONAL_COUNT editable=$PERSONAL_EDITABLE"
[[ "$mode" == --apply ]] || exit 0

mkdir -m 700 "$BACKUP"
cp "$ROOT/SHA256SUMS" "$BACKUP/release.SHA256SUMS"
docker inspect "$API" > "$BACKUP/previous-api.json"
"${compose[@]}" config --format json > "$BACKUP/compose.json"
docker exec "$API" sha256sum /app/src/index.mjs > "$BACKUP/live-index.sha256"
printf '%s\n' "OLD_COUNT=$OLD_COUNT" "ASSIGNED_COUNT=$ASSIGNED_COUNT" "CLAIMABLE_COUNT=$CLAIMABLE_COUNT" \
 "PERSONAL_COUNT=$PERSONAL_COUNT" "PERSONAL_EDITABLE=$PERSONAL_EDITABLE" > "$BACKUP/baseline-counts.env"
docker image tag "$EXPECTED_IMAGE" "$BASELINE"
[[ $(docker image inspect -f '{{.Id}}' "$BASELINE") == "$EXPECTED_IMAGE" ]] || die 'Baseline tag mismatch'
python3 - "$BACKUP" "$BASELINE" "$IMAGE" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
for name,image in [('rollback.yaml',sys.argv[2]),('candidate.yaml',sys.argv[3])]:
 (p/name).write_text('services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'+
  ''.join('      '+k+': '+json.dumps(v.replace('$','$$'))+'\n' for k,v in sorted(env.items())))
keys=['PGHOST','PGPORT','PGUSER','PGDATABASE','POSTGRES_PASSWORD_FILE']
assert all('\n' not in env.get(k,'') for k in keys)
(p/'qa.env').write_text(''.join(k+'='+env[k]+'\n' for k in keys if k in env))
assert all('\n' not in v and '\r' not in v for v in env.values())
(p/'clone-api.env').write_text(''.join(k+'='+v+'\n' for k,v in sorted(env.items())))
PY
echo 'Building candidate on the verified live 42b image'
if ! docker build --pull=false --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1;then
 tail -n 35 "$BACKUP/build.log" >&2;die 'Candidate build failed; live unchanged'
fi
for module in player-character-service personal-campaign-attachment-service;do
 docker run --rm --network none --entrypoint node "$IMAGE" --check "/app/src/$module.mjs"
done
docker run --rm --network none --entrypoint node "$IMAGE" -e \
 'const c=require("crypto"),f=require("fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync("/app/src/index.mjs")).digest("hex")+"\n")' > "$BACKUP/candidate-index.sha256"
[[ $(cut -d' ' -f1 "$BACKUP/candidate-index.sha256") == $(cut -d' ' -f1 "$BACKUP/live-index.sha256") ]] || die 'Candidate inherited index differs from live'
while read -r expected relative;do
 actual=$(docker run --rm --network none --entrypoint node "$IMAGE" -e \
  "const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync('/app/$relative')).digest('hex'))")
 [[ "$actual" == "$expected" ]] || die "Candidate unchanged module differs: $relative"
done < "$ROOT/API-UNCHANGED.SHA256SUMS"
for module in player-character-service personal-campaign-attachment-service;do
 actual=$(docker run --rm --network none --entrypoint node "$IMAGE" -e \
  "const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync('/app/src/$module.mjs')).digest('hex'))")
 [[ "$actual" == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Candidate module differs: $module"
done
echo 'Backing up and restoring isolated clone'
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$BACKUP/database.dump"
test -s "$BACKUP/database.dump" || die 'Empty database backup'
sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" \
 < "$BACKUP/database.dump" > "$BACKUP/clone-restore.log" 2>&1
clone_baseline=$(psqlq "$CLONE" "
WITH base AS (SELECT * FROM hollowgate_vtt.list_member_player_character_sheets('$PLAYER','$CAMPAIGN')),
assigned AS (SELECT s.id FROM base s WHERE EXISTS(
 SELECT 1 FROM hollowgate_vtt.character_player_assignments a
 JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=a.campaign_id
  AND m.user_id=a.player_id AND m.status='active' AND m.member_role='player'
 JOIN hollowgate_auth.users u ON u.id=a.player_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE a.character_id=s.id AND a.campaign_id=s.campaign_id)),
personal AS (SELECT x FROM hollowgate_vtt.list_personal_campaign_sheets('$PLAYER','$CAMPAIGN') x)
SELECT (SELECT count(*) FROM base),(SELECT count(*) FROM assigned),
 (SELECT count(*) FROM hollowgate_vtt.list_claimable_characters('$PLAYER','$CAMPAIGN')),
 (SELECT count(*) FROM personal),
 (SELECT count(*) FROM personal WHERE x->>'canEditPersonal'='true')")
[[ "$clone_baseline" == "$baseline" ]] || die 'Clone baseline differs from live'
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \
 < "$ROOT/052_vtt_assigned_member_player_sheets.sql" > "$BACKUP/clone-052.log" 2>&1
echo 'Testing assigned-only player list, claim discovery, privacy and personal attachments on clone ONLY'
runtime_identity=(--user "$runtime_user")
while IFS= read -r group;do
 [[ -z "$group" ]] || runtime_identity+=(--group-add "$group")
done < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
docker run --rm -i "${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro \
 --env-file "$BACKUP/qa.env" -e HG_PLAYER_ID="$PLAYER" -e HG_CAMPAIGN_ID="$CAMPAIGN" \
 -e HG_EXPECTED_OLD="$OLD_COUNT" -e HG_EXPECTED_ASSIGNED="$ASSIGNED_COUNT" \
 -e HG_EXPECTED_CLAIMABLE="$CLAIMABLE_COUNT" -e HG_EXPECTED_PERSONAL="$PERSONAL_COUNT" \
 -e HG_EXPECTED_PERSONAL_EDITABLE="$PERSONAL_EDITABLE" \
 --entrypoint node "$IMAGE" --input-type=module - "$CLONE" \
 < "$ROOT/assigned-sheets-clone-smoke.mjs" > "$BACKUP/clone-smoke.log" 2>&1
cat "$BACKUP/clone-smoke.log"
grep -q ASSIGNED_SHEETS_CANDIDATE_CLONE_OK "$BACKUP/clone-smoke.log"
echo 'Booting FULL candidate API against clone, without published ports'
qa_created=1
docker run -d --name "$QA_API" "${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro \
 --env-file "$BACKUP/clone-api.env" -e PGDATABASE="$CLONE" -e API_BIND_HOST=127.0.0.1 \
 --entrypoint node "$IMAGE" /app/src/index.mjs > "$BACKUP/clone-api-container-id"
clone_ready=0
for attempt in {1..20};do
 if docker exec "$QA_API" node -e \
  'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/ready").then(async r=>{const b=await r.json();if(!r.ok||b.database!=="ready")process.exit(1)}).catch(()=>process.exit(1))' \
  >/dev/null 2>&1;then clone_ready=1;break;fi
 if [[ $(docker inspect -f '{{.State.Running}}' "$QA_API") != true ]];then break;fi
 sleep 1
done
docker logs "$QA_API" > "$BACKUP/clone-api.log" 2>&1
if (( ! clone_ready ));then tail -n 25 "$BACKUP/clone-api.log" >&2;die 'Full candidate API failed clone startup';fi
[[ $(docker exec "$QA_API" node -e \
 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/vtt/player-sheets?campaignId='$CAMPAIGN'").then(r=>process.stdout.write(String(r.status))).catch(()=>process.stdout.write("0"))') == 401 ]] || die 'Player sheets route missing or unprotected on clone'
docker rm -f "$QA_API" >/dev/null
qa_created=0
echo ASSIGNED_SHEETS_FULL_API_CLONE_OK
docker exec "$PG" dropdb -U hollowgate "$CLONE"
created=0
echo 'CANDIDATE_CLONE_QA_OK: no source data writes'
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \
 < "$ROOT/052_vtt_assigned_member_player_sheets.sql" > "$BACKUP/production-052.log" 2>&1
changed=1
"${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
 candidate_ready || die 'Candidate API not ready'
docker inspect "$API" > "$BACKUP/candidate-api.json"
[[ $(docker inspect -f '{{.Image}}' "$API") == "$(docker image inspect -f '{{.Id}}' "$IMAGE")" ]] || die 'Candidate API image is not active'
python3 - "$BACKUP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
def env(n):return dict(x.split('=',1) for x in json.loads((p/n).read_text())[0]['Config']['Env'])
a,b=env('previous-api.json'),env('candidate-api.json')
for k,v in a.items():
 if k.startswith(('AUTH_','PG','TURN_','GOOGLE_','DISCORD_')) and b.get(k)!=v:
  raise SystemExit('Existing feature setting changed: '+k)
PY
[[ $(psqlq hollowgate "SELECT to_regprocedure('hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)') IS NOT NULL AND has_function_privilege('hollowgate_api_runtime',to_regprocedure('hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)'),'EXECUTE')") == t ]] || die 'SQL 052 grant missing'
for module in index player-character-service personal-campaign-attachment-service;do
 actual=$(docker exec "$API" sha256sum "/app/src/$module.mjs" | cut -d' ' -f1)
 if [[ "$module" == index ]];then expected=$(cut -d' ' -f1 "$BACKUP/live-index.sha256");else expected=$(hash "$ROOT/api-overlay/src/$module.mjs");fi
 [[ "$actual" == "$expected" ]] || die "Running module differs: $module"
done
for route in "vtt/player-sheets?campaignId=$CAMPAIGN" "vtt/campaigns/$CAMPAIGN/personal-character-sheets/00000000-0000-4000-8000-000000000001";do
 [[ $(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/$route") == 401 ]] || die "Route missing or unprotected: $route"
done
if ! docker run --rm -i "${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro \
 --env-file "$BACKUP/qa.env" -e HG_ALLOW_PRODUCTION=1 -e HG_PLAYER_ID="$PLAYER" -e HG_CAMPAIGN_ID="$CAMPAIGN" \
 -e HG_EXPECTED_OLD="$OLD_COUNT" -e HG_EXPECTED_ASSIGNED="$ASSIGNED_COUNT" \
 -e HG_EXPECTED_CLAIMABLE="$CLAIMABLE_COUNT" -e HG_EXPECTED_PERSONAL="$PERSONAL_COUNT" \
 -e HG_EXPECTED_PERSONAL_EDITABLE="$PERSONAL_EDITABLE" \
 --entrypoint node "$IMAGE" --input-type=module - hollowgate \
 < "$ROOT/assigned-sheets-clone-smoke.mjs" > "$BACKUP/production-smoke.log" 2>&1;then
 cat "$BACKUP/production-smoke.log" >&2;die 'Production assigned-sheet smoke failed'
fi
cat "$BACKUP/production-smoke.log"
 grep -q '^ASSIGNED_SHEETS_CANDIDATE_CLONE_OK:' "$BACKUP/production-smoke.log" || die 'Production smoke emitted no success marker'
[[ $(curl -fsS --max-time 30 -H 'Cache-Control: no-cache' "$BASE/vtt/" | sha256sum | cut -d' ' -f1) == "$LIVE_UI" ]] || die 'Public frontend changed unexpectedly'
ready || die 'Final readiness failed'
changed=0
echo "ASSIGNED_SHEETS_43D_RELEASE_OK: backup=$BACKUP"
echo 'Player Schede hide unassigned native PGs; personal attachments, assignments, ownership, Notes and media untouched. Real-user reload acceptance still required.'
