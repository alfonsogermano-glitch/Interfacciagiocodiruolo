import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Square map-to-grid fit keeps the original Vercel placement alignment',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Hex grids align to their calibrated origin; square keeps multiples of cellSize from 0.
 assert.match(viewport,/const x = hexPointy \|\| hexFlat\s*\? originX \+ Math\.round\(\(placementRef\.current\.x - originX\) \/ periodX\) \* periodX\s*: Math\.round\(placementRef\.current\.x \/ cellSize\) \* cellSize;/);
 assert.match(viewport,/const y = hexPointy \|\| hexFlat\s*\? originY \+ Math\.round\(\(placementRef\.current\.y - originY\) \/ periodY\) \* periodY\s*: Math\.round\(placementRef\.current\.y \/ cellSize\) \* cellSize;/);
});

test('Square calibration still derives cellSize and origin exactly like the original flow',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const cellSize = axisDistance \/ cells \/ pitchFactor;/);
 assert.match(viewport,/originX: modulo\(start\.x, cellSize\),\s*originY: modulo\(start\.y, cellSize\),/);
 // Square capture sets pitchFactor to 1 and uses max(dx,dy) via the dominant axis.
 assert.match(viewport,/const horizontal = deltaX >= deltaY;\s*const axisDistance = horizontal \? deltaX : deltaY;\s*const pitchFactor = 1;/);
});
