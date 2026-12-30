import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Map cursors are shared with Aruba: outward four-arrows and inward drag arrows',()=>{
 const css=read('../../../src/styles/map-cursors.css');
 assert.match(css,/\[data-map-viewport\]\[data-map-tool-active='move'\]/);
 assert.match(css,/\[data-map-viewport\]\[data-map-tool-active='move'\]\[data-map-move-target='movable'\]/);
 assert.match(css,/\.map-cursor-move \{[\s\S]*cursor: url\("data:image\/svg\+xml/);
 assert.match(css,/\.map-cursor-move \{[\s\S]*\b16 16, move !important/);
 // Inward arrows: stems from the outer edge end at an arrowhead pointing to the center.
 assert.match(css,/\[data-map-viewport\]\[data-map-dragging='true'\][\s\S]*M16 2V11M16 11l-4-4M16 11l4-4M16 30V21M16 21l-4 4M16 21l4 4M2 16H11M11 16l-4-4M11 16l-4 4M30 16H21M21 16l4-4M21 16l4 4/);
 assert.match(css,/\[data-map-viewport\]\[data-map-dragging='true'\][\s\S]*16 16, grabbing !important/);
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
