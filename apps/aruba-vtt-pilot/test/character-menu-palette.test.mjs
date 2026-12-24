import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx',import.meta.url),'utf8');
test('character kebab menu uses the same live palette variables as campaign menu',()=>{
 assert.match(page,/colors=\{\{panel:'var\(--dash-surface\)',border:'var\(--dash-border-soft\)',text:'var\(--dash-text\)'\}\}/);
 assert.equal((page.match(/colors=\{\{panel:'var\(--dash-surface\)'/g)??[]).length,2);
});
