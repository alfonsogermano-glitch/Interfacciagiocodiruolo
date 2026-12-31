import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Map calibration dialog uses the site palette instead of window.prompt',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.doesNotMatch(viewport,/window\.prompt/);
 assert.match(viewport,/data-map-calibration-dialog/);
 assert.match(viewport,/data-map-calibration-dialog[\s\S]*?rounded-xl border border-\[var\(--dash-border\)\] bg-\[var\(--dash-panel\)\] p-5 text-\[var\(--dash-text\)\]/);
 assert.match(viewport,/role="dialog" aria-modal="true" aria-labelledby="map-calibration-title"/);
 assert.match(viewport,/Numero di caselle/);
 assert.match(viewport,/stessa riga orizzontale/);
 assert.match(viewport,/stessa colonna verticale/);
 assert.match(viewport,/bg-\[var\(--dash-accent\)\][\s\S]*?Applica/);
});

test('Calibrate map is available for square and both hexagonal grids',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/data-session-map-calibrate[\s\S]*?disabled=\{!sessionMapReady \|\| !gridEditable\}/);
 assert.doesNotMatch(topbar,/data-session-map-calibrate[\s\S]{0,400}gridSettings\.type !== 'square'/);
});

test('Hexagonal calibration uses distant intersections with cell count and live phase preview',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Pointy rows use horizontal distance, flat columns use vertical distance.
 assert.match(viewport,/const isPointy = gridSettings\.type === 'hex-pointy';[\s\S]*?const axisDistance = isPointy \? deltaX : deltaY;/);
 // Pitch between consecutive vertex intersections along the row/column is sqrt(3)/2 * cellSize.
 assert.match(viewport,/const pitchFactor = Math\.sqrt\(3\) \/ 2;/);
 assert.match(viewport,/const cellSize = dialog\.axisDistance \/ cells \/ dialog\.pitchFactor;/);
 // Two vertex sublattice phases for pointy rows and flat columns.
 assert.match(viewport,/const vertexOffsets = isPointy[\s\S]*?\{ x: hexSpan \/ 2, y: 0 \}[\s\S]*?\{ x: 0, y: radius \/ 2 \}[\s\S]*?\{ x: radius \/ 2, y: 0 \}[\s\S]*?\{ x: 0, y: hexSpan \/ 2 \}/);
 assert.match(viewport,/mode: 'hex-cells'/);
 assert.match(viewport,/calibrationPreviewRef\.current = \{ \.\.\.dialog\.previousGrid \};[\s\S]*?applyHexCalibration\(dialog\)/);
 assert.match(viewport,/Fase \{phase \+ 1\}/);
 assert.match(viewport,/La griglia si aggiorna in anteprima/);
 assert.match(viewport,/const restoreCalibrationPreview = \(\) => \{[\s\S]*?updateSessionGrid\(previousGrid\)/);
});

test('Grid type icons show flat hexagon for hex-flat and pointy hexagon for hex-pointy',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/type === 'hex-flat' \? 'rotate-90' : ''/);
 assert.doesNotMatch(topbar,/type === 'hex-pointy' \? 'rotate-90' : ''/);
});

test('Calibration shows a magnified loupe with crosshair to click intersections precisely',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const calibrationLoupeRef = useRef<HTMLDivElement>\(null\);/);
 assert.match(viewport,/const calibrationLoupeCanvasRef = useRef<HTMLCanvasElement>\(null\);/);
 assert.match(viewport,/const size = 140;[\s\S]*?const zoom = 2\.4;[\s\S]*?context\.drawImage\(image,/);
 assert.match(viewport,/if \(calibrationActive && !calibrationDialog\) updateCalibrationLoupe\(event\.clientX, event\.clientY\);/);
 assert.match(viewport,/ref=\{calibrationLoupeRef\}[\s\S]*?<canvas ref=\{calibrationLoupeCanvasRef\} width=\{140\} height=\{140\}/);
 assert.match(viewport,/h-\[140px\] w-\[140px\][\s\S]*?rounded-full[\s\S]*?bg-\[var\(--dash-accent\)\]\/70/);
});
