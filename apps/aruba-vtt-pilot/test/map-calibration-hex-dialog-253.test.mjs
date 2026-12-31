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
 assert.match(viewport,/due incroci adiacenti uniti da un lato nero \(non vertici opposti\)/);
 assert.match(viewport,/bg-\[var\(--dash-accent\)\][\s\S]*?Applica/);
});

test('Calibrate map is available for square and both hexagonal grids',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/data-session-map-calibrate[\s\S]*?disabled=\{!sessionMapReady \|\| !gridEditable\}/);
 assert.doesNotMatch(topbar,/data-session-map-calibrate[\s\S]{0,400}gridSettings\.type !== 'square'/);
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Hex calibration uses the two endpoints of one hex side (adjacent intersections):
 // cellSize = 2 * edge length, then aligns the matching canonical edge midpoint.
 assert.match(viewport,/if \(!\(edgeLength > 0\)\) return true;[\s\S]*?mode: 'hex-edge'[\s\S]*?cellSize: edgeLength \* 2/);
 assert.match(viewport,/Il lato di un esagono regolare è lungo quanto il raggio: cellSize = 2 \* lato\./);
 assert.match(viewport,/const cellSize = edgeLength \* 2;/);
 assert.match(viewport,/const candidates = hexPointy[\s\S]*?angle: 30[\s\S]*?angle: 90[\s\S]*?angle: 150/);
 // Flat hex canonical edge midpoints (screen/world y-down): top (r,0), lower-right 60° (7r/4, H/4), upper-right 120° (7r/4, 3H/4).
 assert.match(viewport,/\{ angle: 0, x: radius, y: 0 \},\s*\{ angle: 60, x: \(7 \* radius\) \/ 4, y: hexSpan \/ 4 \},\s*\{ angle: 120, x: \(7 \* radius\) \/ 4, y: \(hexSpan \* 3\) \/ 4 \},/);
 assert.match(viewport,/const originX = midpointX - nearest\.x;[\s\S]*?const originY = midpointY - nearest\.y;[\s\S]*?originX: modulo\(originX, periodX\),[\s\S]*?originY: modulo\(originY, periodY\)/);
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
