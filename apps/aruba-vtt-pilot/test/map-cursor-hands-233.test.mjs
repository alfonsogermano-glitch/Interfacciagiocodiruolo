import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Map cursors are back to open/closed hands; custom cursor CSS and assets are removed',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/canMovePoi\(poi\) \? 'cursor-grab active:cursor-grabbing' : 'cursor-default'/);
 assert.match(viewport,/!canMoveToken\(token\) \? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'/);
 assert.match(viewport,/draggingFog \? 'cursor-grabbing' : 'cursor-grab'/);
 assert.doesNotMatch(viewport,/map-cursor-move/);
 assert.doesNotMatch(viewport,/data-map-dragging/);
 const drawing=read('../../../src/app/components/session/MapNoteImageGraphic.tsx');
 assert.doesNotMatch(drawing,/cursor:interactive\?'pointer':undefined/);
 assert.match(drawing,/cursorClass='cursor-pointer'/);
 assert.doesNotMatch(read('../src/styles.css'),/map-cursors\.css/);
 assert.doesNotMatch(read('../../../src/styles/index.css'),/map-cursors\.css/);
 assert.equal(existsSync(new URL('../../../src/styles/map-cursors.css',import.meta.url)),false);
 assert.equal(existsSync(new URL('../../../src/assets/cursors',import.meta.url)),false);
});

test('MapViewport keeps only the previous non-cursor map fixes (center snap and tooltip/auto-arm untouched)',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/snapTokenToSessionGrid/);
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/setSessionMapSelectionMode\('rectangle'\)/);
 assert.match(topbar,/<TooltipContent side="bottom">\{label\}<\/TooltipContent>/);
});
