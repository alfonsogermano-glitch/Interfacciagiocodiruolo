#!/usr/bin/env bash
# Enable TURN on the already-running isolated candidate API only.
# No public/staging API, gateway, coturn, database or edge recreation.
set -Eeuo pipefail
umask 077
die(){ echo "CANDIDATE_TURN_STOP: $*" >&2; exit 1; }
(( EUID == 0 )) || die 'root required'
root=/opt/hollowgate-session-candidate
source=/opt/hollowgate/config/turn_api_shared_secret
target=$root/secrets/turn_shared_secret
base=$root/compose.candidate.yaml
overlay=$root/compose.turn.yaml
project=hollowgate-session-candidate
api=hollowgate-session-candidate-api-1
db=hollowgate-session-candidate-postgres-1
edge=hollowgate-session-candidate-edge-1
staging=hollowgate-auth-staging-aruba-auth-staging-1
public=hollowgate-production-private-aruba-api-1
gateway=hollowgate-staging-edge-caddy-1
[[ -f $base && -f $overlay && ! -L $base && ! -L $overlay ]] ||
  die 'candidate Compose files missing'
[[ -f $source && ! -L $source ]] || die 'private API TURN source missing'
[[ $(stat -c '%u:%a' "$source") == '1001:600' ]] ||
  die 'API TURN source ownership/mode incorrect'
[[ $(stat -c '%u:%a' "$root/secrets/candidate_db_password") == '1001:600' ]] ||
  die 'candidate secrets not provisioned'
[[ ! -e $target && ! -L $target ]] || die 'candidate TURN copy already exists'
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$api") == "$project" ]] ||
  die 'candidate API project changed'
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$api") == api ]] ||
  die 'candidate API service changed'
[[ $(docker inspect -f '{{.State.Running}}' "$db") == true ]] ||
  die 'candidate PostgreSQL stopped'
[[ $(docker inspect -f '{{.State.Running}}' "$edge") == true ]] ||
  die 'candidate edge stopped'
[[ $(docker exec "$api" node -p 'process.env.AUTH_VTT_TURN_ENABLED') == false ]] ||
  die 'TURN already enabled; do not repeat'
for name in "$staging" "$public" "$gateway"; do
  [[ $(docker inspect -f '{{.State.Running}}' "$name") == true ]] ||
    die 'active staging or public service not running'
done
ids_before=$(for name in "$db" "$edge" "$staging" "$public" "$gateway"; do
  docker inspect -f '{{.Id}}|{{.Image}}|{{.State.StartedAt}}' "$name"
done)
api_image=$(docker inspect -f '{{.Image}}' "$api")
export HG_CANDIDATE_SECRETS_DIR=$root/secrets
export HG_STAGING_CONFIG_DIR=/opt/hollowgate/config
export HG_STAGING_GOOGLE_CLIENT_ID
export HG_STAGING_DISCORD_CLIENT_ID
HG_STAGING_GOOGLE_CLIENT_ID=$(docker exec "$api" node -p 'process.env.GOOGLE_OAUTH_CLIENT_ID')
HG_STAGING_DISCORD_CLIENT_ID=$(docker exec "$api" node -p 'process.env.DISCORD_OAUTH_CLIENT_ID')
[[ -n $HG_STAGING_GOOGLE_CLIENT_ID && -n $HG_STAGING_DISCORD_CLIENT_ID ]] ||
  die 'OAuth client IDs missing'
export TURN_URLS='turn:turn.hollowgate.quest:3478?transport=udp,turns:turn.hollowgate.quest:5349?transport=tcp'
compose_base=(docker compose -p "$project" -f "$base")
compose_turn=(docker compose -p "$project" -f "$base" -f "$overlay")
phase=preflight
changed=0
rollback(){
  local status=$?
  trap - EXIT
  if (( status != 0 && changed == 1 )); then
    echo "CANDIDATE_TURN_ROLLBACK: phase=$phase; restoring base API only" >&2
    if "${compose_base[@]}" up -d --no-deps --no-build api >/dev/null 2>&1; then
      for n in {1..30}; do
        if docker exec "$api" node -e \
          "fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
          >/dev/null 2>&1; then
          echo 'CANDIDATE_TURN_ROLLBACK_OK' >&2
          exit "$status"
        fi
        sleep 1
      done
    fi
    echo 'CANDIDATE_TURN_ROLLBACK_INCOMPLETE: inspect candidate API only' >&2
  fi
  exit "$status"
}
trap rollback EXIT
"${compose_base[@]}" config --quiet
# Validate the candidate-only secret's exact ASCII format without printing it.
python3 - "$source" <<'PY'
import pathlib, re, sys
raw = pathlib.Path(sys.argv[1]).read_bytes()
if not re.fullmatch(rb'[0-9a-f]{64}\n?', raw):
    raise SystemExit('CANDIDATE_TURN_STOP: invalid secret format')
PY
install -o 1001 -g 1001 -m 600 "$source" "$target"
"${compose_turn[@]}" config --quiet
phase=api-recreate
changed=1
"${compose_turn[@]}" up -d --no-deps --no-build api
phase=api-check
ready=0
for n in {1..40}; do
  if docker exec "$api" node -e \
    "fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[[ $ready == 1 ]] || die 'candidate API not ready'
[[ $(docker inspect -f '{{.Image}}' "$api") == "$api_image" ]] ||
  die 'candidate API image changed'
[[ $(docker exec "$api" node -p 'process.env.AUTH_VTT_TURN_ENABLED') == true ]] ||
  die 'candidate TURN flag not enabled'
# The exact Origin is required by the endpoint. Without a session it must
# return 401, not 404, proving TURN is present but access-controlled.
status=$(docker exec "$api" node -e \
  "fetch('http://127.0.0.1:3000/vtt/ice-credentials',{method:'POST',headers:{origin:'https://staging.hollowgate.quest'}}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))")
[[ $status == 401 ]] || die "candidate TURN endpoint returned $status, expected 401"
ids_after=$(for name in "$db" "$edge" "$staging" "$public" "$gateway"; do
  docker inspect -f '{{.Id}}|{{.Image}}|{{.State.StartedAt}}' "$name"
done)
[[ $ids_before == "$ids_after" ]] || die 'non-API container identity changed'
phase=complete
echo 'CANDIDATE_TURN_ENABLED_OK: only isolated API recreated; authenticated browser test still required'
