import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createCampaignChangeBus} from '../src/campaign-change-bus.mjs';

const campaign='a1000000-0000-4000-8000-000000000003';

test('change bus forwards committed campaign notifications, ignores malformed payloads and reconnects',async()=>{
 const clients=[];
 const bus=createCampaignChangeBus({connect:async()=>{
  const client=new EventEmitter();
  client.query=async sql=>{client.listened=sql;};
  client.release=()=>{client.released=true;};
  clients.push(client);
  return client;
 },retryMs:1});
 for(let i=0;i<6&&!clients[0]?.listened;i++)await new Promise(resolve=>setImmediate(resolve));
 assert.match(clients[0].listened,/LISTEN hollowgate_campaign_changed/);
 let calls=0;
 const unsubscribe=bus.subscribe(campaign,()=>{calls++;});
 assert.equal(calls,1,'a fresh listener re-reads state');
 clients[0].emit('notification',{channel:'hollowgate_campaign_changed',payload:campaign});
 clients[0].emit('notification',{channel:'hollowgate_campaign_changed',payload:'not-a-uuid'});
 clients[0].emit('notification',{channel:'other',payload:campaign});
 assert.equal(calls,2);
 clients[0].emit('end');
 for(let i=0;i<6&&clients.length<2;i++)await new Promise(resolve=>setTimeout(resolve,2));
 assert.equal(clients.length,2,'connection is restored');
 assert.equal(clients[0].released,true);
 unsubscribe();
 const beforeClose=calls;
 clients[1].emit('notification',{channel:'hollowgate_campaign_changed',payload:campaign});
 assert.equal(calls,beforeClose,'closed listener receives nothing');
 bus.close();
 assert.equal(clients[1].released,true);
});

test('change bus rejects invalid subscriptions',()=>{
 const bus=createCampaignChangeBus({connect:async()=>new EventEmitter()});
 assert.throws(()=>bus.subscribe('bad',()=>{}),/Invalid/);
 assert.throws(()=>bus.subscribe(campaign,null),/Invalid/);
 bus.close();
});
