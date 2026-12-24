# Personal PG media and campaign assignment — separate incidents, acceptance open

## Live baseline

User applied 40b successfully. Evidence:
`/opt/hollowgate/backups/20261201-personal-catalog-40b`.
40 failed in clone QA due to image USER differing from effective Compose USER.
40b explicitly inherited live user/groups. Never retry or overwrite failed 40.

Vincenzo created `vincenzo test`; attempted attachment to La scuola degli Orrori
returned 409. Locally reproduced SQL 039 `projection_required` under restricted
runtime role with a freshly created player-owned PG and active campaign membership.
Rejected request left character and membership unchanged. This is NOT a fix.

## Assignment still NOT implemented

SQL 039 requires physical owner anchor to match target GM, whereas personal
creation correctly stores owner/logical owner as player. Do not remove the guard
or simply reassign owner_id: owner/campaign-based media, Note, claims, player
projections, assignment-map validation and revocation would be inconsistent.
Required acceptance: personal-to-other-GM attachment, campaign GM/player sheet
reads and editing, detach, revocation, unauthorized/cross-campaign reads/writes,
and unchanged personal ownership/media/Note. No live assignment workaround done.

## Media candidate 41 (uploaded, NOT applied)

Cause: EntityDetailView's image tab still mapped to disabled adapter; existing
GM portrait transport requires a campaign. Personal media must not require one.

- New SQL 049 stores portrait/source/cover against canonical character ID,
  independent from campaign, with logical-owner-only access and no table grants.
- Media CAS revisions separate from sheet revision; archive blocks access.
- Source/cropped portrait commit in ONE SQL statement; conflict rolls back both.
- Startup detects all media SQL/grants before exposing this transport; old
  databases retain disabled tab rather than issue writes to nonexistent SQL.
- New cookie-bound /catalog/logical-characters/:id/media routes enforce Origin
  on PUT, reject forged query context, bound body, validate image signature/size.
  Content responses are private/no-store/Vary Cookie.
- Reuse ORIGINAL ImageCropCore with Aruba transport. Photo source never sent to
  shared storage or embedded in sheet JSON. Original cards reload authenticated
  media references from catalog metadata after page reload.
- Existing campaign-specific media editors remain separate.
- Native PNG/Monster personal media and shared collection editing are NOT enabled.

Local checks: API 343/343, VTT 619/619, TypeScript clean, PGlite SQL/CAS/privacy/
atomic rollback/archive tests; original-catalog Chromium now completes PG
creation, original cropper upload, combined source/crop save and portrait after
reload. Separate player-sheet, Custom dice and Notes-only browser tests pass.
These are local fixtures, NOT real-user production acceptance.

Bundle on VPS: `~/hg-personal-media-41`. Manifest + Bash syntax verified remotely.
Archive SHA-256:
`ab2a248dcdd8f3360f9b524fe677a9d25a689dea1aed1010480f78d10ff905df`.
Command:
`sudo bash ~/hg-personal-media-41/release-personal-media-41.sh --apply`.
Runs candidate modules with live OS identity and restricted PostgreSQL user on a
fresh clone BEFORE live SQL/API/UI. Includes real PostgreSQL image atomicity,
owner isolation, unchanged Note/sheet, metadata/startup gate and archive checks.
Preserves effective live environment, including 40b catalog flags.
Stops on baseline mismatch and keeps previous archives/backup evidence.

Real-user acceptance needed after successful install: Vincenzo uploads photo
on the unassigned PG, adjusts crop, reloads and reopens original source; denied
or conflicting save must not pretend success. No production photo or assignment
has been changed by the agent.

## 41 preflight stopped; superseded by packaging-only 41b

User's 41 attempt stopped at startup-module baseline checksum, before backup
creation, build, clone or live SQL/API/UI changes. The error footer naming the
backup directory does NOT prove that directory was created.

User exported the live startup module via Docker cp. Agent downloaded exact bytes.
Observed SHA-256:
`c89ee01df43c80dc8dee4f9970cda14e7f748c8825b41ee055ec84f348211694`.
Comparison confirmed only whitespace differed from reconstructed baseline.
Never disable checksum enforcement or assume git HEAD equals the deployed file.

Uploaded separate `~/hg-personal-media-41b`. Candidate API overlay and frontend
verified byte-identical to frozen 41 with remote recursive diff. SQL/smoke copied
from frozen 41, not rebuilt. Full manifest/Bash syntax verified; observed baseline
copy byte-compared remotely against the user-exported live file.
41 archive and frozen root bundle remain unchanged.

41b archive SHA-256:
`5423e61dc454df50116e8346dd3cf23bef18d4c936d357674c8833194542c12b`.
Replacement command:
`sudo bash ~/hg-personal-media-41b/release-personal-media-41b.sh --apply`.
NOT YET APPLIED. Does not fix campaign assignment.

## 41b applied, but user wizard photo path still broken — acceptance FAILED

User reported PERSONAL_MEDIA_41B_RELEASE_OK, backup
`/opt/hollowgate/backups/20261201-personal-media-41b`.
This proves installer/clone checks only, NOT full user flow.
User screenshot shows ORIGINAL CharacterCreationWizard step 6 overlay
`Immagini ancora da migrare`: Vite still aliased that wizard's
ImageCropUploadModal to ArubaImagePending.tsx. Earlier browser test uploaded
only in detail AFTER saving a PG. The agent omitted the reported wizard path.
Do not tell user to reload or declare photos solved from readiness.

### New LOCAL-only correction (not bundled/published)

- Wizard crop modal maps to ORIGINAL ImageCropUploadModal with an Aruba draft
  adapter; source/crop previews stay browser-local until character confirmation.
  Bootstrap capability gates this new path when SQL 050 is absent.
- Original CharacterCreationWizard now AWAITS onAdd and retains the draft with
  visible error on rejection; previously it closed immediately despite async
  save failures. Submission latch and disabled fieldset prevent double saves.
- SQL 050 + media service atomically create/update character and source/portrait/
  cover, with actor-bound idempotent request IDs for retries. Rollback includes
  character creation/update if any media fails. No early placeholder PG creation.
- Browser test now exercises step 6 photo AND cover, confirms no early API writes,
  simulates rejected final save, retries preserved draft, opens saved portrait,
  edits it and reloads original personal list. Fixture test passes.
- PGlite verifies create/update/media rollback, original ID on retry, forged
  owner rejection, unchanged private fields and separate media CAS. Passed.
- API 343/343, VTT 621/621, TypeScript and build pass locally.
- No new release or sudo command prepared. SQL 050 is LOCAL ONLY. Assignment
  still unimplemented; do not present this as resolving both incidents.
- `deploy/aruba/dist/vtt-pilot` now contains the new LOCAL wizard candidate,
  NOT the live 41b frontend. Keep frozen 41/41b artifacts unchanged.

## 42b complete-flow release — APPLIED, live acceptance still open

Bundle: `.local/hg-personal-flow-42b`, uploaded to
`/tmp/hg-personal-flow-42b`; remote recursive checksum and Bash syntax verified.
`SHA256SUMS` SHA-256:
`c80f81d649cc2596698c3ea598bfa7b0664074a8931fb58ec2fd3d603aab1ff8`.

Contents:
- SQL 050 atomic wizard PG+portrait/source/cover with actor-bound request IDs.
- SQL 051 explicit `personal_character_campaigns` link, public projection,
  owner CAS, portrait/cover-only campaign media, detach/move/revocation triggers.
- API overlay modules plus an audited patch of the inherited live `index.mjs`.
- New frontend with original wizard step 6 photo/cover and personal campaign
  sheets. No ownership transfer; Note/source/private fields never projected to GM.
- SQL attachment gate defaults OFF. Installer enables it only after candidate API,
  clone rehearsal, production API routes and public UI bytes are verified.
- Rollback restores prior API/UI and disables the shared attachment gate without
  deleting characters, links, Notes or media.

Local verification before upload: API 345/345, VTT 621/621, TypeScript clean,
frontend build clean, PGlite attachment/wizard tests, and browser flows for the
original catalog, player sheets layout and GM/player personal attachment.
These remain fixture tests, not Vincenzo's live acceptance.

Preflight:
`sudo bash /tmp/hg-personal-flow-42b/release-personal-flow-42b.sh --preflight`
returned `PERSONAL_FLOW_42B_PREFLIGHT_OK`.

Apply:
`sudo bash /opt/hollowgate/releases/hg-personal-flow-42b/release-personal-flow-42b.sh --apply`
returned `PERSONAL_FLOW_42B_RELEASE_OK`, backup
`/opt/hollowgate/backups/20261201-personal-flow-42b`. Clone SQL, clone smoke and
full candidate API boot passed before production changes. The installer did not
assign any live PG and did not change ownership.

Independent external verification after release:
- `/ready` returns `{"service":"hollowgate-api","database":"ready"}`.
- Public `/vtt/` SHA-256 is
  `a930e6cb6845924c6ec66969391b1dd9eba60f6aa371fa1da4f1ca4a5f91a9a3`,
  matching the candidate index.
- Public JS chunk `index-BDbgG-u5.js` SHA-256 matches the local candidate; it
  contains `personalCharacterWizardMedia`, `personal-character-sheets` and
  `personalOwnerId`, and no longer contains `Immagini ancora da migrare`.
- Unauthenticated `POST /vtt/catalog/logical-characters/wizard` returns 401.
- Unauthenticated personal campaign sheet route returns 401.
- A transient 502 was printed by the post-deploy readiness curl while the API
  was starting; the retrying readiness check and all subsequent route/hash
  checks passed. It is not treated as proof of user acceptance.

Acceptance remains OPEN. Vincenzo must hard-reload the live site, create a new
personal PG with photo and cover in the original wizard step 6, confirm the
images persist after reload, assign it to La scuola degli Orrori without 409,
and verify the player/GM Schede views and Note/source privacy. Do not retry
40/41/41b, do not disable checksum gates, and do not declare resolved before
these real-user observations are reported.

## 43 assigned-only player Schede — candidate, NOT applied

Live screenshot after 42b shows the player right-rail Schede list containing the
six unassigned imported campaign-native PGs (`Liam`, `[Recupero] Personaggi...`,
`ssds`, `safSFD`, `Copia di safSFD`, `sdf`) together with the personal
`vincenzo test`. Root cause: `player-character-service.listMemberSheets` used
`list_member_player_character_sheets`, which intentionally returns every active
campaign-native PG for member read projection, including records with no
`character_player_assignments` row. The personal attachment merge is separate
and correct.

Correction:
- SQL `052_vtt_assigned_member_player_sheets.sql` adds
  `list_assigned_member_player_character_sheets`, a projected wrapper over the
  existing member read that requires an assignment to an active player.
- `player-character-service.mjs` uses the assigned-only wrapper for the player
  Schede list. `list_claimable_characters` and the full helper remain unchanged,
  so unassigned available PGs are still discoverable and claimable.
- `personal-campaign-attachment-service.mjs` refuses startup without SQL 052, so
  an API/frontend release cannot silently run against a missing migration.
- No ownership, campaign link, Note, image, assignment, availability or claim is
  modified. The GM panel still lists all campaign-native PGs via
  `characters.list`.
- PGlite verifies unassigned exclusion, assigned inclusion, claim discovery,
  archived/revoked removal and private-key projection. API 345/345, VTT 621/621,
  TypeScript and build pass locally.

Bundle: `.local/hg-assigned-sheets-43`; release applies SQL 052, builds the API
candidate on the verified live 42b image, rehearses on a clone with real SQL and
full candidate boot, then switches only the API. Rollback restores the prior API
and drops only the additive function. Real-user reload acceptance stays open.

