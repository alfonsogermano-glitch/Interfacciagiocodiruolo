"""Immutable release 27: reviewed API overlay + rehearsed SQL + built UI.

Does not deploy, connect to the VPS or overwrite existing artifacts.
"""
from pathlib import Path
import hashlib
import json
import shutil
import tarfile

ROOT = Path(__file__).resolve().parents[3]
NAME = "hg-custom-dice-27"
OUT = ROOT / ".local" / NAME
ARCHIVE = ROOT / ".local" / (NAME + ".tar.gz")
if OUT.exists() or ARCHIVE.exists():
    raise SystemExit("Candidate already exists; inspect it instead of overwriting")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def text(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value.replace("\r\n", "\n").encode("utf8"))


def copy(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


baseline_ui = ROOT / ".local/hg-note-image-fixes-26/vtt/index.html"
baseline_22 = ROOT / ".local/hg-note-image-actions-22/api-overlay/src"
baseline_release = ROOT / ".local/release/hollowgate-aruba-production/apps/aruba-api/src"
dist = ROOT / "deploy/aruba/dist/vtt-pilot"
existing = {
    "index": baseline_22 / "index.mjs",
    "auth-http": baseline_22 / "auth-http.mjs",
    "dice-formula-service": baseline_release / "dice-formula-service.mjs",
    "campaign-chat-service": baseline_release / "campaign-chat-service.mjs",
}
new = ["custom-die-contract", "custom-die-service", "dice-library-core-gate",
       "dice-library-service", "dice-face-reference", "dice-face-image-service"]
if digest(baseline_ui) != "3c54dd5e8f7e1f8fecd37972e2f49c0bb2afe18d29f1f620e614f970894e197d":
    raise SystemExit("Unexpected release 26 UI baseline")
required = [dist / "index.html", *existing.values(), baseline_22 / "note-image-raster.mjs",
            *[ROOT / f"apps/aruba-api/src/{name}.mjs" for name in [*existing, *new]]]
for source in required:
    if not source.is_file():
        raise SystemExit("Missing prerequisite: " + str(source))
if digest(ROOT / "apps/aruba-api/src/note-image-raster.mjs") != digest(baseline_22 / "note-image-raster.mjs"):
    raise SystemExit("Unreviewed Note raster change must not enter this overlay")
sql_names = ["002_custom_dice_core", "003_custom_dice_library_folders", "004_custom_dice_face_storage",
             "005_published_dice_faces", "006_note_dice_face_references"]
proof = ROOT / ".local/custom-dice-rehearsal-8cdfd990a9b2eb5b/SHA256SUMS"
proof_text = proof.read_text(encoding="utf8")
sql_files = []
for name in sql_names:
    source = ROOT / f"deploy/aruba/sql/dice/{name}.sql"
    value = source.read_text(encoding="utf8").replace("\r\n", "\n")
    checksum = hashlib.sha256(value.encode("utf8")).hexdigest()
    if f"{checksum}  {name}.sql\n" not in proof_text:
        raise SystemExit("SQL differs from the successful operator rehearsal: " + name)
    sql_files.append((name + ".sql", value))
OUT.mkdir()
copy(dist / "index.html", OUT / "vtt/index.html")
shutil.copytree(dist / "assets", OUT / "vtt/assets")
for name in [*existing, *new]:
    copy(ROOT / f"apps/aruba-api/src/{name}.mjs", OUT / f"api-overlay/src/{name}.mjs")
text(OUT / "api-overlay/Dockerfile",
     "ARG HG_BASE_IMAGE=hollowgate-api:custom-dice-27-baseline\n"
     "FROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n")
text(OUT / "API-BASELINE.SHA256SUMS", "".join(
    f"{digest(path)}  src/{name}.mjs\n" for name, path in existing.items()) +
    f"{digest(baseline_22 / 'note-image-raster.mjs')}  src/note-image-raster.mjs\n")
text(OUT / "API-NEW-FILES", "".join(f"src/{name}.mjs\n" for name in new))
combined = ["-- Same reviewed SQL, applied in ONE source-database transaction.",
            "BEGIN;", "SET LOCAL lock_timeout='15s';", "SET LOCAL statement_timeout='120s';",
            "SELECT pg_advisory_xact_lock(702511270047::bigint);"]
for filename, value in sql_files:
    text(OUT / filename, value)
    lines = value.splitlines()
    start = lines.index("BEGIN;")
    if lines[-1].strip() != "COMMIT;":
        raise SystemExit("Unexpected SQL transaction envelope: " + filename)
    del lines[-1]
    del lines[start]
    combined += ["-- " + filename, *lines]
combined += ["COMMIT;", ""]
text(OUT / "custom-dice-all.sql", "\n".join(combined))
for path in [
    "production/release-custom-dice.sh", "production/rehearse-custom-dice-clone.sh",
    "production/custom-dice-clone-concurrency.sh", "production/custom-dice-candidate-qa.py",
    "qa/custom-dice-clone.sql", "qa/custom-dice-api-smoke.mjs",
    "production/CUSTOM-DICE-27-RUNBOOK.md",
]:
    source = ROOT / "deploy/aruba" / path
    text(OUT / source.name, source.read_text(encoding="utf8"))
text(OUT / "RELEASE.json", json.dumps({
    "id": "20261128-custom-dice-27", "frontendBaselineSha256": digest(baseline_ui),
    "frontendCandidateSha256": digest(dist / "index.html"),
    "operatorRehearsal": "/opt/hollowgate/backups/20261128T181657Z-custom-dice-rehearsal",
    "rehearsedSqlManifestSha256": hashlib.sha256(proof.read_bytes()).hexdigest(),
    "scope": "Native private Custom dice and face images; no historical/global catalog import",
}, indent=2) + "\n")
text(OUT / "SHA256SUMS", "".join(
    f"{digest(path)}  {path.relative_to(OUT).as_posix()}\n"
    for path in sorted(OUT.rglob("*")) if path.is_file()))
with tarfile.open(ARCHIVE, "w:gz") as tar:
    for path in sorted(OUT.rglob("*")):
        if not path.is_file():
            continue
        info = tar.gettarinfo(str(path), arcname=NAME + "/" + path.relative_to(OUT).as_posix())
        info.uid = info.gid = 0
        info.uname = info.gname = "root"
        info.mode = 0o600
        with path.open("rb") as stream:
            tar.addfile(info, stream)
print(json.dumps({"archive": str(ARCHIVE), "sha256": digest(ARCHIVE),
                  "manifestSha256": digest(OUT / "SHA256SUMS"),
                  "frontendSha256": digest(OUT / "vtt/index.html")}))
