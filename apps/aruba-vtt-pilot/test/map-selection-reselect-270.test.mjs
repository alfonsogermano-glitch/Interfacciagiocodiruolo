import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('After Deseleziona the Select tool stays armed and marquee can start anywhere on the map',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const deselectMapSelection = \(\) => \{[\s\S]*?setSelectionMenu\(null\);[\s\S]*?setActiveSessionMapTool\('select'\);[\s\S]*?setSessionMapSelectionArmed\(true\);/);
 assert.match(viewport,/const beginSelection = \(event: ReactPointerEvent<HTMLDivElement>, ignoreInteractive = false\) => \{/);
 assert.match(viewport,/if \(!selectedTarget && beginSelection\(event, true\)\) \{\s*event\.stopPropagation\(\);\s*return;\s*\}/);
 assert.match(viewport,/const blockedControl = !!target\?\.closest\('\[role="menu"\], \[role="dialog"\], \[role="slider"\], input, textarea, select, \[data-map-calibration-dialog\]'\);/);
});
