# Member Notes 32 — incremental production candidate

Release 31 is blocked because its isolated build omits Custom features already
published in release 30. Release 32 changes **only** the owner-only Notes gate
in the exact release-30 JavaScript. Its source expression becomes an
authenticated membership check against the current campaign; the API still
authorizes every individual Note read/write and privacy rule.

- Release-30 JS: `index-CRcfKpLu.js`, SHA-256
  `4ed0c26621fe547944a39cabd53de60b68c82f20a19b6b65acac5f0fa5e76af5`.
- The single minified expression replacement is checked for exactly one
  occurrence. All other bytes of that JS remain unchanged; `node --check`
  passes. The existing CSS and all other assets remain unmodified.
- Candidate JS: `index-member-notes-ae1c8dec6fa468d2.js`, SHA-256
  `ae1c8dec6fa468d2cf5a4ec1a43798b189b16d9a60c11fd189f83fd30563e71c`.
- Candidate index: SHA-256
  `abfcccb889ef6660d11f9b4002bd79e8d70f48146442f62fc3c31045954e0bf9`.
- Archive SHA-256:
  `3c176bd4893770763b552ac31375ea4a8368b49807730c2cd3b45369547e3466`.
- Uploaded to `/home/hgadmin/hg-member-notes-32`; remote checksum and
  `bash -n` pass.

## Applied

The operator reported `MEMBER_NOTES_32_PREFLIGHT_OK` and
`MEMBER_NOTES_32_RELEASE_OK` with backup
`/opt/hollowgate/backups/20261130-member-notes-32`.
Independent public read-only checks confirmed index SHA-256
`abfcccb889ef6660d11f9b4002bd79e8d70f48146442f62fc3c31045954e0bf9`,
HTTP 200 for `index-member-notes-ae1c8dec6fa468d2.js`, unchanged
`index-BrZimaSR.css` and `/ready` reporting `database: ready`.
Player Notes and private visibility still require live two-session acceptance.

Operator:

```bash
cd ~ && sudo bash hg-member-notes-32/release-member-notes-32.sh --apply
```

Do not repeat `--apply` now that the release has succeeded.
Rollback uses `sudo bash /opt/hollowgate/releases/hg-member-notes-32/release-member-notes-32.sh --rollback`.
The script does not touch SQL, API, feature flags, or stored images.

This incremental release does **not** include the compact roll cards, 3D
reroll, shared quick-roll history or private-chat flicker fixes. These need a
separate candidate retaining all of release 30's uncommitted Custom source.
Player Notes and visibility need acceptance with separate GM/player sessions.
