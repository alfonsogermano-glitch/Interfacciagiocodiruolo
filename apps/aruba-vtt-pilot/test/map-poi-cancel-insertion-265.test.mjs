import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('PDI insertion can be ended with Escape, right click, or clicking the active PDI tool again',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 // Escape ends PDI insertion and returns to the neutral move tool.
 assert.match(viewport,/if \(activeTool !== 'pin'\) return;\s*const cancelPoiInsertion = \(event: KeyboardEvent\) => \{\s*if \(event\.key !== 'Escape'\) return;\s*setActiveSessionMapTool\('move'\);/);
 // Right click anywhere on the map while inserting cancels before opening menus.
 assert.match(viewport,/onContextMenuCapture=\{\(event\) => \{\s*if \(activeTool !== 'pin'\) return;\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*setActiveSessionMapTool\('move'\);/);
 // Clicking the already active PDI toolbar button deselects it.
 assert.match(topbar,/if \(id === 'pin' && activeMapTool === 'pin'\) \{\s*closeMapToolPanels\(\);\s*setActiveSessionMapTool\('move'\);\s*setMapFitMenuOpen\(false\);\s*return;\s*\}/);
});
