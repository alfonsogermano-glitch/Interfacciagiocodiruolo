import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 listArubaEntityFolders,createArubaEntityFolder,changeArubaEntityFolder,
 deleteArubaEntityFolder,assignArubaNarrativeFolder,copyArubaNarrativeContent,
 unassignArubaNarrativeContent,
} from '../src/campaign-entity-folders-client.mjs';
import {createArubaOriginalFolderTransport} from '../src/ArubaOriginalFolderTransport.mjs';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const campaign='be2f1a87-b8ee-4b34-9da0-07efda11379a';
const target='ce2f1a87-b8ee-4b34-9da0-07efda11379a';
const folder='aa2f1a87-b8ee-4b34-9da0-07efda11379a';
const child='bb2f1a87-b8ee-4b34-9da0-07efda11379a';
const item='cc2f1a87-b8ee-4b34-9da0-07efda11379a';
const reply=data=>({status:200,ok:true,headers:{get:()=> 'application/json'},json:async()=>data});
const root={id:folder,entityType:'npc',name:'Casa',parentId:null,icon:'book',position:2};
const sub={id:child,entityType:'npc',name:'Sala',parentId:folder,icon:null,position:0};

test('entity folder client maps cookie-only Aruba responses and exact mutations',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  const body=JSON.parse(options.body??'{}');
  if(options.method==='GET')return reply({folders:[root,sub]});
  if(options.method==='POST'&&url==='/vtt/campaign-entity-folders')return reply({folderId:folder});
  if(url.includes('/presentation/'))return reply({folderId:folder,icon:body.icon,position:body.position});
  if(url.endsWith('/folder'))return reply({id:item,folderId:body.folderId});
  if(options.method==='PATCH')return reply({folderId:folder});
  if(options.method==='DELETE')return reply({deletedId:folder,cascade:body.cascade});
  if(url.endsWith('/copy'))return reply({copiedId:child,targetCampaignId:body.targetCampaignId});
  if(url.endsWith('/unassign'))return reply({unassignedId:child});
  throw Error('unexpected '+url);
 };
 const list=await listArubaEntityFolders(fetcher,campaign,'npc');
 assert.deepEqual(list[0],{id:folder,campaignId:campaign,entityType:'npc',name:'Casa',
  parentFolderId:null,icon:'book',position:2});
 assert.equal(new URL('https://example.invalid'+calls[0].url).searchParams.get('entityType'),'npc');
 assert.equal(calls[0].options.credentials,'same-origin');
 assert.equal(calls[0].options.headers.Authorization,undefined);
 await createArubaEntityFolder(fetcher,campaign,'monster',' Tana ',null);
 await changeArubaEntityFolder(fetcher,campaign,'npc',folder,{name:'Nuova'});
 await changeArubaEntityFolder(fetcher,campaign,'npc',folder,{position:8});
 await changeArubaEntityFolder(fetcher,campaign,'npc',folder,{icon:null});
 await deleteArubaEntityFolder(fetcher,campaign,folder,true);
 assert.deepEqual(JSON.parse(calls[1].options.body),{campaignId:campaign,entityType:'monster',name:'Tana',parentId:null});
 assert.deepEqual(JSON.parse(calls.find(c=>c.url==='/vtt/campaign-entity-folders/'+folder&&c.options.method==='PATCH').options.body),
  {campaignId:campaign,name:'Nuova',parentId:null});
 assert.deepEqual(JSON.parse(calls.find(c=>c.url.includes('/presentation/')&&JSON.parse(c.options.body).position===8).options.body),
  {campaignId:campaign,icon:'book',position:8});
 assert.deepEqual(JSON.parse(calls.at(-1).options.body),{campaignId:campaign,cascade:true});
 await assignArubaNarrativeFolder(fetcher,campaign,'npcs',item,null);
 await copyArubaNarrativeContent(fetcher,campaign,'npcs',item,target);
 await unassignArubaNarrativeContent(fetcher,campaign,'npcs',item);
 const actionCalls=calls.slice(-3);
 assert.equal(actionCalls[0].url,`/vtt/campaigns/${campaign}/narrative/npcs/${item}/folder`);
 assert.equal(JSON.parse(actionCalls[0].options.body).folderId,null);
 assert.equal(actionCalls[1].url,`/vtt/campaigns/${campaign}/narrative/npcs/${item}/copy`);
 assert.deepEqual(JSON.parse(actionCalls[1].options.body),{targetCampaignId:target});
 assert.equal(actionCalls[2].url,`/vtt/campaigns/${campaign}/narrative/npcs/${item}/unassign`);
 for(const call of calls){
  assert.equal(call.options.credentials,'same-origin');
  assert.doesNotMatch(call.url+(call.options.body??''),/ownerId|role|accessToken|supabase/);
 }
 await assert.rejects(()=>listArubaEntityFolders(fetcher,campaign,'clues'),/non disponibile/);
 await assert.rejects(()=>listArubaEntityFolders(async()=>reply({folders:[root,root]}),campaign,'npc'),/duplicate/);
 await assert.rejects(()=>listArubaEntityFolders(async()=>reply({folders:[sub]}),campaign,'npc'),/incompleta/);
 await assert.rejects(()=>copyArubaNarrativeContent(fetcher,campaign,'npcs',item,campaign),/destinazione/);
 await assert.rejects(()=>copyArubaNarrativeContent(async()=>reply({copiedId:item,targetCampaignId:target}),
  campaign,'npcs',item,target),/non confermata/);
 await assert.rejects(()=>deleteArubaEntityFolder(async()=>reply({deletedId:child,cascade:true}),
  campaign,folder,false),/non confermata/);
});

test('original folder transport routes NPC and Monster folders to the new service',async()=>{
 const calls=[];
 const api=createArubaOriginalFolderTransport(async(url,options)=>{
  calls.push({url,options});
  const body=JSON.parse(options.body??'{}');
  if(options.method==='GET'){
   if(!url.startsWith('/vtt/campaign-entity-folders?'))throw Error('wrong list endpoint');
   return reply({folders:[{id:folder,entityType:'monster',name:'Tana',parentId:null,icon:null,position:0}]});
  }
  if(options.method==='POST')return reply({folderId:folder});
  if(url.includes('/presentation/'))return reply({folderId:folder,icon:body.icon,position:body.position});
  if(options.method==='PATCH')return reply({folderId:folder});
  return reply({deletedId:folder,cascade:body.cascade});
 });
 const loaded=await api.loadFolders(campaign,'monster','/vtt','cookie-sentinel');
 assert.equal(loaded[0].entityType,'monster');
 assert.equal(loaded[0].parentFolderId,null);
 assert.equal(calls[0].options.headers.Authorization,undefined);
 await api.renameFolder(folder,'Tana 2','/vtt','cookie-sentinel');
 await api.setFolderIcon(folder,'book','/vtt','cookie-sentinel');
 await api.deleteFolderCascade(folder,'/vtt','cookie-sentinel');
 assert.ok(calls.some(call=>call.url==='/vtt/campaign-entity-folders/'+folder&&
  JSON.parse(call.options.body).name==='Tana 2'));
 assert.ok(calls.some(call=>call.url.includes('/presentation/'+folder)&&
  JSON.parse(call.options.body).icon==='book'));
 assert.ok(calls.some(call=>call.options.method==='DELETE'&&
  JSON.parse(call.options.body).cascade===true));
});

test('GM sheets and campaign home expose folder UI and narrative copy/unassign/delete menus',()=>{
 const panel=read('ArubaSessionCharactersPanel.tsx');
 const home=read('ArubaCampaignHome.tsx');
 const main=read('main.tsx');
 for(const source of [panel,home]){
  assert.match(source,/useArubaOriginalFolderSection/);
  assert.match(source,/FolderBreadcrumb/);
  assert.match(source,/FolderIconPicker/);
  assert.match(source,/assignArubaNarrativeFolder/);
  assert.match(source,/ConfirmDialog/);
 }
 assert.match(panel,/entityFoldersEnabled/);
 assert.match(panel,/handleCreateFolder/);
 assert.match(panel,/copyArubaNarrativeContent/);
 assert.match(panel,/unassignArubaNarrativeContent/);
 assert.match(panel,/deleteArubaNarrativeContent/);
 assert.match(panel,/Rimuovi dalla campagna/);
 assert.match(panel,/Elimina il PNG/);
 assert.match(panel,/Elimina il mostro/);
 assert.match(panel,/Rimuovere \$\{confirmUnassign\.kind==='monsters'\?'il mostro':'il PNG'\}/);
 assert.match(panel,/Copia in un'altra campagna/);
 assert.match(home,/entityFoldersReady/);
 assert.match(home,/npcSection\.renderRows\(\)/);
 assert.match(home,/monsterSection\.renderRows\(\)/);
 assert.match(main,/campaignEntityFoldersEnabled:user\.campaignEntityFoldersEnabled===true/);
 assert.match(main,/entityFoldersEnabled=\{user\.campaignEntityFoldersEnabled===true\}/);
 const client=read('client.mjs');
 assert.match(client,/campaignEntityFoldersEnabled:c\.campaignEntityFolders\?\.read===true/);
 assert.match(client,/c\.campaignEntityFolders\.read!==c\.campaignEntityFolders\.write/);
});
