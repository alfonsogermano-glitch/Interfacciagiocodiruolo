"""Coordinated bundle, LF scripts and complete manifest; never overwrites 37."""
from pathlib import Path
import hashlib
import shutil
import tarfile

root = Path(__file__).resolve().parents[3]
package = root / ".local/hg-player-sheets-38c"
assert not package.exists(), "Immutable candidate exists; do not overwrite"
package.mkdir()
def copy_text(source, target):
    dest = package / target
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes((root / source).read_bytes().replace(b"\r\n", b"\n"))
copy_text("deploy/aruba/production/release-player-sheets-38.sh", "release-player-sheets-38.sh")
for name in ["047_vtt_player_sheet_reads.sql", "test_vtt_member_sheet_reads.sql"]:
    copy_text("deploy/aruba/sql/" + name, name)
for name in ["auth-http.mjs", "player-character-service.mjs", "character-claim-service.mjs"]:
    copy_text("apps/aruba-api/src/" + name, "api-overlay/src/" + name)
(package / "api-overlay/Dockerfile").write_bytes(
    b"ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n")
(package / "API-BASELINE.SHA256SUMS").write_bytes(
    b"e0bbbcd0a1b8b1a5c3d2663500edfad159375ccd693b6f35053d2f1b64fee92e  src/auth-http.mjs\n"
    b"b4a121e739f373b103250878940dece1bcb909782ca5ee7661accabb3ae0a1ad  src/player-character-service.mjs\n"
    b"73d25753c7aa4af17b0e281ba9cc0feecabef8d1a325c30b2b53bc4d16a73677  src/character-claim-service.mjs\n")
source = root / "deploy/aruba/dist/vtt-pilot"
shutil.copytree(source / "assets", package / "vtt/assets")
shutil.copy2(source / "index.html", package / "vtt/index.html")
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
files = sorted(p for p in package.rglob("*") if p.is_file())
(package / "SHA256SUMS").write_bytes("".join(
    f"{sha(p)}  {p.relative_to(package).as_posix()}\n" for p in files).encode())
archive = root / ".local/hg-player-sheets-38c.tar.gz"
with tarfile.open(archive, "w:gz") as tar:
    tar.add(package, arcname=package.name)
print("ARCHIVE_SHA256=" + sha(archive))
print("INDEX_SHA256=" + sha(package / "vtt/index.html"))
