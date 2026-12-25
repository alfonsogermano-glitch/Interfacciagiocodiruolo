#!/usr/bin/env bash
# Frontend-only parity release 189: POI note linking uses authenticated Aruba
# campaign Notes instead of the legacy Supabase endpoint. No SQL/API changes.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261225-parity-189
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-parity-189
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
API=hollowgate-production-private-aruba-api-1
OLD_INDEX=e804333a7f14e6e1a72314879483bbedd7d04ffc32b69c0b6563cc4a6100b1bc
NEW_INDEX=69f977d7994703179fb1c6404e6e2db9a0efb11286a0392a8b6be9242430a407
BASELINE_API_TAG=hollowgate-api:parity-188b
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
ready(){ curl -fsS --retry 8 --retry-delay 2 --retry-all-errors --max-time 10 \
 "$BASE/ready" | grep -q '"database":"ready"'; }
die(){ printf 'PARITY_189_STOPPED: %s\n' "$*" >&2; exit 1; }
restore(){
 [[ -f "$BACKUP/index.html" ]] || return 1
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" || return 1
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || return 1
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || return 1
 [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || { echo 'PARITY_189_ROLLBACK_INCOMPLETE' >&2; return 1; }
 echo 'PARITY_189_ROLLBACK_OK'
}
finish(){
 local code=$?
 trap - EXIT
 if (( code != 0 )); then
  if (( changed )); then restore || true; fi
  echo "PARITY_189_FAILED: exit=$code; backup=$BACKUP; do not retry blindly" >&2
 fi
 exit "$code"
}
main(){
 local mode=${1:-} path name
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]]; then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.parity-189.XXXXXX)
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
 ready || die 'production API not ready'
 echo 'PARITY_189_PREFLIGHT_OK'
 [[ $mode == --apply ]] || { trap - EXIT; return 0; }

 install -d -m 0700 "$BACKUP"
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'
 cp "$ROOT/SHA256SUMS" "$BACKUP/SHA256SUMS"
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  if [[ ! -e $WEB/assets/$name ]]; then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 changed=1
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$NEW_INDEX" ]] || die 'installed index differs'
 [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" ]] || die 'public index differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  [[ $(public_hash "$BASE/vtt/assets/$name") == "$(hash "$path")" ]] ||
   die "public asset differs: $name"
 done
 local status
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/health") ||
  die 'health probe failed'
 [[ $status == 200 ]] || die "public health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'vtt probe failed'
 [[ $status == 200 ]] || die "public vtt status differs: $status"
 ready || die 'Public API not ready at end'
 changed=0
 echo "PARITY_189_RELEASE_OK: backup=$BACKUP"
}
main "$@"
