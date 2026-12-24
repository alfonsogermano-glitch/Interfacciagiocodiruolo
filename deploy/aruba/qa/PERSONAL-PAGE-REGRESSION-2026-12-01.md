# Global Personaggi regression — local correction, NOT deployed

User confirmed Vincenzo has not created a PG. No missing-PG recovery or ownership
reconstruction is needed. The current task is personal creation outside campaign.

## Exact regression cause

main.tsx mounted ArubaAssignedCharacterPanel on global Personaggi as well as
session Schede. The 39 layout correction modified that shared component and
therefore changed both routes; the global regression was not covered by tests.
Screenshot confirms a campaign-scoped list obscures the personal toolbar.

## Local work and browser evidence

- Removed campaign sheet list from global Personaggi; session wrapper unchanged.
- Added personal-vs-session-sheets.test.mjs to enforce route separation.
- Built ORIGINAL MyCharactersPage using HG_CATALOG_CONTRACT=1.
- Extended browser-original-catalog.mjs through all eight original HSC wizard
  steps and one player-owned logical-character POST with no campaign/owner in
  request. Checked that creation is not automatically campaign assignment.
- Checked original tabs, failed NPC creation retention/retry and canonical-ID edit.
- Exact built HTML is served by fixture routing with strict CSP, to prevent
  host-proxy Adblock360 HTML injections contaminating the UI test. External
  requests remain rejected and checked; app exceptions are not ignored.
- Screenshots `.local/personal-catalog-qa/personal-page.png`, `personal-wizard.png`.
- Same build: browser-player-sheets-layout.mjs passes and full Custom dice
  browser scenario passes. Two ambiguous Chat selectors were scoped to session
  rail rather than masking app errors.
- VTT unit/source suite 619/619 passes.
- These are fixture UI checks, NOT live creation proof.

## Blocking production dependency

Live bootstrap has logicalCharacters=false and no logicalCharacterCatalog/
nativeCatalog capability. Frontend-only activation would produce a working-looking
page with failed saves. Do NOT ship that.
Existing current API index has configureLogicalCharacterCatalog and
configureNativeCatalog startup gates; table existence alone does not prove grants.

Uploaded and checksum/syntax verified:
`~/hg-personal-catalog-rehearsal/rehearse-personal-catalog.sh`.
It creates/restores a disposable clone, uses current API modules and restricted
PG runtime user, probes migration/grant readiness, creates/reads/updates an
unassigned PG under Vincenzo on CLONE ONLY, and checks another actor cannot read
it. Native catalog readiness and a new private NPC are also tested on clone.
Never enables flags or writes source DB. Cleans up clone, retains root-only proof.
Command:
`sudo bash ~/hg-personal-catalog-rehearsal/rehearse-personal-catalog.sh`.
Result received: PERSONAL_CATALOG_REHEARSAL_OK, evidence
`/opt/hollowgate/backups/20261201T153153Z-personal-catalog-rehearsal`.

## Candidate 40 prepared, not applied

Uploaded `~/hg-personal-catalog-40`, full manifest and Bash syntax verified remotely.
Archive `hg-personal-catalog-40-20261201.tar.gz` SHA-256:
`bc375baa346bd4b0a78aebabeef3a0fef1bed588f38c1f75f836b16ec81c84a2`.
One required elevated command:
`sudo bash ~/hg-personal-catalog-40/release-personal-catalog-40.sh --apply`.
Runs candidate image + SQL 048 + permissions/imported NPC regression on a
fresh PostgreSQL clone BEFORE modifying live SQL/API/UI. Backs up original DB,
API flags/image and index, checks baseline and preserves non-catalog flags.
Stops on mismatch; don't blindly retry failures.

Local checks: API 342/342, VTT 619/619, TypeScript, SQL PGlite;
original catalog/player sheets/Custom browser passes. Dedicated Notes browser
passes using HG_E2E_NOTES_ONLY=1 and HG_E2E_SHEET_PARITY=1.
Historical combined Notes test: assignment rejection/move/removal scenario
passes after routing via Menu campagna > Gestione campagna > Schede.
Later combined block still assumes participant management on Home; full combined
suite is NOT claimed passing. No production acceptance claimed.

## Release discipline

Do not rebuild the personal page back into the stub by forgetting the catalog
build flag. Future package metadata must record the flag and regression tests.
Runtime capabilities must gate real transports. Before release, also account for
unpublished local narrative visibility 048/API/UI work: do not accidentally
ship a frontend calling its new PATCH without the matching API/SQL.
Do not enable quarantined native global editor 007, rewrite old imported PGs,
attach personal PG automatically, lose images/Notes, or grant claims by display name.
