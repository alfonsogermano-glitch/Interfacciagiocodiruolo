#!/usr/bin/env bash
# Frontend/auth release 191: explicit Google/Discord account linking UI in
# Account Settings > Profile and clearer failed-social-login guidance.
# No SQL, API or edge changes.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261225-parity-191
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-parity-191
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH_DIR=/opt/hollowgate/aruba-source/apps/aruba-auth-web
AUTH=$AUTH_DIR/app.mjs
CADDYFILE=/opt/hollowgate/aruba-source/deploy/aruba/Caddyfile.auth-trial
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
OLD_INDEX=cdcca7372f8dc29219e47c3a2cb79b3ad8654261d5569a82476ed699801afd14
NEW_INDEX=e96a53f2da4d5dd42999101d1518806715955123d9d538954fa1f773f5ed81ad
CSS_SHA=39537dd4f8c6e02706b480541b29c61f8df2bcb790862bd5ffef6dd587aa82f0
OLD_AUTH=be5778596b888735e77e9216efec9eff698885c3b3950bc68ebcc64aea9dad1d
NEW_AUTH=aecfa9dde9e572018cd69f7eff362bc478379a5c515103b42644b36488cc57af
CADDY_SHA=9f420054c25d22f4eadcc8d59888b56360a97386d7f4f69c4ac4d860e78159d4
BASELINE_API_TAG=hollowgate-api:parity-188b
FAKE_COOKIE=$(printf 'A%.0s' {1..43})
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
app_hash(){
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  -H "Cookie: __Host-hg_session=$FAKE_COOKIE" \
  "${BASE}/?release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
ready(){ curl -fsS --retry 8 --retry-delay 2 --retry-all-errors --max-time 10 \
 "$BASE/ready" | grep -q '"database":"ready"'; }
die(){ printf 'PARITY_191_STOPPED: %s\n' "$*" >&2; exit 1; }
restore(){
 local ok=1
 [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 [[ -f "$BACKUP/app.mjs" && $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" &&
  mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || ok=0
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/app.mjs" "$AUTH_DIR/.app.rollback-$ID" &&
  mv -f "$AUTH_DIR/.app.rollback-$ID" "$AUTH" || ok=0
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || ok=0
 [[ $(hash "$AUTH") == "$OLD_AUTH" ]] || ok=0
 (( ok )) || return 1
 [[ $(app_hash) == "$OLD_INDEX" ]] || { echo 'PARITY_191_ROLLBACK_INCOMPLETE' >&2; return 1; }
 echo 'PARITY_191_ROLLBACK_OK'
}
finish(){
 local code=$?
 trap - EXIT
 if (( code != 0 )); then
  if (( changed )); then restore || true; fi
  echo "PARITY_191_FAILED: exit=$code; backup=$BACKUP; do not retry blindly" >&2
 fi
 exit "$code"
}
main(){
 local mode=${1:-} path name status final
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]]; then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.parity-191.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another UI release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'
 [[ $(hash "$ROOT/auth/app.mjs") == "$NEW_AUTH" ]] || die 'candidate auth app differs'
 if [[ $mode == --rollback ]]; then
  [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] ||
   die 'rollback index evidence missing'
  [[ -f "$BACKUP/app.mjs" && $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] ||
   die 'rollback auth evidence missing'
  [[ $(hash "$WEB/index.html") == "$NEW_INDEX" || $(hash "$WEB/index.html") == "$OLD_INDEX" ]] ||
   die 'unknown newer frontend'
  restore || die 'rollback failed'
  return 0
 fi
 for path in "$ROOT"/vtt/assets/*; do
  [[ -f $path && ! -L $path ]] || die 'invalid bundle asset'
  name=$(basename -- "$path")
  if [[ -e $WEB/assets/$name ]]; then
   cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name"
  fi
 done
 [[ ! -e "$BACKUP" ]] || die 'backup already exists'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_API_TAG" ]] ||
  die 'API baseline differs'
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true ]] || die 'API stopped'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'frontend baseline differs'
 [[ $(app_hash) == "$OLD_INDEX" ]] || die 'public bare-domain shell differs'
 [[ $(hash "$AUTH") == "$OLD_AUTH" ]] || die 'auth app baseline differs'
 [[ $(public_hash "$BASE/auth-ui/app.mjs") == "$OLD_AUTH" ]] || die 'public auth app baseline differs'
 [[ $(hash "$CADDYFILE") == "$CADDY_SHA" ]] || die 'edge baseline differs'
 [[ $(hash "$WEB/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] || die 'CSS baseline differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'legacy vtt redirect probe failed'
 [[ $status =~ ^30[1278]$ ]] || die "legacy vtt redirect status differs: $status"
 ready || die 'production API not ready'
 echo 'PARITY_191_PREFLIGHT_OK'
 [[ $mode == --apply ]] || { trap - EXIT; return 0; }

 install -d -m 0700 "$BACKUP"
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 install -m 0600 "$AUTH" "$BACKUP/app.mjs"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'
 [[ $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] || die 'auth backup differs'
 cp "$ROOT/SHA256SUMS" "$BACKUP/SHA256SUMS"

 changed=1
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  if [[ ! -e $WEB/assets/$name ]]; then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]] || die 'installed index differs'
 [[ $(app_hash) == "$NEW_INDEX" ]] || die 'public bare-domain shell differs'
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/auth/app.mjs" "$AUTH_DIR/.app.$ID"
 mv -f "$AUTH_DIR/.app.$ID" "$AUTH"
 [[ $(hash "$AUTH") == "$NEW_AUTH" ]] || die 'installed auth app differs'
 [[ $(public_hash "$BASE/auth-ui/app.mjs") == "$NEW_AUTH" ]] || die 'public auth app differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$path")" ]] ||
   die "public asset differs: $name"
 done
 [[ $(public_hash "$BASE/vtt/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] || die 'public CSS differs'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \
  "$BASE/?release_check=$(date +%s%N)-$RANDOM" | grep -q 'id="landing"' ||
  die 'public landing page differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'legacy vtt redirect probe failed'
 [[ $status =~ ^30[1278]$ ]] || die "legacy vtt redirect status differs: $status"
 final=$(curl -fsSL --max-time 30 -o /dev/null -w '%{url_effective}' "$BASE/vtt/?release_check=$(date +%s%N)") ||
  die 'legacy vtt redirect follow failed'
 [[ $final == "$BASE/" ]] || die "legacy vtt redirect target differs: $final"
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \
  "$BASE/login?release_check=$(date +%s%N)-$RANDOM" | grep -q 'id="auth-overlay"' ||
  die 'login page differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "public health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  -X POST -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'ice probe failed'
 [[ $status == 401 ]] || die "ice status differs: $status"
 ready || die 'Public API not ready at end'
 changed=0
 echo "PARITY_191_RELEASE_OK: backup=$BACKUP"
}
main "$@"
