#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ID=20261130-chat-presence-28
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-chat-presence-28
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
BACKUP=/opt/hollowgate/backups/$ID
OLD=9da7c565fbbd439dcd6591586f225e5d367bc0ad85b9551896a7077a48e08bdc
BASE=https://www.hollowgate.quest
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --max-time 60 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
die(){ echo "STOP: $*" >&2; exit 1; }
finish(){
 local rc=$?
 trap - EXIT
 if (( rc && changed ));then
  if cp -a "$BACKUP/index.html" "$WEB/.index.rollback-$ID" &&
   mv -f "$WEB/.index.rollback-$ID" "$WEB/index.html" &&
   [[ $(public_hash "$BASE/vtt/") == "$OLD" ]];then
   echo ROLLBACK_OK
  else echo ROLLBACK_INCOMPLETE >&2;fi
 fi
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'Run with sudo'
[[ ${1:-} == --apply ]] || die 'Usage: --apply'
while IFS= read -r -d '' p;do [[ ! -L "$p" ]] || die 'symlink in bundle';done < <(find "$ROOT" -print0)
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'bundle mismatch'
if [[ "$ROOT" != "$CANONICAL" ]];then
 [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists; inspect instead of retrying'
 install -d -m 700 /opt/hollowgate/releases
 stage=$(mktemp -d /opt/hollowgate/releases/.chat-presence-28.XXXXXX)
 cp -a "$ROOT/." "$stage/"
 chown -R root:root "$stage"
 find "$stage" -type d -exec chmod 700 {} +
 find "$stage" -type f -exec chmod 600 {} +
 mv -T "$stage" "$CANONICAL"
 exec bash "$CANONICAL/release.sh" --apply
fi
while IFS= read -r -d '' p;do
 [[ $(stat -c %u "$p") == 0 ]] || die 'not root owned'
 mode=$(stat -c %a "$p")
 (( (8#$mode & 022)==0 )) || die 'unsafe permissions'
done < <(find "$ROOT" -print0)
exec 9>/run/lock/hollowgate-functional-ui.lock
flock -n 9 || die 'another UI release is running'
trap finish EXIT
trap 'exit 1' HUP INT TERM
[[ ! -e "$BACKUP" ]] || die 'backup already exists; inspect previous attempt'
[[ $(hash "$WEB/index.html") == "$OLD" && $(public_hash "$BASE/vtt/") == "$OLD" ]] || die 'baseline changed'
curl -fsS --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'
for p in "$ROOT"/vtt/assets/*;do
 [[ -f "$p" ]] || die 'unexpected asset'
 [[ ! -e "$WEB/assets/$(basename "$p")" ]] || cmp -s "$p" "$WEB/assets/$(basename "$p")" || die 'asset collision'
done
mkdir -m 700 "$BACKUP"
cp -a "$WEB/index.html" "$BACKUP/index.html"
cp "$ROOT/SHA256SUMS" "$BACKUP/release.SHA256SUMS"
for p in "$ROOT"/vtt/assets/*;do
 name=$(basename "$p")
 if [[ ! -e "$WEB/assets/$name" ]];then
  install -o hgadmin -g hgadmin -m 0644 "$p" "$WEB/assets/.$name.$ID"
  mv -n "$WEB/assets/.$name.$ID" "$WEB/assets/$name"
 fi
 cmp -s "$p" "$WEB/assets/$name" || die 'installed asset differs'
done
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html" "$WEB/.index.$ID"
changed=1
mv -f "$WEB/.index.$ID" "$WEB/index.html"
[[ $(public_hash "$BASE/vtt/") == "$(hash "$ROOT/vtt/index.html")" ]] || die 'public index mismatch'
for p in "$ROOT"/vtt/assets/*;do
 [[ $(public_hash "$BASE/vtt/assets/$(basename "$p")") == "$(hash "$p")" ]] || die 'public asset mismatch'
done
curl -fsS --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'
changed=0
echo "CHAT_PRESENCE_UI_RELEASE_OK: $ID; backup=$BACKUP; API/database unchanged"
