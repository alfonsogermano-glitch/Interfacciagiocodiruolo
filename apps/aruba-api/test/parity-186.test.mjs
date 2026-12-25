import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createCampaignEntityFoldersService} from '../src/campaign-entity-folders-service.mjs';
import {createNarrativeContentService} from '../src/narrative-content-service.mjs';

const origin='https://staging.hollowgate.quest';
const owner='971e26ae-eecb-4f37-ad03-56b0c3000789';
const campaign='be2f1a87-b8ee-4b34-9da0-07efda11379a';
const target='ce2f1a87-b8ee-4b34-9da0-07efda11379a';
const item='aa2f1a87-b8ee-4b34-9da0-07efda11379a';
const folder='bb2f1a87-b8ee-4b34-9da0-07efda11379a';
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)};
const header={...cookie,origin,'content-type':'application/json'};

async function server(config,callback){
 const baseService={list:async()=>({}),save:async()=>({}),remove:async()=>({})};
 const app=createApp({checkDatabase:async()=>{},authHandler:createAuthHttpHandler({
  origin,login:async()=>{},getSessionUser:async()=>({id:owner}),revokeSession:async()=>{},
  campaigns:{list:async()=>({campaigns:[]}),create:async()=>{},update:async()=>{}},
  chapters:baseService,scenes:baseService,
  narrativeContent:{list:async()=>({items:[]}),save:async()=>{},remove:async()=>{}},
  ...config,
 })});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port);}
 finally{await new Promise(resolve=>app.close(resolve));}
}

test('entity folder service scopes every routine to cookie identity and exact fields',async()=>{
 const calls=[];
 const row={id:folder,name:'Casa',parent_folder_id:null,icon:null,folder_position:1,entity_type:'npc'};
 const pool={query:async(sql,args)=>{calls.push({sql,args});
  if(sql.includes('list_owned_entity_folders'))return {rows:[row]};
  if(sql.includes('create_owned_entity_folder'))return {rows:[{id:folder}]};
  if(sql.includes('update_owned_entity_folder'))return {rows:[{id:folder}]};
  if(sql.includes('set_owned_entity_folder_presentation'))return {rows:[{id:folder}]};
  if(sql.includes('delete_owned_entity_folder'))return {rows:[{id:folder}]};
  throw Error('Unexpected query');}};
 const service=createCampaignEntityFoldersService({pool});
 assert.deepEqual((await service.list(owner,campaign,'npc')).folders,[
  {id:folder,name:'Casa',parentId:null,icon:null,position:1,entityType:'npc'}]);
 assert.deepEqual(await service.create(owner,{campaignId:campaign,entityType:'monster',name:' Tana ',parentId:null}),
  {folderId:folder});
 assert.deepEqual(await service.update(owner,folder,{campaignId:campaign,name:'Nuova',parentId:null}),{folderId:folder});
 assert.deepEqual(await service.presentation(owner,folder,{campaignId:campaign,icon:'book',position:4}),
  {folderId:folder,icon:'book',position:4});
 assert.deepEqual(await service.remove(owner,folder,{campaignId:campaign,cascade:true}),
  {deletedId:folder,cascade:true});
 assert.deepEqual(calls[1].args,[owner,campaign,'monster','Tana',null]);
 assert.deepEqual(calls[2].args,[owner,campaign,folder,'Nuova',null]);
 assert.deepEqual(calls[3].args,[owner,campaign,folder,'book',4]);
 assert.deepEqual(calls[4].args,[owner,campaign,folder,true]);
 await assert.rejects(()=>service.list(owner,campaign,'clues'));
 await assert.rejects(()=>service.create(owner,{campaignId:campaign,entityType:'npc',name:'X',parentId:null,role:'gm'}));
 await assert.rejects(()=>service.remove(owner,folder,{campaignId:campaign,cascade:'true'}));
 await assert.rejects(()=>service.presentation(owner,folder,{campaignId:campaign,icon:null,position:-1}));
});

test('narrative service exposes folder links plus copy and unassign without leaking folderId into JSON',async()=>{
 const calls=[];
 const savedPayload={id:item,campaignId:campaign,name:'Mara',ruleset:'hsc',chapterId:null,sceneId:null};
 const pool={query:async(sql,args)=>{calls.push({sql,args});
  if(sql.includes('narrative_content_owner_authorized'))return {rows:[{allowed:true}]};
  if(sql.includes('list_owned_narrative_content'))return {rows:[{id:item,kind:'npcs',campaign_id:campaign,payload:savedPayload}]};
  if(sql.includes('list_owned_narrative_folder_links'))return {rows:[{entity_id:item,folder_id:folder}]};
  if(sql.includes('save_owned_narrative_content'))return {rows:[{id:item}]};
  if(sql.includes('assign_owned_narrative_folder'))return {rows:[{id:args[4]?item:item}]};
  if(sql.includes('copy_owned_narrative_content'))return {rows:[{id:args[5]}]};
  if(sql.includes('unassign_owned_narrative_content'))return {rows:[{id:target}]};
  throw Error('Unexpected query '+sql);}};
 const service=createNarrativeContentService({pool});
 const listed=await service.list(owner,campaign,'npcs');
 assert.equal(listed.items[0].folderId,folder);
 assert.equal(listed.items[0].visibleToPlayers,false);
 const saved=await service.save(owner,campaign,'npcs',{...savedPayload,folderId:folder});
 assert.equal(saved.item.folderId,folder);
 const saveCall=calls.find(call=>call.sql.includes('save_owned_narrative_content'));
 assert.equal('folderId' in JSON.parse(saveCall.args[4]),false);
 assert.deepEqual(await service.setFolder(owner,campaign,'npcs',item,null),{id:item,folderId:null});
 const copied=await service.copy(owner,campaign,'npcs',item,target);
 assert.equal(copied.targetCampaignId,target);
 assert.match(copied.copiedId,/^[0-9a-f-]{36}$/);
 await assert.rejects(()=>service.copy(owner,campaign,'npcs',item,campaign));
 const unassigned=await service.unassign(owner,campaign,'npcs',item);
 assert.deepEqual(unassigned,{unassignedId:target});
 await assert.rejects(()=>service.setFolder(owner,campaign,'npcs',item,'bad'));
 await assert.rejects(()=>service.unassign(owner,campaign,'clues',item));
});

test('entity folder and narrative action routes enforce cookie, Origin and exact bodies',async()=>{
 const calls=[];
 const narrative={
  list:async(...args)=>{calls.push(['list',...args]);return {items:[]};},
  save:async()=>{},remove:async()=>{},
  setFolder:async(...args)=>{calls.push(['folder',...args]);return {id:item,folderId:args[4]};},
  copy:async(...args)=>{calls.push(['copy',...args]);return {copiedId:target,targetCampaignId:args[4]};},
  unassign:async(...args)=>{calls.push(['unassign',...args]);return {unassignedId:target};},
 };
 const folders={
  list:async(...args)=>{calls.push(['folders.list',...args]);return {folders:[]};},
  create:async(...args)=>{calls.push(['folders.create',...args]);return {folderId:folder};},
  update:async(...args)=>{calls.push(['folders.update',...args]);return {folderId:folder};},
  presentation:async(...args)=>{calls.push(['folders.presentation',...args]);return {folderId:folder,icon:'book',position:2};},
  remove:async(...args)=>{calls.push(['folders.remove',...args]);return {deletedId:folder,cascade:false};},
 };
 await server({narrativeContent:narrative,campaignEntityFolders:folders},async base=>{
  const fbase=base+'/vtt/campaign-entity-folders';
  assert.equal((await fetch(fbase+'?campaignId='+campaign+'&entityType=npc')).status,401);
  assert.equal((await fetch(fbase+'?campaignId='+campaign+'&entityType=npc',{headers:cookie})).status,200);
  assert.equal((await fetch(fbase+'?campaignId='+campaign,{headers:cookie})).status,400);
  assert.equal((await fetch(fbase+'?campaignId='+campaign+'&entityType=npc&ownerId='+owner,{headers:cookie})).status,400);
  const createBody=JSON.stringify({campaignId:campaign,entityType:'npc',name:'Casa',parentId:null});
  assert.equal((await fetch(fbase,{method:'POST',headers:cookie,body:createBody})).status,403);
  assert.equal((await fetch(fbase,{method:'POST',headers:header,body:JSON.stringify({...JSON.parse(createBody),scope:'gm'})})).status,400);
  assert.equal((await fetch(fbase,{method:'POST',headers:header,body:createBody})).status,201);
  assert.equal((await fetch(fbase+'/'+folder,{method:'PATCH',headers:header,body:JSON.stringify({campaignId:campaign,name:'X',parentId:null})})).status,200);
  assert.equal((await fetch(fbase+'/presentation/'+folder,{method:'PATCH',headers:header,body:JSON.stringify({campaignId:campaign,icon:'book',position:2})})).status,200);
  assert.equal((await fetch(fbase+'/'+folder,{method:'DELETE',headers:header,body:JSON.stringify({campaignId:campaign,cascade:false})})).status,200);

  const nbase=base+'/vtt/campaigns/'+campaign+'/narrative/npcs/'+item;
  const folderBody=JSON.stringify({folderId:folder});
  assert.equal((await fetch(nbase+'/folder',{method:'PATCH',headers:header,body:folderBody})).status,200);
  assert.equal((await fetch(nbase+'/folder',{method:'PATCH',headers:header,body:JSON.stringify({folderId:folder,role:'gm'})})).status,400);
  assert.equal((await fetch(nbase+'/folder',{method:'POST',headers:header,body:folderBody})).status,405);
  assert.equal((await fetch(nbase+'/copy',{method:'POST',headers:header,body:JSON.stringify({targetCampaignId:target})})).status,200);
  assert.equal((await fetch(nbase+'/copy',{method:'POST',headers:header,body:JSON.stringify({targetCampaignId:target,ownerId:owner})})).status,400);
  assert.equal((await fetch(nbase+'/unassign',{method:'POST',headers:header})).status,200);
  assert.equal((await fetch(nbase+'/unassign',{method:'GET',headers:cookie})).status,405);
  const boot=await (await fetch(base+'/vtt/bootstrap',{headers:cookie})).json();
  assert.equal(boot.capabilities.campaignEntityFolders.read,true);
  assert.equal(boot.capabilities.campaignEntityFolders.write,true);
  assert.deepEqual(calls.filter(call=>String(call[0]).startsWith('folders.')).map(call=>call[0]),[
   'folders.list','folders.create','folders.update','folders.presentation','folders.remove']);
  assert.deepEqual(calls.filter(call=>['folder','copy','unassign'].includes(call[0])),[['folder',owner,campaign,'npcs',item,folder],['copy',owner,campaign,'npcs',item,target],['unassign',owner,campaign,'npcs',item]]);
 });
});
