import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('dragged token ghost is fully opaque',()=>{
 const ghost=read('../../../src/app/components/session/shared/TokenDragGhost.tsx');
 assert.match(ghost,/className="pointer-events-none shadow-2xl"/);
 assert.doesNotMatch(ghost,/pointer-events-none opacity-90 shadow-2xl/);
});

test('sheet drag locks hover and text selection while keeping the panel shell hit-testable',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/const sheetDragActive=!!\(dnd\.draggedItem\|\|npcSection\.dnd\.draggedItem\|\|monsterSection\.dnd\.draggedItem\)/);
 assert.match(panel,/root\.classList\.toggle\('aruba-sheet-dragging',sheetDragActive\)/);
 const css=read('../src/styles.css');
 assert.match(css,/html\.aruba-sheet-dragging,html\.aruba-sheet-dragging \*\{\s*user-select:none!important;-webkit-user-select:none!important;/);
 assert.match(css,/html\.aruba-sheet-dragging \[data-session-slide-over="true"\]>\*\{pointer-events:none!important\}/);
});
