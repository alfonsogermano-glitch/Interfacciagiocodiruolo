#!/usr/bin/env bash
# Frontend/auth/edge release 190b:
# - fixed missing onOpenNotes prop that blanked the campaign screen;
# - authenticated app served at the bare domain (no /vtt in browser path);
# - legacy /vtt/* entry redirects to /;
# - login/OAuth redirects to /.
# No SQL or API changes.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261225-parity-190b
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-parity-190b
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH_DIR=/opt/hollowgate/aruba-source/apps/aruba-auth-web
AUTH=$AUTH_DIR/app.mjs
CADDY_DIR=/opt/hollowgate/aruba-source/deploy/aruba
CADDYFILE=$CADDY_DIR/Caddyfile.auth-trial
CADDY=hollowgate-staging-edge-caddy-1
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
OLD_INDEX=69f977d7994703179fb1c6404e6e2db9a0efb11286a0392a8b6be9242430a407
NEW_INDEX=cdcca7372f8dc29219e47c3a2cb79b3ad8654261d5569a82476ed699801afd14
CSS_SHA=39537dd4f8c6e02706b480541b29c61f8df2bcb790862bd5ffef6dd587aa82f0
OLD_AUTH=88d516de8163bfa523f09148b9d8ed3bde8f16ebedead44e036bf2a8c0fd7c63
NEW_AUTH=be5778596b888735e77e9216efec9eff698885c3b3950bc68ebcc64aea9dad1d
OLD_CADDY=7f62f7b3a94ca9c0cb23af5e47f6902c7165e927e39b0d8216cf5bc074787d3b
NEW_CADDY=9f420054c25d22f4eadcc8d59888b56360a97386d7f4f69c4ac4d860e78159d4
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
die(){ printf 'PARITY_190B_STOPPED: %s\n' "$*" >&2; exit 1; }
restore(){
 local ok=1 current
 [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 [[ -f "$BACKUP/app.mjs" && $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] || return 1
 [[ -f "$BACKUP/Caddyfile.auth-trial" && $(hash "$BACKUP/Caddyfile.auth-trial") == "$OLD_CADDY" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" &&
  mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || ok=0
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/app.mjs" "$AUTH_DIR/.app.rollback-$ID" &&
  mv -f "$AUTH_DIR/.app.rollback-$ID" "$AUTH" || ok=0
 # The Caddyfile is a single-file Docker bind mount: overwrite in place to
 # preserve the inode visible inside the edge container.
 cat "$BACKUP/Caddyfile.auth-trial" > "$CADDYFILE" || ok=0
 chown hgadmin:hgadmin "$CADDYFILE" && chmod 0644 "$CADDYFILE" || ok=0
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || ok=0
 [[ $(hash "$AUTH") == "$OLD_AUTH" ]] || ok=0
 [[ $(hash "$CADDYFILE") == "$OLD_CADDY" ]] || ok=0
 docker exec "$CADDY" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || ok=0
 docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || ok=0
 (( ok )) || return 1
 current=$(public_hash "$BASE/vtt/")
 [[ $current == "$OLD_INDEX" ]] || { echo 'PARITY_190B_ROLLBACK_INCOMPLETE' >&2; return 1; }
 echo 'PARITY_190B_ROLLBACK_OK'
}
finish(){
 local code=$?
 trap - EXIT
 if (( code != 0 )); then
  if (( changed )); then restore || true; fi
  echo "PARITY_190B_FAILED: exit=$code; backup=$BACKUP; do not retry blindly" >&2
 fi
 exit "$code"
}
main(){
 local mode=${1:-} path name status final current
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]]; then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.parity-190b.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release.sh" "$@"
 fi
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'
 [[ $(hash "$ROOT/auth/app.mjs") == "$NEW_AUTH" ]] || die 'candidate auth app differs'
 [[ $(hash "$ROOT/Caddyfile.candidate") == "$NEW_CADDY" ]] || die 'candidate Caddyfile differs'
 if [[ $mode == --rollback ]]; then
  [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] ||
   die 'rollback index evidence missing'
  [[ -f "$BACKUP/app.mjs" && $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] ||
   die 'rollback auth evidence missing'
  [[ -f "$BACKUP/Caddyfile.auth-trial" && $(hash "$BACKUP/Caddyfile.auth-trial") == "$OLD_CADDY" ]] ||
   die 'rollback Caddyfile evidence missing'
  [[ $(hash "$WEB/index.html") == "$NEW_INDEX" || $(hash "$WEB/index.html") == "$OLD_INDEX" ]] ||
   die 'unknown newer frontend'
  restore || die 'rollback failed'
  return 0
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another UI release is running'
 trap finish EXIT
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
 [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'public frontend baseline differs'
 [[ $(hash "$CADDYFILE") == "$OLD_CADDY" ]] || die 'Caddyfile baseline differs'
 [[ $(hash "$AUTH") == "$OLD_AUTH" ]] || die 'auth app baseline differs'
 [[ -f "$WEB/assets/index-Bn03nO3z.css" && $(hash "$WEB/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] ||
  die 'CSS baseline differs'
 docker exec -i "$CADDY" caddy validate --config /dev/stdin --adapter caddyfile \
  < "$ROOT/Caddyfile.candidate" >/dev/null 2>&1 || die 'candidate Caddyfile invalid'
 ready || die 'production API not ready'
 echo 'PARITY_190B_PREFLIGHT_OK'
 [[ $mode == --apply ]] || { trap - EXIT; return 0; }

 install -d -m 0700 "$BACKUP"
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 install -m 0600 "$AUTH" "$BACKUP/app.mjs"
 install -m 0600 "$CADDYFILE" "$BACKUP/Caddyfile.auth-trial"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'
 [[ $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" ]] || die 'auth backup differs'
 [[ $(hash "$BACKUP/Caddyfile.auth-trial") == "$OLD_CADDY" ]] || die 'Caddyfile backup differs'
 cp "$ROOT/SHA256SUMS" "$BACKUP/SHA256SUMS"

 changed=1
 # 1. Install new hashed assets and index while the old edge still serves /vtt/.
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
 [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" ]] || die 'public frontend differs before edge switch'

 # 2. Switch the edge: authenticated / serves the app, legacy /vtt entry redirects to /.
 # The Caddyfile is a single-file Docker bind mount: overwrite in place to
 # preserve the inode visible inside the edge container.
 cat "$ROOT/Caddyfile.candidate" > "$CADDYFILE"
 chown hgadmin:hgadmin "$CADDYFILE"
 chmod 0644 "$CADDYFILE"
 [[ $(hash "$CADDYFILE") == "$NEW_CADDY" ]] || die 'installed Caddyfile differs'
 docker exec "$CADDY" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 ||
  die 'installed Caddyfile validation failed'
 docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 ||
  die 'Caddy reload failed'
 [[ $(app_hash) == "$NEW_INDEX" ]] || die 'bare-domain authenticated shell differs'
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

 # 3. Install the auth client last so login/OAuth return to the now-live bare domain.
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/auth/app.mjs" "$AUTH_DIR/.app.$ID"
 mv -f "$AUTH_DIR/.app.$ID" "$AUTH"
 [[ $(hash "$AUTH") == "$NEW_AUTH" ]] || die 'installed auth app differs'
 [[ $(public_hash "$BASE/auth-ui/app.mjs") == "$NEW_AUTH" ]] || die 'public auth app differs'

 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$path")" ]] ||
   die "public asset differs: $name"
 done
 [[ $(public_hash "$BASE/auth-ui/app.mjs") == "$NEW_AUTH" ]] || die 'public auth app differs after install'
 [[ $(public_hash "$BASE/vtt/assets/index-Bn03nO3z.css") == "$CSS_SHA" ]] || die 'public CSS differs'
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "public health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  -X POST -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'ice probe failed'
 [[ $status == 401 ]] || die "ice status differs: $status"
 ready || die 'Public API not ready at end'
 changed=0
 echo "PARITY_190B_RELEASE_OK: backup=$BACKUP"
}
main "$@"
