"""Prepare a private session-capable Caddy candidate; never edit the input.

The resulting file is for the loopback-only staging edge, not the public
gateway. An operator must separately check the VPS and deploy it manually.
"""
import sys
import re
from pathlib import Path

ORIGINAL = (
    "  @vttAPI path /vtt/bootstrap /vtt/campaigns /vtt/campaigns/* "
    "/vtt/characters /vtt/characters/* /vtt/campaign-invites/preview "
    "/vtt/campaign-invites/join /vtt/player-campaigns /vtt/player-characters "
    "/vtt/player-characters/* /vtt/character-availability "
    "/vtt/character-availability/* /vtt/character-assignments "
    "/vtt/character-assignments/*"
)
CANDIDATE = """  # The private edge authenticates every non-diagnostic request first.
  # VTT assets remain files; all other /vtt/* routes reach the API, including
  # authenticated WebSocket signaling, SSE and temporary TURN credentials.
  @vttAPI {
    path /vtt/*
    not path /vtt/ /vtt/assets/*
  }"""
# The Session shows authenticated chat/Note images via blob: URLs, stores
# several media surfaces as data: images, and allows HTTPS chapter/news media.
# Keep every other CSP directive as strict as the private staging edge.
ORIGINAL_CSP = "img-src 'self'; font-src 'self'; upgrade-insecure-requests"
CANDIDATE_CSP = "img-src 'self' blob: data: https:; font-src 'self'; upgrade-insecure-requests"


def prepare(source: str) -> str:
    if source.count("staging.hollowgate.quest {") != 1:
        raise ValueError("Expected one isolated staging site")
    if "www.hollowgate.quest" in source or re.search(r"^hollowgate\.quest\s*\{", source, re.M):
        raise ValueError("Refusing shared public gateway")
    prerequisites = (
        'not path /health /ready',
        'basic_auth @private bcrypt "Hollowgate Aruba - Private Trial"',
        'reverse_proxy aruba-auth-staging:3000',
        'handle_path /vtt/*',
    )
    for required in prerequisites:
        if required not in source:
            raise ValueError(f"Missing private-edge prerequisite: {required}")
    if source.count(ORIGINAL) != 1 or CANDIDATE in source:
        raise ValueError("Unexpected or already changed VTT matcher")
    if source.count(ORIGINAL_CSP) != 1 or CANDIDATE_CSP in source:
        raise ValueError("Unexpected or already changed Content-Security-Policy")
    prepared = source.replace(ORIGINAL, CANDIDATE)
    return prepared.replace(ORIGINAL_CSP, CANDIDATE_CSP)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: prepare-isolated-session-gateway.py INPUT NEW_OUTPUT")
    old, new = map(Path, sys.argv[1:])
    if new.exists() or new.is_symlink() or old.resolve() == new.resolve():
        raise SystemExit("Refusing to overwrite an existing gateway")
    raw = old.read_bytes()
    if b"\r" in raw:
        raise SystemExit("Unexpected line endings")
    new.write_bytes(prepare(raw.decode("utf-8")).encode("utf-8"))
