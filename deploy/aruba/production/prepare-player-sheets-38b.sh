#!/usr/bin/env bash
# Reuse the frozen verified 38 payload; replace only the corrected launcher.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required'; exit 1; }
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE=/opt/hollowgate/releases/hg-player-sheets-38
TARGET=/opt/hollowgate/releases/hg-player-sheets-38b
[[ ! -e "$TARGET" ]] || { echo '38b already prepared; do not overwrite'; exit 1; }
[[ ! -e /opt/hollowgate/backups/20261201-player-sheets-38b ]] || exit 1
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
(cd "$SOURCE" && sha256sum --quiet --check SHA256SUMS)
[[ $(stat -c %u "$SOURCE") == 0 ]] || exit 1
[[ $(docker inspect -f '{{.Image}}' hollowgate-production-private-aruba-api-1) == sha256:4a8d1c169730a71d6462d69fbb1f760ddc0d5eaaea87e0906b3b6cec35d872cd ]] ||
 { echo 'API baseline changed'; exit 1; }
stage=$(mktemp -d /opt/hollowgate/releases/.sheets38b.XXXXXX)
cp -a "$SOURCE/." "$stage/"
install -m 0600 "$ROOT/release-player-sheets-38.sh" "$stage/release-player-sheets-38.sh"
chown -R root:root "$stage"
python3 - "$stage" <<'PY'
from pathlib import Path
import hashlib,sys
p=Path(sys.argv[1])
files=sorted(f for f in p.rglob('*') if f.is_file() and f.name!='SHA256SUMS')
(p/'SHA256SUMS').write_bytes(''.join(
 hashlib.sha256(f.read_bytes()).hexdigest()+'  '+f.relative_to(p).as_posix()+'\n'
 for f in files).encode())
PY
(cd "$stage" && sha256sum --quiet --check SHA256SUMS)
bash -n "$stage/release-player-sheets-38.sh"
mv -T "$stage" "$TARGET"
exec bash "$TARGET/release-player-sheets-38.sh" --apply
