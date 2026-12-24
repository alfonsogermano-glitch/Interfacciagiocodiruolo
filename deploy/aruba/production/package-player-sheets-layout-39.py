"""Frontend-only layout correction over verified 38c. No SQL/API changes."""
from pathlib import Path
import hashlib
import shutil
import tarfile

root = Path(__file__).resolve().parents[3]
package = root / ".local/hg-player-sheets-layout-39b"
archive = root / ".local/hg-player-sheets-layout-39b.tar.gz"
source = root / "deploy/aruba/dist/vtt-pilot"
baseline = root / ".local/hg-player-sheets-38/vtt"
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
old_index = "37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b"
new_index = sha(source / "index.html")
assert sha(baseline / "index.html") == old_index
assert new_index != old_index
assert not package.exists(), "Immutable candidate exists"
script = (root / "deploy/aruba/production/release-player-chat-35.sh").read_text(encoding="utf-8")
for old, new in [
    ("20261130-player-chat-35", "20261201-player-sheets-layout-39b"),
    ("hg-player-chat-35", "hg-player-sheets-layout-39b"),
    ("release-player-chat-35.sh", "release-player-sheets-layout-39b.sh"),
    ("4837b2eedc0b4cf236684eed0319f47bca7628e28bfdb0222ea392532270216c", "__OLD_INDEX__"),
    ("ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c", new_index),
    ("__OLD_INDEX__", old_index),
    ("PLAYER_CHAT_35_", "PLAYER_SHEETS_LAYOUT_39_"),
    ("/.player-chat-35.", "/.player-sheets-layout-39b."),
    ("# Frontend-only follow-up to member-notes-34.", "# Frontend layout correction over 38c; preserves SQL/API/privacy."),
]:
    assert old in script, old
    script = script.replace(old, new)
script = script.replace("set -Eeuo pipefail\n", "set -Eeuo pipefail\nshopt -s nullglob\n")
(package / "vtt/assets").mkdir(parents=True)
shutil.copy2(source / "index.html", package / "vtt/index.html")
for asset in (source / "assets").iterdir():
    if not asset.is_file():
        continue
    previous = baseline / "assets" / asset.name
    if previous.exists():
        assert sha(previous) == sha(asset), f"Asset name collision: {asset.name}"
    else:
        shutil.copy2(asset, package / "vtt/assets" / asset.name)
(package / "release-player-sheets-layout-39b.sh").write_bytes(script.replace("\r\n", "\n").encode())
(package / "test-delta-globs.sh").write_bytes(
    b'#!/usr/bin/env bash\nset -Eeuo pipefail\nshopt -s nullglob\n'
    b'cd -- "$(dirname -- "${BASH_SOURCE[0]}")"\n'
    b'count=0\nfor p in vtt/assets/*.js vtt/assets/*.css;do\n'
    b' test -f "$p"\n count=$((count+1))\ndone\n'
    b'test "$count" -gt 0\nprintf "DELTA_GLOBS_OK: %s files; absent CSS skipped\\n" "$count"\n')
files = sorted(p for p in package.rglob("*") if p.is_file())
(package / "SHA256SUMS").write_bytes("".join(
    f"{sha(p)}  {p.relative_to(package).as_posix()}\n" for p in files).encode())
with tarfile.open(archive, "w:gz") as tar:
    tar.add(package, arcname=package.name)
print("ARCHIVE_SHA256=" + sha(archive))
print("INDEX_SHA256=" + new_index)
print("NEW_ASSETS=" + str(len(list((package / "vtt/assets").iterdir()))))
