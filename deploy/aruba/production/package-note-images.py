"""Build a NEW immutable candidate; never overwrite an existing release."""
from pathlib import Path
import hashlib
import shutil
import tarfile

ROOT = Path(__file__).resolve().parents[3]
NAME = "hg-note-images-21"
OUT = ROOT / ".local" / NAME
ARCHIVE = ROOT / ".local" / (NAME + ".tar.gz")

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def text(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value.replace("\r\n", "\n").encode("utf-8"))

def copy(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)

if OUT.exists() or ARCHIVE.exists():
    raise SystemExit("STOP: candidate exists; inspect it instead of overwriting")
baseline_ui = ROOT / ".local/hg-editor-core-20/vtt/index.html"
baseline_api = ROOT / ".local/hg-menus-15/api-overlay/src"
dist = ROOT / "deploy/aruba/dist/vtt-pilot"
for required in [baseline_ui, dist / "index.html", *[baseline_api / (n + ".mjs")
        for n in ["auth-http", "index", "campaign-notes-service"]]]:
    if not required.is_file():
        raise SystemExit("Missing prerequisite: " + str(required))

OUT.mkdir()
copy(dist / "index.html", OUT / "vtt/index.html")
shutil.copytree(dist / "assets", OUT / "vtt/assets")
for name in ["auth-http", "index", "campaign-notes-service",
             "note-image-service", "note-image-raster"]:
    copy(ROOT / ("apps/aruba-api/src/" + name + ".mjs"),
         OUT / ("api-overlay/src/" + name + ".mjs"))
text(OUT / "api-overlay/Dockerfile",
     "ARG HG_BASE_IMAGE=hollowgate-api:note-images-21-baseline\n"
     "FROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n")
text(OUT / "API-BASELINE.SHA256SUMS", "".join(
    digest(baseline_api / (name + ".mjs")) + "  src/" + name + ".mjs\n"
    for name in ["auth-http", "index", "campaign-notes-service"]))
for source, target in [
    ("deploy/aruba/sql/045_vtt_note_images.sql", "045_vtt_note_images.sql"),
    ("deploy/aruba/qa/note-images-clone.sql", "note-images-clone.sql"),
    ("deploy/aruba/production/release-note-images.sh", "release-note-images.sh"),
    ("deploy/aruba/qa/NOTE-IMAGES-AUDIT-2026-11-27.md", "AUDIT.md"),
]:
    text(OUT / target, (ROOT / source).read_text(encoding="utf-8"))

ui = (ROOT / ".local/hg-editor-core-20/release-functional-ui.sh").read_text(encoding="utf-8")
ui = ui.replace("ID=20261126-editor-core-20-ui", "ID=20261127-note-images-21-ui")
ui = ui.replace("OLD=0dd08f81560a8fec2d602c75c63671f603a23beb1e74bd74652592408897986d",
                "OLD=" + digest(baseline_ui))
text(OUT / "release-functional-ui.sh", ui)
text(OUT / "release-all.sh", """#!/usr/bin/env bash
set -Eeuo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
[[ $EUID == 0 ]] || { echo 'Run with sudo' >&2;exit 1; }
mode=${1:-}
[[ $mode == --preflight || $mode == --rehearse || $mode == --apply ]] ||
 { echo 'usage: --preflight|--rehearse|--apply' >&2;exit 1; }
exec 8>/run/lock/hollowgate-note-images-release.lock
flock -n 8 || { echo 'Another image release is running' >&2;exit 1; }
bash "$ROOT/release-note-images.sh" --preflight
bash "$ROOT/release-functional-ui.sh" --preflight
[[ $mode != --preflight ]] || exit 0
if [[ $mode == --rehearse ]];then
 bash "$ROOT/release-note-images.sh" --rehearse
 exit 0
fi
bash "$ROOT/release-note-images.sh" --apply
# New API is backward-compatible; if UI fails, its own index rollback runs.
# Keep the new image read service and SQL/data, never restore an old database.
if ! bash "$ROOT/release-functional-ui.sh" --apply;then
 echo 'PARTIAL_RELEASE: UI failed/rolled back; new API/SQL retained. Inspect before retry.' >&2
 exit 1
fi
echo 'NOTE_IMAGES_RELEASE_OK: API + SQL 045 + frontend 21'
""")
text(OUT / "SHA256SUMS", "".join(
    digest(path) + "  " + path.relative_to(OUT).as_posix() + "\n"
    for path in sorted(OUT.rglob("*")) if path.is_file()))
with tarfile.open(ARCHIVE, "w:gz") as tar:
    for path in sorted(OUT.rglob("*")):
        if not path.is_file():
            continue
        info = tar.gettarinfo(str(path), arcname=NAME + "/" + path.relative_to(OUT).as_posix())
        info.uid = info.gid = 0
        info.uname = info.gname = "root"
        info.mode = 0o700 if path.suffix == ".sh" else 0o600
        with path.open("rb") as stream:
            tar.addfile(info, stream)
print(str(ARCHIVE))
print(digest(ARCHIVE))
print("FRONTEND_BASELINE", digest(baseline_ui))
