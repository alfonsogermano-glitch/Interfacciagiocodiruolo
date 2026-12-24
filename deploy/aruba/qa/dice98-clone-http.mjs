import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
if(!/^hg_realtime85_\d+$/.test(process.env.PGDATABASE??''))throw Error('Disposable clone required');
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const campaign='a8500000-0000-4000-8000-000000000003';
const player='a8500000-0000-4000-8000-000000000002';
const path=`/vtt/campaigns/${campaign}/chat`;
const cookie=who=>'__Host-hg_session='+(who==='gm'?'A':'B').repeat(43);
const call=(who,suffix,init={})=>fetch(root+path+suffix,{
 ...init,signal:AbortSignal.timeout(10000),
 headers:{cookie:cookie(who),...(init.method==='POST'?{
  origin:process.env.AUTH_ORIGIN,'content-type':'application/json',
 }:{}),...init.headers},
});
const controller=new AbortController();
let stage='startup';
try{
 const response=await fetch(root+path+'/presence-stream',{
  headers:{cookie:cookie('gm')},signal:controller.signal});
 assert.equal(response.status,200);
 const reader=response.body.getReader();
 async function until(event){
  let text='';
  for(let i=0;i<50;i++){
   const chunk=await reader.read();
   if(chunk.done)throw Error('SSE closed');
   text+=new TextDecoder().decode(chunk.value);
   if(text.includes(`event: ${event}\n`))return;
  }
  throw Error('SSE event missing: '+event);
 }
 await until('presence');
 const id=randomUUID();
 const roll={id,campaignId:campaign,rollerId:player,rollerName:'Player',
  visibility:'public',sourceItems:[],createdAt:Date.now(),total:7,formulaText:'1d10'};
 stage='unauthenticated start';
 assert.equal((await fetch(root+path+'/dice-starts',{method:'POST'})).status,401);
 stage='cross-account spoof';
 assert.equal((await call('gm','/dice-starts',{method:'POST',
  body:JSON.stringify({roll})})).status,400);
 stage='start with restricted principal';
 assert.equal((await call('player','/dice-starts',{method:'POST',
  body:JSON.stringify({roll})})).status,201);
 stage='start notification';
 await until('chat-changed');
 stage='authorized start read';
 const active=await call('gm','/dice-starts');
 assert.equal(active.status,200);
 assert.ok((await active.json()).starts.some(start=>start.id===id));
 stage='no premature result';
 const before=await call('gm','');
 assert.ok(!(await before.json()).messages.some(message=>message.id===id));
 stage='duplicate start rejected';
 assert.equal((await call('player','/dice-starts',{method:'POST',
  body:JSON.stringify({roll})})).status,404);
 stage='settled result commit';
 const committed=await call('player','',{method:'POST',body:JSON.stringify({
  id,kind:'roll',content:'1d10',roll,
 })});
 assert.equal(committed.status,201);
 await until('chat-changed');
 const after=await call('gm','');
 assert.ok((await after.json()).messages.some(message=>message.id===id));
 console.log('DICE98_CLONE_OK: early authorized start, private boundary, no premature result, eventual single chat roll');
}catch(error){console.error('DICE98_FAILED_STAGE='+stage);throw error;}
finally{controller.abort();}
