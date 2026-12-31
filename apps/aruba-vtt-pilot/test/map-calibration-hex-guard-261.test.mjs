import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Calibration dialog no longer exposes the manual exact cell-size field',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.doesNotMatch(viewport,/Dimensione cella \(px\)/);
 assert.doesNotMatch(viewport,/aria-label="Dimensione cella calibrazione"/);
 assert.doesNotMatch(viewport,/cellSizeManual/);
 assert.match(viewport,/const cellSize = axisDistance \/ cells \/ pitchFactor;/);
});

test('Map-to-grid fit still aligns every grid to the calibrated grid origin',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const x = originX \+ Math\.round\(\(placementRef\.current\.x - originX\) \/ periodX\) \* periodX;/);
 assert.match(viewport,/const y = originY \+ Math\.round\(\(placementRef\.current\.y - originY\) \/ periodY\) \* periodY;/);
 assert.doesNotMatch(viewport,/Math\.round\(placementRef\.current\.x \/ cellSize\) \* cellSize/);
});

test('Hex calibration rejects off-axis clicks and out-of-range cell sizes instead of flooding the map',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const perpendicular = isPointy \? deltaY : deltaX;/);
 assert.match(viewport,/perpendicular > Math\.max\(4, axisDistance \* 0\.25\)/);
 assert.match(viewport,/stessa riga orizzontale: clicca di nuovo il secondo incrocio/);
 assert.match(viewport,/stessa colonna verticale: clicca di nuovo il secondo incrocio/);
 assert.match(viewport,/cellSize < 2 \|\| cellSize > 500/);
 assert.match(viewport,/calibrationNotice/);
});
