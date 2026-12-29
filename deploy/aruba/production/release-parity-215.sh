#!/usr/bin/env bash
# Frontend-only release 215: Dymo embossed labels (Impact Label Reversed font)
# for ruleset (red), campaign (blue), invite code (yellow), other tags (black).
# No SQL/API/edge changes.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261226-parity-215
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-parity-215
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH=/opt/hollowgate/aruba-source/apps/aruba-auth-web/app.mjs
CADDYFILE=/opt/hollowgate/aruba-source/deploy/aruba/Caddyfile.auth-trial
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
OLD_INDEX=c89544f95a61e3ab341a5de1e87c6816f7b86918b9d7d3f19a87eecae98a16b7
NEW_INDEX=ff7bb87fa15fa9fe0bf3a8cceca0d2d2e01479dd0795f6a5b5674abf06085ab4
CSS_SHA=39537dd4f8c6e02706b480541b29c61f8df2bcb790862bd5ffef6dd587aa82f0
AUTH_SHA=aecfa9dde9e572018cd69f7eff362bc478379a5c515103b42644b36488cc57af
CADDY_SHA=9f420054c25d22f4eadcc8d59888b56360a97386d7f4f69c4ac4d860e78159d4
NEW_CSS_NAME=index-BuEogYIB.css
NEW_CSS_SHA=c3926dcdc4e090036fbae62607ad6515b5ccca96f0f05d098cc1b4deaa264dff
BASELINE_API_TAG=hollowgate-api:parity-193b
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
die(){ printf 'PARITY_215_STOPPED: %s\n' "$*" >&2; exit 1; }
restore(){
 [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" || return 1
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || return 1
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || return 1
 [[ $(app_hash) == "$OLD_INDEX" ]] || { echo 'PARITY_215_ROLLBACK_INCOMPLETE' >&2; return 1; }
 echo 'PARITY_215_ROLLBACK_OK'
}
finish(){
 local code=$?
 trap - EXIT
 if (( code != 0 )); then
  if (( changed )); then restore || true; fi
  echo "PARITY_215_FAILED: exit=$code; backup=$BACKUP; do not retry blindly" >&2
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
  stage=$(mktemp -d /opt/hollowgate/releases/.parity-215.XXXXXX)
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
 if [[ $mode == --rollback ]]; then
  [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] ||
   die 'rollback evidence missing'
  [[ $(hash "$WEB/index.html") == "$NEW_INDEX" || $(hash "$WEB/index.html") == "$OLD_INDEX" ]] ||
   die 'unknown newer frontend'
  restore || die 'rollback failed'
  return 0
 fi
 for path in "$ROOT"/vtt/assets/*; do
  [[ -f $path && ! -L $path ]] || die 'invalid bundle asset'
  name=$(basename -- "$path")
  if [[ -e "$WEB/assets/$name" ]]; then
   cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name"
  fi
 done
 [[ ! -e "$BACKUP" ]] || die 'backup already exists'
 [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_API_TAG" ]] ||
  die 'API baseline differs'
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true ]] || die 'API stopped'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'frontend baseline differs'
 [[ $(app_hash) == "$OLD_INDEX" ]] || die 'public bare-domain shell differs'
 [[ $(hash "$AUTH") == "$AUTH_SHA" ]] || die 'auth app baseline differs'
 [[ $(hash "$CADDYFILE") == "$CADDY_SHA" ]] || die 'edge baseline differs'
 [[ $(hash "$WEB/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] || die 'CSS baseline differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'legacy vtt redirect probe failed'
 [[ $status =~ ^30[1278]$ ]] || die "legacy vtt redirect status differs: $status"
 ready || die 'production API not ready'
 echo 'PARITY_215_PREFLIGHT_OK'
 [[ $mode == --apply ]] || { trap - EXIT; return 0; }

 install -d -m 0700 "$BACKUP"
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'
 cp "$ROOT/SHA256SUMS" "$BACKUP/SHA256SUMS"

 changed=1
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  if [[ ! -e "$WEB/assets/$name" ]]; then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]] || die 'installed index differs'
 [[ $(app_hash) == "$NEW_INDEX" ]] || die 'public bare-domain shell differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  url_name=${name// /%20}
  [[ $(public_hash "$BASE/vtt/assets/$url_name") == "$(hash "$path")" ]] ||
   die "public asset differs: $name"
 done
 [[ $(public_hash "$BASE/vtt/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] || die 'public CSS differs'
 [[ $(public_hash "$BASE/vtt/assets/$NEW_CSS_NAME") == "$NEW_CSS_SHA" ]] || die 'public new CSS differs'
 local landing_ok=0 n
 for n in {1..6}; do
  if curl -fsS --max-time 30 -H 'Cache-Control: no-cache' \
   "$BASE/?release_check=$(date +%s%N)-$RANDOM" | grep -q 'id="landing"'; then
   landing_ok=1; break
  fi
  sleep 2
 done
 [[ $landing_ok == 1 ]] || die 'public landing page differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'legacy vtt redirect probe failed'
 [[ $status =~ ^30[1278]$ ]] || die "legacy vtt redirect status differs: $status"
 final=$(curl -fsSL --max-time 30 -o /dev/null -w '%{url_effective}' "$BASE/vtt/?release_check=$(date +%s%N)") ||
  die 'legacy vtt redirect follow failed'
 [[ $final == "$BASE/" ]] || die "legacy vtt redirect target differs: $final"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "public health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'ice probe failed'
 [[ $status == 401 ]] || die "ice status differs: $status"
 ready || die 'Public API not ready at end'
 changed=0
 echo "PARITY_215_RELEASE_OK: backup=$BACKUP"
}
main "$@"
