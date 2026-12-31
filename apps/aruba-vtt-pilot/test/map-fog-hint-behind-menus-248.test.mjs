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

test('Fog persistence hint auto-hides after a couple of seconds and stays hidden while hovering the same fog',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/fogPersistenceHintTimerRef = useRef<number \| null>\(null\);/);
 assert.match(viewport,/fogPersistenceHintDismissedRef = useRef<string \| null>\(null\);/);
 assert.match(viewport,/fogPersistenceHintTimerRef\.current = window\.setTimeout\(\(\) => \{[\s\S]*?fogPersistenceHintDismissedRef\.current = hintId;[\s\S]*?setFogPersistenceHint\(null\);[\s\S]*?\}, 1000\);/);
 assert.match(viewport,/if \(fogPersistenceHintDismissedRef\.current === specialFog\.id\) \{\s*setFogPersistenceHint\(null\);/);
 assert.match(viewport,/fogPersistenceHintDismissedRef\.current = null;\s*setFogPersistenceHint\(null\);/);
});
