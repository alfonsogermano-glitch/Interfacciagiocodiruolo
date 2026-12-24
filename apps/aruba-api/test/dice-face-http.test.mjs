import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createDiceFaceImageGate} from '../src/dice-library-core-gate.mjs';
import {CustomDieRejected} from '../src/custom-die-contract.mjs';
const origin='https://staging.hollowgate.quest';
const id=n=>'b9000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),campaign=id(2),die=id(3),image=id(4),lease=id(5);
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)};
const headers={...cookie,origin,'content-type':'application/json'};
const noop=async()=>{};
const core={customDice:{list:noop,create:noop,update:noop,remove:noop},library:{list:noop,create:noop,update:noop,remove:noop,move:noop}};
async function run(face,callback,authenticated=true){
 const app=createApp({checkDatabase:noop,authHandler:createAuthHttpHandler({
  origin,login:noop,revokeSession:noop,getSessionUser:async()=>authenticated?{id:actor}:null,
  campaigns:{list:noop,create:noop,update:noop},
  diceFormulas:{list:noop,create:noop,update:noop,remove:noop,reorder:noop},
  diceCore:core,diceFaceImages:face,
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port);}
 finally{await new Promise(resolve=>app.close(resolve));}
}
const bytes=Buffer.from('immagine privata');
const service=(calls=[])=>({
 images:{
  upload:async(...args)=>{calls.push(['upload',...args]);return {imageId:image,leaseId:lease,assetPath:image,
   publicUrl:`/vtt/campaigns/${campaign}/dice-face-images/${image}/content`,width:1,height:1,byteLength:bytes.length};},
  read:async(...args)=>{calls.push(['read',...args]);return {mimeType:'image/webp',bytes,etag:'"dice-face-etag"'};},
  cancel:async(...args)=>{calls.push(['cancel',...args]);return {released:true};},
  collectExpired:async()=>({collected:0}),
 },
 customDice:core.customDice,
});
test('face gate stays off and requires core plus migrated schema',async()=>{
 let calls=0;const pool={query:async()=>{calls++;return {rows:[{installed:true}]};}};
 for(const flag of [undefined,'','false'])assert.equal(await createDiceFaceImageGate({flag,pool,core}),null);
 assert.equal(calls,0);
 await assert.rejects(()=>createDiceFaceImageGate({flag:'yes',pool,core}),/Unsupported/);
 await assert.rejects(()=>createDiceFaceImageGate({flag:'true',pool,core:null}),/core/);
 await assert.rejects(()=>createDiceFaceImageGate({flag:'true',pool:{query:async()=>({rows:[{installed:false}]})},core}),/SQL 004 and 005/);
 const enabled=await createDiceFaceImageGate({flag:'true',pool,core});
 assert.equal(typeof enabled.images.read,'function');
 assert.equal(enabled.customDice.create===core.customDice.create,false,'Enabled gate must accept image references');
});
test('face routes are absent by default and never advertise full restoration',async()=>{
 await run(null,async base=>{
  for(const url of [`custom-dice/${die}/face-images`,`dice-face-images/${image}/content`])
   assert.equal((await fetch(`${base}/vtt/campaigns/${campaign}/${url}`,{headers:cookie})).status,404);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.deepEqual(boot.capabilities.diceFaceImages,{read:false,write:false});
  assert.equal(boot.capabilities.customDice,undefined);
 });
});
test('face upload/cancel require session, Origin and exact scope; read reauthorizes before 304',async()=>{
 const calls=[];
 await run(service(calls),async base=>{
  const root=`${base}/vtt/campaigns/${campaign}`;
  const upload=root+`/custom-dice/${die}/face-images`;
  const read=root+`/dice-face-images/${image}/content`;
  assert.equal((await fetch(upload)).status,401);
  assert.equal((await fetch(read)).status,401);
  const body=JSON.stringify({mimeType:'image/webp',dataBase64:bytes.toString('base64')});
  assert.equal((await fetch(upload,{method:'POST',headers:{...cookie,'content-type':'application/json'},body})).status,403);
  const created=await fetch(upload,{method:'POST',headers,body});
  assert.equal(created.status,201);
  const ack=await created.json();assert.equal(ack.imageId,image);assert.equal(ack.leaseId,lease);
  assert.deepEqual(calls[0],['upload',actor,campaign,die,{mimeType:'image/webp',dataBase64:bytes.toString('base64')}]);
  const first=await fetch(read,{headers:cookie});
  assert.equal(first.status,200);assert.equal(first.headers.get('etag'),'"dice-face-etag"');
  assert.equal(first.headers.get('cache-control'),'private, no-cache, must-revalidate');
  assert.equal(first.headers.get('vary'),'Cookie');
  assert.deepEqual(Buffer.from(await first.arrayBuffer()),bytes);
  assert.deepEqual(calls[1],['read',actor,campaign,image]);
  assert.equal((await fetch(read,{headers:{...cookie,'if-none-match':'"dice-face-etag"'}})).status,304);
  assert.equal((await fetch(upload+'/'+image,{method:'DELETE',headers:{...cookie,'content-type':'application/json'},body:'{"leaseId":"x"}'})).status,403);
  assert.equal((await fetch(upload+'/'+image,{method:'DELETE',headers,body:JSON.stringify({leaseId:lease})})).status,200);
  assert.deepEqual(calls.at(-1),['cancel',actor,campaign,die,image,{leaseId:lease}]);
  assert.equal((await fetch(upload,{headers:cookie})).status,405);
  assert.equal((await fetch(upload+'/'+image,{method:'PATCH',headers,body:'{}'})).status,405);
  assert.equal((await fetch(read,{method:'POST',headers,body:'{}'})).status,405);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.deepEqual(boot.capabilities.diceFaceImages,{read:true,write:true});
 });
 await run(service(calls),async base=>{
  const before=calls.length;
  assert.equal((await fetch(`${base}/vtt/campaigns/${campaign}/dice-face-images/${image}/content`,{headers:cookie})).status,401);
  assert.equal(calls.length,before);
 },false);
});
test('face errors stay bounded and stale sessions cannot reach private bytes',async()=>{
 for(const status of [400,404,409]){
  const g=service();g.images.read=async()=>{throw new CustomDieRejected('Faccia non disponibile',status);};
  await run(g,async base=>{
   const result=await fetch(`${base}/vtt/campaigns/${campaign}/dice-face-images/${image}/content`,{headers:cookie});
   assert.equal(result.status,status);assert.deepEqual(await result.json(),{error:'Faccia non disponibile'});
  });
 }
 const g=service();g.images.read=async()=>{throw Error('private SQL detail');};
 await run(g,async base=>{
  const result=await fetch(`${base}/vtt/campaigns/${campaign}/dice-face-images/${image}/content`,{headers:cookie});
  assert.equal(result.status,500);assert.equal((await result.text()).includes('SQL'),false);
 });
});
test('enabled image gate supplies custom-die CRUD instead of the image-disabled core service',async()=>{
 const calls=[];
 const face=service();
 face.customDice=Object.fromEntries(['list','create','update','remove'].map(method=>[method,async(...args)=>{
  calls.push([method,...args]);return {ack:method};
 }]));
 await run(face,async base=>{
  const root=`${base}/vtt/campaigns/${campaign}/custom-dice`;
  for(const [method,url,body] of [['GET',root],['POST',root,{}],['PATCH',root+'/'+die,{}],['DELETE',root+'/'+die]]){
   const result=await fetch(url,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
   assert.equal(result.status,method==='POST'?201:200);
   assert.equal((await result.json()).ack,({GET:'list',POST:'create',PATCH:'update',DELETE:'remove'})[method]);
  }
 });
 assert.deepEqual(calls.map(c=>c.slice(0,3)),['list','create','update','remove'].map(method=>[method,actor,campaign]));
});
test('HTTP upload envelope accommodates 128 KiB base64 but remains bounded',async()=>{
 const calls=[];
 await run(service(calls),async base=>{
  const url=`${base}/vtt/campaigns/${campaign}/custom-dice/${die}/face-images`;
  const dataBase64=Buffer.alloc(128*1024).toString('base64');
  assert.equal((await fetch(url,{method:'POST',headers,body:JSON.stringify({mimeType:'image/png',dataBase64})})).status,201);
  assert.equal(calls[0][4].dataBase64,dataBase64);
  const before=calls.length;
  const tooLarge=await fetch(url,{method:'POST',headers,body:JSON.stringify({dataBase64:'A'.repeat(180001)})});
  assert.equal(tooLarge.status,413);
  assert.equal(calls.length,before);
 });
});
