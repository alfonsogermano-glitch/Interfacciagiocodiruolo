import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createCampaignChatService} from '../src/campaign-chat-service.mjs';

const gm='a1000000-0000-4000-8000-000000000001';
const player='a1000000-0000-4000-8000-000000000002';
const campaign='a1000000-0000-4000-8000-000000000003';
const tokens=new Map([['A'.repeat(43),gm],['B'.repeat(43),player]]);
const subscribers=new Set();
const chatSubscribers=new Set(),privateSubscribers=new Map();
const {chromium}=await import(process.env.HG_PLAYWRIGHT_MODULE?
 pathToFileURL(process.env.HG_PLAYWRIGHT_MODULE).href:'playwright-core');
let revoked=false,directoryReads=0,browser;
const diceStarts=[];
const chat=createCampaignChatService({
  changes:{subscribe(_campaign,callback){subscribers.add(callback);return()=>subscribers.delete(callback);}},
  chatChanges:{subscribe(_campaign,callback){chatSubscribers.add(callback);return()=>chatSubscribers.delete(callback);}},
  privateChanges:{subscribe(user,callback){privateSubscribers.set(user,callback);return()=>privateSubscribers.delete(user);}},
  pool:{query:async(sql,[user,scope,rollId,payload])=>{
   if(sql.includes('start_campaign_dice')){
    if(user!==player||scope!==campaign)return {rows:[{started:false}]};
    diceStarts.push({id:rollId,sender_id:user,roll:JSON.parse(payload),created_at:new Date()});
    for(const callback of chatSubscribers)callback();
    return {rows:[{started:true}]};
   }
   if(sql.includes('list_campaign_dice_starts'))
    return {rows:scope===campaign&&user!==gm&&user!==player?[]:
     scope===campaign?diceStarts:[]};
   directoryReads++;
  return {rows:revoked&&user===player?[]:[
   {profile_id:gm,display_name:'GM',is_gm:true},
   ...(!revoked?[{profile_id:player,display_name:'Player',is_gm:false}]:[]),
  ]};
 }},
});
const app=createApp({checkDatabase:async()=>{},authHandler:createAuthHttpHandler({
 origin:'https://staging.hollowgate.quest',login:async()=>{},revokeSession:async()=>{},
 getSessionUser:async token=>tokens.has(token)?{id:tokens.get(token),role:'standard'}:null,
 campaigns:{list:async()=>[],create:async()=>{},update:async()=>{}},campaignChat:chat,
})});
app.listen(0,'127.0.0.1');await once(app,'listening');
const moduleSources=new Map([
 ['/campaign-presence-stream.mjs',readFileSync(new URL('../../aruba-vtt-pilot/src/campaign-presence-stream.mjs',import.meta.url))],
 ['/chat-event-refresh.mjs',readFileSync(new URL('../../aruba-vtt-pilot/src/chat-event-refresh.mjs',import.meta.url))],
]);
// A streaming HTTP reverse proxy, not a mock EventSource. This does not certify
// the separate production proxy configuration.
const proxy=createServer((req,res)=>{
 if(req.url==='/'){
  res.writeHead(200,{'content-type':'text/html'});
  return res.end(`<script type="module">
   import {subscribeCampaignPresence} from '/campaign-presence-stream.mjs';
   import {subscribeChatRefresh} from '/chat-event-refresh.mjs';
    window.snapshots=[];window.changes=0;window.chatChanges=0;window.privateChanges=0;window.chatRefreshes=0;
   window.stop=subscribeCampaignPresence('${campaign}',people=>window.snapshots.push(people),{
     onChange:()=>window.changes++,
     onChatChange:()=>window.chatChanges++,
     onPrivateChatChange:()=>window.privateChanges++
   });
    window.diceStarts=[];window.diceReads=0;
    window.stopChat=subscribeChatRefresh('${campaign}',async()=>{
     window.chatRefreshes++;
     const response=await fetch('/vtt/campaigns/${campaign}/chat/dice-starts');
     if(response.ok){window.diceReads++;window.diceStarts=(await response.json()).starts;}
    });
  </script>`);
 }
 if(moduleSources.has(req.url)){
  res.writeHead(200,{'content-type':'text/javascript'});return res.end(moduleSources.get(req.url));
 }
 const upstream=request({hostname:'127.0.0.1',port:app.address().port,path:req.url,
  method:req.method,headers:req.headers},incoming=>{
   res.writeHead(incoming.statusCode,incoming.headers);
   incoming.pipe(res);
  });
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});
 res.on('close',()=>upstream.destroy());
 req.pipe(upstream);
});
proxy.listen(0,'127.0.0.1');await once(proxy,'listening');
try{
 browser=await chromium.launch({channel:'chrome',headless:true});
 const contexts=await Promise.all([...tokens.keys()].map(token=>browser.newContext({
  extraHTTPHeaders:{cookie:`__Host-hg_session=${token}`},
 })));
 const pages=await Promise.all(contexts.map(context=>context.newPage()));
 const errors=[];
 pages.forEach(page=>page.on('pageerror',error=>errors.push(error.message)));
 const url=`http://127.0.0.1:${proxy.address().port}/`;
 await pages[0].goto(url);
 await pages[0].waitForFunction(()=>window.snapshots?.length>0);
 await pages[1].goto(url);
 await pages[0].waitForFunction(id=>window.snapshots.at(-1)?.some(p=>p.id===id&&p.isOnline),player);
 const prior=await pages[0].evaluate(()=>window.changes);
 for(const callback of [...subscribers])callback();
  await pages[0].waitForFunction(count=>window.changes>count,prior);
  const before=await Promise.all(pages.map(page=>page.evaluate(()=>({chat:window.chatChanges,private:window.privateChanges,refresh:window.chatRefreshes}))));
  for(const callback of chatSubscribers)callback();
  for(let i=0;i<pages.length;i++){
   await pages[i].waitForFunction(count=>window.chatChanges>count,before[i].chat);
   // The event must actually reach the chat refresh subscriber in every
   // authenticated session, not only the stream callback.
   await pages[i].waitForFunction(count=>window.chatRefreshes>count,before[i].refresh);
  }
  privateSubscribers.get(player)();
  await pages[1].waitForFunction(count=>window.privateChanges>count,before[1].private);
   assert.equal(await pages[0].evaluate(()=>window.privateChanges),before[0].private,
    'another account must not receive private invalidation');
   const rollId='a1000000-0000-4000-8000-000000000009';
   const started={id:rollId,campaignId:campaign,rollerId:player,visibility:'public',
    sourceItems:[],createdAt:Date.now()};
   const startResponse=await fetch(`http://127.0.0.1:${app.address().port}/vtt/campaigns/${campaign}/chat/dice-starts`,{
    method:'POST',headers:{cookie:`__Host-hg_session=${'B'.repeat(43)}`,
     origin:'https://staging.hollowgate.quest','content-type':'application/json'},
    body:JSON.stringify({roll:started}),
   });
   assert.equal(startResponse.status,201);
   for(const page of pages)
    await page.waitForFunction(id=>window.diceStarts.some(start=>start.id===id),rollId);
   assert.equal(diceStarts.length,1,'both screens re-read the same committed start');
 const reads=directoryReads;
 // A bounded observation window asserts the absence of the old 5s polling;
 // waiting is part of this test, never a production scheduling mechanism.
 await pages[0].waitForTimeout(5500);
 assert.equal(directoryReads,reads,'healthy stream performs no periodic HTTP-directory reads');
 revoked=true;
 for(const callback of [...subscribers])callback();
 await pages[0].waitForFunction(id=>!window.snapshots.at(-1)?.some(p=>p.id===id&&p.isOnline),player);
 assert.deepEqual(errors,[]);
 await Promise.all(contexts.map(context=>context.close()));
 console.log('REALTIME_BROWSER_PROXY_OK: two isolated authenticated browser contexts, join, invalidation, no 5s polling, revocation');
}finally{
 await browser?.close();
 proxy.closeAllConnections();app.closeAllConnections();
 await Promise.all([new Promise(resolve=>proxy.close(resolve)),new Promise(resolve=>app.close(resolve))]);
}
