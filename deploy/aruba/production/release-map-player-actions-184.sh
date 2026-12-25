#!/usr/bin/env bash
# Frontend-only production update: complete verified player map actions and
# live drag/cone previews with host relay, plus dice appearance persistence.
# No API or SQL restart.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C

ID=20261224-map-player-actions-184
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-map-player-actions-184
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
OLD_INDEX=c0a47350642fa6f963c9ad9a18a0216040dad9654ecbe78c675c9eb3ac357a04
NEW_INDEX=b2bdfd2755ea04d651808ad3b8b2611ef948d19a5ad150f8958adf6a538fcbef
changed=0

die(){ printf 'MAP_PLAYER_ACTIONS_184_STOPPED: %s\n' "$*" >&2; exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  -H 'Cache-Control: no-cache' \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
restore(){
 [[ -f "$BACKUP/index.html" ]] || return 1
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID" || return 1
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" || return 1
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]]
}
finish(){
 local rc=$?
 trap - EXIT
 if (( rc != 0 && changed )); then
  if restore; then
   echo 'MAP_PLAYER_ACTIONS_184_ROLLBACK_OK: previous frontend restored' >&2
  else
   echo "MAP_PLAYER_ACTIONS_184_ROLLBACK_INCOMPLETE: inspect $BACKUP" >&2
  fi
 fi
 exit "$rc"
}
main(){
 local mode=${1:-}
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]]; then
  [[ ! -e "$CANONICAL" ]] || die 'canonical release already exists; use canonical command'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.map-player-actions-184.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another frontend release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'

 if [[ $mode == --rollback ]]; then
  [[ -d "$BACKUP" ]] || die 'rollback evidence missing'
  restore || die 'ROLLBACK_INCOMPLETE'
  echo 'MAP_PLAYER_ACTIONS_184_ROLLBACK_OK: previous frontend restored'
  return 0
 fi

 [[ ! -e "$BACKUP" ]] || die 'backup path already exists; do not repeat'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'frontend baseline differs'
 [[ $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'public frontend baseline differs'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 local ice
 ice=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'API baseline probe failed'
 [[ $ice == 401 ]] || die "API baseline differs: ice=$ice"
 local path name
 for path in "$ROOT"/vtt/assets/*; do
  [[ -f $path && ! -L $path ]] || die 'invalid bundle asset'
  name=$(basename -- "$path")
  if [[ -e $WEB/assets/$name ]]; then
   cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name"
  fi
 done
 echo MAP_PLAYER_ACTIONS_184_PREFLIGHT_OK
 [[ $mode == --apply ]] || return 0

 install -d -m 0700 "$BACKUP"
 install -m 0600 "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'frontend backup differs'
 for path in "$ROOT"/vtt/assets/*; do
  name=$(basename -- "$path")
  if [[ ! -e $WEB/assets/$name ]]; then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 changed=1
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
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
 [[ $status == 200 ]] || die "health status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/") ||
  die 'vtt probe failed'
 [[ $status == 200 ]] || die "vtt status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \
  --data '{}' "$BASE/vtt/ice-credentials") || die 'TURN boundary probe failed'
 [[ $status == 401 ]] || die "TURN boundary differs: $status"
 changed=0
 echo "MAP_PLAYER_ACTIONS_184_RELEASE_OK: backup=$BACKUP"
}
main "$@"
