import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Measure and Fog snaps show the grid default until overridden, then cycle full/half/off and persist',()=>{
 const store=read('../../../src/app/components/session/mapToolStore.ts');
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Shared snap modes and persisted local preferences for Measure and Fog.
 assert.match(store,/export type SessionMapMeasureSnapMode = 'default' \| 'full-step' \| 'half-step' \| 'off';/);
 assert.match(store,/export type SessionMapSnapMode = SessionMapMeasureSnapMode;/);
 assert.match(store,/gridSnapMode: SessionMapSnapMode/);
 assert.match(store,/hollowgate\.map-measure-preferences\.v2/);
 assert.match(store,/hollowgate\.map-fog-preferences/);
 assert.match(topbar,/const \[measureSnapTooltipOpen, setMeasureSnapTooltipOpen\] = useState\(false\);/);
 assert.match(topbar,/<Tooltip open=\{measureSnapTooltipOpen\}>/);
 assert.match(topbar,/measureSnapHoveredRef\.current = true;\s*setMeasureSnapTooltipOpen\(true\);/);
 assert.match(store,/export function setSessionMapMeasureSnapMode\(mode: SessionMapMeasureSnapMode\)/);
 assert.match(store,/export function useSessionMapMeasureSnapMode\(\)/);
 // Default visual follows the current grid snap setting.
 assert.match(topbar,/const gridDefaultSnapMode: Exclude<SessionMapSnapMode, 'default'> = !gridSettings\.snap/);
 assert.match(topbar,/\? 'off'\s*: gridSettings\.type === 'square' && \(gridSettings\.squareSnapMode \?\? 'half-step'\) === 'half-step'\s*\? 'half-step'\s*: 'full-step';/);
 assert.match(topbar,/const effectiveMeasureSnapMode = measureSnapMode === 'default' \? gridDefaultSnapMode : measureSnapMode;/);
 assert.match(topbar,/const effectiveFogSnapMode = fogSettings\.gridSnapMode === 'default' \? gridDefaultSnapMode : fogSettings\.gridSnapMode;/);
 // Clicking uses the fixed full-step -> half-step -> off cycle (default starts at full-step).
 assert.match(topbar,/const nextToolSnapMode = \(mode: SessionMapSnapMode\): Exclude<SessionMapSnapMode, 'default'> => mode === 'default' \|\| mode === 'off'\s*\? 'full-step'\s*: mode === 'full-step'\s*\? 'half-step'\s*: 'off';/);
 assert.match(topbar,/data-measure-grid-snap/);
 assert.match(topbar,/setSessionMapMeasureSnapMode\(nextToolSnapMode\(effectiveMeasureSnapMode\)\)/);
 assert.match(topbar,/data-fog-grid-snap/);
 assert.match(topbar,/updateSessionMapFogSettings\(\{ gridSnapMode: nextToolSnapMode\(effectiveFogSnapMode\) \}\)/);
 // Both tools share the classic three tooltips, without a special grid-default label.
 assert.match(topbar,/Snap griglia: passo intero \(clic: mezzo passo\)/);
 assert.match(topbar,/Snap griglia: mezzo passo \(clic: disattiva\)/);
 assert.match(topbar,/Snap griglia: disattivato \(clic: passo intero\)/);
 assert.doesNotMatch(topbar,/predefinito griglia/);
 assert.match(topbar,/<TooltipContent side="bottom">\{toolSnapTooltip\(effectiveMeasureSnapMode\)\}<\/TooltipContent>/);
 assert.match(topbar,/<TooltipContent side="bottom">\{toolSnapTooltip\(effectiveFogSnapMode\)\}<\/TooltipContent>/);
 // Both tools follow the grid in default mode and honor their own override otherwise.
 assert.match(viewport,/if \(measureSnapMode === 'off' \|\| gridSettings\.cellSize <= 0\) return point;\s*if \(measureSnapMode === 'default'\) return snapToSessionGrid\(point, gridSettings\);/);
 assert.match(viewport,/if \(gridSettings\.cellSize <= 0 \|\| fogSettings\.gridSnapMode === 'off'\) return point;\s*if \(fogSettings\.gridSnapMode === 'default'\) return snapToSessionGrid\(point, gridSettings\);/);
});
