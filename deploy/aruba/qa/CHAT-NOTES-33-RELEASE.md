# Chat/Notes frontend 33

The release 31 worktree derived from tracked files is **not** deployable: it
omits Custom features present in release 30. Release 33 instead packages
the current full frontend working tree, preserving those Custom components.
It is a frontend-only overlay on release 32; API, SQL, flags and stored images
are unchanged.

- Baseline index: `abfcccb889ef6660d11f9b4002bd79e8d70f48146442f62fc3c31045954e0bf9`
  (member Notes 32).
- Candidate index: `934eb5007f03296cf753dc7a49bb7fa7173cd83cdb07233da180cde7a7cd0ae6`
  (`index-notPeGWr.js`, `index-Bc96x22N.css`).
- Package SHA-256: `11b33cc45344b8ceab90e58ed4ad36823cea5d26d9b524fff49bfabf907591e1`.
- Manifest SHA-256: `7eaa667413b49a7212220bea37216320e2cc3c550fdea0561d04ee2ca722b478`.
- 1,886 frontend assets.
- Checks: 338 API tests, 611 frontend tests, root TypeScript and Vite build
  pass. Isolated browser Custom exercise (including 3D) passes. The broad
  browser Notes fixture times out on the portrait-image editor with both the
  release-30 bundle and this candidate; it is **not** evidence of new parity.

The package contains source-derived frontend changes beyond the chat subset:
current Custom/Notes/UI work in the working tree. It must not be represented
as a narrow chat-only commit. A controlled index rollback is available:

```bash
sudo bash /opt/hollowgate/releases/hg-chat-notes-33/release-chat-notes-33.sh --rollback
```

After operator apply, verify real player/GM Notes visibility and permissions,
3D reroll, cross-user quick-roll history, private chat stability and Custom
images. Passing local fixtures or release checks alone is not acceptance.

## Production status and hotfix

The operator reported `CHAT_NOTES_33_PREFLIGHT_OK` and
`CHAT_NOTES_33_RELEASE_OK`, backup
`/opt/hollowgate/backups/20261130-chat-notes-33`. Read-only public checks
confirmed candidate index SHA-256, HTTP 200 for both JS and CSS, `/ready`
database ready, and unauthenticated chat directory HTTP 401.

Live browser inspection then found the GM Notes button disabled: the member
predicate did not include the campaign owner when owner membership was
absent. Release 34 corrects **only** that gate atop release 33. Do not regard
33 alone as the accepted final Notes build.
