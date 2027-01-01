import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Multi-POI move/update/delete are persisted with single batch callbacks',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 assert.match(workspace,/const moveMapPois = \(positions: Record<string, \{ x: number; y: number \}>\) => \{/);
 assert.match(workspace,/const changeMapPois = \(poiIds: string\[\], update: Partial<SessionMapPoi>\) => \{/);
 assert.match(workspace,/const deleteMapPois = \(poiIds: string\[\]\) => \{/);
 assert.match(workspace,/onPoisMove=\{moveMapPois\}/);
 assert.match(workspace,/onPoisChange=\{changeMapPois\}/);
 assert.match(workspace,/onPoisDelete=\{deleteMapPois\}/);
 assert.match(viewport,/onPoisMove\?: \(positions: Record<string, TokenPosition>\) => void;/);
 assert.match(viewport,/onPoisChange\?: \(poiIds: string\[\], update: Partial<SessionMapPoi>\) => void;/);
 assert.match(viewport,/onPoisDelete\?: \(poiIds: string\[\]\) => void;/);
 assert.match(viewport,/if \(onPoisMove\) onPoisMove\(poiPositions\);/);
 assert.match(viewport,/if \(onPoisDelete\) onPoisDelete\(poiIds\);/);
 assert.match(viewport,/if \(onPoisChange\) onPoisChange\(pois\.map\(\(poi\) => poi\.id\), update\);/);
});

test('Selection menu closes when selection starts, ends or becomes empty',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/setSelectionDraft\(gesture\);\s*setSelectionMenu\(null\);/);
 assert.match(viewport,/setFogSelectionMenu\(null\);\s*setSelectionMenu\(null\);\s*selectionGestureRef\.current = null;/);
 assert.match(viewport,/selectedTokenIds\.size \+ selectedDrawingIds\.size \+ selectedPoiIds\.size \+ selectedFogIds\.size === 0\) setSelectionMenu\(null\);/);
});
