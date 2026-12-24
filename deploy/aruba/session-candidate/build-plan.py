"""Build the reviewed SQL plan for the isolated Session candidate clone.

Reads the repository migrations and writes one fail-closed file to be executed
with `psql --single-transaction -v ON_ERROR_STOP=1` as the database owner.

Rules:
- only the exact 89 missing migrations, in the verified dependency order;
- 040 (historical PNG/Mostri view) is deliberately excluded: its legacy tables
  do not exist in hollowgate_auth_test and the historical catalog stays off;
- every BEGIN;/COMMIT; wrapper is removed so the outer single transaction
  covers all files (038 contains two wrapped blocks);
- 037 is appended inside the same transaction so every new grant reaches the
  dedicated staging login before the candidate API starts.
"""
from pathlib import Path
import re
import sys

ROOT_FIRST = (
    '013_vtt_entity_notes.sql',
    '014_vtt_note_subtabs.sql',
)
ROOT_17_25 = (
    '017_vtt_campaign_note_folders.sql',
    '018_vtt_campaign_note_folders_link.sql',
    '019_vtt_campaign_note_folder_actions.sql',
    '020_vtt_campaign_note_ui_read.sql',
    '021_vtt_campaign_note_member_writes.sql',
    '022_vtt_campaign_note_subtab_permissions.sql',
    '023_vtt_campaign_note_title_order.sql',
    '024_vtt_campaign_note_scope_transitions.sql',
    '025_vtt_campaign_note_trash_restore.sql',
)
ROOT_31_34 = (
    '031_vtt_character_portraits.sql',
    '032_vtt_character_portrait_sources.sql',
    '034_vtt_character_claims.sql',
)
SUBDIRS = (
    'campaign-documents/001_campaign_documents.sql',
    'campaign-documents/002_session_document_keys.sql',
    'chapters/001_chapter_documents.sql',
    'scenes/001_scene_documents.sql',
    'visual-assets/001_visual_assets.sql',
    'visual-assets/002_visual_asset_content.sql',
    'visual-assets/003_player_visual_asset_read.sql',
    'visual-assets/004_campaign_branding.sql',
    'narrative/001_narrative_content.sql',
    'narrative/002_narrative_entity_notes.sql',
    'narrative/003_locations.sql',
    'equipment/001_equipment_catalog.sql',
    'chat/001_campaign_chat.sql',
    'chat/002_chat_attachments.sql',
    'dice/001_dice_formulas.sql',
    'migration/001_source_records.sql',
    'migration/002_lossless_note_bounds.sql',
    'migration/003_lossless_note_function_bounds.sql',
)
LIFECYCLE = (
    '038_vtt_character_lifecycle.sql',
    '039_vtt_logical_character_catalog.sql',
)
CATALOG_DICE = (
    'catalog/001_unassigned_catalog.sql',
    'catalog/002_notes_and_duplication.sql',
    'catalog/003_catalog_assign_copy.sql',
    'catalog/004_catalog_copy_authorization.sql',
    'catalog/005_native_catalog_lifecycle.sql',
    'catalog/006_native_campaign_projection.sql',
    'catalog/007_native_catalog_global_editor.sql',
    'dice/002_custom_dice_core.sql',
    'dice/003_custom_dice_library_folders.sql',
    'dice/004_custom_dice_face_storage.sql',
    'dice/005_published_dice_faces.sql',
)
ROOT_41_45 = tuple(f'{n:03d}_' + name for n, name in (
    (41, 'vtt_campaign_trash_empty.sql'),
    (42, 'vtt_campaign_trash_restore_all.sql'),
    (43, 'vtt_note_author_visibility.sql'),
    (44, 'vtt_gm_note_show_atomic.sql'),
    (45, 'vtt_note_images.sql'),
))
DICE_006 = 'dice/006_note_dice_face_references.sql'
ROOT_46_83 = tuple(f'{n:03d}_' + name for n, name in (
    (46, 'vtt_note_image_map_references.sql'),
    (47, 'vtt_player_sheet_reads.sql'),
    (48, 'vtt_narrative_visibility.sql'),
    (49, 'vtt_personal_character_media.sql'),
    (50, 'vtt_character_wizard_media.sql'),
    (51, 'vtt_personal_campaign_attachments.sql'),
    (52, 'vtt_assigned_member_player_sheets.sql'),
    (53, 'vtt_multiple_player_claims.sql'),
    (54, 'vtt_delete_owned_campaign.sql'),
    (55, 'vtt_claimed_detach_membership_guard.sql'),
    (56, 'vtt_claimed_archive_guard.sql'),
    (57, 'vtt_campaign_change_events.sql'),
    (58, 'vtt_catalog_change_events.sql'),
    (59, 'vtt_claimed_character_personal_copy.sql'),
    (60, 'vtt_gm_claim_custody.sql'),
    (61, 'vtt_chat_change_events.sql'),
    (62, 'vtt_dice_start_events.sql'),
    (63, 'vtt_character_portrait_personal_fallback.sql'),
    (64, 'vtt_campaign_branding_sources.sql'),
    (65, 'vtt_visual_asset_collection_delete.sql'),
    (66, 'vtt_visual_asset_usage_batch.sql'),
    (67, 'vtt_user_avatar_recovery.sql'),
    (68, 'vtt_roster_avatar.sql'),
    (69, 'vtt_chat_participant_avatar.sql'),
    (70, 'vtt_user_avatar_content.sql'),
    (71, 'vtt_news_posts.sql'),
    (72, 'vtt_bug_reports.sql'),
    (73, 'account_settings_admin.sql'),
    (74, 'account_profile.sql'),
    (75, 'account_delete.sql'),
    (76, 'account_user_overview.sql'),
    (77, 'account_block.sql'),
    (78, 'vtt_campaign_targeted_invites.sql'),
    (79, 'vtt_campaign_leave_and_notification_reads.sql'),
    (80, 'vtt_targeted_invite_notification_events.sql'),
    (81, 'vtt_targeted_invite_eligibility.sql'),
    (82, 'vtt_campaign_note_change_events.sql'),
    (83, 'vtt_campaign_note_revisions.sql'),
))
MISSING = (ROOT_FIRST + ROOT_17_25 + ROOT_31_34 + SUBDIRS + LIFECYCLE +
           CATALOG_DICE + ROOT_41_45 + (DICE_006,) + ROOT_46_83)

GUARD = """
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
DO $$
DECLARE v_functions integer; v_tables integer;
BEGIN
  IF current_database() <> 'hollowgate_auth_test' THEN
    RAISE EXCEPTION 'Candidate plan requires hollowgate_auth_test (got %)', current_database();
  END IF;
  SELECT count(*) INTO v_functions
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'hollowgate_vtt';
  SELECT count(*) INTO v_tables
    FROM information_schema.tables WHERE table_schema = 'hollowgate_vtt';
  IF v_functions <> 25 OR v_tables <> 6 THEN
    RAISE EXCEPTION 'Unexpected staging base: % functions, % tables (expected 25/6)',
      v_functions, v_tables;
  END IF;
  IF to_regclass('hollowgate_vtt.npcs') IS NOT NULL OR
     to_regclass('hollowgate_vtt.monsters') IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected legacy storico tables in staging clone';
  END IF;
END $$;
""".strip()

FORBIDDEN = re.compile(
    r'^\s*(?:START\s+TRANSACTION|ROLLBACK\b|SAVEPOINT\b|RELEASE\s+SAVEPOINT\b|'
    r'END\s+(?:WORK|TRANSACTION)\s*;|ALTER\s+SYSTEM\b|VACUUM\b|'
    r'CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY\b|\\[a-zA-Z])', re.M | re.I)


def unwrap(name: str, source: str) -> str:
    if '\x00' in source:
        raise ValueError(f'{name}: NUL byte in SQL')
    source = source.replace('\r\n', '\n')
    out: list[str] = []
    open_block = False
    wrappers = 0
    for line in source.split('\n'):
        token = line.strip()
        if token == 'BEGIN;':
            if open_block:
                raise ValueError(f'{name}: nested BEGIN;')
            open_block = True
            wrappers += 1
            continue
        if token == 'COMMIT;':
            if not open_block:
                raise ValueError(f'{name}: COMMIT; without BEGIN;')
            open_block = False
            continue
        out.append(line)
    if open_block or wrappers == 0:
        raise ValueError(f'{name}: missing BEGIN;/COMMIT; wrapper')
    body = '\n'.join(out)
    if FORBIDDEN.search(body):
        raise ValueError(f'{name}: transaction-unsafe or meta statement')
    return body


def build(sql_root: Path) -> str:
    if len(MISSING) != 89 or len(set(MISSING)) != 89:
        raise ValueError('Migration manifest must contain 89 unique files')
    if any(name.startswith('040_') for name in MISSING):
        raise ValueError('040 must stay excluded from the Session candidate')
    chunks = [GUARD]
    for name in MISSING:
        path = sql_root / name
        raw = path.read_text(encoding='utf-8')
        chunks.append(f'-- SOURCE: {name}\n{unwrap(name, raw)}')
    role = sql_root / '037_staging_database_role.sql'
    role_raw = role.read_text(encoding='utf-8').replace('\r\n', '\n')
    if '\x00' in role_raw or 'current_database() <> \'hollowgate_auth_test\'' not in role_raw:
        raise ValueError('037 staging role guard changed')
    chunks.append(f'-- SOURCE: 037_staging_database_role.sql\n{role_raw}')
    return '\n\n'.join(chunk.rstrip('\n') for chunk in chunks) + '\n'


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: build-plan.py SQL_ROOT OUTPUT.sql')
    database_sql = Path(sys.argv[1])
    destination = Path(sys.argv[2])
    destination.write_text(build(database_sql), encoding='utf-8', newline='\n')
    print(f'SESSION_CANDIDATE_PLAN_OK files={len(MISSING)}+037 bytes={destination.stat().st_size}')
