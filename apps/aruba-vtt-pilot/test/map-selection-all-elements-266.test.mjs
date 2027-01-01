import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Marquee/freehand selection includes tokens, drawings, POIs and unlocked fog',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const \[selectedPoiIds, setSelectedPoiIds\] = useState<Set<string>>/);
 assert.match(viewport,/selectedPois = mapPois\.filter\(\(poi\) => canSelectPoi\(poi\) && rectangleCoverage\(poiBounds\(poi\), bounds\) > 0\);/);
 assert.match(viewport,/selectedFogs = mapFog\.filter\(\(fog\) => canSelectFog\(fog\) && fogIntersectsPolygon\(fog, rectangle\)\);/);
 assert.match(viewport,/selectedPois = mapPois\.filter\(\(poi\) => canSelectPoi\(poi\) && polygonCoverage\(poiBounds\(poi\), polygon\) > 0\);/);
 assert.match(viewport,/selectedFogs = mapFog\.filter\(\(fog\) => canSelectFog\(fog\) && fogIntersectsPolygon\(fog, polygon\)\);/);
 assert.match(viewport,/const canSelectPoi = \(poi: SessionMapPoi\) => canMovePoi\(poi\)/);
 assert.match(viewport,/const canSelectFog = \(fog: SessionMapFog\) => isOwner && !fog\.locked && !fog\.fullMap && !fog\.visionBlocker && fog\.enabled !== false;/);
 assert.match(viewport,/setSelectedPoiIds\(new Set\(selectedPois\.map\(\(poi\) => poi\.id\)\)\);\s*setSelectedFogIds\(new Set\(selectedFogs\.map\(\(fog\) => fog\.id\)\)\);/);
});

test('Selected POIs and fog are highlighted and Delete removes selected POIs',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const poiSelected = selectedPoiIds\.has\(poi\.id\);/);
 assert.match(viewport,/data-selected-map-element=\{poiSelected \? 'true' : undefined\}/);
 assert.match(viewport,/poiSelected && transformPoiId !== poi\.id/);
 assert.match(viewport,/activeTool !== 'fog' && mapFog\.filter\(\(fog\) => selectedFogIds\.has\(fog\.id\)/);
 assert.match(viewport,/poiIds\.forEach\(\(id\) => onPoiDelete\?\.\(id\)\);/);
 assert.match(viewport,/function fogIntersectsPolygon\(fog: SessionMapFog, selection: SessionMapPoint\[\]\)/);
});
