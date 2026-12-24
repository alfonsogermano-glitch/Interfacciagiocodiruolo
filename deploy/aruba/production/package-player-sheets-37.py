"""Reproducible coordinated SQL/API/frontend release package for player sheets."""
raise SystemExit(
    "DO NOT DEPLOY: package 37 is frontend-only, missing SQL/API rollout. "
    "Read AGGIORNAMENTO-VPS-LEGGERE-PRIMA.md."
)
from pathlib import Path
import hashlib
import shutil
import tarfile

root = Path(__file__).resolve().parents[3]
source = root / "deploy/aruba/dist/vtt-pilot"
package = root / ".local/hg-player-sheets-37"
archive = root / ".local/hg-player-sheets-37.tar.gz"
old_index = "ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c"
new_index = "37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b"
previous_baseline = "4837b2eedc0b4cf236684eed0319f47bca7628e28bfdb0222ea392532270216c"

def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

assert sha((source / "index.html").read_bytes()) == new_index
assert not (package / "SHA256SUMS").exists(), "candidate already packaged"
script = (root / "deploy/aruba/production/release-player-chat-35.sh").read_text()
for old, new in (
    ("20261130-player-chat-35", "20261130-player-sheets-37"),
    ("hg-player-chat-35", "hg-player-sheets-37"),
    ("release-player-chat-35.sh", "release-player-sheets-37.sh"),
    (previous_baseline, "__PREVIOUS_INDEX__"),
    (old_index, new_index),
    ("__PREVIOUS_INDEX__", old_index),
    ("PLAYER_CHAT_35_", "PLAYER_SHEETS_37_"),
    ("/.player-chat-35.", "/.player-sheets-37."),
):
    assert old in script, old
    script = script.replace(old, new)
script = script.replace(
    "echo 'Two-session acceptance still required; no API, SQL or flag changes.'",
    "echo 'Two-session acceptance still required; coordinated SQL/API/frontend release prepared.'",
)
package.mkdir(parents=True, exist_ok=True)
(package / "vtt/assets").mkdir(parents=True, exist_ok=True)
(package / "vtt").mkdir(parents=True, exist_ok=True)
shutil.copy2(source / "index.html", package / "vtt/index.html")
for asset in (source / "assets").iterdir():
    if asset.is_file():
        shutil.copy2(asset, package / "vtt/assets" / asset.name)
files = sorted(f for f in package.rglob("*") if f.is_file())
(package / "SHA256SUMS").write_text(
    "".join(f"{sha(f.read_bytes())}  {f.relative_to(package).as_posix()}\n" for f in files)
)
(package / "release-player-sheets-37.sh").write_text(script)
with tarfile.open(archive, "w:gz") as tar:
    tar.add(package, arcname=package.name)
print(f"ARCHIVE_SHA256={sha(archive.read_bytes())}")
print(f"INDEX_SHA256={new_index}")
print(f"ASSETS={len(list((package / 'vtt/assets').iterdir()))}")
