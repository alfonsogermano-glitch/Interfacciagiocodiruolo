import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createNarrativeLocationService} from '../src/narrative-location-service.mjs';
import {validateNarrativeContentDraft} from '../src/narrative-content-contract.mjs';

const origin='https://staging.hollowgate.quest';
const owner='971e26ae-eecb-4f37-ad03-56b0c3000789';
const campaign='be2f1a87-b8ee-4b34-9da0-07efda11379a';
const location='aa2f1a87-b8ee-4b34-9da0-07efda11379a';
const chapter='bb2f1a87-b8ee-4b34-9da0-07efda11379a';
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)};

test('narrative contract accepts validated environmentId placement while keeping mapLocationId fail-closed',()=>{
 const clue=validateNarrativeContentDraft(campaign,'clues',{id:chapter,title:'Indizio',environmentId:location,chapterId:chapter});
 assert.equal(clue.environmentId,location);
 const npc=validateNarrativeContentDraft(campaign,'npcs',{id:chapter,name:'Mara',environmentId:location,chapterId:chapter});
 assert.equal(npc.environmentId,location);
 assert.throws(()=>validateNarrativeContentDraft(campaign,'npcs',{id:chapter,name:'Mara',mapLocationId:location}));
 assert.throws(()=>validateNarrativeContentDraft(campaign,'clues',{id:chapter,title:'X',folderId:location}));
});

test('narrative location service is cookie-owner scoped and returns payload metadata',async()=>{
 const calls=[];
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.includes('narrative_content_owner_authorized'))return {rows:[{allowed:true}]};
  if(sql.includes('list_owned_locations'))return {rows:[{id:location,campaign_id:campaign,kind:'environment',
   payload:{id:location,campaignId:campaign,name:'Sala',chapterId:chapter}}]};
  throw Error('Unexpected query');}};
 const service=createNarrativeLocationService({pool});
 const result=await service.list(owner,campaign);
 assert.deepEqual(result.locations,[{id:location,campaignId:campaign,kind:'environment',
  name:'Sala',chapterId:chapter}]);
 assert.equal(calls[0].args[0],owner);
 assert.equal(calls[1].args[0],owner);
 await assert.rejects(()=>service.list(owner,'bad'));
 assert.equal(calls.length,2);
});

test('locations HTTP endpoint requires active cookie and GET only',async()=>{
 const calls=[];
 const locations={list:async(...args)=>{calls.push(args);return {locations:[]};}};
 const baseService={list:async()=>({}),save:async()=>({}),remove:async()=>({})};
 const handler=createAuthHttpHandler({
  origin,login:async()=>{},getSessionUser:async()=>({id:owner}),revokeSession:async()=>{},
  campaigns:{list:async()=>({campaigns:[]}),create:async()=>{},update:async()=>{}},
  chapters:baseService,scenes:baseService,
  narrativeContent:{list:async()=>({items:[]}),save:async()=>{},remove:async()=>{}},
  narrativeLocations:locations,
 });
 const server=createApp({checkDatabase:async()=>{},authHandler:handler});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const url=base+'/vtt/campaigns/'+campaign+'/locations';
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url,{headers:cookie})).status,200);
  assert.equal((await fetch(url,{method:'POST',headers:{...cookie,origin,'content-type':'application/json'},body:'{}'})).status,405);
  assert.deepEqual(calls,[[owner,campaign]]);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
