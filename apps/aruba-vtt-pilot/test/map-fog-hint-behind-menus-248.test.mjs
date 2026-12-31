import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Fog persistence hint stays behind element menus',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/\{isOwner && fogPersistenceHint && <div className="pointer-events-none absolute z-40 /);
 assert.doesNotMatch(viewport,/fogPersistenceHint[\s\S]{0,400}z-\[10040\]/);
 // Element menus are rendered above the hint (z-50 > z-40).
 assert.match(viewport,/const tokenMenuWidth[\s\S]*role="menu" className="absolute z-50 /);
 assert.match(viewport,/poiMenu &&[\s\S]*role="menu" className="absolute z-50 /);
});
