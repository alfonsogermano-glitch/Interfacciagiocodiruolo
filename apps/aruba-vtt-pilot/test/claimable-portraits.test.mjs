import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('claimable catalog cards read authorized binary portraits instead of sheet image URLs',()=>{
 const source=readFileSync(new URL('../src/ArubaCatalogService.ts',import.meta.url),'utf8');
 const start=source.indexOf('export async function loadAvailableCharactersInCampaigns(');
 const end=source.indexOf('export async function claimCharacter(',start);
 const body=source.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.match(body,/readCharacterPortrait\(fetch,id,row\.id\)/);
 assert.match(body,/row\.hasPortrait===true\?await readCharacterPortrait/);
 assert.match(body,/portraitImageUrl:portrait\?\?undefined/);
 assert.match(body,/portraitSourceImageUrl:undefined/);
});
