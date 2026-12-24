#!/usr/bin/env bash
# API-only release: no SQL, frontend replacement, or test email to live users.
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
API=hollowgate-production-private-aruba-api-1
BASE=https://www.hollowgate.quest
IMAGE=hollowgate-api:bug-mail-135
BACKUP=/opt/hollowgate/backups/20261210-bug-mail-135
CANONICAL=/opt/hollowgate/releases/hg-bug-mail-135
SECRET_SOURCE=/home/hgadmin/.config/hollowgate/resend-bug-reports.key
SECRET=/opt/hollowgate/secrets/resend-bug-reports-135.key
changed=0
compose=()
die(){ echo "BUG_MAIL_135_STOPPED: $*" >&2; exit 1; }
ready(){ curl -fsS --retry 12 --retry-delay 2 --retry-all-errors --max-time 10 "$BASE/ready" | grep -q '"database":"ready"'; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
finish(){
 rc=$?; trap - EXIT
 if ((rc && changed));then
  if "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api &&
    ready && [[ $(docker inspect -f '{{.Image}}' "$API") == "$EXPECTED" ]];then
   echo BUG_MAIL_135_ROLLBACK_OK
  else echo BUG_MAIL_135_ROLLBACK_INCOMPLETE >&2;fi
 fi
 ((rc==0)) || echo "BUG_MAIL_135_FAILED: inspect $BACKUP; do not retry blindly" >&2
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || die 'usage: --preflight|--apply'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
while IFS= read -r -d '' p;do [[ ! -L "$p" ]] || die 'Bundle symlink';done < <(find "$ROOT" -print0)
if [[ $ROOT != "$CANONICAL" ]];then
 [[ ! -e "$CANONICAL" ]] || die 'Canonical release already exists; use canonical command'
 stage=$(mktemp -d /opt/hollowgate/releases/.bug-mail-135.XXXXXX)
 cp -a "$ROOT/." "$stage/"
 chown -R root:root "$stage"
 find "$stage" -type d -exec chmod 700 {} +
 find "$stage" -type f -exec chmod 600 {} +
 (cd "$stage" && sha256sum --quiet --check SHA256SUMS)
 mv -T "$stage" "$CANONICAL"
 exec bash "$CANONICAL/release-bug-mail-135.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == hollowgate-api:bug-report-134 ]] || die 'API baseline differs'
EXPECTED=$(docker inspect -f '{{.Image}}' "$API")
while read -r expected module;do
 [[ $(docker exec "$API" sha256sum "/app/src/$module" | cut -d' ' -f1) == "$expected" ]] || die "Baseline differs: $module"
done < "$ROOT/BASELINE"
UI=$(hash /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html)
[[ $UI == ab602405014ce4cba7b714a9a33965b83a12f680b736fa440c00e0cbc7bc66c1 ]] || die 'Frontend baseline differs'
[[ -f "$SECRET_SOURCE" && ! -L "$SECRET_SOURCE" && -s "$SECRET_SOURCE" ]] || die 'Secret missing'
[[ $(stat -c %a "$SECRET_SOURCE") == 600 ]] || die 'Secret permissions must be 600'
[[ $(stat -c %U "$SECRET_SOURCE") == hgadmin ]] || die 'Unexpected secret owner'
# Validate without printing the secret, its hash, or its length.
python3 - "$SECRET_SOURCE" <<'PY'
import sys
from pathlib import Path
key=Path(sys.argv[1]).read_text().strip()
if not (key.startswith('re_') and len(key)>=10 and not any(c.isspace() for c in key)):
    raise SystemExit('Invalid secret format')
PY
[[ ! -e "$BACKUP" && ! -e "$SECRET" ]] || die 'Release artifacts already exist'
! docker image inspect "$IMAGE" >/dev/null 2>&1 || die 'Candidate image already exists'
project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
configs=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
[[ $project == hollowgate-production-private && -d "$working" ]] || die 'Compose provenance differs'
compose=(docker compose --project-directory "$working" -p "$project")
IFS=',' read -r -a files <<< "$configs"
for f in "${files[@]}";do [[ -f "$f" ]] || die 'Compose file missing';compose+=(-f "$f");done
ready || die 'API not ready'
echo BUG_MAIL_135_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
# Full authenticated clone regression, forced mail disabled; no real key mounted.
bash "$ROOT/rehearse-bug-mail-135.sh" --rehearse
install -d -m 0700 "$BACKUP"
docker inspect "$API" > "$BACKUP/previous-api.json"
docker image tag "$EXPECTED" hollowgate-api:bug-mail-135-baseline
docker build --pull=false --build-arg HG_BASE_IMAGE=hollowgate-api:bug-mail-135-baseline -t "$IMAGE" "$ROOT/api-overlay" > "$BACKUP/build.log" 2>&1
docker run --rm --network none --entrypoint node "$IMAGE" --test /app/test/bug-report-service.test.mjs /app/test/transactional-mail.test.mjs > "$BACKUP/mail-tests.log" 2>&1
cat "$BACKUP/mail-tests.log"
for module in index.mjs bug-report-service.mjs;do
 actual=$(docker run --rm --network none --entrypoint sha256sum "$IMAGE" "/app/src/$module" | cut -d' ' -f1)
 [[ $actual == "$(hash "$ROOT/api-overlay/src/$module")" ]] || die "Candidate module differs: $module"
done
uid=$(docker exec "$API" id -u)
[[ $uid =~ ^[0-9]+$ && $uid != 0 ]] || die 'Candidate must run non-root'
[[ -d /opt/hollowgate/secrets ]] || install -d -m 0700 /opt/hollowgate/secrets
install -o "$uid" -m 0400 "$SECRET_SOURCE" "$SECRET"
python3 - "$BACKUP" "$IMAGE" "$SECRET" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
for filename,image in [('rollback.yaml','hollowgate-api:bug-mail-135-baseline'),('candidate.yaml',sys.argv[2])]:
    values=dict(env)
    if filename=='candidate.yaml':
        values.update(AUTH_BUG_REPORT_EMAIL_ENABLED='true',BUG_REPORT_RESEND_API_KEY_FILE='/run/secrets/bug-report-resend-135')
    else:
        values['AUTH_BUG_REPORT_EMAIL_ENABLED']='false'
    content='services:\n  aruba-api:\n    image: '+image+'\n    environment:\n'
    content+=''.join('      '+k+': '+json.dumps(v.replace('$','$$'))+'\n' for k,v in sorted(values.items()))
    if filename=='candidate.yaml':
        content+='    volumes:\n      - type: bind\n        source: '+sys.argv[3]+'\n        target: /run/secrets/bug-report-resend-135\n        read_only: true\n'
    (p/filename).write_text(content)
PY
# Check readability and key construction offline, before switching live.
docker run --rm --network none --user "$uid" -v "$SECRET:/run/secrets/bug-report-resend-135:ro" --entrypoint node "$IMAGE" --input-type=module -e \
 "import{readFileSync}from'node:fs';import{createTransactionalMailer}from'/app/src/transactional-mail.mjs';createTransactionalMailer({apiKey:readFileSync('/run/secrets/bug-report-resend-135','utf8').trim()});console.log('SECRET_READABLE_NO_NETWORK_OK');"
changed=1
"${compose[@]}" -f "$BACKUP/candidate.yaml" up -d --no-deps --no-build aruba-api
ready || die 'Candidate not ready'
[[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$IMAGE" ]] || die 'Candidate not active'
[[ $(hash /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html) == "$UI" ]] || die 'Frontend changed'
code=$(curl -sS -o /dev/null -w '%{http_code}' "$BASE/vtt/bug-reports")
[[ $code == 401 ]] || die 'Unauthenticated boundary differs'
changed=0
echo "BUG_MAIL_135_RELEASE_OK: backup=$BACKUP"
echo 'No SQL or frontend changes. No real test emails sent. Provider delivery acceptance still required.'
