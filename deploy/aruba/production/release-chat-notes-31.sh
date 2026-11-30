#!/usr/bin/env bash
# Frontend-only release over chat corrections 30. No API, SQL or flag changes.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261130-chat-notes-31
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CANONICAL=/opt/hollowgate/releases/hg-chat-notes-31
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
OLD=dadb503c0002e51696119d099b53e6fd74098a0b1731b866a924c71e9565b34b
NEW=b6c5527f22c614c09158894f287296583061aec1658f8c87c4b84db86ad5aa2a
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
die(){ printf 'RELEASE_STOPPED: %s\n' "$*" >&2; exit 1; }
restore(){
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'ROLLBACK_INCOMPLETE: public index differs'
 echo 'ROLLBACK_OK: previous index restored'
}
finish(){
 local code=$?
 trap - EXIT
 if ((code && changed));then restore || true;fi
 exit "$code"
}
main(){
 local mode=${1:-} path name
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
 if [[ "$ROOT" != "$CANONICAL" ]];then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.chat-notes-31.XXXXXX)
  cp -a "$ROOT/." "$stage/"
  chown -R root:root "$stage"
  find "$stage" -type d -exec chmod 700 {} +
  find "$stage" -type f -exec chmod 600 {} +
  (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
  mv -T "$stage" "$CANONICAL"
  exec bash "$CANONICAL/release-chat-notes-31.sh" "$@"
 fi
 exec 9>/run/lock/hollowgate-functional-ui.lock
 flock -n 9 || die 'another UI release is running'
 trap finish EXIT
 [[ ! -L "$ROOT" && ! -L "$ROOT/vtt" ]] || die 'symlink in candidate'
 (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW" ]] || die 'candidate index differs'
 if [[ $mode == --rollback ]];then
  [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD" ]] || die 'rollback evidence missing'
  [[ $(hash "$WEB/index.html") == "$NEW" || $(hash "$WEB/index.html") == "$OLD" ]] || die 'unknown newer release'
  restore
  return
 fi
 [[ ! -e "$BACKUP" ]] || die 'backup already exists: inspect previous attempt'
 [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'frontend baseline changed'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f "$path" && ! -L "$path" ]] || die 'invalid candidate asset'
  name=$(basename "$path")
  if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name";fi
 done
 echo 'CHAT_NOTES_31_PREFLIGHT_OK'
 [[ $mode == --apply ]] || return
 install -d -m 0700 "$BACKUP"
 cp -a "$WEB/index.html" "$BACKUP/index.html"
 cp "$ROOT/SHA256SUMS" "$BACKUP/SHA256SUMS"
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e "$WEB/assets/$name" ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 changed=1
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$NEW" ]] || die 'public index differs'
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "public asset differs: $path"
 done
 echo "CHAT_NOTES_31_RELEASE_OK: backup=$BACKUP"
 echo 'Two-session acceptance is still required; no API/SQL/flag changes.'
 changed=0
}
main "$@"
