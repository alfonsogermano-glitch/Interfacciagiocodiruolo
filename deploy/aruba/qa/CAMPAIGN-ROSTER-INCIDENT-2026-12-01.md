# Roster and narrative visibility incident — NOT resolved

**User clarification:** Vincenzo has not created a PG. Missing-PG investigation
is closed without data changes. Active priority is the global personal page
regression: `PERSONAL-PAGE-REGRESSION-2026-12-01.md`. Narrative visibility
and separation of pre-made catalog from active campaign sheets remain open.

User reports after 39b:
- Vincenzo cannot see his own character.
- Player and GM see available catalog PGs that are not actually attached.
- GM narrative visibility toggle fails, blocking acceptance.

Do not equate imported campaign provenance, catalog availability, claim,
physical storage campaign and active attachment. Do not repair by guessing
ownership from a character or user display name. No live data writes done
during this diagnosis.

## Read-only evidence from authenticated GM browser

Campaign `b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b`:
- Roster includes current player Vincenzo
  (`78e9543f-bb7c-440b-a8fb-bccb4f966295`).
- Current owned-claims API and assignments API both return empty arrays.
- Old character list returns six active rows including a recovered placeholder.
- Source-record owner IDs differ from physical GM anchor on imported rows.
- Source-record availability differs from current availability endpoint.
- Native by-campaign catalog endpoint returns 404; logical-character capability
  is disabled. Do not silently enable either without dependency/schema audit.

Narrative:
- Imported payloads contain snake_case `visible_to_players`; the new player SQL
  checks only camelCase `visibleToPlayers`. Existing visible NPC can be omitted.
- Isaac Burns has `visible_to_players: true`, no camelCase visibility.
- Some payloads retain snake_case Supabase URLs in addition to converted
  camelCase Aruba URLs. Full-object validation rejects legacy URLs anywhere.
- Some imported crops use center_x/center_y/zoom, not x/y/scale required by writes.
- Thus full-object re-save for visibility is unsafe and can be rejected for
  unrelated legacy fields. Do not loosen validation or discard unknown data.
- Several orphan placeholders intentionally lack `name`; never publish them
  as real sheets or fabricate names just to bypass validation.

## Next required proof

Uploaded `~/inspect-campaign-roster-readonly.sh`: root read-only transaction,
metadata only, no sheet/Note content or credentials. Must inspect current
owner/logical owner/attachment/claim and catalog storage BEFORE writing fixes.
Ask which character is Vincenzo's if current metadata cannot identify it.
No automatic claim/reassignment/attachment based on display names.

## Operator database inventory received

Six old character_drafts rows all physically GM-owned, all logical_owner_id
and original_owner_id NULL, current available_for_players/claimable_origin
false even where imported source flags are true. Claims/assignments empty.
Catalog tables exist. This does NOT establish whether a current PG is absent,
unassigned or stored in catalog_entities. Next uploaded read-only inventory:
`sudo bash ~/inspect-native-campaign-readonly.sh`.

## Visibility correction in local source ONLY

048_vtt_narrative_visibility.sql adds explicit camel/snake visibility precedence,
atomic owner-only visibility mutation preserving all other imported fields,
and positive player projections that omit private fields/legacy image URLs.
API/client and GM action now have a dedicated PATCH path; no full-object
re-save is required for visibility. Not packaged or applied.
Focused HTTP/service + actual-migration PGlite tests (6) and TypeScript pass.
No live visibility or roster mutations made. Roster correction remains blocked
on authoritative catalog metadata and identification of Vincenzo's PG.

## Second operator inventory received

The scoped catalog_entities query returned zero rows (campaign entries,
Vincenzo-owned entries and GM-owned unassigned entries). Do NOT claim that
the entire table is globally empty: the query was scoped.
All five non-placeholder character_drafts have updated_at identical to the
imported source updated_at; migrated_at is 2026-11-18. The sixth is an orphan
placeholder. This shows no post-import update on those six rows, not proof
that a missing PG was deleted.
The native campaign/assignment routines exist but relevant API capabilities
are off; enabling them cannot create missing data.
Still no character name/ID supplied for Vincenzo. Need that identification
before a targeted lookup across current rows/import audit/available backups.
Do not grant ownership by matching display names, turn on pre-made availability
wholesale, attach catalog rows automatically or delete the imported rows.

## Fix direction (not implemented or deployed)

- Use authoritative current campaign attachment for BOTH GM/player rosters,
  independently of unclaimed availability/catalog provenance.
- Preserve correctly attached PGs, even when logically player-owned.
- Normalize supported public narrative fields at server read boundary with
  explicit camel/snake precedence, default deny on invalid visibility.
- Dedicated owner-authorized visibility PATCH should change only visibility
  keys atomically, not rewrite imported media, notes, placement or payload.
- Test against cloned real DB/legacy-shaped fixtures and actual two sessions.
  Prior passing synthetic tests did not cover these imported-data semantics.
