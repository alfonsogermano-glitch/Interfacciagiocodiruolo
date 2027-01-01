import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('PDI insertion tool shows the crosshair cursor over the free map',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/activeTool === 'pin' \|\| \(activeTool === 'select' && selectionArmed\)/);
 assert.match(viewport,/\? 'cursor-crosshair'/);
 // Existing POIs keep their own cursor and still capture the pointer instead of inserting a new one.
 assert.match(viewport,/activeTool === 'pin' && event\.button === 0 && !target\.closest\('\[data-map-interactive\]'\)/);
});
