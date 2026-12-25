import test from 'node:test';
import assert from 'node:assert/strict';
import {isSecretDiceRollEvent,isSecretDiceRollPayload} from '../src/ArubaSecretDicePayload.mjs';
import {createVerifiedGmCampaignChannelBinding} from '../src/ArubaVerifiedGmCampaignChannelBinding.mjs';
import {createVerifiedPlayerCampaignChannelBinding} from '../src/ArubaVerifiedPlayerCampaignChannelBinding.mjs';
import {subscribeCampaignChannel} from '../src/ArubaCampaignChannelRuntime.mjs';
import {readFileSync} from 'node:fs';

const campaign='00000000-0000-4000-8000-000000000001';
const gm='00000000-0000-4000-8000-000000000002';
const user='00000000-0000-4000-8000-000000000003';
const other='00000000-0000-4000-8000-000000000009';
const peerA='00000000-0000-4000-8000-000000000004';
const peerB='00000000-0000-4000-8000-000000000005';

class Channel{
 constructor(){this.readyState='open';this.handlers=new Map();this.out=[];}
 addEventListener(k,f){if(!this.handlers.has(k))this.handlers.set(k,new Set());this.handlers.get(k).add(f);}
 removeEventListener(k,f){this.handlers.get(k)?.delete(f);}
 send(v){this.out.push(JSON.parse(v));}
 receive(v){for(const f of [...(this.handlers.get('message')??[])])f({data:JSON.stringify(v)});}
 close(){this.readyState='closed';for(const f of [...(this.handlers.get('close')??[])])f();}
}

const roll=overrides=>({
 id:'00000000-0000-4000-8000-000000000010',
 campaignId:campaign,
 rollerId:user,
 rollerName:'Giocatore',
 formulaId:'00000000-0000-4000-8000-000000000020',
 formulaName:'Spada',
 formulaText:'1d20 + 5',
 visibility:'secret',
 sourceItems:[
  {id:'item-1',kind:'dice',sides:20,quantity:1},
  {id:'item-2',kind:'modifier',operation:'add',value:5},
 ],
 diceGroups:[{
  itemId:'item-1',sides:20,requestedQuantity:1,
  rolls:[{id:'die-1',groupItemId:'item-1',sides:20,face:17,contribution:17,active:true,
   source:'base',explosionDepth:0,chainId:'chain-1'}],
  activeRollIds:['die-1'],contribution:17,
  appearance:{bodyColor:'#111111',symbolColor:'#ffcc00',skinId:'obsidian',effectsEnabled:true,textureScale:130},
 }],
 arithmeticSteps:[{itemId:'item-2',operation:'add',value:5,before:17,after:22,scope:'total'}],
 comparisons:[],
 total:22,
 createdAt:1766600000000,
 ...overrides,
});

test('secret dice payload accepts a real roll snapshot and rejects forged or public rolls',()=>{
 const value=roll({});
 assert.equal(isSecretDiceRollPayload(value,campaign,user),true);
 assert.equal(isSecretDiceRollEvent(campaign,{event:'dice_roll',payload:value,userId:user}),true);
 assert.equal(isSecretDiceRollPayload({...value,visibility:'public'},campaign,user),false);
 assert.equal(isSecretDiceRollPayload({...value,campaignId:other},campaign,user),false);
 assert.equal(isSecretDiceRollPayload({...value,rollerId:other},campaign,user),false);
 assert.equal(isSecretDiceRollEvent(campaign,{event:'dice_roll',payload:value,userId:other}),false);
 assert.equal(isSecretDiceRollEvent(campaign,{event:'chat_message',payload:value,userId:user}),false);
 assert.equal(isSecretDiceRollPayload({...value,rollerId:'not-a-uuid'},campaign,'not-a-uuid'),false);
 assert.equal(isSecretDiceRollPayload({...value,diceGroups:[{...value.diceGroups[0],appearance:{...value.diceGroups[0].appearance,skinId:'forged'}}]},campaign,user),false);
 assert.equal(isSecretDiceRollPayload({...value,comparisons:new Array(201).fill({})},campaign,user),false);
 assert.equal(isSecretDiceRollPayload({...value,sourceItems:new Array(101).fill({kind:'dice'})},campaign,user),false);
 assert.equal(isSecretDiceRollPayload({...value,total:Number.NaN},campaign,user),false);
});

test('only the authenticated player secret roll reaches the GM runtime and is never relayed to players',()=>{
 const inbound=[];
 const gmChannelA=new Channel(),gmChannelB=new Channel();
 const local=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{dice_roll:message=>inbound.push(message.payload)}});
 const binding=createVerifiedGmCampaignChannelBinding({campaignId:campaign,gmUserId:gm,
  // Same host policy as ArubaGmLiveScene for dice_roll plus visible chat.
  authorizePlayerEvent:args=>isSecretDiceRollEvent(campaign,args)||args.event==='chat_message',
  authorizeHostEvent:({event})=>event==='chat_message',
  receivePlayerEvent:(message,runtime)=>message.event==='dice_roll'
   ?runtime.receive(message.event,message.payload):false});
 assert.equal(binding.onVerifiedPeer({peerId:peerA,userId:user,campaignId:campaign}),true);
 assert.equal(binding.onVerifiedPeer({peerId:peerB,userId:other,campaignId:campaign}),true);
 assert.equal(binding.attachChannel(peerA,gmChannelA),true);
 assert.equal(binding.attachChannel(peerB,gmChannelB),true);
 gmChannelA.receive({event:'dice_roll',payload:roll({})});
 assert.deepEqual(inbound.map(value=>value.id),[roll({}).id]);
 // A player cannot forge another roller or send a public roll on the private path.
 gmChannelA.receive({event:'dice_roll',payload:roll({id:'00000000-0000-4000-8000-000000000011',rollerId:other})});
 gmChannelA.receive({event:'dice_roll',payload:roll({id:'00000000-0000-4000-8000-000000000012',visibility:'public'})});
 assert.equal(inbound.length,1);
 // Even a mistaken GM publish of a secret roll is denied to all player peers.
 binding.publishHostEvent('dice_roll',roll({}));
 assert.deepEqual(gmChannelA.out,[]);assert.deepEqual(gmChannelB.out,[]);
 binding.close();local.close();assert.equal(local.ready,false);
});

test('player verified channel sends a secret roll request to its GM host',async()=>{
 const channel=new Channel();
 const local=subscribeCampaignChannel(campaign,{onReady:()=>{}});
 const binding=createVerifiedPlayerCampaignChannelBinding({campaignId:campaign,userId:user,ownerId:gm,channel});
 assert.equal(local.ready,true);
 assert.equal(await local.send('dice_roll',roll({})),true);
 assert.deepEqual(channel.out,[{event:'dice_roll',payload:roll({})}]);
 binding.close();local.close();
});

test('Aruba dice wiring keeps secret GM rolls local, sends player rolls only to GM, and documents the transport',()=>{
 const src=readFileSync(new URL('../src/ArubaDiceTools.tsx',import.meta.url),'utf8');
 const live=readFileSync(new URL('../src/ArubaGmLiveScene.jsx',import.meta.url),'utf8');
 assert.match(src,/result\.visibility==='secret'&&campaign\.ownerId!==user\.id/);
 assert.match(src,/campaignChannel\.send\('dice_roll'/);
 assert.match(src,/if\(campaign\.ownerId!==user\.id\)return;/);
 assert.match(src,/I tiri segreti dei giocatori vengono recapitati solo al GM nella sessione live/);
 assert.match(live,/isSecretDiceRollEvent\(campaign\.id,args\)/);
 assert.match(live,/message\.event==='dice_roll'[\s\S]*?runtime\.receive\(message\.event,message\.payload\)/);
 assert.doesNotMatch(live,/const SHARED_EVENTS=new Set\(\['dice_roll'/);
});
