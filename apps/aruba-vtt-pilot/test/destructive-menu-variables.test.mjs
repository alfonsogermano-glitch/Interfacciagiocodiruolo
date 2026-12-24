import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const menu=readFileSync(new URL('../../../src/app/components/session/shared/EntityKebabMenu.tsx',import.meta.url),'utf8');
const cards=readFileSync(new URL('../src/ArubaCampaignMenu.tsx',import.meta.url),'utf8');
test('destructive hover uses palette variables and no absolute colour',()=>{
 assert.match(css,/\.destructive-action\{color:var\(--dash-danger-menu,var\(--dash-danger-text,#f87171\)\)!important\}/);
 assert.match(css,/filter:brightness\(1\.35\)/);
 assert.match(css,/background:color-mix\(in srgb,var\(--dash-danger-bg\) 65%,transparent\)/);
 assert.doesNotMatch(css,/\.destructive-action:hover[^}]*#[0-9a-f]{6}/);
 assert.match(cards,/className="destructive-action"/);
 assert.match(menu,/'destructive-action'/);
 assert.match(menu,/computed\.getPropertyValue\('--dash-danger-menu'\)\.trim\(\)/);
 assert.doesNotMatch(menu,/item\.danger \? '#[0-9a-f]{6}'/);
});
