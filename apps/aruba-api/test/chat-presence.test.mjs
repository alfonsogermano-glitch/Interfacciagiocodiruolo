import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatPresence} from '../src/chat-presence.mjs';
import {createCampaignChatService} from '../src/campaign-chat-service.mjs';

test('chat presence is authorized, scoped, deduplicated and expires without database writes',()=>{
 let time=100;
 const presence=createChatPresence({now:()=>time});
 assert.deepEqual([...presence.observe('campaign','a',['a','b'])],['a']);
 assert.equal(presence.observe('campaign','a',['a','b']).size,1);
 assert.equal(presence.observe('campaign','b',['a','b']).size,2);
 assert.deepEqual([...presence.observe('other','c',['c'])],['c']);
 assert.deepEqual([...presence.observe('campaign','a',['a'])],['a'],'revoked users not exposed');
 assert.equal(presence.observe('campaign','intruder',[]).size,0,'nonmembers cannot observe or heartbeat');
 time+=30001;
 assert.deepEqual([...presence.observe('campaign','a',['a','b'])],['a'],'silent users expire');
});

test('bounded ephemeral store and restart do not infer presence from membership',()=>{
 const presence=createChatPresence({limit:1});
 presence.observe('campaign','a',['a','b']);
 assert.deepEqual([...presence.observe('campaign','b',['a','b'])],['b']);
 assert.equal(createChatPresence().observe('campaign','intruder',['a','b']).size,0);
});

test('directory authorizes every read before publishing scoped online flags',async()=>{
 const gm='a1000000-0000-4000-8000-000000000001';
 const player='a1000000-0000-4000-8000-000000000002';
 const campaign='a1000000-0000-4000-8000-000000000003';
 let revoked=false,time=0;
 const calls=[];
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  if(revoked&&args[0]===player)throw Error('membership revoked');
  return {rows:[{profile_id:gm,display_name:'GM',is_gm:true},...(!revoked?[{profile_id:player,display_name:'Player',is_gm:false}]:[])]};
 }};
 const service=createCampaignChatService({pool,presence:createChatPresence({now:()=>time})});
 assert.deepEqual((await service.participants(gm,campaign)).participants.map(p=>p.isOnline),[true,false]);
 await service.participants(player,campaign);
 assert.deepEqual((await service.participants(gm,campaign)).participants.map(p=>p.isOnline),[true,true]);
 revoked=true;
 await assert.rejects(()=>service.participants(player,campaign),/revoked/);
 assert.deepEqual((await service.participants(gm,campaign)).participants.map(p=>p.id),[gm]);
 assert.ok(calls.every(call=>call.sql==='SELECT * FROM hollowgate_vtt.list_campaign_chat_participants($1,$2)'));
});
