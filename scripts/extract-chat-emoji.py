"""Extract only catalog SVGs from a pinned Twemoji archive, never executable files.
Usage: python scripts/extract-chat-emoji.py <twemoji-v17.0.2.tar.gz>
"""
from pathlib import Path
import hashlib
import json
import re
import sys
import tarfile

root = Path(__file__).resolve().parents[1]
target = root / "src/assets/chat-emoji"
if target.exists():
    raise SystemExit("Emoji assets already exist; do not overwrite")
catalog = (root / "src/data/emojiData.ts").read_text(encoding="utf8")
chars = re.findall(r"^\s+\['([^']+)',", catalog, re.M)
archive = Path(sys.argv[1])
with tarfile.open(archive, "r:gz") as tar:
    members = {Path(m.name).stem: m for m in tar.getmembers()
               if "/assets/svg/" in m.name and m.isfile() and m.name.endswith(".svg")}
    mapping = {}
    assets = {}
    for char in chars:
        points = [f"{ord(cp):x}" for cp in char]
        candidates = ["-".join(points), "-".join(p for p in points if p != "fe0f")]
        key = next((key for key in candidates if key in members), None)
        if not key:
            continue  # Future/draft emoji: not offered without a real graphic.
        data = tar.extractfile(members[key]).read()
        if len(data) > 100000 or not data.lstrip().startswith(b"<svg"):
            raise SystemExit("Unexpected SVG: " + key)
        if re.search(rb"<script|\bon\w+\s*=|(?:href|src)\s*=\s*[\"'](?:https?:|//|data:|javascript:)", data, re.I):
            raise SystemExit("External/active SVG content: " + key)
        mapping[char] = key
        assets[key] = data
    target.mkdir(parents=True)
    for key, data in assets.items():
        (target / (key + ".svg")).write_bytes(data)
    for name in ["LICENSE-GRAPHICS"]:
        member = next(m for m in tar.getmembers() if m.name.endswith("/" + name))
        data = tar.extractfile(member).read()
        (target / name).write_bytes(b"\n".join(line.rstrip() for line in data.splitlines()) + b"\n")
(root / "src/data/chatEmojiManifest.json").write_bytes(
    (json.dumps(mapping, ensure_ascii=False, indent=2) + "\n").encode("utf8"))
(target / "ATTRIBUTION.md").write_bytes((
    "# Twemoji graphics\n\nCopyright Twitter, Inc. and other contributors.\n"
    "Twemoji v17.0.2 — https://github.com/jdecked/twemoji/tree/v17.0.2\n"
    "Graphics licensed under CC BY 4.0 (see LICENSE-GRAPHICS).\n"
    "https://creativecommons.org/licenses/by/4.0/\n\n"
    "Unmodified SVGs, selected from the project's emoji catalog.\n"
    f"Source archive SHA-256: `{hashlib.sha256(archive.read_bytes()).hexdigest()}`.\n"
    ).encode("utf8"))
print(json.dumps({"catalog": len(chars), "supported": len(mapping),
                  "uniqueAssets": len(assets), "bytes": sum(map(len, assets.values()))}))
