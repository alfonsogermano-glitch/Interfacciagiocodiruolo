import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 authorizeHostMapPreview,authorizeVerifiedPlayerMapRequest as authorize,
} from '../src/ArubaVerifiedPlayerMapAuthorization.mjs';
import {createGmHostEventRouter} from '../src/ArubaGmHostEventRouter.mjs';

const campaign='00000000-0000-4000-8000-000000000001';
const gm='00000000-0000-4000-8000-000000000002';
const player='00000000-0000-4000-8000-000000000003';
const other='00000000-0000-4000-8000-000000000004';
const chapter='chapter-1';
const state=()=>({
 mapTokens:[
  {id:'my-token',createdByProfileId:player,visible:true,locked:false,pinned:false,
   magnetEnabled:true,light:{enabled:true,radius:5},vision:{enabled:true,radius:6}},
  {id:'my-other',createdByProfileId:player,visible:true,locked:false,pinned:false,
   magnetEnabled:true,light:{enabled:false,radius:0}},
  {id:'my-disabled',createdByProfileId:player,visible:true,locked:false,pinned:false,
   magnetEnabled:false},
  {id:'other-token',createdByProfileId:other,visible:true,locked:false,pinned:false,
   magnetEnabled:true},
  {id:'locked-token',createdByProfileId:player,visible:true,locked:true,pinned:false},
  {id:'pinned-token',createdByProfileId:player,visible:true,locked:false,pinned:true},
  {id:'secret-token',createdByProfileId:player,visible:false,locked:false,pinned:false,
   magnetEnabled:true,light:{enabled:true,radius:5}},
 ],
 mapPois:[
  {id:'my-poi',createdByProfileId:player,visibleToPlayers:true,locked:false,pinned:false,
   light:{enabled:true,radius:5},vision:{enabled:true,radius:5}},
  {id:'other-poi',createdByProfileId:other,visibleToPlayers:true,locked:false,pinned:false},
  {id:'secret-poi',createdByProfileId:player,visibleToPlayers:false,locked:false,pinned:false,
   light:{enabled:true,radius:5}},
  {id:'locked-poi',createdByProfileId:player,visibleToPlayers:true,locked:true,pinned:false},
 ],
 mapDrawings:[
  {id:'my-drawing',createdByProfileId:player,visible:true,locked:false,pinned:false},
  {id:'other-drawing',createdByProfileId:other,visible:true,locked:false,pinned:false},
  {id:'secret-drawing',createdByProfileId:player,visible:false,locked:false,pinned:false},
  {id:'locked-drawing',createdByProfileId:player,visible:true,locked:true,pinned:false},
 ],
});
const verify=(event,payload,overrides={})=>authorize({
 authenticatedUserId:player,gmUserId:gm,verifiedCampaignId:campaign,
 campaignId:campaign,chapterId:chapter,state:state(),event,
 payload:{chapterId:chapter,actorProfileId:player,...payload},...overrides,
});

test('player token create accepts only a safe owned PG visual and bounded placement',()=>{
 const visual={entityKind:'pg',entityId:player,name:'Eroe',ownerProfileId:player,
  hiddenFromPlayers:false,portraitImageUrl:`/vtt/character-portrait/${player}/image?campaignId=${campaign}`};
 const created=verify('map_token_action',{action:'create',visual,
  position:{x:10,y:20},size:50});
 assert.deepEqual(created,{event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'create',visual:{entityKind:'pg',entityId:player,name:'Eroe',
   hiddenFromPlayers:false,ownerProfileId:player,portraitImageUrl:visual.portraitImageUrl},
  position:{x:10,y:20},size:50});
 assert.equal(verify('map_token_action',{action:'create',
  visual:{...visual,ownerProfileId:other},position:{x:1,y:2},size:50}),null);
 assert.equal(verify('map_token_action',{action:'create',
  visual:{...visual,hiddenFromPlayers:true},position:{x:1,y:2},size:50}),null);
 assert.equal(verify('map_token_action',{action:'create',
  visual:{...visual,portraitImageUrl:'https://evil.example/x.png'},position:{x:1,y:2},size:50}),null);
 assert.equal(verify('map_token_action',{action:'create',
  visual:{...visual,entityKind:'mostro'},position:{x:1,y:2},size:50}),null);
 assert.equal(verify('map_token_action',{action:'create',
  visual:{...visual,extra:true},position:{x:1,y:2},size:50}),null);
 assert.equal(verify('map_token_action',{action:'create',visual,
  position:{x:2e6,y:2},size:50}),null);
 assert.equal(verify('map_token_action',{action:'create',visual,
  position:{x:2,y:2},size:4}),null);
});

test('player controlled token delete and magnet actions normalize safely',()=>{
 assert.deepEqual(verify('map_token_action',{action:'delete',
  tokenIds:['my-token','my-other']}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'delete',tokenIds:['my-token','my-other']});
 assert.equal(verify('map_token_action',{action:'delete',tokenIds:['my-token','other-token']}),null);
 assert.equal(verify('map_token_action',{action:'delete',tokenIds:['pinned-token']}),null);
 assert.equal(verify('map_token_action',{action:'delete',tokenIds:['secret-token']}),null);
 assert.deepEqual(verify('map_token_action',{action:'magnet-enabled',
  tokenId:'my-token',enabled:false}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'magnet-enabled',tokenId:'my-token',enabled:false});
 assert.equal(verify('map_token_action',{action:'magnet-enabled',
  tokenId:'other-token',enabled:true}),null);
 assert.equal(verify('map_token_action',{action:'magnet-enabled',
  tokenId:'my-token',enabled:1}),null);
 assert.deepEqual(verify('map_token_action',{action:'magnet-link',
  tokenId:'my-token',otherTokenId:'my-other'}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'magnet-link',tokenId:'my-token',otherTokenId:'my-other'});
 assert.equal(verify('map_token_action',{action:'magnet-link',
  tokenId:'my-token',otherTokenId:'other-token'}),null);
 assert.equal(verify('map_token_action',{action:'magnet-link',
  tokenId:'my-token',otherTokenId:'my-disabled'}),null);
 assert.equal(verify('map_token_action',{action:'magnet-link',
  tokenId:'my-token',otherTokenId:'my-token'}),null);
 assert.deepEqual(verify('map_token_action',{action:'magnet-unlink',
  tokenId:'my-token'}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'magnet-unlink',tokenId:'my-token'});
 assert.equal(verify('map_token_action',{action:'magnet-unlink',
  tokenId:'other-token'}),null);
 assert.deepEqual(verify('map_token_action',{action:'magnet-group',
  tokenIds:['my-token','my-other']}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'magnet-group',tokenIds:['my-token','my-other']});
 assert.equal(verify('map_token_action',{action:'magnet-group',
  tokenIds:['my-token']}),null);
 assert.equal(verify('map_token_action',{action:'magnet-group',
  tokenIds:['my-token','other-token']}),null);
});

test('player drag previews are normalized and never expose hidden or locked objects',()=>{
 assert.deepEqual(verify('map_token_action',{action:'move-preview',
  positions:{'other-token':{x:4,y:5}}}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'move-preview',positions:{'other-token':{x:4,y:5}}});
 assert.deepEqual(verify('map_token_action',{action:'move-preview-end',
  tokenIds:['my-token']}),{
  event:'map_token_action',actorProfileId:player,chapterId:chapter,
  action:'move-preview-end',tokenIds:['my-token']});
 assert.equal(verify('map_token_action',{action:'move-preview',
  positions:{'secret-token':{x:1,y:2}}}),null);
 assert.equal(verify('map_token_action',{action:'move-preview',
  positions:{'locked-token':{x:1,y:2}}}),null);
 assert.equal(verify('map_token_action',{action:'move-preview-end',
  tokenIds:['pinned-token']}),null);
 assert.deepEqual(verify('map_object_drag_preview',{family:'poi',
  positions:{'other-poi':{x:3,y:4}},finished:false}),{
  event:'map_object_drag_preview',actorProfileId:player,chapterId:chapter,
  family:'poi',positions:{'other-poi':{x:3,y:4}},finished:false});
 assert.equal(verify('map_object_drag_preview',{family:'poi',
  positions:{'secret-poi':{x:3,y:4}}}),null);
 assert.equal(verify('map_object_drag_preview',{family:'poi',
  positions:{'locked-poi':{x:3,y:4}}}),null);
 assert.deepEqual(verify('map_object_drag_preview',{family:'drawing',
  positions:{'other-drawing':{x:3,y:4}},finished:true}),{
  event:'map_object_drag_preview',actorProfileId:player,chapterId:chapter,
  family:'drawing',positions:{'other-drawing':{x:3,y:4}},finished:true});
 assert.equal(verify('map_object_drag_preview',{family:'drawing',
  positions:{'secret-drawing':{x:3,y:4}}}),null);
 assert.equal(verify('map_object_drag_preview',{family:'drawing',
  positions:{'locked-drawing':{x:3,y:4}}}),null);
 assert.equal(verify('map_object_drag_preview',{family:'fog',
  positions:{'other-drawing':{x:3,y:4}}}),null);
});

test('player cone preview requires a controlled visible enabled source',()=>{
 const key=`token:my-token:light`;
 assert.deepEqual(verify('map_cone_direction_preview',{key,direction:45}),{
  event:'map_cone_direction_preview',actorProfileId:player,chapterId:chapter,
  key,direction:45,finished:false});
 assert.equal(verify('map_cone_direction_preview',
  {key:'token:my-token:vision',direction:12,finished:true}).finished,true);
 assert.equal(verify('map_cone_direction_preview',
  {key:'token:other-token:light',direction:12}),null);
 assert.equal(verify('map_cone_direction_preview',
  {key:'token:secret-token:light',direction:12}),null);
 assert.equal(verify('map_cone_direction_preview',
  {key:'token:my-other:light',direction:12}),null);
 assert.equal(verify('map_cone_direction_preview',
  {key:'poi:my-poi:light',direction:12}).direction,12);
 assert.equal(verify('map_cone_direction_preview',
  {key:'poi:secret-poi:light',direction:12}),null);
 assert.equal(verify('map_cone_direction_preview',
  {key:'bad-key',direction:12}),null);
 assert.equal(verify('map_cone_direction_preview',
  {key:'token:my-token:light',direction:Infinity}),null);
});

test('host preview relay validates visibility and identity for GM and player origin',()=>{
 const host=(event,payload)=>authorizeHostMapPreview({
  campaignId:campaign,chapterId:chapter,state:state(),event,
  payload:{chapterId:chapter,actorProfileId:player,...payload},
 });
 assert.deepEqual(host('map_token_action',{action:'move-preview',
  positions:{'my-token':{x:1,y:2}}}).positions,{'my-token':{x:1,y:2}});
 assert.equal(host('map_token_action',{action:'move-preview',
  positions:{'secret-token':{x:1,y:2}}}),null);
 assert.equal(host('map_token_action',{action:'delete',tokenIds:['my-token']}),null);
 assert.equal(host('map_object_drag_preview',{family:'poi',
  positions:{'other-poi':{x:1,y:2}}}).family,'poi');
 assert.equal(host('map_object_drag_preview',{family:'poi',
  positions:{'secret-poi':{x:1,y:2}}}),null);
 assert.equal(host('map_object_drag_preview',{family:'drawing',
  positions:{'secret-drawing':{x:1,y:2}}}),null);
 assert.equal(host('map_cone_direction_preview',
  {key:'token:my-token:light',direction:20}).direction,20);
 assert.equal(host('map_cone_direction_preview',
  {key:'token:secret-token:light',direction:20}),null);
 assert.equal(host('map_cone_direction_preview',
  {key:'poi:secret-poi:light',direction:20}),null);
 assert.equal(authorizeHostMapPreview({campaignId:campaign,chapterId:chapter,
  state:state(),event:'map_token_action',
  payload:{chapterId:chapter,actorProfileId:'not-a-uuid',action:'move-preview',
   positions:{'my-token':{x:1,y:2}}}}),null);
});

test('router treats previews as player candidates but still requires policy',()=>{
 const received=[];
 const router=createGmHostEventRouter({campaignId:campaign,gmUserId:gm,
  authorizePlayerEvent:({event,payload})=>event==='map_object_drag_preview'&&
   payload.family==='poi'});
 router.openVerifiedHost({authenticatedUserId:gm,receiveFromPlayer:f=>received.push(f)});
 const peer=router.attachVerifiedPlayer({peerId:'p-preview',authenticatedUserId:player,
  verifiedCampaignId:campaign,receiveFromHost:()=>{}});
 assert.equal(peer.publish('map_object_drag_preview',{family:'poi',positions:{}}),true);
 assert.equal(peer.publish('map_cone_direction_preview',{key:'x',direction:1}),false);
 assert.equal(peer.publish('notes_change',{text:'gm-only'}),false);
 assert.deepEqual(received.map(f=>f.event),['map_object_drag_preview']);
 router.close();
});

test('player channel allowlist includes history and previews while host can relay token previews',async()=>{
 const {createVerifiedPlayerCampaignChannelBinding}=await import('../src/ArubaVerifiedPlayerCampaignChannelBinding.mjs');
 const {subscribeCampaignChannel}=await import('../src/ArubaCampaignChannelRuntime.mjs');
 class Channel{constructor(){this.readyState='open';this.handlers=new Map();this.out=[];}
  addEventListener(k,f){if(!this.handlers.has(k))this.handlers.set(k,new Set());this.handlers.get(k).add(f);}
  removeEventListener(k,f){this.handlers.get(k)?.delete(f);}
  send(v){this.out.push(JSON.parse(v));}
  receive(v){for(const f of [...(this.handlers.get('message')??[])])f({data:JSON.stringify(v)});}
  close(){this.readyState='closed';for(const f of [...(this.handlers.get('close')??[])])f();}}
 const seen=[];
 const local=subscribeCampaignChannel(campaign,{onReady:()=>{},onBroadcast:{
  map_token_action:m=>seen.push(m),map_object_drag_preview:m=>seen.push(m),
  map_cone_direction_preview:m=>seen.push(m)}});
 const channel=new Channel();
 const binding=createVerifiedPlayerCampaignChannelBinding({campaignId:campaign,
  userId:player,ownerId:gm,channel});
 assert.equal(await local.send('map_history_action',{action:'undo',chapterId:chapter}),true);
 assert.equal(await local.send('map_token_action',{action:'move-preview',positions:{}}),true);
 assert.equal(await local.send('map_object_drag_preview',{family:'poi',positions:{}}),true);
 assert.equal(await local.send('map_cone_direction_preview',{key:'token:x:light',direction:1}),true);
 channel.receive({event:'map_token_action',payload:{action:'move-preview',positions:{}}});
 channel.receive({event:'map_object_drag_preview',payload:{family:'poi',positions:{}}});
 assert.deepEqual(seen.map(m=>m.event),['map_token_action','map_object_drag_preview']);
 binding.close();local.close();
});

test('Aruba live host relays validated previews and both player panels support token drag',()=>{
 const live=readFileSync(new URL('../src/ArubaGmLiveScene.jsx',import.meta.url),'utf8');
 assert.match(live,/authorizeHostMapPreview\(/);
 assert.match(live,/authorizePlayerPreview\(/);
 assert.match(live,/binding\?\.publishHostEvent\(message\.event,normalized\)/);
 assert.match(live,/message\.event==='map_measurement'[\s\S]{0,140}publishHostEvent/);
 assert.match(live,/isMapPreviewEvent\(args\.event,args\.payload\)/);
 const panel=readFileSync(new URL('../src/ArubaAssignedCharacterPanel.tsx',import.meta.url),'utf8');
 assert.match(panel,/dropSessionMapToken\(tokenVisual,point\.clientX,point\.clientY\)/);
 assert.match(panel,/onTokenPointerDown=\{canDrag\?beginTokenDrag/);
 assert.match(panel,/c\.canEditPersonal===true\|\|\(claimsEnabled&&claimedCharacterIds\.has\(c\.id\)\)/);
});
