import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Selection panel selected icons use the same solid accent style as the central TopBar',()=>{
 const source=read('../../../src/app/layout/TopBar.tsx');
 // Central toolbar active style: solid dash-accent background, strong text, no outline.
 assert.match(source,/activeMapTool === id \? 'bg-\[var\(--dash-accent\)\] text-\[var\(--dash-text-strong\)\]'/);
 // Both selection mode buttons (rectangle and freehand) must mirror that style when active.
 assert.match(source,/selectionArmed && selectionMode === 'rectangle' \? 'border-transparent bg-\[var\(--dash-accent\)\] text-\[var\(--dash-text-strong\)\]'/);
 assert.match(source,/selectionArmed && selectionMode === 'freehand' \? 'border-transparent bg-\[var\(--dash-accent\)\] text-\[var\(--dash-text-strong\)\]'/);
 assert.doesNotMatch(source,/selectionArmed && selectionMode === 'rectangle' \? 'border-\[var\(--dash-accent\)\] bg-\[var\(--dash-accent\)\]\/20/);
 assert.doesNotMatch(source,/selectionArmed && selectionMode === 'freehand' \? 'border-\[var\(--dash-accent\)\] bg-\[var\(--dash-accent\)\]\/20/);
});
