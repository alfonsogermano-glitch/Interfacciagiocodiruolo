import test from 'node:test';
import assert from 'node:assert/strict';
import {createScopedDiceFaceUploader} from '../src/dice-face-upload-scope.mjs';
const initial=()=>({userId:'user',campaignId:'campaign',enabled:true,faceImagesEnabled:true});
const input={ownerProfileId:'user',campaignId:'campaign',customDieId:'die',file:{}};
test('upload scope is checked before decoding and again before transmission',async()=>{
 for(const stage of ['before','prepared']){
  let scope=initial(),decoded=0,sent=0;
  if(stage==='before')scope={...scope,faceImagesEnabled:false};
  const send=createScopedDiceFaceUploader({getScope:()=>scope,prepare:async()=>{
   decoded++;scope={...scope,campaignId:'other'};return {};
  },upload:async()=>{sent++;}});
  await assert.rejects(()=>send(input));
  assert.equal(decoded,stage==='before'?0:1);assert.equal(sent,0);
 }
});
test('concurrent deduplicated uploads keep independent retryable, idempotent leases',async()=>{
 const scope=initial(),released=[];
 let count=0;
 const send=createScopedDiceFaceUploader({getScope:()=>scope,prepare:async()=>({}),upload:async()=>{
  const lease=++count;let fail=lease===1;
  return {assetPath:'same',publicUrl:'same',release:async()=>{
   if(fail){fail=false;throw Error('offline');}released.push(lease);
  }};
 }});
 const [a,b]=await Promise.all([send(input),send(input)]);
 await assert.rejects(a.release,/offline/);
 await Promise.all([a.release(),a.release()]);await a.release();
 assert.deepEqual(released,[1]);
 await b.release();assert.deepEqual(released,[1,2]);
});
test('late completion after logout or same-identity session replacement releases only its own lease',async()=>{
 for(const next of [null,initial(),{...initial(),faceImagesEnabled:false}]){
  let scope=initial(),finish,released=0;
  const send=createScopedDiceFaceUploader({getScope:()=>scope,prepare:async()=>({}),upload:()=>new Promise(resolve=>{finish=resolve;})});
  const pending=send(input);
  await Promise.resolve();
  scope=next;finish({assetPath:'same',publicUrl:'same',release:async()=>{released++;}});
  await assert.rejects(()=>pending);assert.equal(released,1);
 }
});
