import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const menu=readFileSync(new URL('../../../src/app/components/session/shared/EntityKebabMenu.tsx',import.meta.url),'utf8');
test('destructive entity menu brightens on hover instead of fading',()=>{
 assert.match(menu,/item\.danger \? ''\s*: 'hover:opacity-75'/);
 assert.match(menu,/\$\{item\.danger \? 'destructive-action' : ''\}/);
 assert.doesNotMatch(menu,/hover:!text-\[#fecaca\]/);
});
