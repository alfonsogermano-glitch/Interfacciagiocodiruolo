#!/usr/bin/env bash
# Install only static VTT files in the isolated candidate bind mount.
set -Eeuo pipefail
umask 077
die(){ echo "CANDIDATE_VTT_STOP: $*" >&2; exit 1; }
(( EUID == 0 )) || die 'root required'
root=/opt/hollowgate-session-candidate/vtt
archive=/home/hgadmin/hg-turn-setup/candidate-vtt-update.tar.gz
edge=hollowgate-session-candidate-edge-1
[[ -d $root && ! -L $root && -f $root/index.html ]] || die 'candidate VTT mount absent'
[[ -f $archive && ! -L $archive ]] || die 'update archive missing'
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$edge") == hollowgate-session-candidate ]] ||
  die 'wrong edge project'
[[ $(docker inspect -f '{{.State.Running}}' "$edge") == true ]] || die 'candidate edge stopped'
work=$(mktemp -d /opt/hollowgate-session-candidate/.vtt-update.XXXXXXXX)
cleanup(){ rm -rf "$work"; }
trap cleanup EXIT
python3 - "$archive" "$work" <<'PY'
import pathlib, sys, tarfile
archive, destination = sys.argv[1:]
with tarfile.open(archive, 'r:gz') as tar:
    members = tar.getmembers()
    if not members or len(members) > 4000:
        raise SystemExit('CANDIDATE_VTT_STOP: invalid archive count')
    names = set()
    for member in members:
        path = pathlib.PurePosixPath(member.name)
        if (not member.isfile() or path.is_absolute() or '..' in path.parts or
            member.name in names or
            (member.name != 'index.html' and
             not (len(path.parts) >= 2 and path.parts[0] in
                  {'assets','emoji-flags','eye-anim','eye_frames_monster','eye_frames_v3','monster-backgrounds'}))):
            raise SystemExit('CANDIDATE_VTT_STOP: invalid archive entry')
        names.add(member.name)
    if 'index.html' not in names:
        raise SystemExit('CANDIDATE_VTT_STOP: index missing')
    for member in members:
        target = pathlib.Path(destination, member.name)
        target.parent.mkdir(parents=True, exist_ok=True)
        with tar.extractfile(member) as source, target.open('wb') as output:
            while chunk := source.read(1024 * 1024):
                output.write(chunk)
PY
# No existing asset may be replaced. Hash-named files are immutable; reject
# accidental non-hashed collisions too. Keep older files for open tabs.
while IFS= read -r -d '' source; do
  relative=${source#"$work/"}
  [[ $relative == index.html ]] && continue
  target=$root/$relative
  [[ ! -L $target ]] || die 'symlink collision'
  if [[ -e $target ]]; then
    cmp -s "$source" "$target" || die "asset name collision: $relative"
  fi
done < <(find "$work" -type f -print0)
backup=$(mktemp "$root/.index-before-update.XXXXXXXX")
cp "$root/index.html" "$backup"
installed=0
rollback(){
  local status=$?
  if (( installed == 1 )); then
    cp "$backup" "$root/index.html"
    echo 'CANDIDATE_VTT_ROLLBACK: previous index restored' >&2
  fi
  exit "$status"
}
trap rollback ERR
while IFS= read -r -d '' source; do
  relative=${source#"$work/"}
  [[ $relative == index.html ]] && continue
  target=$root/$relative
  if [[ ! -e $target ]]; then
    install -d -m 755 "$(dirname "$target")"
    install -m 644 "$source" "$target"
  fi
done < <(find "$work" -type f -print0)
# The edge mounts the directory: replace the index inside it, not the mount.
install -m 644 "$work/index.html" "$root/.index-next-update"
mv -f "$root/.index-next-update" "$root/index.html"
installed=1
[[ $(curl -sS --max-time 8 --resolve staging.hollowgate.quest:8543:127.0.0.1 \
  -o /dev/null -w '%{http_code}' https://staging.hollowgate.quest:8543/vtt/) == 401 ]] ||
  die 'candidate Basic Auth gate failed'
[[ $(curl -sS --max-time 8 --resolve staging.hollowgate.quest:8543:127.0.0.1 \
  -o /dev/null -w '%{http_code}' https://staging.hollowgate.quest:8543/health) == 200 ]] ||
  die 'candidate health failed'
installed=0
trap - ERR
echo "CANDIDATE_VTT_UPDATE_OK: static files only; prior index retained at $backup"
