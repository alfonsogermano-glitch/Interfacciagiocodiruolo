import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createCampaignChatService} from '../src/campaign-chat-service.mjs';

const gm='a1000000-0000-4000-8000-000000000001';
const player='a1000000-0000-4000-8000-000000000002';
const campaign='a1000000-0000-4000-8000-000000000003';
const tokens=new Map([['A'.repeat(43),gm],['B'.repeat(43),player]]);

test('real HTTP streams authenticate two sessions, push invalidation and close revoked clients',async()=>{
 let revoked=false;
 const callbacks=new Set(),controllers=[],readers=[];
  const changes={subscribe(_id,fn){callbacks.add(fn);return()=>callbacks.delete(fn);}};
 const publicCallbacks=new Set(),privateCallbacks=new Map();
 const chatChanges={subscribe(id,fn){assert.equal(id,campaign);publicCallbacks.add(fn);return()=>publicCallbacks.delete(fn);}};
 const privateChanges={subscribe(id,fn){privateCallbacks.set(id,fn);return()=>privateCallbacks.delete(id);}};
 const chat=createCampaignChatService({changes,chatChanges,privateChanges,pool:{query:async(_sql,[user])=>({
  rows:revoked&&user===player?[]:[
   {profile_id:gm,display_name:'GM',is_gm:true},
   ...(!revoked?[{profile_id:player,display_name:'Player',is_gm:false}]:[]),
  ],
 })}});
 const handler=createAuthHttpHandler({
  origin:'https://staging.hollowgate.quest',login:async()=>{},
  getSessionUser:async token=>tokens.has(token)?{id:tokens.get(token),role:'standard'}:null,
  revokeSession:async()=>{},campaignChat:chat,
  campaigns:{list:async()=>[],create:async()=>{},update:async()=>{}},
 });
 const app=createApp({checkDatabase:async()=>{},authHandler:handler});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url=`http://127.0.0.1:${app.address().port}/vtt/campaigns/${campaign}/chat/presence-stream`;
 async function open(token){
  const controller=new AbortController();controllers.push(controller);
  const response=await fetch(url,{headers:{cookie:`__Host-hg_session=${token}`},signal:controller.signal});
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/text\/event-stream/);
  assert.equal(response.headers.get('x-accel-buffering'),'no');
  const reader=response.body.getReader();readers.push(reader);
  return reader;
 }
 async function until(reader,predicate){
  let text='';
  for(let i=0;i<20;i++){
   const chunk=await reader.read();
   if(chunk.done)return {text,done:true};
   text+=new TextDecoder().decode(chunk.value);
   if(predicate(text))return {text,done:false};
  }
  throw Error('Expected stream event missing');
 }
 try{
  assert.equal((await fetch(url)).status,401);
  const gmReader=await open('A'.repeat(43));
  await until(gmReader,text=>text.includes('event: presence'));
  const playerReader=await open('B'.repeat(43));
  await until(playerReader,text=>text.includes(`"id":"${player}"`)&&text.includes('"isOnline":true'));
  for(const callback of callbacks)callback();
  const update=await until(gmReader,text=>text.includes('event: campaign-changed'));
   assert.match(update.text,/event: campaign-changed\ndata: \{\}/);
   assert.deepEqual(new Set(privateCallbacks.keys()),new Set([gm,player]));
   for(const callback of publicCallbacks)callback();
   const publicUpdate=await until(gmReader,text=>text.includes('event: chat-changed'));
   assert.match(publicUpdate.text,/event: chat-changed\ndata: \{\}/);
   privateCallbacks.get(player)();
   const privateUpdate=await until(playerReader,text=>text.includes('event: private-chat-changed'));
   assert.match(privateUpdate.text,/event: private-chat-changed\ndata: \{\}/);
   // Use a subsequent public event as a barrier on the GM stream; it must
   // not contain another user's private invalidation.
   for(const callback of publicCallbacks)callback();
   const barrier=await until(gmReader,text=>text.includes('event: chat-changed'));
   assert.doesNotMatch(barrier.text,/event: private-chat-changed/);
  revoked=true;
  for(const callback of [...callbacks])callback();
  const departure=await until(playerReader,()=>false);
  assert.equal(departure.done,true);
 }finally{
  for(const controller of controllers)controller.abort();
  await Promise.allSettled(readers.map(reader=>reader.cancel()));
  app.closeAllConnections();
  await new Promise(resolve=>app.close(resolve));
 }
});
