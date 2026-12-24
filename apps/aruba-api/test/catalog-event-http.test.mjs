import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {withCatalogEvents} from '../src/catalog-event-http.mjs';
test('catalog HTTP authenticates session, isolates user subscriptions and rejects revoked sessions',async()=>{
 const subscriptions=new Map(),tokens=new Map([['A'.repeat(43),'user-a'],['B'.repeat(43),'user-b']]);
 const app=createApp({checkDatabase:async()=>{},authHandler:withCatalogEvents({
  fallback:(_req,res)=>{res.writeHead(404);res.end();},
  getSessionUser:async token=>tokens.has(token)?{id:tokens.get(token)}:null,
  changes:{subscribe(user,callback){subscriptions.set(user,callback);return()=>subscriptions.delete(user);}},
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url=`http://127.0.0.1:${app.address().port}/vtt/catalog/events`;
 const controllers=[],readers=[];
 try{
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url,{headers:{cookie:'__Host-hg_session='+ 'Z'.repeat(43)}})).status,401);
  assert.equal((await fetch(url,{method:'POST'})).status,405);
  for(const token of tokens.keys()){
   const controller=new AbortController();controllers.push(controller);
   const response=await fetch(url,{headers:{cookie:'__Host-hg_session='+token},
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
   assert.equal(response.status,200);
   const reader=response.body.getReader();readers.push(reader);
   assert.match(new TextDecoder().decode((await reader.read()).value),/event: catalog-changed/);
  }
  assert.deepEqual([...subscriptions.keys()],['user-a','user-b']);
  subscriptions.get('user-a')();
  assert.equal((await readers[0].read()).done,false);
  tokens.delete('B'.repeat(43));
  subscriptions.get('user-b')();
  assert.equal((await readers[1].read()).done,true);
 }finally{
  controllers.forEach(controller=>controller.abort());
  await Promise.allSettled(readers.map(reader=>reader.cancel()));
  app.closeAllConnections();await new Promise(resolve=>app.close(resolve));
 }
});
test('notification stream is session-bound and publishes only to the recipient',async()=>{
 const subscriptions=new Map();
 const token='N'.repeat(43),recipient='11111111-1111-4111-8111-111111111111';
 const app=createApp({checkDatabase:async()=>{},authHandler:withCatalogEvents({
  path:'/vtt/notifications/events',eventName:'notifications-changed',
  fallback:(_req,res)=>{res.writeHead(404);res.end();},
  getSessionUser:async value=>value===token?{id:recipient}:null,
  changes:{subscribe(user,callback){subscriptions.set(user,callback);return()=>subscriptions.delete(user);}},
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url=`http://127.0.0.1:${app.address().port}/vtt/notifications/events`;
 const controller=new AbortController();
 let reader;
 try{
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url.replace('notifications','catalog'),{headers:{cookie:'__Host-hg_session='+token}})).status,404);
  const response=await fetch(url,{headers:{cookie:'__Host-hg_session='+token},signal:controller.signal});
  assert.equal(response.status,200);
  reader=response.body.getReader();
  assert.match(new TextDecoder().decode((await reader.read()).value),/event: notifications-changed/);
  assert.deepEqual([...subscriptions.keys()],[recipient]);
  subscriptions.get(recipient)();
  assert.match(new TextDecoder().decode((await reader.read()).value),/event: notifications-changed/);
 }finally{
  controller.abort();await reader?.cancel().catch(()=>{});
  app.closeAllConnections();await new Promise(resolve=>app.close(resolve));
 }
});
