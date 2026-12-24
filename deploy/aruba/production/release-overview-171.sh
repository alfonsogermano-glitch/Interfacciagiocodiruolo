#!/usr/bin/env bash
# Frontend only: overview paper cards and public-home blood stains.
set -Eeuo pipefail
shopt -s nullglob
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CANONICAL=/opt/hollowgate/releases/hg-overview-171
BACKUP=/opt/hollowgate/backups/20261218-overview-171
WEB=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot
AUTH=/opt/hollowgate/aruba-source/apps/aruba-auth-web
BASE=https://www.hollowgate.quest
changed=0
hash(){ sha256sum "$1" | cut -d' ' -f1; }
public_hash(){
 local url=$1 sep='?'
 [[ $url != *'?'* ]] || sep='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 \
  "${url}${sep}release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}
die(){ echo "OVERVIEW_171_STOPPED: $*" >&2;exit 1; }
dest(){
 case "$1" in
  vtt/index.html) echo "$WEB/index.html";;
  auth/app.mjs) echo "$AUTH/app.mjs";;
  auth/index.trial.html) echo "$AUTH/index.trial.html";;
  *) die "Invalid destination $1";;
 esac
}
publish(){
 local source=$1 target=$2
 install -o hgadmin -g hgadmin -m 0644 "$source" "$target.overview-171.tmp"
 mv -f "$target.overview-171.tmp" "$target"
}
restore(){
 local old path
 while read -r old path;do
  [[ $(hash "$BACKUP/$path") == "$old" ]] || die "Backup mismatch $path"
  publish "$BACKUP/$path" "$(dest "$path")"
 done < "$ROOT/BASELINES"
 echo OVERVIEW_171_ROLLBACK_OK
}
finish(){
 local rc=$?
 trap - EXIT
 if ((rc && changed));then restore || echo OVERVIEW_171_ROLLBACK_INCOMPLETE >&2;fi
 exit "$rc"
}
mode=${1:-}
[[ $EUID == 0 ]] || die 'sudo required'
[[ $mode == --preflight || $mode == --apply || $mode == --rollback ]] || die 'usage: --preflight|--apply|--rollback'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS) || die 'Bundle checksum mismatch'
if [[ $ROOT != "$CANONICAL" ]];then
 [[ ! -e "$CANONICAL" ]] || die 'Canonical release already exists'
 stage=$(mktemp -d /opt/hollowgate/releases/.overview-171.XXXXXX)
 cp -a "$ROOT/." "$stage/"
 chown -R root:root "$stage"
 find "$stage" -type d -exec chmod 700 {} +
 find "$stage" -type f -exec chmod 600 {} +
 (cd "$stage" && sha256sum --quiet --check SHA256SUMS) || die 'Immutable copy mismatch'
 mv -T "$stage" "$CANONICAL"
 exec bash "$CANONICAL/release.sh" "$@"
fi
exec 9>/run/lock/hollowgate-functional-ui.lock
flock -n 9 || die 'Another frontend release is running'
trap finish EXIT
[[ ! -e "$BACKUP" || $mode == --rollback ]] || die 'Backup already exists'
if [[ $mode == --rollback ]];then
 [[ -d "$BACKUP" ]] || die 'No backup'
 restore
 exit
fi
while read -r old path;do
 [[ $(hash "$(dest "$path")") == "$old" ]] || die "Baseline changed: $path"
done < "$ROOT/BASELINES"
[[ $(public_hash "$BASE/vtt/") == "$(awk '$2=="vtt/index.html"{print $1}' "$ROOT/BASELINES")" ]] || die 'Public VTT baseline changed'
[[ $(public_hash "$BASE/auth-ui/app.mjs?v=149") == "$(awk '$2=="auth/app.mjs"{print $1}' "$ROOT/BASELINES")" ]] || die 'Public auth JS baseline changed'
curl -fsS --max-time 30 -o /tmp/hg-overview-171-home-before.html "$BASE/?release_check=$(date +%s%N)-$RANDOM"
python3 "$ROOT/verify-public-home-html.py" "$AUTH/index.trial.html" /tmp/hg-overview-171-home-before.html || die 'Public home baseline changed'
[[ $(curl -fsS --max-time 15 "$BASE/ready") == *'"database":"ready"'* ]] || die 'API not ready'
for path in "$ROOT"/vtt/assets/*;do
 name=$(basename "$path")
 [[ -f "$path" && ! -L "$path" ]] || die 'Invalid asset'
 if [[ -e "$WEB/assets/$name" ]];then cmp -s "$path" "$WEB/assets/$name" || die "Asset collision $name";fi
done
echo OVERVIEW_171_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
install -d -m 0700 "$BACKUP/vtt" "$BACKUP/auth"
while read -r old path;do
 cp -a "$(dest "$path")" "$BACKUP/$path"
done < "$ROOT/BASELINES"
for path in "$ROOT"/vtt/assets/*;do
 name=$(basename "$path")
 if [[ ! -e "$WEB/assets/$name" ]];then
  install -o hgadmin -g hgadmin -m 0644 "$path" "$WEB/assets/.$name.overview-171"
  mv -n "$WEB/assets/.$name.overview-171" "$WEB/assets/$name"
 fi
 cmp -s "$path" "$WEB/assets/$name" || die "Asset install mismatch $name"
done
changed=1
publish "$ROOT/auth/app.mjs" "$AUTH/app.mjs"
publish "$ROOT/auth/index.trial.html" "$AUTH/index.trial.html"
publish "$ROOT/vtt/index.html" "$WEB/index.html"
for path in auth/app.mjs auth/index.trial.html vtt/index.html;do
 [[ $(hash "$(dest "$path")") == "$(hash "$ROOT/$path")" ]] || die "Installed file mismatch $path"
done
[[ $(public_hash "$BASE/vtt/") == "$(hash "$ROOT/vtt/index.html")" ]] || die 'Public VTT index mismatch'
[[ $(public_hash "$BASE/auth-ui/app.mjs?v=171") == "$(hash "$ROOT/auth/app.mjs")" ]] || die 'Public auth JS mismatch'
curl -fsS --retry 3 --max-time 30 -o "$BACKUP/public-home.html" "$BASE/?release_check=$(date +%s%N)-$RANDOM"
python3 "$ROOT/verify-public-home-html.py" "$ROOT/auth/index.trial.html" "$BACKUP/public-home.html" || die 'Public home mismatch'
for path in "$ROOT"/vtt/assets/*;do
 [[ $(public_hash "$BASE/vtt/assets/$(basename "$path")") == "$(hash "$path")" ]] || die "Public asset mismatch $(basename "$path")"
done
changed=0
echo "OVERVIEW_171_RELEASE_OK backup=$BACKUP"
