import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Map-to-grid fit is enabled for square and both hexagonal grids',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // The control is rendered for every editable grid type.
 assert.match(topbar,/\{gridEditable && <div data-grid-map-fit-control className="relative">/);
 assert.doesNotMatch(topbar,/\{gridEditable && gridSettings\.type === 'square' && <div data-grid-map-fit-control/);
 // Fit availability is not restricted to square grids anymore.
 assert.match(viewport,/const available = isOwner && !mapPlacement\.locked;/);
 assert.doesNotMatch(viewport,/const available = isOwner && !mapPlacement\.locked && gridSettings\.type === 'square';/);
});

test('Hexagonal fit snaps map dimensions and origin to the hex lattice period',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Minimal rectangular lattice periods of the hexagonal tiling:
 // pointy hex: column pitch sqrt(3)/2*cellSize, two-row pitch 1.5*cellSize;
 // flat hex: two-column pitch 1.5*cellSize, row pitch sqrt(3)/2*cellSize.
 assert.match(viewport,/const hexPointy = gridSettings\.type === 'hex-pointy';/);
 assert.match(viewport,/const hexFlat = gridSettings\.type === 'hex-flat';/);
 assert.match(viewport,/const periodX = hexPointy \? Math\.sqrt\(3\) \* cellSize \/ 2 : hexFlat \? 1\.5 \* cellSize : cellSize;/);
 assert.match(viewport,/const periodY = hexPointy \? 1\.5 \* cellSize : hexFlat \? Math\.sqrt\(3\) \* cellSize \/ 2 : cellSize;/);
 assert.match(viewport,/const originX = gridSettings\.originX \?\? 0;[\s\S]*?const originY = gridSettings\.originY \?\? 0;[\s\S]*?const x = hexPointy \|\| hexFlat[\s\S]*?originX \+ Math\.round\(\(placementRef\.current\.x - originX\) \/ periodX\) \* periodX[\s\S]*?const y = hexPointy \|\| hexFlat[\s\S]*?originY \+ Math\.round\(\(placementRef\.current\.y - originY\) \/ periodY\) \* periodY/);
 assert.match(viewport,/let fittedWidth = Math\.max\(periodX, Math\.round\(width \/ periodX\) \* periodX\);[\s\S]*?let fittedHeight = Math\.max\(periodY, Math\.round\(height \/ periodY\) \* periodY\);/);
 // The fit handler refreshes when origin or grid type changes.
 assert.match(viewport,/\[gridSettings\.cellSize, gridSettings\.originX, gridSettings\.originY, gridSettings\.type, isOwner, mapPlacement\.locked, view\.scale\]/);
});
