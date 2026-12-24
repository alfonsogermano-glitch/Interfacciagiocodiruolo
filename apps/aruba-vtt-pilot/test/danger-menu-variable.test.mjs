import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const menu=readFileSync(new URL('../../../src/app/components/session/shared/EntityKebabMenu.tsx',import.meta.url),'utf8');
test('destructive menu red is a palette-derived variable resolved at trigger',()=>{
 assert.match(css,/\[data-dashboard-palette\]\{--dash-danger-menu:#f87171\}/);
 assert.match(css,/\.destructive-action\{color:var\(--dash-danger-menu,var\(--dash-danger-text,#f87171\)\)!important\}/);
 assert.match(menu,/computed\.getPropertyValue\('--dash-danger-menu'\)\.trim\(\)/);
 assert.match(menu,/getPropertyValue\('--dash-danger-text'\)\.trim\(\)/);
 assert.match(menu,/getPropertyValue\('--dash-danger-border'\)\.trim\(\)/);
});
