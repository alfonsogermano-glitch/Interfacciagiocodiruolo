#!/usr/bin/env bash
# Hotfix: retain GM Notes access while permitting authenticated players.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261130-member-notes-34
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-member-notes-34
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
OLD=934eb5007f03296cf753dc7a49bb7fa7173cd83cdb07233da180cde7a7cd0ae6
NEW_INDEX=4837b2eedc0b4cf236684eed0319f47bca7628e28bfdb0222ea392532270216c
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
die(){ printf 'RELEASE_STOPPED: %s\n' "$*" >&2; exit 1; }
rollback(){
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'ROLLBACK_INCOMPLETE'
 echo 'ROLLBACK_OK'
}
finish(){
 local code=$?
 trap - EXIT
 if ((code && changed));then rollback || true;fi
 exit "$code"
}
main(){
 local mode=${1:-} asset
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
 if [[ "$ROOT" != "$CANONICAL" ]];then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.member-notes-34.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release-member-notes-34.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another UI release is running'
 trap finish EXIT
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/index.html") == "$NEW_INDEX" ]] || die 'candidate index differs'
 if [[ $mode == --rollback ]];then
  [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD" ]] || die 'rollback evidence missing'
  [[ $(hash "$WEB/index.html") == "$NEW_INDEX" || $(hash "$WEB/index.html") == "$OLD" ]] || die 'unknown newer release'
  rollback
  return
 fi
 [[ ! -e "$BACKUP" ]] || die 'backup exists'
 [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'frontend baseline changed'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 for asset in "$ROOT"/assets/*;do
  [[ -f "$asset" && ! -L "$asset" ]] || die 'invalid asset'
  [[ ! -e "$WEB/assets/$(basename "$asset")" ]] || cmp -s "$asset" "$WEB/assets/$(basename "$asset")" || die 'asset collision'
 done
 echo 'MEMBER_NOTES_34_PREFLIGHT_OK'
 [[ $mode == --apply ]] || return
 install -d -m 0700 "$BACKUP"
 cp -a "$WEB/index.html" "$BACKUP/index.html"
 for asset in "$ROOT"/assets/*;do
  install -o hgadmin -g hgadmin -m 0644 "$asset" "$WEB/assets/.$(basename "$asset").$ID"
  mv -n "$WEB/assets/.$(basename "$asset").$ID" "$WEB/assets/$(basename "$asset")"
  cmp -s "$asset" "$WEB/assets/$(basename "$asset")" || die 'installed asset differs'
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/index.html" "$WEB/.index.$ID"
 changed=1
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" ]] || die 'public index differs'
 for asset in "$ROOT"/assets/*;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$asset")") == "$(hash "$asset")" ]] || die 'public JS differs'
 done
 echo "MEMBER_NOTES_34_RELEASE_OK: backup=$BACKUP"
 changed=0
}
main "$@"
