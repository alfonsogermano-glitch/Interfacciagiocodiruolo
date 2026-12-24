# Schede: consolidamento funzionale

Candidate frontend release: `20261125-sheets-actions-13`.
Includes the unpublished Notes correction `20261125-notes-menu-12`.
Applied to production by the user on 2026-11-26 at 11:56:03Z.
Public index and every bundled asset independently verified against SHA256SUMS;
public `/ready` confirms database ready. Authenticated live UI acceptance remains
distinct from these deployment checks.

## Implemented and verified locally

### PG / PNG / Monster original custom tabs

- Create with a focused rename input: TipTap no longer steals focus and
  immediately saves the default title.
- Reopening/clicking an already mounted tab enters the original editor.
- Rename both at creation and through the real original menu.
- Persist TipTap JSON, hide/show while keeping the hidden tab visible to GM,
  duplicate content, and delete with the original confirmation.
- Opening a tab menu selects that tab; click outside closes the menu.
- An active deleted tab falls back to an existing base tab.
- Drag tab ordering persists through the entity's own save transport and
  survives switching away/back (all three entity types).
- Rejected writes remain visible with an actual retry button.
- Failed duplication retries the confirmed created ID, not another POST.
- Rejected deletion does not remove the tab from the UI.
- Create, duplicate and delete are registered in the same leave-guard registry
  as content edits, rather than being untracked asynchronous requests.
- Registry failures are per-tab: success on another tab cannot erase an error.
  Leaving drains writes added while the original pending batch is settling.
  Throwing presentation listeners cannot change persistence results.
- Note lists reject duplicate IDs, invalid tab order/parents and bad positions.
  Invalid/oversized edits fail before network transmission.

### Session list and copy PG

- Real original kebab menu on a PG row invokes the already available atomic
  PG-copy endpoint, using that row's identity rather than a stale selection.
- Copy waits for sheet + note writes; failed note writes prevent the API call.
- Stable copy source, compatible destination validation and synchronous guard
  against repeated confirmation.
- Campaign loading, empty list and loading failure are distinct, with retry.
- Accessible modal, focus containment, pending-operation dismissal guard.
  Escape closes only the copy dialog, not the Schede panel.
- No original source mutation; no unnecessary source-list reload after copy.

### PNG / Monster save failures

- Note write errors are visible and participate in the leave guard.
- Rejected entity saves offer an actual retry using the current draft.
- Only the latest save revision updates the parent list.
- Loading and media messages do not expose the infrastructure provider.

## Proof

- `node --test test/*.test.mjs`: **558 pass, 0 fail**.
- `npm run build`: OK (bundle size warning remains).
- Chromium with isolated API fixtures, original sheet components and recovered
  image fixtures:
  - All tab lifecycle actions above on PG, PNG and Monster.
  - Rejected content save, rejected duplicate save, rejected delete and retry.
  - Navigation rejection for unsaved tabs and PNG/Monster sheet edits.
  - Drag order persisted and reloaded.
  - Copy campaign list failure/retry, incompatible target exclusion, API
    rejection/retry, repeated confirmation, source preservation, note-save
    guard and dialog Escape.
  - Recovered portraits decode; display-only portraits stay out of sheet JSON.
  - Existing dice/library and original Notes create/save smoke tests pass.
  - Same scenario also passes with invalid chapter fixtures and explicit
    recovered-placeholder guards enabled.
- Notes-only browser regression passes: menu selection, GM/shared change,
  immediately visible trash and restore.
- These fixtures are not a production DB/API rehearsal or live acceptance.

PowerShell browser invocation from `apps/aruba-vtt-pilot`:

```powershell
$env:HG_E2E_BASE='http://127.0.0.1:4188/vtt/'
$env:HG_E2E_FOCUSED='1'
$env:HG_E2E_SHEET_ACTIONS='1'
$env:HG_E2E_SHEET_PARITY='1'
$env:HG_E2E_RECOVERED_IMAGES='1'
node test/browser-original-notes.mjs
```

## Explicitly unfinished

Not a claim of 100% Schede parity. Cross-campaign PNG/Monster copy, detaching
entities without archiving, player removal, narrative folders and nested
folder ordering, full entity deletion including media/notes, and drag-to-map
still require separately verified transactional services and/or session tests.
No placeholder menu actions were exposed for these operations.

Global catalog, historical catalog and global editor remain disabled.
No database migration, cleanup, image replacement or backend deployment.

## Frontend handoff

- Bundle: `.local/hg-sheets-actions-13.tar.gz`.
- SHA256: `7f6a535d9d005dfbe20c0ffe26447981ec8fd7c6404f06227a6a53e857cae67a`.
- Runner: `hg-sheets-actions-13/release-functional-ui.sh`.
- Requires root-owned extraction, checksum verification, `--preflight` and
  `--apply` executed by the user with sudo.
- Same frontend-only baseline guard, index backup, additive assets, atomic
  index swap, public asset hashes and automatic rollback as release 11.
- Baseline public index hash:
  `ef12083f067ad577d6d517233c8c1cab415b2b7e12b433d248d63a46319a05e3`.
- If production has changed, the runner stops: do not force past the guard.

### Handoff after session restart (2026-11-26)

- Local archive survived the restart with the recorded SHA256 unchanged.
- Uploaded as non-root to `/home/hgadmin/hg-sheets-actions-13.tar.gz`.
- SHA256 reread on VPS matches the local archive exactly.
- VPS installed index still matches the expected baseline.
- No extraction into production directories, sudo command or release apply was
  executed by the assistant. Privileged preflight/apply remains user-operated.
- The local QA preview process stopped during the restart; completed test
  evidence above was retained, not rerun unnecessarily.

### Production release confirmation (2026-11-26)

- User-reported `PREFLIGHT_OK`: `2026-11-26T11:56:02Z`.
- User-reported `UI_RELEASE_OK`: `2026-11-26T11:56:03Z`.
- Backup: `/opt/hollowgate/backups/20261125-sheets-actions-13`.
- Database and API unchanged by the frontend runner.
- Assistant independently fetched the public index and all five bundled assets:
  every SHA256 matches the release manifest.
- Public readiness endpoint returned `database: ready`.
