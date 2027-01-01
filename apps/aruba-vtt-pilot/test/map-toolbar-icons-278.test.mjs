import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Calibra mappa uses ScanEye and Simula visuale giocatori uses ScanLine',()=>{
 const topbar=read('../../../src/app/layout/TopBar.tsx');
 assert.match(topbar,/data-session-map-calibrate[\s\S]*?<ScanEye className="h-4\.5 w-4\.5" \/>/);
 assert.match(topbar,/aria-label="Simula visuale giocatori"[\s\S]*?<ScanLine data-static-icon className="h-4\.5 w-4\.5" \/>/);
 assert.doesNotMatch(topbar,/data-session-map-calibrate[\s\S]{0,900}<ScanLine/);
});
