# Player Schede 38c: visual acceptance FAILED

The player screenshot after 38c shows huge archive cards, placeholder portraits,
truncated names, bare NPC/Monster headings and a mostly empty panel.
Deployment succeeded but the requested original session UI was not delivered.
Do NOT use 38c's successful readiness/tests as visual acceptance.

Root cause: main.tsx mounts ArubaAssignedCharacterPanel inside SlideOverPanel
for players, whereas GM uses ArubaSessionCharactersPanel with compact rows,
portraits, collapsible groups and an adjacent original detail.
Player code rendered EntityCard without portrait props and replaced narrative
detail with a simplified text view.

Local correction in progress (NOT published):
- ArubaAssignedCharacterPanel uses the existing session split CSS, SectionHeader,
  ArubaSessionSheetRow and ArubaSessionSheetPortrait.
- PG/NPC/Monster selection remains reauthorized through the player API.
- Original EntityDetailView renders narrative data read-only; no owner API.
- Detail is embedded in the panel, not another overlay on top of it.
- Character saves remain claimant-only; pending writes awaited on selection.
- Campaign changes clear narrative selection too.

TypeScript and the existing 615 frontend tests passed after initial layout
changes. New player-sheets-layout.test.mjs provides source regression checks;
these are NOT visual proof. Browser comparison, real authorized player
detail/images, narrow width, save/release and revocation tests remain required.
No release package should be prepared or applied until that review passes.
Do not roll back SQL privacy fixes to address a frontend layout failure.

## Candidate 39: local browser review completed, uploaded NOT applied

`browser-player-sheets-layout.mjs` runs the built shipping frontend with
isolated HTTP fixtures. It passed at desktop and 1000px width:
compact row heights, list/detail side by side, original PG/NPC/Monster detail,
sidebar keyboard resize, read-only nonclaimant fields, claimant save to the
specific player endpoint, no forged identity, and clearing a revoked sheet.
No unexpected requests or page errors. This is UI proof, NOT live auth proof.
The first narrow-width test failed because main.tsx used window.innerWidth
without reacting to resize; the new ArubaPlayerSessionSheetsPanel uses the
GM's clamp/preferences/resize handle geometry and the rerun passed.
Screenshots reviewed:
`.local/player-sheets-visual-qa/desktop-pg.png`, `desktop-npc.png`,
`desktop-monster.png`, `narrow.png`.
Full VTT test suite: 617/617; TypeScript clean and build successful.

39 is FRONTEND-ONLY: no API, SQL, settings or data changes.
Only 2 newly hashed JS assets are bundled; baseline assets retained.
Remote package `/home/hgadmin/hg-player-sheets-layout-39`, manifest and bash
syntax verified. Archive SHA-256:
`b264e3fcca42aa830a98eb721d8919b58d2cd6c6afe385f4c4114e48448cdcee`.
Index SHA-256:
`ddb5d71aedc2c8b011c88a87e26f752520d3a0e63075e7d51d5b0b2bc12f3c41`.
Baseline index 38c:
`37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b`.
Operator command:
`sudo bash ~/hg-player-sheets-layout-39/release-player-sheets-layout-39.sh --apply`.
After application, real Vincenzo session acceptance remains required.
