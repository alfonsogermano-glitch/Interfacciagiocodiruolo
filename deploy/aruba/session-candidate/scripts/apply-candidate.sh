#!/usr/bin/env bash
# Fail-closed deployment of the isolated Session candidate on Aruba.
#
# READ-ONLY on the active staging database (pg_dump only). The public gateway,
# production API, staging API and staging database containers are never
# stopped, recreated or modified. Everything runs in the dedicated
# "hollowgate-session-candidate" Compose project.
#
# Usage on the VPS (after prepare-secrets.sh):
#   sudo /opt/hollowgate-session-candidate/scripts/apply-candidate.sh
# TURN is enabled only with HG_TURN_ENABLED=1, verified TURN_URLS and a
# permissioned turn_shared_secret.
set -Eeuo pipefail
umask 077

BUNDLE_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
COMPOSE_FILE=$BUNDLE_DIR/compose.candidate.yaml
TURN_FILE=$BUNDLE_DIR/compose.turn.yaml
PLAN_FILE=$BUNDLE_DIR/sql/session-candidate-plan.sql
VERIFY_SQL=$BUNDLE_DIR/sql/verify-schema.sql
EXPECTED=$BUNDLE_DIR/sql/expected-schema.txt
FLAGS_FILE=$BUNDLE_DIR/candidate-flags.env

CANDIDATE_DIR=${HG_CANDIDATE_DIR:-/opt/hollowgate-session-candidate}
SECRETS_DIR=${HG_CANDIDATE_SECRETS_DIR:-$CANDIDATE_DIR/secrets}
WORK_DIR=${HG_CANDIDATE_WORK_DIR:-$CANDIDATE_DIR/work}
SOURCE_PG=${HG_SOURCE_PG_CONTAINER:-hollowgate-postgres-1}
SOURCE_DB=${HG_SOURCE_DB:-hollowgate_auth_test}
STAGING_API=${HG_STAGING_API_CONTAINER:-hollowgate-auth-staging-aruba-auth-staging-1}
PUBLIC_API=${HG_PUBLIC_API_CONTAINER:-hollowgate-production-private-aruba-api-1}
PUBLIC_EDGE=${HG_PUBLIC_EDGE_CONTAINER:-hollowgate-staging-edge-caddy-1}
STAGING_CONFIG=${HG_STAGING_CONFIG_DIR:-/opt/hollowgate/config}
PUBLIC_READY=${HG_PUBLIC_READY_URL:-https://www.hollowgate.quest/ready}
EDGE_PORT=${HG_CANDIDATE_EDGE_PORT:-8543}
PROJECT=hollowgate-session-candidate
LOCAL=${HG_LOCAL_REHEARSAL:-0}
TURN=${HG_TURN_ENABLED:-0}

die(){ echo "SESSION_CANDIDATE_STOP: $*" >&2; exit 1; }
phase=preflight
trap 'status=$?; echo "SESSION_CANDIDATE_ERROR: phase=$phase line=$LINENO exit=$status" >&2' ERR

[[ $LOCAL == 0 || $LOCAL == 1 ]] || die 'HG_LOCAL_REHEARSAL must be 0 or 1'
[[ $TURN == 0 || $TURN == 1 ]] || die 'HG_TURN_ENABLED must be 0 or 1'
[[ $LOCAL == 1 || $EUID == 0 ]] || die 'approved sudo session required'
[[ -f $COMPOSE_FILE && -f $TURN_FILE && -f $PLAN_FILE && -f $VERIFY_SQL &&
   -f $EXPECTED && -f $FLAGS_FILE && -f $BUNDLE_DIR/SHA256SUMS ]] ||
  die "incomplete bundle at $BUNDLE_DIR"
cd "$BUNDLE_DIR"
sha256sum --status -c SHA256SUMS || die 'bundle manifest mismatch'
[[ -d $SECRETS_DIR ]] || die "missing secrets directory $SECRETS_DIR"

check_secret(){ # path uid mode minimum-bytes
  local path=$1 uid=$2 mode=$3 min=$4
  [[ -f $path && ! -L $path ]] || die "missing regular secret $path"
  [[ $(stat -c %s "$path") -ge $min ]] || die "secret too short: $path"
  if [[ $LOCAL == 0 ]]; then
    [[ $(stat -c %u "$path") == "$uid" ]] || die "wrong owner for $path"
    [[ $(stat -c %a "$path") == "$mode" ]] || die "wrong mode for $path"
  fi
}
check_secret "$SECRETS_DIR/postgres_owner_password" 0 600 24
check_secret "$SECRETS_DIR/candidate_db_password" 1001 600 24
check_secret "$SECRETS_DIR/auth_rate_limit_key" 1001 600 32
if [[ $TURN == 1 ]]; then
  check_secret "$SECRETS_DIR/turn_shared_secret" 1001 600 64
  [[ -n ${TURN_URLS:-} ]] || die 'TURN_URLS is required with HG_TURN_ENABLED=1'
  export TURN_URLS
fi

if [[ $LOCAL == 0 ]]; then
  for name in auth_trial_hash staging_google_oauth_secret \
      staging_discord_oauth_secret resend_api_key; do
    [[ -s $STAGING_CONFIG/$name ]] || die "missing staging config $STAGING_CONFIG/$name"
  done
  HG_STAGING_GOOGLE_CLIENT_ID=$(docker exec "$STAGING_API" node -p 'process.env.GOOGLE_OAUTH_CLIENT_ID')
  HG_STAGING_DISCORD_CLIENT_ID=$(docker exec "$STAGING_API" node -p 'process.env.DISCORD_OAUTH_CLIENT_ID')
else
  HG_STAGING_GOOGLE_CLIENT_ID=${HG_STAGING_GOOGLE_CLIENT_ID:-local-google.apps.googleusercontent.com}
  HG_STAGING_DISCORD_CLIENT_ID=${HG_STAGING_DISCORD_CLIENT_ID:-123456789012345678}
fi
[[ -n $HG_STAGING_GOOGLE_CLIENT_ID && -n $HG_STAGING_DISCORD_CLIENT_ID ]] ||
  die 'staging OAuth client IDs unavailable'
export HG_STAGING_GOOGLE_CLIENT_ID HG_STAGING_DISCORD_CLIENT_ID
export HG_CANDIDATE_SECRETS_DIR=$SECRETS_DIR HG_STAGING_CONFIG_DIR=$STAGING_CONFIG
export HG_CANDIDATE_EDGE_PORT=$EDGE_PORT

COMPOSE=(-p "$PROJECT" -f "$COMPOSE_FILE")
if [[ $TURN == 1 ]]; then COMPOSE+=(-f "$TURN_FILE"); fi
compose(){ docker compose "${COMPOSE[@]}" "$@"; }

# Refuse to touch anything that is not a brand-new candidate project.
[[ -z $(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT") ]] ||
  die "candidate project $PROJECT already exists; run teardown-candidate.sh first"
! docker volume inspect hollowgate-session-candidate-postgres >/dev/null 2>&1 ||
  die 'candidate database volume already exists; refusing to reuse it'
! docker network inspect hollowgate-session-candidate-edge >/dev/null 2>&1 ||
  die 'candidate edge network already exists'
! docker network inspect hollowgate-session-candidate-db >/dev/null 2>&1 ||
  die 'candidate database network already exists'
compose config --quiet

capture_invariants(){
  local out=$1 container
  : > "$out"
  for container in "$PUBLIC_API" "$STAGING_API" "$PUBLIC_EDGE" "$SOURCE_PG"; do
    docker inspect --format \
      '{{.Name}}|{{.Id}}|{{.Image}}|{{.State.StartedAt}}|{{.RestartCount}}' \
      "$container" >> "$out"
  done
  curl -fsS --max-time 15 -o /dev/null "$PUBLIC_READY"
  echo 'public_ready|ok' >> "$out"
  docker exec "$STAGING_API" node -e \
    "fetch('http://127.0.0.1:3000/ready',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
  echo 'staging_api_ready|ok' >> "$out"
}

mkdir -p "$WORK_DIR"
chmod 700 "$WORK_DIR"
if [[ $LOCAL == 0 ]]; then
  capture_invariants "$WORK_DIR/invariants.before"
fi

# 1. Read-only snapshot of the active staging database.
phase=staging-dump
DUMP=$WORK_DIR/staging.dump
[[ ! -e $DUMP ]] || die 'a staging dump already exists; do not repeat'
docker exec "$SOURCE_PG" pg_dump -Fc --lock-wait-timeout=5s -U hollowgate -d "$SOURCE_DB" > "$DUMP"
[[ -s $DUMP ]] || die 'empty staging dump'
docker exec -i "$SOURCE_PG" pg_restore --list < "$DUMP" > /dev/null ||
  die 'staging dump archive unreadable'
sha256sum "$DUMP" > "$WORK_DIR/staging.dump.sha256"

# 2. Dedicated PostgreSQL clone.
phase=postgres-start
compose up -d postgres
wait_postgres(){
  local attempt
  for attempt in $(seq 1 60); do
    if compose exec -T postgres pg_isready -U hollowgate -d postgres >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}
wait_postgres || die 'candidate PostgreSQL did not become ready'
compose exec -T postgres psql -X -q -v ON_ERROR_STOP=1 -U hollowgate -d postgres <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hollowgate_api_runtime') THEN
    CREATE ROLE hollowgate_api_runtime NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hollowgate_auth_app') THEN
    CREATE ROLE hollowgate_auth_app NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hollowgate_auth_staging_app') THEN
    CREATE ROLE hollowgate_auth_staging_app LOGIN NOINHERIT;
  END IF;
END $$;
SQL

phase=clone-restore
[[ -z $(compose exec -T postgres psql -X -At -U hollowgate -d postgres \
  -c "SELECT 1 FROM pg_database WHERE datname='hollowgate_auth_test'") ]] ||
  die 'candidate database already exists'
compose exec -T postgres createdb -T template0 -U hollowgate hollowgate_auth_test
compose exec -T postgres pg_restore --exit-on-error --no-owner -U hollowgate \
  -d hollowgate_auth_test < "$DUMP" > "$WORK_DIR/restore.log" 2>&1 ||
  die "clone restore failed; see $WORK_DIR/restore.log"

# Set the candidate-only login password without exposing it in argv or logs.
compose exec -T -u root postgres psql -X -q -v ON_ERROR_STOP=1 -U hollowgate -d postgres > /dev/null <<'SQL'
\set pw `cat /run/secrets/candidate_db_password`
ALTER ROLE hollowgate_auth_staging_app PASSWORD :'pw';
\unset pw
SQL

# 3. Reviewed migration plan in one transaction.
phase=migration-plan
compose exec -T postgres psql -X -q -v ON_ERROR_STOP=1 --single-transaction \
  -U hollowgate -d hollowgate_auth_test -f - < "$PLAN_FILE" \
  > "$WORK_DIR/plan.log" 2>&1 ||
  die "SQL plan failed and was rolled back; see $WORK_DIR/plan.log"

phase=schema-verify
compose exec -T postgres psql -X -At -F '|' -v ON_ERROR_STOP=1 -U hollowgate \
  -d hollowgate_auth_test -f - < "$VERIFY_SQL" > "$WORK_DIR/schema.after"
diff -u "$EXPECTED" "$WORK_DIR/schema.after" ||
  die 'schema/grant verification mismatch'

# 4. Candidate API.
phase=api-start
compose up -d --build api
wait_api(){
  local attempt
  for attempt in $(seq 1 90); do
    if compose exec -T api node -e \
      "fetch('http://127.0.0.1:3000/ready',{signal:AbortSignal.timeout(1500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
      >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}
wait_api || { compose logs --no-color --tail=40 api >&2 || true; die 'candidate API did not become ready'; }
api_status(){
  compose exec -T api node -e \
    "fetch('http://127.0.0.1:3000$2',{method:'$1',headers:{origin:'https://staging.hollowgate.quest'}}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))"
}
[[ $(api_status GET /ready) == 200 ]] || die 'API readiness endpoint failed'
[[ $(api_status GET /vtt/bootstrap) == 401 ]] || die 'bootstrap must reject unauthenticated requests'
if [[ $TURN == 1 ]]; then
  [[ $(api_status POST /vtt/ice-credentials) == 401 ]] ||
    die 'ice-credentials must reject unauthenticated requests when TURN is enabled'
else
  [[ $(api_status POST /vtt/ice-credentials) == 404 ]] ||
    die 'ice-credentials must be absent while TURN is disabled'
fi

if [[ $LOCAL == 1 ]]; then
  echo "SESSION_CANDIDATE_LOCAL_REHEARSAL_OK (edge and host invariants skipped)"
  exit 0
fi

# 5. Loopback-only edge.
phase=edge-start
compose up -d edge
edge_url="https://staging.hollowgate.quest:$EDGE_PORT"
edge_status(){
  curl -sS --max-time 10 --resolve "staging.hollowgate.quest:$EDGE_PORT:127.0.0.1" \
    -o /dev/null -w '%{http_code}' "$edge_url$1"
}
ready=0
for attempt in $(seq 1 30); do
  if [[ $(edge_status /health || echo '|||') == 200 ]]; then ready=1; break; fi
  sleep 1
done
[[ $ready == 1 ]] || die 'candidate edge /health did not return 200'
[[ $(edge_status /vtt/bootstrap) == 401 ]] || die 'edge must protect bootstrap with Basic Auth'
[[ $(edge_status /vtt/) == 401 ]] || die 'edge must protect the VTT app with Basic Auth'
compose exec -T edge wget -q -O /dev/null http://aruba-auth-staging:3000/ready ||
  die 'edge cannot reach the candidate API'

# 6. The public and active staging runtimes must be untouched.
phase=invariants
capture_invariants "$WORK_DIR/invariants.after"
cmp -s "$WORK_DIR/invariants.before" "$WORK_DIR/invariants.after" ||
  die 'public/staging container state changed during the candidate deployment'

phase=complete
echo "SESSION_CANDIDATE_DEPLOY_OK project=$PROJECT edge=https://staging.hollowgate.quest:$EDGE_PORT (loopback only)"
echo 'Next: run verify-candidate.sh; browser tests need an SSH tunnel and a hosts/Chromium resolver mapping.'
