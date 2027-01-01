import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Text menu color boxes sit next to Interno/Bordo without moving the Bordo column',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/<label className="flex items-center gap-2">\s*Interno\s*<input type="color" aria-label="Colore interno testo figura"/);
 assert.match(viewport,/<label className="flex items-center gap-2">\s*Bordo\s*<input type="color" aria-label="Colore bordo testo figura"/);
 assert.doesNotMatch(viewport,/<label className="flex items-center justify-between">\s*Interno\s*<input type="color" aria-label="Colore interno testo figura"/);
});

test('Group selection menu stays open on lock/pin and shows the yellow status icon by the count',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 const lockBody=viewport.slice(viewport.indexOf('const toggleSelectionLock = () => {'), viewport.indexOf('const toggleSelectionPin = () => {'));
 const pinBody=viewport.slice(viewport.indexOf('const toggleSelectionPin = () => {'), viewport.indexOf('const deselectMapSelection = () => {'));
 assert.doesNotMatch(lockBody,/setSelectionMenu\(null\)/);
 assert.doesNotMatch(pinBody,/setSelectionMenu\(null\)/);
 assert.match(viewport,/\{allLocked && <Lock data-static-icon className="h-4 w-4 text-amber-300" \/>\}/);
 assert.match(viewport,/\{allPinned && <Pin data-static-icon className="h-4 w-4 text-amber-300" \/>\}/);
});

test('Any pointerdown outside a right-click menu closes every map context menu',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/if \(!tokenMenu && !drawingMenu && !poiMenu && !fogMenu && !fogSelectionMenu && !selectionMenu\) return;/);
 assert.match(viewport,/document\.addEventListener\('pointerdown', closeMenus, true\);/);
 assert.match(viewport,/setTokenMenu\(null\);\s*setDrawingMenu\(null\);\s*setPoiMenu\(null\);\s*setFogMenu\(null\);\s*setFogSelectionMenu\(null\);\s*setSelectionMenu\(null\);/);
 assert.match(viewport,/\[tokenMenu, drawingMenu, poiMenu, fogMenu, fogSelectionMenu, selectionMenu\]/);
});
