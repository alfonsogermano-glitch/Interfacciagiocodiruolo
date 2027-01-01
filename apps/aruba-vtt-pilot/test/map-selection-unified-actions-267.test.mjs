import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Multi-selection moves tokens, drawings, POIs and fog together',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/type SelectionMoveGesture = \{/);
 assert.match(viewport,/const beginSelectionMove = \(event: ReactPointerEvent<HTMLDivElement>\) => \{/);
 assert.match(viewport,/if \(beginSelectionMove\(event\)\) return;/);
 assert.match(viewport,/if \(selectionMoveRef\.current\) \{ moveSelectionElements\(event\); return; \}/);
 assert.match(viewport,/if \(selectionMoveRef\.current\) \{ finishSelectionElements\(event\); return; \}/);
 assert.match(viewport,/const tokenPositions = shifted\(gesture\.tokenOrigins\);/);
 assert.match(viewport,/const drawingPositions = shifted\(gesture\.drawingOrigins\);/);
 assert.match(viewport,/const poiPositions = shifted\(gesture\.poiOrigins\);/);
 assert.match(viewport,/const fogPositions = shifted\(gesture\.fogOrigins\);/);
 assert.match(viewport,/onTokensMove\?\.\(tokenPositions\);/);
 assert.match(viewport,/onDrawingsMove\?\.\(drawingPositions\);/);
 assert.match(viewport,/onPoiMove\?\.\(id, position\)/);
 assert.match(viewport,/onFogsMove\?\.\(updates\);/);
 assert.match(viewport,/data-selected-map-element=\{drawingSelected \? 'true' : undefined\}/);
 assert.match(viewport,/data-session-map-selected-fog-hits/);
});

test('Unified selection menu applies hide, lock, pin and delete to every selected family',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/data-map-selection-menu/);
 // The hide/show icon must use the imported EyeOff alias, not an undefined identifier.
 assert.match(viewport,/allHidden \? <Eye data-static-icon className="h-4 w-4 shrink-0" \/> : <EyeOff data-static-icon className="h-4 w-4 shrink-0" \/>/);
 assert.doesNotMatch(viewport,/<EyeSlash/);
 assert.match(viewport,/const toggleSelectionVisibility = \(\) => \{/);
 assert.match(viewport,/onTokensChange\?\.\(tokens\.map\(\(token\) => token\.id\), \{ visible \}\);/);
 assert.match(viewport,/onDrawingsChange\?\.\(drawings\.map\(\(drawing\) => drawing\.id\), \{ visible \}\);/);
 assert.match(viewport,/pois\.forEach\(\(poi\) => onPoiChange\?\.\(poi\.id, \{ visibleToPlayers: visible \}\)\);/);
 assert.match(viewport,/const toggleSelectionLock = \(\) => \{/);
 assert.match(viewport,/onTokensChange\?\.\(tokens\.map\(\(token\) => token\.id\), locked \? \{ locked: true, pinned: false \} : \{ locked: false \}\);/);
 assert.match(viewport,/onDrawingsChange\?\.\(drawings\.map\(\(drawing\) => drawing\.id\), locked \? \{ locked: true, pinned: false \} : \{ locked: false \}\);/);
 assert.match(viewport,/onFogsChange\?\.\(fogs\.map\(\(fog\) => fog\.id\), \{ locked \}\);/);
 assert.match(viewport,/const toggleSelectionPin = \(\) => \{/);
 assert.match(viewport,/const deleteMapSelection = \(\) => \{/);
 assert.match(viewport,/if \(deleteMapSelection\(\)\) event\.preventDefault\(\);/);
 assert.match(viewport,/onTokensDelete\?\.\(tokenIds\)/);
 assert.match(viewport,/onDrawingsDelete\?\.\(drawingIds\)/);
 assert.match(viewport,/poiIds\.forEach\(\(id\) => onPoiDelete\?\.\(id\)\);/);
 assert.match(viewport,/onFogsDelete\?\.\(fogIds\)/);
 assert.match(viewport,/if \(unifiedSelectionMenuApplies && \(event\.target instanceof Element\) && event\.target\.closest\('\[data-selected-map-element="true"\]'\)\)/);
});
