import test from 'node:test';
import assert from 'node:assert/strict';
import {hasReadyCampaignTransport,installCampaignChannelTransport,subscribeCampaignChannel} from '../src/ArubaCampaignChannelRuntime.mjs';

const campaign='33333333-3333-4333-8333-333333333333';

test('campaign runtime stays unavailable until exact transport is installed and open',async()=>{
 const states=[];const absent=subscribeCampaignChannel(campaign,{onReady:value=>states.push(value)});
 assert.equal(absent.ready,false);assert.equal(await absent.send('dice_roll',{}),false);
 const sent=[];
 const transport=installCampaignChannelTransport({campaignId:campaign,send:async(event,payload)=>{sent.push({event,payload});return true;}});
 assert.equal(absent.ready,false);assert.equal(await absent.send('dice_roll',{value:2}),false);
 assert.equal(transport.setReady(true),true);assert.equal(absent.ready,true);assert.equal(hasReadyCampaignTransport(campaign),true);
 assert.equal(await absent.send('dice_roll',{value:2}),true);assert.deepEqual(sent,[{event:'dice_roll',payload:{value:2}}]);
 transport.close();assert.equal(absent.ready,false);assert.deepEqual(states,[false,true,false]);absent.close();
});

test('runtime isolates campaigns, unknown events, mutation and listener failures',()=>{
 const received=[];const transport=installCampaignChannelTransport({campaignId:campaign,send:()=>true});transport.setReady(true);
 const active=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{
  map_token_action:message=>{received.push(message);message.payload.x=99;},
 }});
 const second=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{map_token_action:message=>received.push(message)}});
 assert.equal(transport.receive('unknown',{}),false);
 assert.equal(transport.receive('map_token_action',{x:1}),true);
 assert.equal(received[1].payload.x,1);
 assert.throws(()=>installCampaignChannelTransport({campaignId:campaign,send:()=>true}),/Unique verified/);
 active.close();second.close();transport.close();
});

test('late active-scene subscriber receives the latest verified scene once, without stale overwrite',async()=>{
 const transport=installCampaignChannelTransport({campaignId:campaign,send:()=>true});transport.setReady(true);
 const initial={activeScene:{id:'scene-initial',mapTokens:[]},arubaMapRevision:1};
 assert.equal(transport.receive('active_scene_change',initial),true);
 initial.activeScene.mapTokens.push('mutated-after-send');
 const received=[];
 const late=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{
  active_scene_change:message=>{received.push({event:message.event,payload:structuredClone(message.payload)});message.payload.activeScene.mapTokens.push('mutated-by-listener');},
 }});
 assert.equal(received.length,0);
 await Promise.resolve();
 assert.deepEqual(received,[{event:'active_scene_change',payload:{activeScene:{id:'scene-initial',mapTokens:[]},arubaMapRevision:1}}]);
 // A live scene arriving before the queued replay wins; the old replay is skipped.
 const live=[];
 const fast=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{active_scene_change:message=>live.push(message)}});
 transport.receive('active_scene_change',{activeScene:{id:'scene-live'},arubaMapRevision:2});
 await Promise.resolve();
 assert.deepEqual(live.map(message=>message.payload.activeScene.id),['scene-live']);
 assert.deepEqual(received.map(message=>message.payload.activeScene.id),['scene-initial','scene-live']);
 // Closing the verified transport clears the replay buffer.
 const observer=subscribeCampaignChannel(campaign,{onReady:()=>{}});
 transport.close();
 const next=installCampaignChannelTransport({campaignId:campaign,send:()=>true});next.setReady(true);
 const stale=[];const reopened=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{active_scene_change:message=>stale.push(message)}});
 await Promise.resolve();
 assert.deepEqual(stale,[]);
 observer.close();late.close();fast.close();reopened.close();next.close();
});
