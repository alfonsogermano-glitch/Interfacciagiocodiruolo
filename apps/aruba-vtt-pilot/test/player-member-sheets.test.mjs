import test from 'node:test';
import assert from 'node:assert/strict';
import {listMemberPlayerSheets,readClaimedPlayerSheet} from '../src/client.mjs';
const campaign='33333333-3333-4333-8333-333333333333';
const character='44444444-4444-4444-8444-444444444444';
const gm='11111111-1111-4111-8111-111111111111';
const response=value=>({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>value});
const pg={id:character,campaignId:campaign,ownerId:gm,name:'Mara',status:'active',sheetData:{style:'Jock'}};

test('player sheet client uses new scoped read and rejects private narrative keys',async()=>{
 const calls=[];
 const fetchImpl=async(url,options)=>{calls.push({url,options});return response({
  characters:[pg],npcs:[{id:character,campaignId:campaign,name:'PNG'}],monsters:[],
 });};
 const value=await listMemberPlayerSheets(fetchImpl,campaign);
 assert.equal(value.characters[0].name,'Mara');
 assert.equal(value.npcs[0].name,'PNG');
 assert.equal(calls[0].url,'/vtt/player-sheets?campaignId='+campaign);
 assert.equal(calls[0].options.cache,'no-store');
 await assert.rejects(()=>listMemberPlayerSheets(async()=>response({
  characters:[],npcs:[{id:character,campaignId:campaign,name:'PNG',notes:'private'}],monsters:[],
 }),campaign),/non valida/);
});

test('claimed sheet requires a matching identity and treats 404 as absent',async()=>{
 assert.equal(await readClaimedPlayerSheet(async()=>({status:404}),campaign,character),null);
 await assert.rejects(()=>readClaimedPlayerSheet(async()=>response({character:{...pg,id:gm}}),campaign,character),/non valida/);
 assert.equal((await readClaimedPlayerSheet(async()=>response({character:pg}),campaign,character)).name,'Mara');
});
