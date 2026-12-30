import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Map cursors are shared with Aruba: outward four-arrows and inward drag arrows',()=>{
 const css=read('../../../src/styles/map-cursors.css');
 assert.match(css,/\[data-map-viewport\]\[data-map-tool-active='move'\]/);
 assert.match(css,/\[data-map-viewport\]\[data-map-tool-active='move'\]\[data-map-move-target='movable'\]/);
 assert.match(css,/\.map-cursor-move \{[\s\S]*cursor: url\('\.\.\/assets\/cursors\/map-cursor-move\.cur'\) 16 16, url\('\.\.\/assets\/cursors\/map-cursor-move\.png'\) 16 16, move !important/);
 assert.match(css,/\[data-map-viewport\]\[data-map-dragging='true'\][\s\S]*cursor: url\('\.\.\/assets\/cursors\/map-cursor-inward\.cur'\) 16 16, url\('\.\.\/assets\/cursors\/map-cursor-inward\.png'\) 16 16, grabbing !important/);
 for(const name of ['map-cursor-move.cur','map-cursor-inward.cur']){
  const cur=readFileSync(new URL('../../../src/assets/cursors/'+name,import.meta.url));
  assert.equal(cur.readUInt16LE(0),0,'CUR reserved');
  assert.equal(cur.readUInt16LE(2),2,'CUR type');
  assert.equal(cur.readUInt16LE(4),1,'one image');
  assert.equal(cur[6],32); assert.equal(cur[7],32);
  assert.equal(cur.readUInt16LE(10),16,'hotspot x');
  assert.equal(cur.readUInt16LE(12),16,'hotspot y');
 }
 const movePng=readFileSync(new URL('../../../src/assets/cursors/map-cursor-move.png',import.meta.url));
 const inwardPng=readFileSync(new URL('../../../src/assets/cursors/map-cursor-inward.png',import.meta.url));
 for(const png of [movePng,inwardPng]){
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a','cursor is not a PNG');
  assert.equal(png.readUInt32BE(16),32);
  assert.equal(png.readUInt32BE(20),32);
  assert.equal(png[25],6,'cursor PNG must be RGBA');
 }
 assert.match(read('../src/styles.css'),/@import "\.\.\/\.\.\/\.\.\/src\/styles\/map-cursors\.css"/);
 assert.match(read('../../../src/styles/index.css'),/@import '\.\/map-cursors\.css'/);
});

test('Movable tokens, POIs and drawings use the four-arrow move cursor, not the hand',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/data-map-dragging=\{draggingMapObject \|\| draggingFog \? 'true' : undefined\}/);
 assert.match(viewport,/const tokenCursorClass = calibrationActive \|\| activeTool === 'measure' \|\| \(activeTool === 'select' && selectionArmed && !tokenSelected\)\s*\? 'cursor-crosshair'\s*: !canMoveToken\(token\)\s*\? 'cursor-not-allowed'\s*: 'map-cursor-move';/);
 assert.match(viewport,/absolute inset-0 z-\[7\] rounded-full \$\{tokenCursorClass\}`\}/);
 assert.match(viewport,/\$\{canMovePoi\(poi\) \? 'map-cursor-move' : 'cursor-default'\}/);
 assert.match(viewport,/const drawingCursorClass = [\s\S]*\? 'cursor-crosshair'[\s\S]*\? 'map-cursor-move'[\s\S]*: 'cursor-pointer';/);
 assert.match(viewport,/drawingGraphic\(rendered, interactive,[\s\S]*drawingCursorClass\)/);
 assert.doesNotMatch(viewport,/canMovePoi\(poi\) \? 'cursor-grab active:cursor-grabbing'/);
});

test('Selected objects become move-cursor targets and dragging switches to the inward cursor',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const tokenSelected = selectedTokenIds\.has\(token\.id\);/);
 assert.match(viewport,/const drawingSelected = selectedDrawingIds\.has\(drawing\.id\);/);
 // Every object move gesture toggles the viewport data-map-dragging state.
 assert.match(viewport,/beginTokenMove[\s\S]*?setDraggingMapObject\(true\);/);
 assert.match(viewport,/finishTokenMove[\s\S]*?setDraggingMapObject\(false\);/);
 assert.match(viewport,/beginDrawingMove[\s\S]*?setDraggingMapObject\(true\);/);
 assert.match(viewport,/finishSelectedDrawing[\s\S]*?setDraggingMapObject\(false\);/);
 assert.match(viewport,/beginPoiMove[\s\S]*?setDraggingMapObject\(true\);/);
 assert.match(viewport,/finishPoiMove[\s\S]*?setDraggingMapObject\(false\);/);
});
