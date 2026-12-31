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
 assert.match(viewport,/bg-\[var\(--dash-accent\)\][\s\S]*?Applica/);
});

test('Calibrate map is available for square and both hexagonal grids',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/data-session-map-calibrate[\s\S]*?disabled=\{!sessionMapReady \|\| !gridEditable\}/);
 assert.doesNotMatch(topbar,/data-session-map-calibrate[\s\S]{0,400}gridSettings\.type !== 'square'/);
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Hex pitch per cell: pointy horizontal sqrt(3)/2, vertical 1.5; flat horizontal 1.5, vertical sqrt(3)/2.
 assert.match(viewport,/const pitchFactor = hexPointy \? \(horizontal \? Math\.sqrt\(3\) \/ 2 : 1\.5\) : hexFlat \? \(horizontal \? 1\.5 : Math\.sqrt\(3\) \/ 2\) : 1;/);
 // Center alignment for hex grids and lattice-origin modulo.
 assert.match(viewport,/const hexWidth = Math\.sqrt\(3\) \* radius;[\s\S]*?originX = start\.x - hexWidth \/ 2;[\s\S]*?originY = start\.y - radius;/);
 assert.match(viewport,/const hexHeight = Math\.sqrt\(3\) \* radius;[\s\S]*?originX = start\.x - radius;[\s\S]*?originY = start\.y - hexHeight \/ 2;/);
 assert.match(viewport,/originX: modulo\(originX, periodX\),[\s\S]*?originY: modulo\(originY, periodY\)/);
});

test('Calibration shows a magnified loupe with crosshair to click hex centers precisely',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const calibrationLoupeRef = useRef<HTMLDivElement>\(null\);/);
 assert.match(viewport,/const calibrationLoupeCanvasRef = useRef<HTMLCanvasElement>\(null\);/);
 assert.match(viewport,/const size = 140;[\s\S]*?const zoom = 2\.4;[\s\S]*?context\.drawImage\(image,/);
 assert.match(viewport,/if \(calibrationActive && !calibrationDialog\) updateCalibrationLoupe\(event\.clientX, event\.clientY\);/);
 assert.match(viewport,/ref=\{calibrationLoupeRef\}[\s\S]*?<canvas ref=\{calibrationLoupeCanvasRef\} width=\{140\} height=\{140\}/);
 assert.match(viewport,/h-\[140px\] w-\[140px\][\s\S]*?rounded-full[\s\S]*?bg-\[var\(--dash-accent\)\]\/70/);
});
