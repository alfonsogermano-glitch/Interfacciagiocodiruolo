import test from 'node:test';import assert from 'node:assert/strict';import {validateCampaignDocumentValue} from '../src/campaign-document-contract.mjs';import {createCampaignDocumentService} from '../src/campaign-document-service.mjs';
const owner='4a3465ec-47d7-4021-9f0d-e70da8cbd001',campaign='f24f6bdd-a5f7-4521-aa16-bc0854dc5841',location='e2244c0b-4b67-45c2-901a-2b4d3f7c8c42',map={locations:[{id:location,name:'Atrio',description:'',x:100,y:200}],mapNotes:'Varco'};
test('campaign document accepts bounded original map and rejects unknown keys or legacy assets',()=>{assert.deepEqual(validateCampaignDocumentValue(campaign,'map',map),map);assert.throws(()=>validateCampaignDocumentValue(campaign,'unknown',{}));assert.throws(()=>validateCampaignDocumentValue(campaign,'map',{...map,mapNotes:'https://x.supabase.co/file'}));});
test('campaign document service uses owner-only SQL functions',async()=>{const calls=[],pool={query:async(sql,args)=>{calls.push([sql,args]);if(sql.includes('owner_authorized'))return {rows:[{allowed:true}]};if(sql.includes('read_owned'))return {rows:[{payload:map}]};if(sql.includes('save_owned'))return {rows:[{saved:true}]};return {rows:[{delete_owned_campaign_document:true}]};}};const service=createCampaignDocumentService({pool});assert.deepEqual((await service.read(owner,campaign,'map')).value,map);assert.deepEqual((await service.save(owner,campaign,'map',map)).value,map);assert.equal((await service.remove(owner,campaign,'map')).deleted,true);assert.equal(calls.every(([,args])=>args[0]===owner&&args[1]===campaign),true);});
test('map image authorization and quota failures cannot be reported as successful document saves',async()=>{
 for(const [code,message,status] of [
  ['42501','Map Note image not authorized',403],
  ['P0001','Note image storage quota reached',409],
 ]){
  const service=createCampaignDocumentService({pool:{query:async sql=>{
   if(sql.includes('owner_authorized'))return {rows:[{allowed:true}]};
   throw Object.assign(Error(message),{code});
  }}});
  await assert.rejects(()=>service.save(owner,campaign,'session-map-drawings',{}),error=>error.status===status);
 }
});
