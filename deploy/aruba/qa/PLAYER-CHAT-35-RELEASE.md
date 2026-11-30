# Player Chat/Notes/Schede candidate 35

## Reported on release 34

- Vincenzo: Notes disabled; Schede click does not open a visible panel.
- Quick-roll drawer shows only own rolls and newest first instead of bottom.
- Private messages work, but the right-rail Chat icon lacks an unread dot.
- Private unread count atop a portrait overlaps the online counter.

An already-open browser tab retains its prior JS until a full reload; the
reported quick-roll behavior may reflect this. Two-session live acceptance
must confirm that both browsers actually loaded the new asset.

## Candidate

- Notes gate: use only the authenticated owned/joined campaign selection and
  enabled Notes capabilities; API/SQL still authorize every Note individually.
- Player Schede: the authorized assigned-character panel mounts in a visible
  SlideOverPanel on both session and map views; no authorization bypass.
- Quick-roll drawer: public rolls are read from the existing authorized chat
  API, and results display oldest to newest (latest at bottom).
- Right-rail Chat unread dot: poll private inbox for the authenticated user,
  recheck after a private thread is seen, clear on scope change.
- Portrait count gets top space and foreground stacking.

Frontend-only build over release 34. No SQL/API/flag/database changes.

- Baseline index SHA-256:
  `4837b2eedc0b4cf236684eed0319f47bca7628e28bfdb0222ea392532270216c`.
- Candidate index SHA-256:
  `ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c`
  (`index-BwF4zl2H.js`, `index-Bc96x22N.css`).
- Archive SHA-256:
  `5c14d49ea7b44f498728a485b5235615250f320b55b6d5453ae6c56443479661`.
- Manifest SHA-256:
  `101c87792b60259c1e6f2fe16cf3d10a4049553926db0efaff1d5c30eeb81004`.
- 1,886 assets; remote checksum and shell syntax verified.
- Root TypeScript, Vite build, 612 frontend tests and isolated Custom
  browser fixture (including 3D) passed. These do not replace the live
  player/GM acceptance.

Operator apply:

```bash
cd ~ && sudo bash hg-player-chat-35/release-player-chat-35.sh --apply
```

Rollback to release 34:

```bash
sudo bash /opt/hollowgate/releases/hg-player-chat-35/release-player-chat-35.sh --rollback
```

Do not repeat apply after a failure. Verify Notes/Schede with Vincenzo and
private unread/quick-roll chronology after reloading **both** browsers.
