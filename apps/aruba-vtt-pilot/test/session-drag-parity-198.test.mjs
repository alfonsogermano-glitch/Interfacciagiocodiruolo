import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede GM reuses original pointer drag with TokenDragGhost and map drops',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/useFolderDragDrop\(/);
 assert.match(panel,/import \{TokenDragGhost\}/);
 assert.match(panel,/<TokenDragGhost entity=\{draggedEntityInfo\}/);
 assert.doesNotMatch(panel,/beginTokenDrag|data-aruba-token-drag-ghost|panel\.style\.opacity='0\.15'/);
 assert.match(panel,/onRowPointerDown=\{event=>dnd\.handlePointerDown/);
 assert.match(panel,/onPortraitPointerDown=\{beginDetailPortraitDrag\}/);
 assert.match(panel,/listColumnRef,ghostFallbackIcon:brandFallbackIcon,toGhostShapeEntity:narrativeGhostEntity/);
 assert.match(panel,/onDropOutside:\(item,clientX,clientY,grabOffset\)=>\{/);
 assert.match(panel,/dropSessionMapToken\(visual,clientX,clientY,grabOffset\)/);
});

test('list rows and portraits expose original drag attributes and no custom overlay handle',()=>{
 const row=read('../src/ArubaSessionSheetRow.tsx');
 assert.match(row,/onPointerDown=\{onRowPointerDown\}/);
 assert.match(row,/data-folder-card-id=\{dragCardId\}/);
 assert.match(row,/data-folder-entity-type=\{dragEntityType\}/);
 assert.doesNotMatch(row,/onTokenPointerDown|data-token-drag-handle/);
 const portrait=read('../src/ArubaSessionSheetPortrait.tsx');
 assert.match(portrait,/onPointerDown=\{onPointerDown\}/);
 assert.match(portrait,/dragEnabled=\{dragEnabled\?\?Boolean\(onPointerDown\)\}/);
 assert.match(portrait,/tokenBorderLabel=\{tokenBorderLabel\}/);
});

test('detail PG, PNG and monster sheets pass portrait pointer drag through EntityDetailView',()=>{
 const character=read('../src/ArubaCharacterDetailPanel.tsx');
 assert.equal((character.match(/onPointerDown=\{onPortraitPointerDown\}/g)??[]).length,1);
 assert.match(character,/onPointerDown=\{onPortraitPointerDown\}/);
 const narrative=read('../src/ArubaNarrativeDetailPanel.tsx');
 assert.equal((narrative.match(/onPointerDown=\{onPortraitPointerDown\}/g)??[]).length,2);
});
