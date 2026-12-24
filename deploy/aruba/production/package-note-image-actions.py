"""Build a NEW immutable candidate for Note image actions + map sharing.

Release 21 remains the live baseline. This package is additive: it replaces
only reviewed API files, applies SQL 046 and swaps the frontend index after
the API is healthy. Never overwrite an existing candidate.
"""
from pathlib import Path
import hashlib
import shutil
import tarfile

ROOT = Path(__file__).resolve().parents[3]
NAME = "hg-note-image-actions-22"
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

baseline_ui = ROOT / ".local/hg-note-images-21/vtt/index.html"
baseline_api = ROOT / ".local/hg-note-images-21/api-overlay/src"
baseline_doc = ROOT / ".local/release/hollowgate-aruba-production/apps/aruba-api/src/campaign-document-service.mjs"
dist = ROOT / "deploy/aruba/dist/vtt-pilot"
api_files = ["auth-http", "index", "campaign-notes-service", "note-image-service",
             "note-image-raster", "campaign-document-service"]
for required in [baseline_ui, baseline_doc, dist / "index.html",
                 *[baseline_api / (n + ".mjs") for n in api_files[:-1]]]:
    if not required.is_file():
        raise SystemExit("Missing prerequisite: " + str(required))

# The live campaign-document-service was never overlaid by release 21; it is
# the reviewed HEAD copy. The runner still verifies this hash in the container.
if digest(baseline_doc) != "15acfd72aabd206a91e8e10ad1616d6660fd52f631a817f0da8d40ed685fce1a":
    raise SystemExit("Unexpected campaign-document-service baseline")

OUT.mkdir()
copy(dist / "index.html", OUT / "vtt/index.html")
shutil.copytree(dist / "assets", OUT / "vtt/assets")
for name in api_files:
    source = baseline_api / (name + ".mjs") if name != "campaign-document-service" else baseline_doc
    if name == "campaign-document-service":
        source = ROOT / "apps/aruba-api/src/campaign-document-service.mjs"
    else:
        source = ROOT / ("apps/aruba-api/src/" + name + ".mjs")
    copy(source, OUT / ("api-overlay/src/" + name + ".mjs"))
text(OUT / "api-overlay/Dockerfile",
     "ARG HG_BASE_IMAGE=hollowgate-api:note-image-actions-22-baseline\n"
     "FROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n")

baseline_hashes = {}
for name in api_files:
    if name == "campaign-document-service":
        baseline_hashes[name] = digest(baseline_doc)
    else:
        baseline_hashes[name] = digest(baseline_api / (name + ".mjs"))
text(OUT / "API-BASELINE.SHA256SUMS", "".join(
    baseline_hashes[name] + "  src/" + name + ".mjs\n" for name in api_files))

for source, target in [
    ("deploy/aruba/sql/046_vtt_note_image_map_references.sql", "046_vtt_note_image_map_references.sql"),
    ("deploy/aruba/qa/note-images-clone.sql", "note-images-clone.sql"),
    ("deploy/aruba/qa/note-image-map-clone.sql", "note-image-map-clone.sql"),
    ("deploy/aruba/qa/note-image-map-fingerprint.sql", "note-image-map-fingerprint.sql"),
    ("deploy/aruba/production/release-note-image-actions.sh", "release-note-image-actions.sh"),
    ("deploy/aruba/qa/NOTE-IMAGE-ACTIONS-AUDIT-2026-11-27.md", "AUDIT.md"),
]:
    text(OUT / target, (ROOT / source).read_text(encoding="utf-8"))

ui = (ROOT / ".local/hg-note-images-21/release-functional-ui.sh").read_text(encoding="utf-8")
ui = ui.replace("ID=20261127-note-images-21-ui", "ID=20261127-note-image-actions-22-ui")
old = "OLD=c46047f664b461b1a115a26c15ce01d5aa6070a2b305cc501dd2cb313e4ba339"
if old not in ui:
    raise SystemExit("Unexpected release 21 UI baseline marker")
ui = ui.replace(old, "OLD=" + digest(baseline_ui))
text(OUT / "release-functional-ui.sh", ui)
text(OUT / "release-all.sh", """#!/usr/bin/env bash
set -Eeuo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
[[ $EUID == 0 ]] || { echo 'Run with sudo' >&2;exit 1; }
mode=${1:-}
[[ $mode == --preflight || $mode == --rehearse || $mode == --apply ]] ||
 { echo 'usage: --preflight|--rehearse|--apply' >&2;exit 1; }
exec 8>/run/lock/hollowgate-note-image-actions-release.lock
flock -n 8 || { echo 'Another Note image actions release is running' >&2;exit 1; }
bash "$ROOT/release-note-image-actions.sh" --preflight
bash "$ROOT/release-functional-ui.sh" --preflight
[[ $mode != --preflight ]] || exit 0
if [[ $mode == --rehearse ]];then
 bash "$ROOT/release-note-image-actions.sh" --rehearse
 exit 0
fi
bash "$ROOT/release-note-image-actions.sh" --apply
# The new API is backward-compatible with release 21 Notes. If the UI swap
# fails, its own index rollback runs; keep the new read service and SQL/data.
if ! bash "$ROOT/release-functional-ui.sh" --apply;then
 echo 'PARTIAL_RELEASE: UI failed/rolled back; new API/SQL retained. Inspect before retry.' >&2
 exit 1
fi
echo 'NOTE_IMAGE_ACTIONS_RELEASE_OK: API + SQL 046 + frontend 22'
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
