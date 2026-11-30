# GM/member Notes hotfix 34

The owner-only restriction was removed in 32, but the replacement member
predicate made GM Notes unavailable on the live GM session when its owner
membership was not listed. The hotfix grants the panel to the campaign owner
**or** an authenticated campaign member with the player role. API/SQL
visibility and write authorization remain unchanged.

- Baseline release-33 index SHA-256:
  `934eb5007f03296cf753dc7a49bb7fa7173cd83cdb07233da180cde7a7cd0ae6`.
- Candidate index SHA-256:
  `4837b2eedc0b4cf236684eed0319f47bca7628e28bfdb0222ea392532270216c`.
- Candidate JS:
  `index-member-notes-a0332c5996747b11.js`, SHA-256
  `a0332c5996747b1120299551c2c8ed86f5d20d8e27f84c2939f3195bb4534ee1`.
- The source release-33 JS has exactly one replacement of the Notes gate;
  other JS bytes and existing CSS remain unchanged. `node --check` passes.
- Package SHA-256:
  `01a821a470bfd31d2812e099be0667c21031f275cb0cc1c1441b383695d836cb`.
- The operator reported `MEMBER_NOTES_34_PREFLIGHT_OK` and
  `MEMBER_NOTES_34_RELEASE_OK`; backup
  `/opt/hollowgate/backups/20261130-member-notes-34`.
- Read-only public check: candidate index hash, JS HTTP 200, `/ready`
  database ready.
- GM browser refreshed to release-34 JS; Notes button enabled and existing
  Notes loaded (1 GM note, 6 campaign notes) without modifying data.

**Still pending:** authenticated player Notes visibility/privacy, 3D reroll,
shared quick-roll history, private-chat loading stability, compact-card
visual acceptance, and Custom images under the released 34 bundle.
