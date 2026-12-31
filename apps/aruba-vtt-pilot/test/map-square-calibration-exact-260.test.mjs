import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Map-to-grid fit aligns every grid to the calibrated grid origin (no square regression)',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const x = originX \+ Math\.round\(\(placementRef\.current\.x - originX\) \/ periodX\) \* periodX;/);
 assert.match(viewport,/const y = originY \+ Math\.round\(\(placementRef\.current\.y - originY\) \/ periodY\) \* periodY;/);
 assert.doesNotMatch(viewport,/Math\.round\(placementRef\.current\.x \/ cellSize\) \* cellSize/);
});

test('Square calibration lets the user override the exact cell size while keeping the clicked origin',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/cellSizeValue: string;\s*cellSizeManual: boolean;/);
 assert.match(viewport,/Dimensione cella \(px\)/);
 assert.match(viewport,/aria-label="Dimensione cella calibrazione"/);
 assert.match(viewport,/Calcolata dai click; puoi inserire il valore esatto/);
 assert.match(viewport,/const cellSize = cellSizeManual \? manualCellSize : axisDistance \/ cells \/ pitchFactor;/);
 assert.match(viewport,/originX: modulo\(start\.x, cellSize\),\s*originY: modulo\(start\.y, cellSize\),/);
});
