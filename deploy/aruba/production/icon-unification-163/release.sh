#!/usr/bin/env bash
# VTT frontend only: Phosphor icons and empty campaign category headings.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-icon-unification-163
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/20261213-icon-unification-163
BASE=https://www.hollowgate.quest
OLD=477561707f8a620e2fb9aa2335bee8ddf9bd3e5642a4ea7f046ab279ff3ed2f8
NEW=@NEW@
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \
  "$url?release_check=$(date +%s)-$RANDOM" | sha256sum | cut -d' ' -f1
}
die(){ printf 'ICON_UNIFICATION_163_STOPPED: %s\n' "$*" >&2;exit 1; }
restore(){
 [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-icon-unification-163"
 mv -f "$WEB/.index.rollback-icon-unification-163" "$WEB/index.html"
 [[ $(hash "$WEB/index.html") == "$OLD" ]]
}
finish(){
 local rc=$?
 trap - EXIT
 if ((rc && changed));then
  if restore;then echo ICON_UNIFICATION_163_ROLLBACK_OK
  else echo ICON_UNIFICATION_163_ROLLBACK_INCOMPLETE >&2;fi
 fi
 exit "$rc"
}
main(){
 local mode=${1:-} path name
 [[ $EUID == 0 ]] || die 'sudo required'
 [[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] ||
  die 'usage: --preflight|--apply|--rollback'
 if [[ $ROOT != "$CANONICAL" ]];then
  [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
  (cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle checksum mismatch'
  local stage
  stage=$(mktemp -d /opt/hollowgate/releases/.icon-unification-163.XXXXXX)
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
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW" ]] || die 'candidate index differs'
 if [[ $mode == --rollback ]];then
  [[ $(hash "$WEB/index.html") == "$NEW" || $(hash "$WEB/index.html") == "$OLD" ]] || die 'unknown newer frontend'
  restore || die 'rollback incomplete'
  echo ICON_UNIFICATION_163_ROLLBACK_OK
  return
 fi
 [[ ! -e "$BACKUP" ]] || die 'backup already exists'
 [[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'frontend baseline changed'
 [[ $(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1) == hollowgate-api:invite-eligibility-160 ]] || die 'API baseline changed'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f "$path" && ! -L "$path" ]] || die 'invalid asset'
  name=$(basename "$path")
  if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name";fi
 done
 echo ICON_UNIFICATION_163_PREFLIGHT_OK
 [[ $mode == --apply ]] || return
 install -d -m 0700 "$BACKUP"
 cp -a "$WEB/index.html" "$BACKUP/index.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD" ]] || die 'backup differs'
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e "$WEB/assets/$name" ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.icon-unification-163"
   mv -n "$WEB/assets/.$name.icon-unification-163" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.icon-unification-163"
 changed=1
 mv -f "$WEB/.index.icon-unification-163" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$NEW" ]] || die 'public frontend differs'
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "public asset differs: $path"
 done
 changed=0
 echo "ICON_UNIFICATION_163_RELEASE_OK: backup=$BACKUP"
 echo 'Frontend only; no API, SQL or auth UI changes.'
}
main "$@"
