# Chat and member Notes candidate 31 — NOT APPROVED FOR DEPLOYMENT

The isolated worktree based on commit `6d73dfff` passed TypeScript, a Vite
build and 560 frontend tests (one skipped). Its build is **not** a safe
successor to the production release 30: release 30 was built from additional
uncommitted Custom/Notes source, and the isolated candidate lacks part of
that functionality. Passing tests on the older tracked tree does not prove
that it preserves the live Custom dice experience.

The candidate archive was uploaded and checksum-verified but **never applied**.
Its copies on the VPS were renamed to
`/home/hgadmin/hg-chat-notes-31-DO-NOT-APPLY` and
`/home/hgadmin/hg-chat-notes-31-DO-NOT-APPLY.tar.gz`.
No root release directory, live index, API image, SQL or flags were changed
by this attempt.

The player Notes button is blocked in `main.tsx` by the owner-only predicate.
The candidate uses authenticated campaign membership instead; server/SQL
must still enforce each Note's visibility and write permissions. This change,
the compact chat card, synchronized public quick-roll history, 3D reroll
bridge and private-chat loading fix require a new candidate that starts from
the **actual release 30 source state** and proves Custom parity before apply.
