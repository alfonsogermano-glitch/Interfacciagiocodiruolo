import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Marquee/freehand selection uses measured rendered bounds for text drawings',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Locked/pinned drawings (including text) are never selectable, same as locked/pinned POIs.
 assert.match(viewport,/selectedDrawings = mapDrawings\.filter\(\(drawing\) => \{\s*if \(!canMoveDrawing\(drawing\)\) return false;/);
 assert.match(viewport,/selected = mapTokens\.filter\(\(token\) => !token\.pinned && !token\.locked && canMoveToken\(token\)/);
 assert.match(viewport,/const rendered = withMeasuredTextBounds\(drawing\);\s*const drawingBounds = getRotatedRectBounds\(rendered, rendered\.width, rendered\.height, rendered\.rotation \?\? 0\);/);
 assert.match(viewport,/return rendered\.points\?\.length\s*\? drawingPathIntersectsPolygon\(rendered, rectangle\)\s*: rectangleCoverage\(\{ x: rendered\.x, y: rendered\.y, width: rendered\.width, height: rendered\.height \}, bounds\) > 0;/);
 assert.match(viewport,/return rendered\.points\?\.length\s*\? drawingPathIntersectsPolygon\(rendered, polygon\)\s*: polygonCoverage\(\{ x: rendered\.x, y: rendered\.y, width: rendered\.width, height: rendered\.height \}, polygon\) > 0;/);
});
