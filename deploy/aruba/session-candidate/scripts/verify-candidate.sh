#!/usr/bin/env bash
# Read-only verification of a running Session candidate. Makes no changes.
set -Eeuo pipefail
umask 077

BUNDLE_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
COMPOSE_FILE=$BUNDLE_DIR/compose.candidate.yaml
VERIFY_SQL=$BUNDLE_DIR/sql/verify-schema.sql
EXPECTED=$BUNDLE_DIR/sql/expected-schema.txt

CANDIDATE_DIR=${HG_CANDIDATE_DIR:-/opt/hollowgate-session-candidate}
SECRETS_DIR=${HG_CANDIDATE_SECRETS_DIR:-$CANDIDATE_DIR/secrets}
WORK_DIR=${HG_CANDIDATE_WORK_DIR:-$CANDIDATE_DIR/work}
PUBLIC_API=${HG_PUBLIC_API_CONTAINER:-hollowgate-production-private-aruba-api-1}
STAGING_API=${HG_STAGING_API_CONTAINER:-hollowgate-auth-staging-aruba-auth-staging-1}
PUBLIC_EDGE=${HG_PUBLIC_EDGE_CONTAINER:-hollowgate-staging-edge-caddy-1}
SOURCE_PG=${HG_SOURCE_PG_CONTAINER:-hollowgate-postgres-1}
PUBLIC_READY=${HG_PUBLIC_READY_URL:-https://www.hollowgate.quest/ready}
EDGE_PORT=${HG_CANDIDATE_EDGE_PORT:-8543}
PROJECT=hollowgate-session-candidate

die(){ echo "SESSION_CANDIDATE_VERIFY_STOP: $*" >&2; exit 1; }
[[ -f $COMPOSE_FILE && -f $VERIFY_SQL && -f $EXPECTED ]] || die 'bundle incomplete'
export HG_CANDIDATE_SECRETS_DIR=$SECRETS_DIR
export HG_STAGING_CONFIG_DIR=${HG_STAGING_CONFIG_DIR:-/opt/hollowgate/config}
export HG_STAGING_GOOGLE_CLIENT_ID=${HG_STAGING_GOOGLE_CLIENT_ID:-unused}
export HG_STAGING_DISCORD_CLIENT_ID=${HG_STAGING_DISCORD_CLIENT_ID:-unused}
export HG_CANDIDATE_EDGE_PORT=$EDGE_PORT
compose(){ docker compose -p "$PROJECT" -f "$COMPOSE_FILE" "$@"; }

[[ -n $(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT") ]] ||
  die 'candidate project is not running'

compose exec -T api node -e \
  "fetch('http://127.0.0.1:3000/ready',{signal:AbortSignal.timeout(2000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" ||
  die 'candidate API is not ready'
api_status(){
  compose exec -T api node -e \
    "fetch('http://127.0.0.1:3000$2',{method:'$1',headers:{origin:'https://staging.hollowgate.quest'}}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))"
}
[[ $(api_status GET /vtt/bootstrap) == 401 ]] || die 'bootstrap is not protected'
turn=$(compose exec -T api printenv AUTH_VTT_TURN_ENABLED | tr -d '\r\n')
if [[ $turn == true ]]; then
  [[ $(api_status POST /vtt/ice-credentials) == 401 ]] || die 'ice-credentials is not protected'
else
  [[ $(api_status POST /vtt/ice-credentials) == 404 ]] || die 'ice-credentials should be absent without TURN'
fi

if compose ps --status running --services | grep -qx edge; then
  edge_url="https://staging.hollowgate.quest:$EDGE_PORT"
  edge_status(){
    curl -sS --max-time 10 --resolve "staging.hollowgate.quest:$EDGE_PORT:127.0.0.1" \
      -o /dev/null -w '%{http_code}' "$edge_url$1"
  }
  [[ $(edge_status /health) == 200 ]] || die 'edge /health failed'
  [[ $(edge_status /vtt/bootstrap) == 401 ]] || die 'edge bootstrap is not protected'
  [[ $(edge_status /vtt/) == 401 ]] || die 'edge VTT app is not protected'
fi

compose exec -T postgres psql -X -At -F '|' -v ON_ERROR_STOP=1 -U hollowgate \
  -d hollowgate_auth_test -f - < "$VERIFY_SQL" > "$WORK_DIR/schema.verify"
diff -u "$EXPECTED" "$WORK_DIR/schema.verify" || die 'schema/grant mismatch'

if [[ -f $WORK_DIR/invariants.before ]]; then
  current=$WORK_DIR/invariants.verify
  : > "$current"
  for container in "$PUBLIC_API" "$STAGING_API" "$PUBLIC_EDGE" "$SOURCE_PG"; do
    docker inspect --format \
      '{{.Name}}|{{.Id}}|{{.Image}}|{{.State.StartedAt}}|{{.RestartCount}}' \
      "$container" >> "$current"
  done
  curl -fsS --max-time 15 -o /dev/null "$PUBLIC_READY"
  echo 'public_ready|ok' >> "$current"
  docker exec "$STAGING_API" node -e \
    "fetch('http://127.0.0.1:3000/ready',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
  echo 'staging_api_ready|ok' >> "$current"
  cmp -s "$WORK_DIR/invariants.before" "$current" ||
    die 'public/staging container state differs from the deployment snapshot'
fi

echo 'SESSION_CANDIDATE_VERIFY_OK: API, edge protection, schema, grants and host invariants match.'
