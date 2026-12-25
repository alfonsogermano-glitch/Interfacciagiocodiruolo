import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createCampaignChatService} from '../src/campaign-chat-service.mjs';
import {createDiceStandardStyleService} from '../src/dice-standard-style-service.mjs';

const origin='https://staging.hollowgate.quest';
const owner='971e26ae-eecb-4f37-ad03-56b0c3000789';
const campaign='be2f1a87-b8ee-4b34-9da0-07efda11379a';
const item='aa2f1a87-b8ee-4b34-9da0-07efda11379a';
const peer='bb2f1a87-b8ee-4b34-9da0-07efda11379a';
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)};
const header={...cookie,origin,'content-type':'application/json'};
const campaigns={list:async()=>({campaigns:[]}),create:async()=>{},update:async()=>{}};
const styles=[4,6,8,10,12,20,100].map(sides=>({sides,bodyColor:'#111111',
 symbolColor:'#ffcc00',skinId:'obsidian',effectsEnabled:true,textureScale:130}));

async function server(config,callback){
 const app=createApp({checkDatabase:async()=>{},authHandler:createAuthHttpHandler({
  origin,login:async()=>{},getSessionUser:async()=>({id:owner}),
  revokeSession:async()=>{},campaigns,...config,
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port);}
 finally{await new Promise(resolve=>app.close(resolve));}
}

test('dice standard style service validates complete styles and uses cookie identity',async()=>{
 const calls=[];
 const row=s=>({sides:s.sides,body_color:s.bodyColor,symbol_color:s.symbolColor,
  skin_id:s.skinId,effects_enabled:s.effectsEnabled,texture_scale:s.textureScale});
 const pool={query:async(sql,args)=>{calls.push({sql,args});
  return {rows:styles.map(row)};}};
 const service=createDiceStandardStyleService({pool});
 assert.equal((await service.list(owner,campaign)).styles.length,7);
 assert.equal(calls[0].args[0],owner);
 assert.equal(calls[0].args[1],campaign);
 const saved=await service.save(owner,campaign,styles);
 assert.equal(saved.styles[0].bodyColor,'#111111');
 assert.equal(calls[1].args[0],owner);
 assert.equal(JSON.parse(calls[1].args[2]).length,7);
 await assert.rejects(()=>service.save(owner,campaign,styles.slice(0,6)));
 await assert.rejects(()=>service.save(owner,campaign,styles.map((s,i)=>i===0?{...s,skinId:'bad'}:s)));
 await assert.rejects(()=>service.save(owner,campaign,styles.map((s,i)=>i===0?{...s,textureScale:99}:s)));
 await assert.rejects(()=>service.save('bad',campaign,styles));
});

test('private chat rows expose recovered avatar URLs for both participants',async()=>{
 const pool={query:async()=>({rows:[{id:item,campaign_id:campaign,kind:'message',
  sender_id:owner,sender_name:'GM',sender_has_avatar:true,
  recipient_id:peer,recipient_name:'Player',recipient_has_avatar:false,
  content:'ciao',payload:null,created_at:'2026-11-17T10:00:00.000Z'}]})};
 const result=await createCampaignChatService({pool}).privateList(owner,campaign);
 assert.equal(result.messages[0].senderAvatarUrl,'/vtt/user-avatar/'+owner+'/content');
 assert.equal('recipientAvatarUrl' in result.messages[0],false);
});

test('trash purge endpoint is owner-scoped, exact-body and capability-gated',async()=>{
 const calls=[];
 const notes={listForMember:async()=>({notes:[]}),create:async()=>{},save:async()=>{},archive:async()=>{},
  purgeTrash:async(...args)=>{calls.push(args);return {purgedId:item,kind:'note'};}};
 const folders={list:async()=>{},create:async()=>{},update:async()=>{},presentation:async()=>{},archive:async()=>{}};
 await server({campaignNotes:notes,campaignFolders:folders,notesPanelEnabled:true},async base=>{
  const url=base+'/vtt/campaign-notes/trash/purge';
  const body=JSON.stringify({campaignId:campaign,kind:'note',itemId:item});
  assert.equal((await fetch(url,{method:'POST',body})).status,401);
  assert.equal((await fetch(url,{method:'POST',headers:cookie,body})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:header,
   body:JSON.stringify({campaignId:campaign,kind:'note',itemId:item,ownerId:owner})})).status,400);
  assert.equal((await fetch(url,{method:'POST',headers:header,
   body:JSON.stringify({campaignId:campaign,kind:'weird',itemId:item})})).status,400);
  const ok=await fetch(url,{method:'POST',headers:header,body});
  assert.equal(ok.status,200);
  assert.deepEqual(await ok.json(),{purgedId:item,kind:'note'});
  assert.deepEqual(calls,[[owner,campaign,'note',item]]);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.equal(boot.capabilities.campaignTrashPurge.read,true);
 });
});

test('dice standard styles endpoint uses authenticated member scope and validates body',async()=>{
 const calls=[];
 const service={list:async(...args)=>{calls.push(['list',...args]);return {styles};},
  save:async(...args)=>{calls.push(['save',...args]);return {styles:args[2]};}};
 await server({diceStandardStyles:service},async base=>{
  const url=base+'/vtt/campaigns/'+campaign+'/dice-standard-styles';
  assert.equal((await fetch(url)).status,401);
  const read=await fetch(url,{headers:cookie});
  assert.equal(read.status,200);
  assert.equal((await read.json()).styles.length,7);
  assert.equal((await fetch(url,{method:'PUT',headers:cookie,
   body:JSON.stringify({styles})})).status,403);
  assert.equal((await fetch(url,{method:'PUT',headers:header,
   body:JSON.stringify({styles:styles.slice(0,1)})})).status,200);
  assert.equal((await fetch(url,{method:'PUT',headers:header,
   body:JSON.stringify({styles,userId:owner})})).status,400);
  assert.deepEqual(calls[0],['list',owner,campaign]);
  assert.deepEqual(calls[1],['save',owner,campaign,styles.slice(0,1)]);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.equal(boot.capabilities.diceStandardStyles.write,true);
 });
});
