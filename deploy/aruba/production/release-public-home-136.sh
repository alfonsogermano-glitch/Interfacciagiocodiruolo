#!/usr/bin/env bash
# Static/UI only. No Caddy reload, API restart, SQL, or secret changes.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-public-home-136
BACKUP=/opt/hollowgate/backups/20261210-public-home-136
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH=/opt/hollowgate/aruba-source/apps/aruba-auth-web
BASE=https://www.hollowgate.quest
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){ curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' "$1" | sha256sum | cut -d' ' -f1; }
die(){ echo "PUBLIC_HOME_136_STOPPED: $*" >&2; exit 1; }
destination(){ case "$1" in auth/*) printf '%s/%s' "$AUTH" "${1#auth/}";; vtt/index.html) printf '%s/index.html' "$WEB";; *) die 'Invalid manifest path';; esac; }
publish(){
 local source=$1 target=$2
 install -o hgadmin -g hgadmin -m 0644 "$source" "$target.public-home-136.tmp"
 mv -f "$target.public-home-136.tmp" "$target"
}
restore(){
 local old new path url target
 while read -r old new path url;do
  target=$(destination "$path")
  [[ $(hash "$BACKUP/$path") == "$old" ]] || die 'Invalid backup'
  publish "$BACKUP/$path" "$target"
 done < "$ROOT/FILES"
 while read -r old new path url;do
  [[ $(public_hash "$BASE$url") == "$old" ]] || die "Rollback public mismatch: $path"
 done < "$ROOT/FILES"
 echo PUBLIC_HOME_136_ROLLBACK_OK
}
finish(){
 rc=$?;trap - EXIT
 if ((rc && changed));then restore || true;fi
 ((rc==0)) || echo "PUBLIC_HOME_136_FAILED: inspect $BACKUP; do not retry blindly" >&2
 exit "$rc"
}
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
while IFS= read -r -d '' p;do [[ ! -L "$p" ]] || die 'Bundle symlink';done < <(find "$ROOT" -print0)
if [[ $ROOT != "$CANONICAL" ]];then
 [[ ! -e "$CANONICAL" ]] || die 'Canonical release exists; use canonical command'
 stage=$(mktemp -d /opt/hollowgate/releases/.public-home-136.XXXXXX)
 cp -a "$ROOT/." "$stage/"
 chown -R root:root "$stage"
 find "$stage" -type d -exec chmod 700 {} +
 find "$stage" -type f -exec chmod 600 {} +
 (cd "$stage" && sha256sum --quiet --check SHA256SUMS)
 mv -T "$stage" "$CANONICAL"
 exec bash "$CANONICAL/release-public-home-136.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
exec 8>/run/lock/hollowgate-menu-services.lock
flock -n 9 && flock -n 8 || die 'Another release is running'
trap finish EXIT
if [[ $mode == --rollback ]];then
 while read -r old new path url;do
  actual=$(hash "$(destination "$path")")
  [[ $actual == "$old" || $actual == "$new" ]] || die 'Unknown newer files'
 done < "$ROOT/FILES"
 restore
 exit 0
fi
[[ ! -e "$BACKUP" ]] || die 'Backup already exists'
[[ $(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1) == hollowgate-api:bug-mail-135-v3 ]] || die 'API baseline differs'
while read -r old new path url;do
 [[ $(hash "$(destination "$path")") == "$old" ]] || die "Baseline changed: $path"
 [[ $(public_hash "$BASE$url") == "$old" ]] || die "Public baseline changed: $path"
 [[ $(hash "$ROOT/$path") == "$new" ]] || die "Candidate changed: $path"
done < "$ROOT/FILES"
for asset in "$ROOT"/vtt/assets/*;do
 name=$(basename "$asset")
 [[ -f "$asset" ]] || die 'Invalid asset'
 if [[ -e "$WEB/assets/$name" ]];then cmp -s "$asset" "$WEB/assets/$name" || die "Asset collision: $name";fi
done
[[ $(public_hash "$BASE/vtt/footer-pattern.png") == 2f6d666ba8cdccf28cd9ffcd6c04eefaa90e38658d0225188e6a201c7772857f ]] || die 'Original footer image unavailable'
curl -fsS --max-time 15 "$BASE/ready" | grep -q '"database":"ready"' || die 'API not ready'
echo PUBLIC_HOME_136_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
install -d -m 0700 "$BACKUP/auth" "$BACKUP/vtt"
while read -r old new path url;do
 cp -a "$(destination "$path")" "$BACKUP/$path"
done < "$ROOT/FILES"
cp "$ROOT/FILES" "$ROOT/SHA256SUMS" "$BACKUP/"
for asset in "$ROOT"/vtt/assets/*;do
 name=$(basename "$asset")
 if [[ ! -e "$WEB/assets/$name" ]];then
  install -o hgadmin -g hgadmin -m 0644 "$asset" "$WEB/assets/.$name.public-home-136"
  mv -n "$WEB/assets/.$name.public-home-136" "$WEB/assets/$name"
 fi
 cmp -s "$asset" "$WEB/assets/$name" || die "Installed asset mismatch: $name"
done
# Assets and backward-compatible auth JS/CSS precede their HTML entrypoints.
changed=1
while read -r old new path url;do publish "$ROOT/$path" "$(destination "$path")";done < "$ROOT/FILES"
while read -r old new path url;do
 [[ $(public_hash "$BASE$url") == "$new" ]] || die "Public file mismatch: $path"
done < "$ROOT/FILES"
for asset in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css "$ROOT"/vtt/assets/*.png;do
 [[ $(public_hash "$BASE/vtt/assets/$(basename "$asset")") == "$(hash "$asset")" ]] || die "Public asset mismatch: $asset"
done
curl -fsS --max-time 15 "$BASE/ready" | grep -q '"database":"ready"' || die 'Postflight not ready'
changed=0
echo "PUBLIC_HOME_136_RELEASE_OK: backup=$BACKUP"
echo 'Visual/authenticated acceptance required. No API, SQL, Caddy, flags, or secrets changed.'
