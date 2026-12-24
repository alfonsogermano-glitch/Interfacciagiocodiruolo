# Player Schede — live acceptance failure

> **2026-12-01 STOP:** release 37 is NOT deployable. Previous readiness,
> upload paths and apply instructions below are superseded by
> `../production/AGGIORNAMENTO-VPS-LEGGERE-PRIMA.md`.
> Its actual bundle is frontend-only, lacks SQL/API rollout and has CRLF
> script lines. SSH access works at 212.237.9.78; sudo requires the user.

After frontend release 35, Vincenzo's Schede panel opens but shows only
assigned characters and reports none. This is the current API contract, not
just a rendering problem: `/vtt/player-characters?campaignId=...` calls
`list_assigned_player_character_sheets`, whose SQL joins the assignment table.

Required behavior:

- Every active PG in the player's current campaign is readable by that player,
  regardless of assignment/claim. Only the player's own **current claimed**
  PG may be edited. Existing save authorization must remain authoritative.
- NPC and Monster sheets appear only when the GM has set
  `visibleToPlayers` for that entity. Hidden entities and GM-only fields,
  including private Notes, must not be sent in the player API response.
- The list and each detail/media request must recheck authenticated active
  membership and visibility on the server. Revocation must remove access
  immediately; no owner API or browser-only filter may implement this.

The current narrative API is owner-only (`list_owned_narrative_content`).
Therefore this request needs new SQL SECURITY DEFINER reads, restricted
authenticated API routes, player UI tests and a controlled SQL/API/frontend
release. Do not use GM credentials or leak owner payloads to implement it.

Release 36, staged separately for the **mounted** quick-roll history, has not
yet been reported applied. Its success would not satisfy this Schede request.

## Release 37 — coordinated player sheets candidate (prepared, not applied)

`deploy/aruba/sql/047_vtt_player_sheet_reads.sql` adds public, SECURITY DEFINER
reads for active campaign PGs and for NPCs/monsters with `visibleToPlayers`.
It projects only public fields, checks authenticated active membership and
verified GM/player accounts, exposes a claimant-only full-sheet read and keeps
GM owner writes unchanged. Existing player assigned/claimable/list reads now use
those projections; claim saves merge only allowed public keys and preserve
omitted private server-side fields.

`apps/aruba-api` adds authenticated, same-origin cookie-only
`/vtt/player-sheets?campaignId=…` and `/vtt/player-claimed-sheet/:id?campaignId=…`
routes with capability flags (`playerSheets`, `playerClaimedSheet`), plus new
negative API tests and updated claim-save reload boundary.

`apps/aruba-vtt-pilot` adds the member-facing list, NPC/Monster groups and
claimant-only full-sheet loading while keeping save exclusively on the claimed
PG.

Candidate bundle: `deploy/aruba/production/package-player-sheets-37.py`,
generated archive `/root/.local/hg-player-sheets-37.tar.gz`,
`/root/.local/hg-player-sheets-37`, release id `20261130-player-sheets-37`,
frontend index SHA-256 `37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b`
against live baseline `ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c`.

Local validation completed: TypeScript clean, 615 VTT pilot tests pass,
341 API tests pass, 93 QA tests executed (81 pass, 12 PGlite-gated skips),
PGlite SQL proof passes, VTT build succeeds and index hash matches the
candidate.

**Not applied yet.** Apply with:
`cd /home/hgadmin/hg-aruba-source && sudo bash deploy/aruba/production/release-player-sheets-37.sh --apply`
Rollback with the same script using `--rollback`.
A full-schema PostgreSQL clone test and the real two-session GM/player QA are
still required before declaring the requirement satisfied.
