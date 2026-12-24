#!/usr/bin/env bash
# Frontend/auth-page only: themed block confirmation and revised wording.
set -Eeuo pipefail
shopt -s nullglob
umask 077
export LC_ALL=C
ID=20261212-account-block-ui-149
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-account-block-ui-149
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH=/opt/hollowgate/aruba-source/apps/aruba-auth-web
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
OLD_INDEX=a1ddf682341027dc7b97bf09f1ba1bbd2fac7501bb5a58567657b6f25e005eb3
NEW_INDEX=@NEW_INDEX@
OLD_AUTH=216c2b79d36e613e916a0239613d2eca8fdb3597579d1918e2429759cff040c2
NEW_AUTH=@NEW_AUTH@
OLD_HTML=4d8da88fdce8b8ace0f6e83722bf9ebc2be21aad2d9643e675ba90ca8b93d18d
NEW_HTML=@NEW_HTML@
changed=0
die(){ printf 'ACCOUNT_BLOCK_UI_149_STOPPED: %s\n' "$*" >&2;exit 1; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \
  "$url?release_check=$(date +%s)-$RANDOM" | sha256sum | cut -d' ' -f1
}
restore(){
 [[ -f "$BACKUP/index.html" && -f "$BACKUP/app.mjs" && -f "$BACKUP/index.trial.html" ]] || return 1
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.html" "$WEB/.index.rollback-$ID"
 mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html"
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/app.mjs" "$AUTH/.app.rollback-$ID"
 mv -f "$AUTH/.app.rollback-$ID" "$AUTH/app.mjs"
 install -o hgadmin -g hgadmin -m 0644 "$BACKUP/index.trial.html" "$AUTH/.index.rollback-$ID"
 mv -f "$AUTH/.index.rollback-$ID" "$AUTH/index.trial.html"
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" && $(hash "$AUTH/app.mjs") == "$OLD_AUTH" &&
    $(hash "$AUTH/index.trial.html") == "$OLD_HTML" ]]
}
finish(){
 local rc=$?
 trap - EXIT
 if ((rc && changed));then
  if restore;then echo ACCOUNT_BLOCK_UI_149_ROLLBACK_OK
  else echo ACCOUNT_BLOCK_UI_149_ROLLBACK_INCOMPLETE >&2;fi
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
  stage=$(mktemp -d /opt/hollowgate/releases/.account-block-ui-149.XXXXXX)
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
 [[ $(hash "$ROOT/vtt/index.html") == "$NEW_INDEX" &&
    $(hash "$ROOT/auth-ui/app.mjs") == "$NEW_AUTH" &&
    $(hash "$ROOT/auth-ui/index.trial.html") == "$NEW_HTML" ]] || die 'candidate differs'
 if [[ $mode == --rollback ]];then
  [[ -f "$BACKUP/index.html" && $(hash "$BACKUP/index.html") == "$OLD_INDEX" ]] || die 'backup missing'
  [[ $(hash "$WEB/index.html") == "$NEW_INDEX" || $(hash "$WEB/index.html") == "$OLD_INDEX" ]] || die 'unknown newer frontend'
  [[ $(hash "$AUTH/app.mjs") == "$NEW_AUTH" || $(hash "$AUTH/app.mjs") == "$OLD_AUTH" ]] || die 'unknown newer auth UI'
  [[ $(hash "$AUTH/index.trial.html") == "$NEW_HTML" || $(hash "$AUTH/index.trial.html") == "$OLD_HTML" ]] || die 'unknown newer auth page'
  restore || die 'rollback incomplete'
  echo ACCOUNT_BLOCK_UI_149_ROLLBACK_OK
  return
 fi
 [[ ! -e "$BACKUP" ]] || die 'backup already exists'
 [[ $(hash "$WEB/index.html") == "$OLD_INDEX" && $(public_hash "$BASE/vtt/") == "$OLD_INDEX" ]] || die 'frontend baseline changed'
 [[ $(hash "$AUTH/app.mjs") == "$OLD_AUTH" && $(hash "$AUTH/index.trial.html") == "$OLD_HTML" &&
    $(public_hash "$BASE/auth-ui/app.mjs") == "$OLD_AUTH" ]] || die 'auth UI baseline changed'
 [[ $(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1) == hollowgate-api:account-block-148 ]] || die 'API baseline changed'
 [[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
 for path in "$ROOT"/vtt/assets/*;do
  [[ -f "$path" && ! -L "$path" ]] || die 'invalid asset'
  name=$(basename "$path")
  if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die "asset collision: $name";fi
 done
 echo ACCOUNT_BLOCK_UI_149_PREFLIGHT_OK
 [[ $mode == --apply ]] || return
 install -d -m 0700 "$BACKUP"
 cp -a "$WEB/index.html" "$BACKUP/index.html"
 cp -a "$AUTH/app.mjs" "$BACKUP/app.mjs"
 cp -a "$AUTH/index.trial.html" "$BACKUP/index.trial.html"
 [[ $(hash "$BACKUP/index.html") == "$OLD_INDEX" && $(hash "$BACKUP/app.mjs") == "$OLD_AUTH" &&
    $(hash "$BACKUP/index.trial.html") == "$OLD_HTML" ]] || die 'backup differs'
 changed=1
 for path in "$ROOT"/vtt/assets/*;do
  name=$(basename "$path")
  if [[ ! -e "$WEB/assets/$name" ]];then
   install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.$ID"
   mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
  fi
  cmp -s "$path" "$WEB/assets/$name" || die "installed asset differs: $name"
 done
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/auth-ui/app.mjs" "$AUTH/.app.$ID"
 mv -f "$AUTH/.app.$ID" "$AUTH/app.mjs"
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/auth-ui/index.trial.html" "$AUTH/.index.$ID"
 mv -f "$AUTH/.index.$ID" "$AUTH/index.trial.html"
 install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
 mv -f "$WEB/.index.$ID" "$WEB/index.html"
 [[ $(public_hash "$BASE/vtt/") == "$NEW_INDEX" &&
    $(public_hash "$BASE/auth-ui/app.mjs") == "$NEW_AUTH" ]] || die 'public assets differ'
 [[ $(curl -fsS --max-time 15 "$BASE/login") == *'app.mjs?v=149'* ]] || die 'auth page version differs'
 for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do
  [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "public asset differs: $path"
 done
 changed=0
 echo "ACCOUNT_BLOCK_UI_149_RELEASE_OK: backup=$BACKUP"
 echo 'Only frontend and auth UI changed; API and SQL untouched.'
}
main "$@"
