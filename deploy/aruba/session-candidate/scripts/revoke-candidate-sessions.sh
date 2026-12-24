#!/usr/bin/env bash
# Invalidate only login cookies stored in the isolated candidate clone.
set -Eeuo pipefail
(( EUID == 0 )) || { echo 'CANDIDATE_SESSION_STOP: root required' >&2; exit 1; }
name=hollowgate-session-candidate-postgres-1
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$name") == hollowgate-session-candidate ]] ||
  { echo 'CANDIDATE_SESSION_STOP: wrong database project' >&2; exit 1; }
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$name") == postgres ]] ||
  { echo 'CANDIDATE_SESSION_STOP: wrong database service' >&2; exit 1; }
[[ $(docker inspect -f '{{.State.Running}}' "$name") == true ]] ||
  { echo 'CANDIDATE_SESSION_STOP: candidate database unavailable' >&2; exit 1; }
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -qAt -U hollowgate -d hollowgate_auth_test <<'SQL' |
BEGIN;
UPDATE hollowgate_auth.sessions
SET revoked_at = now()
WHERE revoked_at IS NULL AND expires_at > now();
COMMIT;
SELECT 'CANDIDATE_SESSIONS_REVOKED_OK';
SQL
grep -x 'CANDIDATE_SESSIONS_REVOKED_OK'
