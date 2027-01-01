import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('PDI insertion tool uses a custom pin cursor over the free map',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 const styles=read('../../../src/styles/index.css');
 const arubaStyles=read('../src/styles.css');
 const pinRule=/\[data-map-viewport\]\[data-map-tool-active='pin'\]\s*\{\s*cursor:\s*url\("data:image\/svg\+xml,[^"]+"\)\s*16 29,\s*crosshair;/;
 // The viewport exposes the active tool so the pin cursor rule applies to the map area.
 assert.match(viewport,/data-map-tool-active=\{activeTool\}/);
 assert.match(viewport,/data-map-viewport/);
 // Custom gold pin cursor (hotspot at the pin tip), falling back to crosshair.
 assert.match(styles,pinRule);
 assert.match(arubaStyles,pinRule);
 assert.match(styles,/M16 29c-4-7-10-12-10-18a10 10 0 1 1 20 0c0 6-6 11-10 18Z/);
 assert.match(arubaStyles,/M16 29c-4-7-10-12-10-18a10 10 0 1 1 20 0c0 6-6 11-10 18Z/);
 // Existing POIs keep their own cursor and still capture the pointer instead of inserting a new one.
 assert.match(viewport,/activeTool === 'pin' && event\.button === 0 && !target\.closest\('\[data-map-interactive\]'\)/);
});
