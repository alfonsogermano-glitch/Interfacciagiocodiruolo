import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteOwnedCampaign} from '../src/campaign-delete.mjs';
const id='22222222-2222-4222-8222-222222222222';
test('delete sends exact confirmation, and does not invent a successful deletion',async()=>{
 let request;
 const result=await deleteOwnedCampaign(async(url,init)=>{
  request={url,init};return new Response(JSON.stringify({deletedCampaignId:id}));
 },id,'Campagna ');
 assert.equal(result,id);
 assert.equal(request.init.method,'DELETE');
 assert.equal(request.init.credentials,'same-origin');
 assert.deepEqual(JSON.parse(request.init.body),{confirmationName:'Campagna '});
 await assert.rejects(()=>deleteOwnedCampaign(async()=>new Response('{}'),id,'Campagna'),/non confermata/);
 await assert.rejects(()=>deleteOwnedCampaign(async()=>new Response('{"error":"Non autorizzato"}',{status:403}),id,'Campagna'),/Non autorizzato/);
});
