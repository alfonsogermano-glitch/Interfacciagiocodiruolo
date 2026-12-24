import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignService} from '../src/campaign-service.mjs';
const owner='11111111-1111-4111-8111-111111111111';
const campaign='22222222-2222-4222-8222-222222222222';
test('campaign deletion remains disabled until its database migration is verified',()=>{
 const service=createCampaignService({pool:{query:async()=>{throw Error('must not query');}}});
 assert.equal(service.remove,undefined);
});
test('deletion passes only cookie actor, campaign id and exact confirmation to SQL',async()=>{
 const calls=[];
 const service=createCampaignService({deletionEnabled:true,pool:{query:async(sql,args)=>{
  calls.push({sql,args});return {rows:[{id:campaign}]};
 }}});
 assert.deepEqual(await service.remove(owner,campaign,{confirmationName:'La scuola'}),
  {deletedCampaignId:campaign});
 assert.deepEqual(calls[0],{sql:'SELECT hollowgate_vtt.delete_owned_campaign($1,$2,$3) AS id',
  args:[owner,campaign,'La scuola']});
});
test('malformed deletion confirmation is rejected before SQL',async()=>{
 let calls=0;
 const service=createCampaignService({deletionEnabled:true,pool:{query:async()=>{calls++;return {rows:[]};}}});
 for(const body of [null,{},[],{confirmationName:''},{confirmationName:'Test',ownerId:owner}]){
  await assert.rejects(()=>service.remove(owner,campaign,body));
 }
 await assert.rejects(()=>service.remove('invalid',campaign,{confirmationName:'Test'}));
 assert.equal(calls,0);
});
test('a refused SQL deletion never produces frontend success',async()=>{
 const service=createCampaignService({deletionEnabled:true,pool:{query:async()=>({rows:[{id:null}]})}});
 await assert.rejects(()=>service.remove(owner,campaign,{confirmationName:'wrong'}),error=>error.status===409);
});
