import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createDiceLibraryCore} from '../src/dice-library-core-gate.mjs';
import {createDiceLibraryService} from '../src/dice-library-service.mjs';
import {CustomDieRejected} from '../src/custom-die-contract.mjs';
const origin='https://staging.hollowgate.quest';
const id=n=>'b4000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),campaign=id(2),item=id(3);
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)};
const headers={...cookie,origin,'content-type':'application/json'};
const noop=async()=>{};
async function run(core,callback,authenticated=true){
 const app=createApp({checkDatabase:noop,authHandler:createAuthHttpHandler({
  origin,login:noop,revokeSession:noop,getSessionUser:async()=>authenticated?{id:actor}:null,
  campaigns:{list:noop,create:noop,update:noop},
  diceFormulas:{list:noop,create:noop,update:noop,remove:noop,reorder:noop},
  diceCore:core,
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port);}
 finally{await new Promise(resolve=>app.close(resolve));}
}
function services(calls=[]){
 const service=collection=>Object.fromEntries(['list','create','update','remove','move'].map(action=>[action,async(...args)=>{
  calls.push({collection,action,args});return {ok:true};
 }]));
 return {customDice:service('dice'),library:service('folders')};
}
test('native library core: disabled flag never queries SQL; startup rejects incomplete schema or dependencies',async()=>{
 let calls=0;
 const pool={query:async()=>{calls++;return {rows:[{installed:true}]};}};
 for(const flag of [undefined,'','false'])assert.equal(await createDiceLibraryCore({flag,pool}),null);
 assert.equal(calls,0);
 await assert.rejects(()=>createDiceLibraryCore({flag:'yes',pool}),/Unsupported/);
 await assert.rejects(()=>createDiceLibraryCore({flag:'true',pool,campaigns:{}}),/requires campaigns and dice formulas/);
 await assert.rejects(()=>createDiceLibraryCore({flag:'true',pool:{query:async()=>({rows:[{installed:false}]})},campaigns:{},diceFormulas:{}}),/SQL 002 and 003/);
 const core=await createDiceLibraryCore({flag:'true',pool,campaigns:{},diceFormulas:{}});
 assert.equal(typeof core.customDice.create,'function');assert.equal(typeof core.library.move,'function');
});
test('core route and capability absent by default; it never advertises complete Custom restoration',async()=>{
 await run(null,async base=>{
  for(const suffix of ['custom-dice','dice-folders','dice-library/move'])
   assert.equal((await fetch(`${base}/vtt/campaigns/${campaign}/${suffix}`,{headers:cookie})).status,404);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.deepEqual(boot.capabilities.diceLibraryCore,{read:false,write:false});
  assert.equal(boot.capabilities.customDice,undefined);
 });
});
test('core routes require current session and exact Origin, preserve actor/campaign and bound method/body',async()=>{
 const calls=[];
 await run(services(calls),async base=>{
  const root=`${base}/vtt/campaigns/${campaign}`;
  for(const collection of ['custom-dice','dice-folders']){
   assert.equal((await fetch(root+'/'+collection)).status,401);
   assert.equal((await fetch(root+'/'+collection,{headers:cookie})).status,200);
   assert.deepEqual(calls.at(-1).args,[actor,campaign]);
   for(const badOrigin of [undefined,'https://evil.example']){
    assert.equal((await fetch(root+'/'+collection,{method:'POST',headers:{...cookie,'content-type':'application/json',...(badOrigin?{origin:badOrigin}:{})},body:'{}'})).status,403);
   }
   assert.equal((await fetch(root+'/'+collection,{method:'POST',headers,body:'{"name":"QA"}'})).status,201);
   assert.deepEqual(calls.at(-1).args,[actor,campaign,{name:'QA'}]);
   assert.equal((await fetch(root+'/'+collection+'/'+item,{method:'PATCH',headers,body:'{"name":"Nuovo"}'})).status,200);
   assert.deepEqual(calls.at(-1).args,[actor,campaign,item,{name:'Nuovo'}]);
   assert.equal((await fetch(root+'/'+collection+'/'+item,{headers:cookie})).status,405);
   assert.equal((await fetch(root+'/'+collection,{method:'DELETE',headers})).status,405);
   const before=calls.length;
   assert.equal((await fetch(root+'/'+collection,{method:'POST',headers,body:JSON.stringify({name:'x'.repeat(100001)})})).status,413);
   assert.equal((await fetch(root+'/'+collection,{method:'POST',headers,body:'{broken'})).status,400);
   assert.equal(calls.length,before);
  }
  assert.equal((await fetch(root+'/custom-dice/'+item,{method:'DELETE',headers})).status,200);
  assert.deepEqual(calls.at(-1).args,[actor,campaign,item]);
  assert.equal((await fetch(root+'/dice-folders/'+item,{method:'DELETE',headers,body:'{"deleteContents":false}'})).status,200);
  assert.deepEqual(calls.at(-1).args,[actor,campaign,item,{deleteContents:false}]);
  const move={nodeType:'custom-die',nodeId:item,destinationFolderId:null,destinationIndex:0};
  assert.equal((await fetch(root+'/dice-library/move',{method:'POST',headers,body:JSON.stringify(move)})).status,200);
  assert.deepEqual(calls.at(-1).args,[actor,campaign,move]);
  assert.equal((await fetch(root+'/dice-library/move',{headers:cookie})).status,405);
  assert.equal((await fetch(root+'/dice-library/move',{method:'POST',headers:{...cookie,'content-type':'application/json'},body:'{}'})).status,403);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.deepEqual(boot.capabilities.diceLibraryCore,{read:true,write:true});
 });
 await run(services(calls),async base=>{
  const before=calls.length;
  assert.equal((await fetch(`${base}/vtt/campaigns/${campaign}/custom-dice`,{headers:cookie})).status,401);
  assert.equal(calls.length,before,'Expired session must not reach private library services');
 },false);
});
test('native core only returns known error messages, never raw database exceptions',async()=>{
 for(const status of [400,404,409]){
  const core=services();
  core.customDice.list=async()=>{throw new CustomDieRejected('Denied core',status);};
  await run(core,async base=>{
   const response=await fetch(`${base}/vtt/campaigns/${campaign}/custom-dice`,{headers:cookie});
   assert.equal(response.status,status);assert.deepEqual(await response.json(),{error:'Denied core'});
  });
 }
 const core=services();core.library.list=async()=>{throw Error('private SQL details');};
 await run(core,async base=>{
  const response=await fetch(`${base}/vtt/campaigns/${campaign}/dice-folders`,{headers:cookie});
  assert.equal(response.status,500);assert.equal((await response.text()).includes('SQL'),false);
 });
});
test('folder service rejects spoofed scope and missing destructive confirmation before SQL',async()=>{
 let calls=0;
 const service=createDiceLibraryService({pool:{query:async()=>{calls++;return {rows:[]};}}});
 for(const body of [{name:'ok',ownerProfileId:actor},{name:'ok',campaignId:campaign},{name:'  '},{name:'ok',iconName:'<script>'}])
  await assert.rejects(()=>service.create(actor,campaign,body),e=>e.status===400);
 for(const body of [{},{deleteContents:'true'},{deleteContents:true,ownerId:actor}])
  await assert.rejects(()=>service.remove(actor,campaign,item,body),e=>e.status===400);
 for(const patch of [{},{parentFolderId:item},{iconName:''}])
  await assert.rejects(()=>service.update(actor,campaign,item,patch),e=>e.status===400);
 for(const body of [
  {nodeType:'custom-die',nodeId:item,destinationFolderId:null,destinationIndex:-1},
  {nodeType:'custom-die',nodeId:item,destinationIndex:0},
  {nodeType:'unknown',nodeId:item,destinationFolderId:null,destinationIndex:0},
 ])await assert.rejects(()=>service.move(actor,campaign,body),e=>e.status===400);
 assert.equal(calls,0);
});
