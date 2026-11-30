# Chat corrections — 2026-11-30

## Scope

- Presence banner has a fixed-height counter, no alternating loading/empty text.
- Aruba presence derives from authenticated directory requests after the SQL
  membership check, not from the list of registered campaign members.
  A session heartbeat runs every 10 seconds even with Dadi/Note selected.
  Presence expires after 30 seconds of silence; duplicate tabs count once.
  State is bounded to 10,000 entries in API process memory and is not persisted.
  Restarting the API clears it; this implementation assumes the current single
  API instance, not a load-balanced cluster. Logout/closing a tab is reflected
  within the expiry window, not instantaneously.
- Public chat refreshes every three seconds while visible, without overlapping
  requests or toggling the initial-loading layout. Scope cleanup ignores late
  responses and cancels its interval; visibility return refreshes immediately.
- Card action trigger is absolutely positioned inside the upper-right corner,
  including roll cards. Text reserves space even before hover.
- Delete menu follows actor/owner rules (player: own posts, GM: all). PostgreSQL
  remains authoritative. Failed deletion no longer removes a post optimistically.
  Secret local rolls do not require a persisted chat row for local removal.
- Emoji graphics use local hashed SVGs, pinned Twemoji v17.0.2, with attribution
  and graphics license included. 1,914 catalog entries have a graphic; nine
  draft/unsupported entries are omitted from picker/search/recent results.
  Existing text remains unchanged in storage. Known unsupported characters
  render a readable name instead of a missing-font box.
  Graphics total 3,666,961 bytes shared by every user/campaign, no per-user copy.
  Picker, chat text, quotes and reaction badges use the same renderer.

## Deployment and acceptance

The presence/emoji/refresh changes require deploying the candidate frontend AND
API (`campaign-chat-service.mjs` plus `chat-presence.mjs`). A frontend-only
deployment cannot supply authoritative Aruba online flags.
No database migration, password change, Supabase runtime, or feature-flag
activation is part of these corrections.

Previous frontend-only presence cleanup was released as 28 and checked in the
browser with a stable header. Release 29's card placement is separate from the
new API presence implementation. A commit or push is NOT a production release.
The new combined changes still need real two-session Aruba acceptance after
controlled deployment.

## Checks before commit

- Full current working-tree suites: 338 API tests and 605 frontend tests pass.
- Root TypeScript check passes.
- Nine focused tests run against an export of exactly the staged Git index pass.
- The same staged-index export builds independently of unstaged Notes/Custom
  changes (using the installed dependencies, without changing package locks).
- Earlier Custom browser rehearsal with mock HTTP passed including 3D; this is
  not an acceptance test for the new presence implementation on Aruba.
- The shipping bundle was also exercised with Playwright against an isolated
  mock API: the online counter rendered `1` from an `isOnline` participant,
  the card menu/quote flow worked, and no console or unknown-request errors
  remained.

## Release 30 candidate

- Immutable package: `hg-chat-corrections-30`.
- Frontend baseline live: `3a0ac135c628b986b40fb56fa40241f80a4a8bcd10680169f9691329855f702b`
  (`index-CasoYErr.js`, release 29).
- Frontend candidate: `dadb503c0002e51696119d099b53e6fd74098a0b1731b866a924c71e9565b34b`
  (`index-CRcfKpLu.js`), 1,886 local assets including the bundled emoji SVGs.
  The open chat re-reads the authorized directory every 10 seconds, so the
  online counter also repaints when another participant connects.
- API overlay from live `hollowgate-api:custom-dice-27`: only
  `campaign-chat-service.mjs` (presence observation) and new
  `chat-presence.mjs`. `index.mjs` and `auth-http.mjs` are deliberately not
  replaced.
- No SQL, no environment/feature-flag change, no database write.
- Archive SHA-256: `12c8954b5a803576346edfba7522f5f8e5c6ccdb3f8b874b852a4e52528046fa`.
- Manifest SHA-256: `567c2b1b898071a19ab25a5f4a8baf451e7ec5ee9ecee5e9528c71a6079c8ad1`.
- Uploaded and checksum-verified at `/home/hgadmin/hg-chat-corrections-30.tar.gz`;
  extracted package passes `sha256sum --check` and `bash -n` remotely.

## Production release 30

- Operator reported `CHAT_CORRECTIONS_PREFLIGHT_OK` followed by
  `CHAT_CORRECTIONS_RELEASE_OK` at 2026-11-30 15:28:43 UTC, with backup
  `/opt/hollowgate/backups/20261130-chat-corrections-30`.
- The immutable server copy omitted initialization of `BACKUP`. The operator
  supplied `BACKUP=/opt/hollowgate/backups/20261130-chat-corrections-30` via
  `sudo env` for `--apply`. The tracked script now initializes it, but the
  frozen server copy is unchanged; use the explicit environment variable for
  any rollback of this release.
- A transient HTTP 502 occurred during API restart. Subsequent read-only
  checks returned `/ready` 200 (`database: ready`), unauthenticated chat
  participants 401, public index SHA-256
  `dadb503c0002e51696119d099b53e6fd74098a0b1731b866a924c71e9565b34b`,
  and HTTP 200 for `index-CRcfKpLu.js` and `index-BrZimaSR.css`.
- This confirms publication and basic health, **not** two-session acceptance.
  Presence/TTL, live 3-second refresh, delete permissions and visual details
  remain unverified with two real accounts.
