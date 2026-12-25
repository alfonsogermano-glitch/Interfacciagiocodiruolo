import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const manager=read('../src/ArubaNarrativeManager.tsx');
const entities=read('../src/ArubaNarrativeEntityManager.tsx');
const world=read('../src/ArubaNarrativeWorldManager.tsx');
const pilot=read('../src/main.tsx');
const campaignHome=read('../src/ArubaCampaignHome.tsx');
const client=read('../src/client.mjs');
test('PNG, Monsters, Clues and Events mount real Aruba CRUD only after server capability',()=>{
 assert.match(pilot,/section as 'npcs'\|'monsters'\|'clues'/);
 assert.match(pilot,/enabled=\{user\.narrativeContentEnabled\}/);
 assert.match(manager,/ArubaNarrativeEntityManager/);
 assert.match(manager,/ArubaNarrativeWorldManager/);
 for(const source of [entities,world]){
  assert.match(source,/listArubaNarrativeContent/);
  assert.match(source,/saveArubaNarrativeContent/);
  assert.match(source,/deleteArubaNarrativeContent/);
  assert.doesNotMatch(source,/supabase/i);
 }
 assert.doesNotMatch(world,/localStorage/i);
 assert.doesNotMatch(manager,/localStorage/i);
 assert.match(pilot,/ruleset=\{activeCampaign\.ruleset\} ownerId=\{user\.id\}/);
});
test('CampaignHome opens real Aruba PNG and Monster details with repeatable contextual selection',()=>{
 assert.match(campaignHome,/onOpenNarrative:\(kind:'npcs'\|'monsters',id:string\)=>void/);
 assert.match(campaignHome,/onClick=\{\(\)=>onOpenNarrative\(kind==='npc'\?'npcs':'monsters',item\.id\)\}/);
 assert.match(pilot,/setNarrativeOpenRequest\(\{kind,id,requestId:\+\+requestSequence\.current\}\)/);
 assert.doesNotMatch(pilot,/setNarrativeOpenRequest[\s\S]{0,160}setSection\(kind\)/);
 assert.match(pilot,/initialSelection=\{narrativeOpenRequest\?\?sessionCharacterRequest\}/);
 const sheets=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(sheets,/<ArubaNarrativeDetailPanel embedded/);
 assert.match(sheets,/requestId=\{selected\.requestId\?\?0\}/);
 assert.match(entities,/initialSelection\?\.requestId/);
 assert.match(entities,/initialSelection/);
 assert.match(entities,/some\(item=>item\.id===initialSelection\.id\)/);
});
test('narrative archive preserves type-specific labels and fail-closed deletion',()=>{
 assert.match(entities,/singular:'PNG'/);
 assert.match(entities,/singular:'Mostro'/);
 assert.match(entities,/plural:'Mostri'/);
 assert.match(world,/Indizi/);
 assert.match(world,/Scoperti:/);
 assert.match(world,/Situazioni & Scelte/);
 assert.match(world,/Trigger/);
 assert.match(world,/Possibili Conseguenze/);
 assert.match(world,/Scelte Possibili/);
 assert.match(client,/method:'DELETE',credentials:'same-origin'/);
 assert.match(client,/data\?\.deleted!==true/);
});
