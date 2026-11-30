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
