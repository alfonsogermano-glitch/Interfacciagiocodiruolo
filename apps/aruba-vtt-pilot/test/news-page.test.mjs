import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../src/ArubaNewsPage.tsx',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
const topbar=readFileSync(new URL('../../../src/app/layout/TopBar.tsx',import.meta.url),'utf8');
test('news menu opens the in-app read-only Aruba news page',()=>{
 assert.match(topbar,/if\(onOpenNews\)onOpenNews\(\);else window\.open\('\/news', '_blank'\)/);
 assert.match(main,/onOpenNews=\{\(\)=>window\.location\.assign\('\/news'\)\}/);
 assert.match(page,/fetch\('\/vtt\/news'/);
 assert.match(page,/Nessuna novità pubblicata ancora/);
 assert.doesNotMatch(page,/\.from\(|supabase|insert|update|delete/);
});
