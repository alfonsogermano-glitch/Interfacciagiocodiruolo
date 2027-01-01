import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Measure has an independent snap override with default/full/half/off modes',()=>{
 const store=read('../../../src/app/components/session/mapToolStore.ts');
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(store,/export type SessionMapMeasureSnapMode = 'default' \| 'full-step' \| 'half-step' \| 'off';/);
 assert.match(store,/export function setSessionMapMeasureSnapMode\(mode: SessionMapMeasureSnapMode\)/);
 assert.match(store,/export function useSessionMapMeasureSnapMode\(\)/);
 assert.match(store,/hollowgate\.map-measure-preferences/);
 assert.match(topbar,/data-measure-grid-snap/);
 assert.match(topbar,/const order = \['default', 'full-step', 'half-step', 'off'\] as const;/);
 assert.match(topbar,/setSessionMapMeasureSnapMode\(order\[\(order\.indexOf\(measureSnapMode\) \+ 1\) % order\.length\]\);/);
 assert.match(topbar,/Snap misura: predefinito griglia/);
 assert.match(topbar,/Snap misura: passo intero/);
 assert.match(topbar,/Snap misura: mezzo passo/);
 assert.match(topbar,/Snap misura: disattivato/);
 assert.match(viewport,/const measureSnapMode = useSessionMapMeasureSnapMode\(\);/);
 assert.match(viewport,/const snapMeasurePointToGrid = \(point: SessionMapPoint\) => \{/);
 assert.match(viewport,/if \(measureSnapMode === 'off' \|\| gridSettings\.cellSize <= 0\) return point;/);
 assert.match(viewport,/if \(measureSnapMode === 'default'\) return snapToSessionGrid\(point, gridSettings\);/);
 assert.match(viewport,/const step = measureSnapMode === 'full-step' \? gridSettings\.cellSize : gridSettings\.cellSize \/ 2;/);
 assert.match(viewport,/return point \? snapMeasurePointToGrid\(point\) : null;/);
});
