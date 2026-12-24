import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx', import.meta.url), 'utf8');
const claims = readFileSync(new URL('../../../apps/aruba-api/src/character-claim-service.mjs', import.meta.url), 'utf8');
const sheets = readFileSync(new URL('../../../deploy/aruba/sql/047_vtt_player_sheet_reads.sql', import.meta.url), 'utf8');
const claimsSql = readFileSync(new URL('../../../deploy/aruba/sql/053_vtt_multiple_player_claims.sql', import.meta.url), 'utf8');

test('claimable premades have a distinct section and request button replaces the kebab', () => {
  assert.equal((page.match(/Precompilati per i giocatori/g) ?? []).length, 1);
  assert.match(page, /Precompilati da richiedere/);
  assert.match(page, /cornerAction=\{\s*<button[\s\S]*?Richiedi/);
  assert.match(page, /onClick=\{\(\) => handleClaimCharacter\(char\)\}/);
});

test('claim listing is membership gated and accepts players with existing claims', () => {
  assert.match(sheets, /m\.user_id=p_player AND m\.status='active' AND m\.member_role='player'/);
  assert.match(claimsSql, /list_claimable_characters[\s\S]*?NOT EXISTS\(SELECT 1 FROM hollowgate_vtt\.character_claims/);
  assert.match(claims, /list_claimable_characters\(\$1,\$2\)/);
  assert.match(claims, /release_claimed_character\(\$1,\$2\)/);
});

test('claimed character keeps a release route', () => {
  assert.match(page, /label: 'Rilascia al GM'/);
  assert.match(page, /onClick: \(\) => setReleaseConfirmChar\(char\)/);
});
