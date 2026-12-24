#!/usr/bin/env bash
# Remove ONLY the isolated Session candidate project.
# The staging certificate volume is external and must survive.
#
#   teardown-candidate.sh                  # stop and delete the clone
#   teardown-candidate.sh --keep-database  # stop services, keep PostgreSQL data
set -Eeuo pipefail
umask 077

BUNDLE_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
COMPOSE_FILE=$BUNDLE_DIR/compose.candidate.yaml
CANDIDATE_DIR=${HG_CANDIDATE_DIR:-/opt/hollowgate-session-candidate}
SECRETS_DIR=${HG_CANDIDATE_SECRETS_DIR:-$CANDIDATE_DIR/secrets}
EDGE_PORT=${HG_CANDIDATE_EDGE_PORT:-8543}
PROJECT=hollowgate-session-candidate
LOCAL=${HG_LOCAL_REHEARSAL:-0}

die(){ echo "SESSION_CANDIDATE_TEARDOWN_STOP: $*" >&2; exit 1; }
[[ $LOCAL == 0 || $LOCAL == 1 ]] || die 'HG_LOCAL_REHEARSAL must be 0 or 1'
[[ $LOCAL == 1 || $EUID == 0 ]] || die 'approved sudo session required'
keep=0
case ${1:-} in
  '') ;;
  --keep-database) keep=1 ;;
  *) die 'usage: teardown-candidate.sh [--keep-database]' ;;
esac

export HG_CANDIDATE_SECRETS_DIR=$SECRETS_DIR
export HG_STAGING_CONFIG_DIR=${HG_STAGING_CONFIG_DIR:-/opt/hollowgate/config}
export HG_STAGING_GOOGLE_CLIENT_ID=${HG_STAGING_GOOGLE_CLIENT_ID:-unused}
export HG_STAGING_DISCORD_CLIENT_ID=${HG_STAGING_DISCORD_CLIENT_ID:-unused}
export HG_CANDIDATE_EDGE_PORT=$EDGE_PORT
compose(){ docker compose -p "$PROJECT" -f "$COMPOSE_FILE" "$@"; }

# Every container carrying the project label must really belong to this
# project name; refuse if the label set is inconsistent.
ids=$(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT")
if [[ -n $ids ]]; then
  for id in $ids; do
    [[ $(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$id") == "$PROJECT" ]] ||
      die "container $id is not part of $PROJECT"
  done
fi

if [[ $keep == 1 ]]; then
  compose down --remove-orphans
else
  compose down --volumes --remove-orphans
fi

if [[ $keep == 1 ]]; then
  docker volume inspect hollowgate-session-candidate-postgres >/dev/null 2>&1 ||
    die 'expected PostgreSQL volume was removed'
else
  if docker volume inspect hollowgate-session-candidate-postgres >/dev/null 2>&1; then
    die 'PostgreSQL volume still present after down --volumes'
  fi
fi
if [[ $LOCAL == 0 ]]; then
  docker volume inspect hollowgate-staging-edge_caddy_data >/dev/null 2>&1 ||
    die 'staging certificate volume is missing; stop and inspect'
fi
[[ -z $(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT") ]] ||
  die 'candidate containers still present'

echo "SESSION_CANDIDATE_TEARDOWN_OK project=$PROJECT keep_database=$keep"
