import test from 'node:test';
import assert from 'node:assert/strict';
import {createDiceLibraryCoreClient} from '../src/dice-library-core-client.mjs';
import {validateCustomDieDefinition} from '../../aruba-api/src/custom-die-contract.mjs';
const id=n=>'b5000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=id(1),campaign=id(2),dieId=id(3),folderId=id(4);
const current=()=>({userId:user,campaignId:campaign,enabled:true});
const definition=()=>({name:'Numerico',sides:12,definitionMode:'numeric',faces:[]});
const dates={createdAt:'2026-11-27T00:00:00.000Z',updatedAt:'2026-11-27T00:00:00.000Z'};
const die=(patch={})=>({...validateCustomDieDefinition(definition()),id:dieId,campaignId:campaign,ownerProfileId:user,folderId:null,sortOrder:0,...dates,...patch});
const folder=(patch={})=>({id:folderId,campaignId:campaign,ownerProfileId:user,name:'Cartella',iconName:null,parentFolderId:null,sortOrder:0,...dates,...patch});
const response=(data,ok=true)=>({ok,json:async()=>data});
test('core client requires verified enabled scope before any request',async()=>{
 let calls=0;
 for(const scope of [null,{...current(),enabled:false},{...current(),userId:'bad'}]){
  const client=createDiceLibraryCoreClient({getScope:()=>scope,fetchImpl:async()=>{calls++;}});
  await assert.rejects(()=>client.loadCustomDice(campaign,user));
 }
 const client=createDiceLibraryCoreClient({getScope:current,fetchImpl:async()=>{calls++;}});
 await assert.rejects(()=>client.loadCustomDice(id(10),user));
 await assert.rejects(()=>client.loadDiceFormulaFolders(campaign,id(11)));
 await assert.rejects(()=>client.createCustomDie({...definition(),campaignId:campaign,ownerProfileId:id(11)}));
 assert.equal(calls,0);
});
test('core client uses authenticated native transport and strips identity from create bodies',async()=>{
 const calls=[];
 const client=createDiceLibraryCoreClient({getScope:current,fetchImpl:async(path,init)=>{
  calls.push({path,init});
  if(init.method==='POST')return response({die:die()});
  if(init.method==='PATCH')return response({die:die({name:'Nuovo'})});
  if(init.method==='DELETE')return response({deleted:true});
  return response({dice:[die()]});
 }});
 assert.equal((await client.loadCustomDice(campaign,user))[0].name,'Numerico');
 const created=await client.createCustomDie({...definition(),id:dieId,campaignId:campaign,ownerProfileId:user});
 assert.equal(created.id,dieId);
 const body=JSON.parse(calls[1].init.body);
 assert.equal(body.ownerProfileId,undefined);assert.equal(body.campaignId,undefined);
 assert.equal(body.id,dieId);assert.equal(body.folderId,null);
 assert.equal((await client.updateCustomDie(dieId,{name:'Nuovo'})).name,'Nuovo');
 await client.deleteCustomDie(dieId);
 await assert.rejects(()=>client.updateCustomDie(dieId,{name:'Dopo eliminazione'}),/Ricarica/);
 for(const call of calls){
  assert.match(call.path,new RegExp('^/vtt/campaigns/'+campaign+'/custom-dice'));
  assert.equal(call.init.credentials,'same-origin');assert.equal(call.init.cache,'no-store');
  assert.equal(call.init.redirect,'error');
 }
});
test('core client rejects private foreign/malformed rows and duplicate lists before caching IDs',async()=>{
 for(const row of [die({ownerProfileId:id(99)}),die({campaignId:id(88)}),die({id:'bad'}),
  die({sortOrder:-1}),die({updatedAt:'bad'}),die({folderId:'bad'}),die({name:undefined})]){
  const client=createDiceLibraryCoreClient({getScope:current,fetchImpl:async()=>response({dice:[row]})});
  await assert.rejects(()=>client.loadCustomDice(campaign,user));
  await assert.rejects(()=>client.updateCustomDie(dieId,{name:'x'}),/Ricarica/);
 }
 const client=createDiceLibraryCoreClient({getScope:current,fetchImpl:async()=>response({dice:[die(),die()]})});
 await assert.rejects(()=>client.loadCustomDice(campaign,user),/duplicati/);
});
test('late responses after campaign switch, logout or loss of capability cannot populate library',async()=>{
 for(const next of [null,{...current(),enabled:false},{...current(),campaignId:id(7)},{...current(),userId:id(8)}]){
  let scope=current(),complete;
  const client=createDiceLibraryCoreClient({getScope:()=>scope,fetchImpl:()=>new Promise(resolve=>{complete=resolve;})});
  const pending=client.loadCustomDice(campaign,user);
  scope=next;complete(response({dice:[die()]}));
  await assert.rejects(()=>pending);
 }
});
test('cached die/folder IDs from another scope are rejected before mutation',async()=>{
 let scope=current(),calls=0;
 const client=createDiceLibraryCoreClient({getScope:()=>scope,fetchImpl:async path=>{
  calls++;return response(path.endsWith('custom-dice')?{dice:[die()]}:{folders:[folder()]});
 }});
 await client.loadCustomDice(campaign,user);await client.loadDiceFormulaFolders(campaign,user);
 scope={...scope,campaignId:id(7)};
 await assert.rejects(()=>client.updateCustomDie(dieId,{name:'spoof'}),/Ricarica/);
 await assert.rejects(()=>client.updateDiceFormulaFolder(folderId,{name:'spoof'}),/Ricarica/);
 await assert.rejects(()=>client.moveDiceLibraryNode('custom-die',dieId,null,0),/Ricarica/);
 assert.equal(calls,2);
});
test('folder create/rename/move/delete uses explicit deleteContents and acknowledged responses',async()=>{
 const calls=[];
 const client=createDiceLibraryCoreClient({getScope:current,fetchImpl:async(path,init)=>{
  calls.push({path,init});
  if(path.endsWith('/move'))return response({moved:true});
  if(path.includes('dice-folders')&&init.method==='DELETE')return response({deleted:true});
  if(init.method==='GET')return response({folders:[folder()]});
  return response({folder:folder()});
 }});
 await client.loadDiceFormulaFolders(campaign,user);
 await client.createDiceFormulaFolder({campaignId:campaign,ownerProfileId:user,name:'Cartella'});
 await client.updateDiceFormulaFolder(folderId,{iconName:null});
 await client.moveDiceLibraryNode('formula',id(9),folderId,0);
 assert.deepEqual(JSON.parse(calls.at(-1).init.body),{nodeType:'formula',nodeId:id(9),destinationFolderId:folderId,destinationIndex:0});
 const before=calls.length;
 await assert.rejects(()=>client.updateDiceFormulaFolder(folderId,{ownerProfileId:id(99)}));
 await assert.rejects(()=>client.deleteDiceFormulaFolder(folderId));
 await assert.rejects(()=>client.moveDiceLibraryNode('formula',id(9),folderId,-1));
 assert.equal(calls.length,before);
 await client.deleteDiceFormulaFolder(folderId,false);
 assert.deepEqual(JSON.parse(calls.at(-1).init.body),{deleteContents:false});
 await assert.rejects(()=>client.updateDiceFormulaFolder(folderId,{name:'x'}),/Ricarica/);
});
test('core client refuses unacknowledged writes and propagates API errors without local persistence',async()=>{
 let fail=false;
 const client=createDiceLibraryCoreClient({getScope:current,fetchImpl:async(_path,init)=>{
  if(init.method==='GET')return response({dice:[die()]});
  if(fail)return response({error:'Quota raggiunta'},false);
  return response({deleted:false});
 }});
 await client.loadCustomDice(campaign,user);
 await assert.rejects(()=>client.deleteCustomDie(dieId),/non confermata/);
 fail=true;
 await assert.rejects(()=>client.deleteCustomDie(dieId),/Quota raggiunta/);
});
test('image definitions require current capability and same-campaign references on read/create/update',async()=>{
 const image=id(20);
 const visual={kind:'image',assetPath:image,publicUrl:`/vtt/campaigns/${campaign}/dice-face-images/${image}/content`};
 const faces=Array.from({length:6},(_,i)=>({index:i+1,role:'single',visual,label:null,numericValue:i+1}));
 const definition={name:'Immagini',sides:6,definitionMode:'faces',faces};
 const row=die({...definition});
 const calls=[];
 let scope={...current(),faceImagesEnabled:true};
 const client=createDiceLibraryCoreClient({getScope:()=>scope,fetchImpl:async(path,init)=>{
  calls.push({path,init});
  return response(init.method==='GET'?{dice:[row]}:{die:row});
 }});
 assert.equal((await client.loadCustomDice(campaign,user))[0].faces[0].visual.assetPath,image);
 await client.createCustomDie({...definition,campaignId:campaign,ownerProfileId:user});
 await client.updateCustomDie(dieId,{faces});
 assert.equal(JSON.parse(calls.at(-1).init.body).faces[0].visual.publicUrl,visual.publicUrl);
 const before=calls.length;
 await assert.rejects(()=>client.updateCustomDie(dieId,{faces:faces.map(f=>({...f,visual:{...visual,
  publicUrl:`/vtt/campaigns/${id(99)}/dice-face-images/${image}/content`}}))}));
 scope={...scope,faceImagesEnabled:false};
 await assert.rejects(()=>client.createCustomDie({...definition,campaignId:campaign,ownerProfileId:user}));
 await assert.rejects(()=>client.updateCustomDie(dieId,{faces}));
 assert.equal(calls.length,before);
 await assert.rejects(()=>client.loadCustomDice(campaign,user));
});
test('image capability revocation during response decoding rejects the pending read',async()=>{
 let scope={...current(),faceImagesEnabled:true};
 const client=createDiceLibraryCoreClient({getScope:()=>scope,fetchImpl:async()=>({
  ok:true,json:async()=>{scope={...scope,faceImagesEnabled:false};return {dice:[die()]};},
 })});
 await assert.rejects(()=>client.loadCustomDice(campaign,user),/sessione è cambiata/);
});
test('a new verified session generation rejects old reads and cached IDs even for the same actor and campaign',async()=>{
 let scope={...current(),revision:1},finish;
 const client=createDiceLibraryCoreClient({getScope:()=>scope,fetchImpl:()=>new Promise(resolve=>{finish=resolve;})});
 let pending=client.loadCustomDice(campaign,user);
 finish(response({dice:[die()]}));await pending;
 pending=client.loadCustomDice(campaign,user);
 scope={...scope,revision:2};
 finish(response({dice:[die()]}));
 await assert.rejects(()=>pending,/sessione è cambiata/);
 await assert.rejects(()=>client.updateCustomDie(dieId,{name:'Vecchia sessione'}),/Ricarica/);
});
