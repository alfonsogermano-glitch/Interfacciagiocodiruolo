import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const cards=readFileSync(new URL('../src/ArubaCampaignMenu.tsx',import.meta.url),'utf8');
const menu=readFileSync(new URL('../../../src/app/components/session/shared/EntityKebabMenu.tsx',import.meta.url),'utf8');
test('destructive colour is resolved from palette variables at the trigger',()=>{
 assert.match(cards,/getPropertyValue\('--dash-danger-menu'\)/);
 assert.match(cards,/getPropertyValue\('--dash-danger-text'\)/);
 assert.match(cards,/getPropertyValue\('--dash-danger-border'\)/);
 assert.match(cards,/style=\{dangerColor\?\{color:dangerColor\}:undefined\}/);
 assert.match(menu,/getPropertyValue\('--dash-danger-border'\)/);
 assert.doesNotMatch(menu,/resolveColor\('var\(--dash-danger-text\)', colors\.text\)/);
});
