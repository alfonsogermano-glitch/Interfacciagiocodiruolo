import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Every map toolbar tool, including Seleziona, renders its tooltip above the tool panel',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.doesNotMatch(topbar,/id !== 'select' && <TooltipContent/);
 assert.match(topbar,/<TooltipContent side="bottom">\{label\}<\/TooltipContent>/);
 const tooltip=read('../../../src/app/components/ui/tooltip.tsx');
 assert.match(tooltip,/z-\[1200\]/);
 const selectPanel=read('../../../src/app/layout/TopBar.tsx');
 assert.match(selectPanel,/data-session-select-panel[\s\S]*z-\[1100\]/);
});

test('Selecting the Seleziona toolbar tool auto-arms rectangular selection in one click',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/if \(id === 'select'\) \{\s*setSessionMapSelectionMode\('rectangle'\);\s*setSessionMapSelectionArmed\(true\);\s*\} else \{\s*setSessionMapSelectionArmed\(false\);\s*\}/);
 assert.match(topbar,/setSelectPanelOpen\(id === 'select'\);/);
 // The sub-panel rectangle button reflects the armed state immediately.
 assert.match(topbar,/aria-pressed=\{selectionArmed && selectionMode === 'rectangle'\}/);
});
