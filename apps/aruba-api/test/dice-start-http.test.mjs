import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createCampaignChatService} from '../src/campaign-chat-service.mjs';

const campaign='a9800000-0000-4000-8000-000000000001';
const sender='a9800000-0000-4000-8000-000000000003';
const member='a9800000-0000-4000-8000-000000000004';
const stranger='a9800000-0000-4000-8000-000000000005';
const id='a9800000-0000-4000-8000-000000000006';
test('authenticated dice start validates sender, scope and origin without a chat result',async()=>{
 const stored=[];
 const pool={query:async(sql,params)=>{
  if(sql.includes('start_campaign_dice')){
   stored.push(params);
   return {rows:[{started:params[0]===sender}]};
  }
  if(sql.includes('list_campaign_dice_starts'))
   return {rows:params[0]===stranger?[]:stored.filter(([,scope])=>scope===campaign).map(([,scope,rollId,payload])=>({
    id:rollId,sender_id:sender,roll:JSON.parse(payload),created_at:new Date(),
   }))};
  return {rows:[]};
 }};
 const chat=createCampaignChatService({pool});
 const tokens=new Map([['A'.repeat(43),sender],['B'.repeat(43),member],['C'.repeat(43),stranger]]);
 const origin='https://staging.hollowgate.quest';
 const app=createApp({checkDatabase:async()=>{},authHandler:createAuthHttpHandler({
  origin,login:async()=>{},revokeSession:async()=>{},
  getSessionUser:async token=>tokens.has(token)?{id:tokens.get(token),role:'standard'}:null,
  campaigns:{list:async()=>[],create:async()=>{},update:async()=>{}},campaignChat:chat,
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url=`http://127.0.0.1:${app.address().port}/vtt/campaigns/${campaign}/chat/dice-starts`;
 const roll={id,campaignId:campaign,rollerId:sender,visibility:'public',sourceItems:[],createdAt:Date.now()};
 const call=(token,method='GET',body=undefined,withOrigin=true)=>fetch(url,{
  method,headers:{cookie:`__Host-hg_session=${token}`,...(withOrigin?{origin}:{}),
   ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),
 });
 try{
  assert.equal((await fetch(url)).status,401);
  assert.equal((await call('A'.repeat(43),'POST',{roll},false)).status,403);
  assert.equal((await call('B'.repeat(43),'POST',{roll})).status,400);
  assert.equal((await call('A'.repeat(43),'POST',{roll:{...roll,visibility:'secret'}})).status,400);
  assert.equal(stored.length,0);
  assert.equal((await call('A'.repeat(43),'POST',{roll})).status,201);
  const memberRead=await call('B'.repeat(43));
  assert.equal(memberRead.status,200);
  assert.deepEqual((await memberRead.json()).starts[0].roll,roll);
  const strangerRead=await call('C'.repeat(43));
  assert.deepEqual((await strangerRead.json()).starts,[]);
 }finally{
  app.closeAllConnections();await new Promise(resolve=>app.close(resolve));
 }
});
