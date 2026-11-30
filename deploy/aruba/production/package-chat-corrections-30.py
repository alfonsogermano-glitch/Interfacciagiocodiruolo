"""Build immutable release 30: chat API presence overlay + built frontend.

Does not deploy, connect to the VPS or overwrite existing artifacts.
"""
from pathlib import Path
import hashlib
import json
import shutil
import tarfile

ROOT = Path(__file__).resolve().parents[3]
NAME = "hg-chat-corrections-30"
OUT = ROOT / ".local" / NAME
ARCHIVE = ROOT / ".local" / (NAME + ".tar.gz")
if OUT.exists() or ARCHIVE.exists():
    raise SystemExit("Candidate already exists; inspect it instead of overwriting")

EXPECTED_UI = "dadb503c0002e51696119d099b53e6fd74098a0b1731b866a924c71e9565b34b"
EXPECTED_CHAT = "b32bb1f657f053921e631bbf2dad1c379e9a74a678fe499366cd017bd30abd1d"
EXPECTED_PRESENCE = "3b4099e1353c94b672d60e81b8b039714e0a702628c90c0fb57a938b41adb43e"
EXPECTED_BASE_INDEX = "a28768406f28086f627e80529deb182a17ee606893e5b4949271ec4c0ec4fea9"
EXPECTED_BASE_CHAT = "d2a121ad52824421b6ca5b61ca9f8da0a5647d483cf9029eca25313d0b3bebe1"
EXPECTED_BASE_AUTH = "e0bbbcd0a1b8b1a5c3d2663500edfad159375ccd693b6f35053d2f1b64fee92e"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def text(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value.replace("\r\n", "\n").encode("utf8"))


def copy(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


dist = ROOT / "deploy/aruba/dist/vtt-pilot"
source = ROOT / "apps/aruba-api/src"
base = ROOT / ".local/hg-custom-dice-27/api-overlay/src"
required = [dist / "index.html", dist / "assets", source / "campaign-chat-service.mjs",
            source / "chat-presence.mjs", base / "index.mjs", base / "auth-http.mjs",
            base / "campaign-chat-service.mjs"]
for path in required:
    if not path.exists():
        raise SystemExit("Missing prerequisite: " + str(path))
if digest(dist / "index.html") != EXPECTED_UI:
    raise SystemExit("Unexpected built frontend")
for name, expected in [("campaign-chat-service.mjs", EXPECTED_CHAT),
                       ("chat-presence.mjs", EXPECTED_PRESENCE)]:
    if digest(source / name) != expected:
        raise SystemExit("Unexpected API source: " + name)
for name, expected in [("index.mjs", EXPECTED_BASE_INDEX),
                       ("auth-http.mjs", EXPECTED_BASE_AUTH),
                       ("campaign-chat-service.mjs", EXPECTED_BASE_CHAT)]:
    if digest(base / name) != expected:
        raise SystemExit("Unexpected live base file: " + name)

OUT.mkdir()
copy(dist / "index.html", OUT / "vtt/index.html")
shutil.copytree(dist / "assets", OUT / "vtt/assets")
for name in ["campaign-chat-service.mjs", "chat-presence.mjs"]:
    copy(source / name, OUT / f"api-overlay/src/{name}")
text(OUT / "api-overlay/Dockerfile",
     "ARG HG_BASE_IMAGE=hollowgate-api:custom-dice-27\n"
     "FROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n")
text(OUT / "API-BASELINE.SHA256SUMS", "".join(
    f"{expected}  src/{name}\n" for name, expected in [
        ("index.mjs", EXPECTED_BASE_INDEX),
        ("auth-http.mjs", EXPECTED_BASE_AUTH),
        ("campaign-chat-service.mjs", EXPECTED_BASE_CHAT),
    ]))
text(OUT / "API-NEW-FILES", "src/chat-presence.mjs\n")
text(OUT / "RELEASE.json", json.dumps({
    "id": "20261130-chat-corrections-30",
    "frontendBaselineSha256": "3a0ac135c628b986b40fb56fa40241f80a4a8bcd10680169f9691329855f702b",
    "frontendCandidateSha256": EXPECTED_UI,
    "apiBaseImage": "hollowgate-api:custom-dice-27",
    "apiOverlay": ["campaign-chat-service.mjs", "chat-presence.mjs"],
    "apiBaseline": {
        "index.mjs": EXPECTED_BASE_INDEX,
        "auth-http.mjs": EXPECTED_BASE_AUTH,
        "campaign-chat-service.mjs": EXPECTED_BASE_CHAT,
    },
    "scope": "Presence, 3s chat refresh, local emoji, deletion permissions, card menu/tooltips/watermark",
    "databaseChanges": False,
    "featureFlagChanges": False,
}, indent=2) + "\n")
for path in ["production/release-chat-corrections-30.sh",
             "production/CHAT-CORRECTIONS-30-RUNBOOK.md"]:
    source_path = ROOT / "deploy/aruba" / path
    text(OUT / source_path.name, source_path.read_text(encoding="utf8"))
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
                  "frontendSha256": digest(OUT / "vtt/index.html"),
                  "assets": len(list((OUT / "vtt/assets").iterdir()))}))
