import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/ArubaAssignedCharacterPanel.tsx',import.meta.url),'utf8');

test('player session sheets use the session list/detail geometry, not archive cards',()=>{
 assert.match(source,/aruba-session-sheets-split/);
 assert.match(source,/aruba-session-character-list/);
 assert.match(source,/aruba-session-sheet-content/);
 assert.match(source,/<ArubaSessionSheetRow/);
 assert.match(source,/<ArubaSessionSheetPortrait/);
 assert.match(source,/<SectionHeader title="Personaggi"/);
 assert.doesNotMatch(source,/<EntityCard|aruba-player-character-cards|<SlideOverPanel/);
});
test('visible narrative sheets use the original read-only detail, not a simplified text rendering',()=>{
 assert.match(source,/EntityDetailView entityType=\{narrativeOpen.kind==='npcs'\?'npc':'monster'\}/);
 assert.match(source,/entity=\{\{\.\.\.item,visibleToPlayers:true\}\} canEdit=\{false\}/);
 assert.doesNotMatch(source,/aruba-entity-overlay|aruba-entity-backdrop/);
 assert.match(source,/await saveQueue.current/);
});
