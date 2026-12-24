import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('campaign list excludes unassigned characters without relying on presence capability',()=>{
 const cards=read('ArubaCampaignsPage.tsx');
 assert.match(cards,/if\(characterAssignmentsEnabled\)/);
 assert.match(cards,/filter\(character=>!!character\.playerId\)/);
  assert.match(cards,/justify-center p-7/);
});
test('claimable character group is consistently named Precompilati',()=>{
 for(const name of ['ArubaSessionCharactersPanel.tsx','ArubaAssignedCharacterPanel.tsx']){
  assert.match(read(name),/title="PRECOMPILATI"/);
  assert.doesNotMatch(read(name),/PERSONAGGI DISPONIBILI/);
 }
 assert.match(read('ArubaCampaignPlayerRows.tsx'),/Pubblica come precompilato/);
});
