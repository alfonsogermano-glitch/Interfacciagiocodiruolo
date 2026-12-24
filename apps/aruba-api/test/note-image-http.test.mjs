import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {CampaignRejected} from '../src/campaign-service.mjs';
const origin='https://staging.hollowgate.quest';
const actor='a1000000-0000-4000-8000-000000000001',campaign='a1000000-0000-4000-8000-000000000002';
const note='a1000000-0000-4000-8000-000000000003',image='a1000000-0000-4000-8000-000000000004';
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)},headers={...cookie,origin,'content-type':'application/json'};
const noop=async()=>{};
async function run(noteImages,callback,noteImageMapEnabled=false){
 const app=createApp({checkDatabase:noop,authHandler:createAuthHttpHandler({
  origin,login:noop,revokeSession:noop,getSessionUser:async()=>({id:actor}),
  campaigns:{list:noop,create:noop,update:noop},
  campaignNotes:{listForMember:noop,create:noop,save:noop,archive:noop},
  campaignFolders:{list:noop,create:noop,update:noop,presentation:noop,archive:noop},
   notesPanelEnabled:true,noteImages,noteImageMapEnabled,
   campaignDocuments:noteImageMapEnabled?{read:noop,save:noop,remove:noop}:null,
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port);}
 finally{await new Promise(resolve=>app.close(resolve));}
}
test('Note image endpoints and capability are absent/false by default',async()=>{
 await run(null,async base=>{
  assert.equal((await fetch(`${base}/vtt/campaigns/${campaign}/note-images/${image}/content`,{headers:cookie})).status,404);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.deepEqual(boot.capabilities.noteImages,{read:false,write:false});
 });
});
test('map image content is independently gated and reauthorizes ETag after hiding the object',async()=>{
 let allowed=true,calls=0;
 const service={upload:noop,cancel:noop,read:async()=>{throw Error('Private Note routine must not authorize a map image');},
  readMap:async(...args)=>{
   calls++;assert.deepEqual(args,[actor,campaign,image]);
   if(!allowed)throw new CampaignRejected('Not published',404);
   return {mimeType:'image/webp',bytes:Buffer.from('shared-map-image'),etag:'"map-note-image"'};
  }};
 await run(service,async base=>{
  assert.equal((await fetch(`${base}/vtt/campaigns/${campaign}/map-note-images/${image}/content`,{headers:cookie})).status,404);
 });
 assert.equal(calls,0);
 await run(service,async base=>{
  const url=`${base}/vtt/campaigns/${campaign}/map-note-images/${image}/content`;
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url,{headers:cookie})).status,200);
  assert.equal((await fetch(url,{headers:{...cookie,'if-none-match':'"map-note-image"'}})).status,304);
  allowed=false;
  const denied=await fetch(url,{headers:{...cookie,'if-none-match':'"map-note-image"'}});
  assert.equal(denied.status,404);assert.equal(denied.headers.get('etag'),null);
  assert.equal(calls,3);
 },true);
});
test('upload and cancellation require cookie session, exact Origin and bounded JSON',async()=>{
 const calls=[];
 await run({upload:async(...args)=>{calls.push(args);return {imageId:image};},read:noop,cancel:async(...args)=>{calls.push(args);return {released:true};}},async base=>{
  const url=`${base}/vtt/campaigns/${campaign}/notes/${note}/images`;
  const body=JSON.stringify({mimeType:'image/png',dataBase64:'AA=='});
  assert.equal((await fetch(url,{method:'POST',body})).status,401);
  assert.equal((await fetch(url,{method:'POST',headers:cookie,body})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{...headers,origin:'https://attacker.invalid'},body})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers,body:'{"x":"'+'.'.repeat(700001)+'"}'})).status,413);
  assert.equal((await fetch(url,{method:'POST',headers,body})).status,201);
  assert.deepEqual(calls[0],[actor,campaign,note,JSON.parse(body)]);
  assert.equal((await fetch(url+'/'+image,{method:'DELETE',headers:cookie})).status,403);
  assert.equal((await fetch(url+'/'+image,{method:'DELETE',headers,body:JSON.stringify({leaseId:note})})).status,200);
  assert.deepEqual(calls[1],[actor,campaign,note,image,note]);
 });
});
test('cached images reuse bytes with 304 ONLY after current-session and current-note authorization',async()=>{
 let allowed=true,reads=0;
 const etag='"test-note-image"';
 await run({upload:noop,cancel:noop,read:async(...args)=>{
  reads++;assert.deepEqual(args,[actor,campaign,image]);
  if(!allowed)throw new CampaignRejected('Immagine non disponibile',404);
  return {mimeType:'image/png',bytes:Buffer.from('optimized-image'),etag};
 }},async base=>{
  const url=`${base}/vtt/campaigns/${campaign}/note-images/${image}/content`;
  assert.equal((await fetch(url,{headers:{'if-none-match':etag}})).status,401);
  assert.equal(reads,0,'An unauthenticated ETag cannot reveal existence');
  const first=await fetch(url,{headers:cookie});
  assert.equal(first.status,200);assert.equal(await first.text(),'optimized-image');
  assert.match(first.headers.get('cache-control'),/private.*no-cache/);
  assert.equal(first.headers.get('vary'),'Cookie');assert.equal(first.headers.get('etag'),etag);
  const cached=await fetch(url,{headers:{...cookie,'if-none-match':etag}});
  assert.equal(cached.status,304);assert.equal((await cached.arrayBuffer()).byteLength,0);
  allowed=false;
  const denied=await fetch(url,{headers:{...cookie,'if-none-match':etag}});
  assert.equal(denied.status,404);assert.equal(denied.headers.get('etag'),null);
  assert.equal(denied.headers.get('cache-control'),'no-store');
  assert.equal(reads,3);
 });
});
