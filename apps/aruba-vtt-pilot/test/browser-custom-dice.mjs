// Shipping UI + real validators/raster bytes, isolated in-memory HTTP fixtures.
// This does NOT exercise PostgreSQL, real authorization or the Aruba VPS.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {validateCustomDieDefinition} from '../../aruba-api/src/custom-die-contract.mjs';
import {validateDiceFaceImage} from '../../aruba-api/src/dice-face-image-service.mjs';
import {applyDiceLibraryMove} from '../../../src/app/components/session/dice/diceFormulaLibrary.ts';
const base=process.env.HG_E2E_BASE??'http://127.0.0.1:4188/vtt/';
const user='d4df2562-a83d-4d8d-92d4-e49b19c7810e';
const campaign='b0da2f75-f700-454c-9ba4-65bc0c8838ef';
const otherCampaign='b7000000-0000-4000-8000-000000000099';
const timestamps={createdAt:'2026-11-28T00:00:00.000Z',updatedAt:'2026-11-28T00:00:00.000Z'};
const browser=await chromium.launch({headless:true,channel:process.env.HG_BROWSER_CHANNEL??'chrome'});
const errors=[],unknown=[],requests=[],dice=new Map(),images=new Map(),leases=new Map();
const folders=new Map();
const formulas=new Map();
const messages=[];
const coreEnabled=!process.argv.includes('--core-disabled');
const faceImagesEnabled=coreEnabled&&!process.argv.includes('--images-disabled');
let pausedUpload=null,uploadStarted=null;
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});
 const send=(r,status,body)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 await page.route('**/vtt/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||['/vtt/hollowgate-logo.png','/vtt/icon-source-1024.png'].includes(path))return route.continue();
  const body=req.postDataJSON()??{};
  requests.push({path,method,body});
  try{
   if(path==='/vtt/bootstrap')return send(route,200,{backend:'aruba-staging',
    user:{id:user,email:'dice@example.invalid',displayName:'GM Dadi',role:'standard'},
    capabilities:{campaigns:{read:true,write:true},characters:{read:false,write:false},
     diceFormulas:{read:true,write:true},diceLibraryCore:{read:coreEnabled,write:coreEnabled},
      diceFaceImages:{read:faceImagesEnabled,write:faceImagesEnabled},campaignChat:{read:true,write:true},gameSession:false}});
   if(path==='/vtt/campaigns')return send(route,200,{campaigns:[{
    id:campaign,ownerId:user,name:'Campagna Custom QA',description:'Solo fixture locale',
    ruleset:'hsc',createdAt:timestamps.createdAt,
   },{id:otherCampaign,ownerId:user,name:'Seconda campagna QA',description:'Scope isolato',
    ruleset:'hsc',createdAt:timestamps.createdAt}]});
   if(path.startsWith(`/vtt/campaigns/${otherCampaign}/`)){
    if(method==='GET'&&path.endsWith('/custom-dice'))return send(route,200,{dice:[]});
    if(method==='GET'&&path.endsWith('/dice-folders'))return send(route,200,{folders:[]});
    if(method==='GET'&&path.endsWith('/dice-formulas'))return send(route,200,{formulas:[]});
   }
   if(path===`/vtt/campaigns/${campaign}/dice-appearance`)return send(route,200,{styles:{}});
   if(path===`/vtt/campaigns/${otherCampaign}/chat`&&method==='GET')return send(route,200,{messages:[]});
   if(path===`/vtt/campaigns/${campaign}/chat`){
    if(method==='GET')return send(route,200,{messages});
    if(method==='POST'){
     const message={...body,id:body.id??randomUUID(),campaignId:campaign,senderId:user,senderName:'GM Dadi',createdAt:timestamps.createdAt,reactions:[]};
     messages.push(message);return send(route,201,{message});
    }
   }
   if(path.endsWith('/chat/participants')&&(path.startsWith(`/vtt/campaigns/${campaign}/`)||path.startsWith(`/vtt/campaigns/${otherCampaign}/`)))return send(route,200,{participants:[{id:user,name:'GM Dadi',isGm:true,isOnline:true}]});
   if(path===`/vtt/campaigns/${campaign}/chat/private`||path===`/vtt/campaigns/${otherCampaign}/chat/private`)return send(route,200,{messages:[]});
   if(path===`/vtt/campaigns/${campaign}/dice-formulas`){
    if(method==='POST'){
     const formula={...body,id:randomUUID(),campaignId:campaign,ownerProfileId:user,folderId:body.folderId??null,sortOrder:formulas.size,...timestamps};
     formulas.set(formula.id,formula);return send(route,201,{formula});
    }
    return send(route,200,{formulas:coreEnabled?[...formulas.values()]:[{
    id:'b7000000-0000-4000-8000-000000000001',campaignId:campaign,ownerProfileId:user,
    name:'Formula standard conservata',items:[{id:'standard',kind:'dice',sides:6,quantity:1}],
    isSecret:false,iconName:null,folderId:null,sortOrder:0,...timestamps,
   }]});
   }
   if(path===`/vtt/campaigns/${campaign}/dice-library/move`){
    const moved=applyDiceLibraryMove([...formulas.values()],[...dice.values()],[...folders.values()],
     body.nodeType,body.nodeId,body.destinationFolderId,body.destinationIndex);
    for(const [map,rows] of [[formulas,moved.formulas],[dice,moved.customDice],[folders,moved.folders]]){
     map.clear();rows.forEach(row=>map.set(row.id,row));
    }
    return send(route,200,{moved:true});
   }
   if(path===`/vtt/campaigns/${campaign}/dice-folders`){
    if(method==='GET')return send(route,200,{folders:[...folders.values()]});
    const folder={...body,id:randomUUID(),campaignId:campaign,ownerProfileId:user,sortOrder:folders.size,...timestamps};
    folders.set(folder.id,folder);return send(route,201,{folder});
   }
   const face=/\/custom-dice\/([^/]+)\/face-images(?:\/([^/]+))?$/.exec(path);
   if(face){
    if(method==='DELETE'){
     assert.equal(leases.get(body.leaseId)?.imageId,face[2]);
     leases.delete(body.leaseId);return send(route,200,{released:true});
    }
    const optimized=validateDiceFaceImage(body);
    const digest=createHash('sha256').update(optimized.bytes).digest('hex');
    let image=[...images.values()].find(i=>i.digest===digest);
    if(!image){image={...optimized,id:randomUUID(),digest};images.set(image.id,image);}
    const leaseId=randomUUID();leases.set(leaseId,{imageId:image.id,dieId:face[1]});
    if(pausedUpload){uploadStarted?.();await pausedUpload;}
    return send(route,201,{imageId:image.id,assetPath:image.id,leaseId,
     publicUrl:`/vtt/campaigns/${campaign}/dice-face-images/${image.id}/content`,
     width:image.width,height:image.height,byteLength:image.bytes.length});
   }
   const read=/\/dice-face-images\/([^/]+)\/content$/.exec(path);
   if(read){
    const image=images.get(read[1]);assert.ok(image);
    return route.fulfill({status:200,contentType:image.mimeType,body:image.bytes});
   }
   const die=new RegExp(`^/vtt/campaigns/${campaign}/custom-dice(?:/([^/]+))?$`).exec(path);
   if(die){
    if(method==='GET')return send(route,200,{dice:[...dice.values()]});
    if(method==='DELETE'){dice.delete(die[1]);return send(route,200,{deleted:true});}
    const old=die[1]?dice.get(die[1]):null;
    const {id:requestedId,folderId=null,...definition}=body;
    const validated=validateCustomDieDefinition(old?{
     ...Object.fromEntries(Object.entries(old).filter(([k])=>!['id','campaignId','ownerProfileId','folderId','sortOrder','createdAt','updatedAt'].includes(k))),
     ...definition,
    }:definition,{faceImagesEnabled,campaignId:campaign});
    const saved={...validated,id:die[1]??requestedId??randomUUID(),campaignId:campaign,ownerProfileId:user,
     folderId:old?.folderId??folderId,sortOrder:old?.sortOrder??dice.size,...timestamps};
    dice.set(saved.id,saved);return send(route,method==='POST'?201:200,{die:saved});
   }
   unknown.push({path,method});return send(route,404,{error:'Unexpected fixture route'});
  }catch(error){errors.push(error.message);return send(route,400,{error:error.message});}
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna'}).first().click();
 await page.getByRole('button',{name:'Entra nella campagna'}).click();
 await page.getByRole('button',{name:'Dadi',exact:true}).click();
 const panel=page.locator('[data-session-dice-panel]');
 await panel.waitFor();
  if(!coreEnabled){
  await panel.locator('[data-saved-dice-formula]').filter({hasText:'Formula standard conservata'}).waitFor();
   assert.equal(requests.filter(r=>/\/(custom-dice|dice-folders)/.test(r.path)).length,0);
   assert.equal(await panel.locator('[data-dice-custom-toolbar]').isDisabled(),true);
   assert.equal(await panel.locator('[data-dice-new-folder]').isDisabled(),true);
   await panel.getByRole('button',{name:'Aggiungi d6',exact:true}).click();
   assert.equal(await panel.locator('option[value="custom-die"]').isDisabled(),true);
   await page.locator('[data-dice-quick-toggle]').click();
   assert.equal(await page.locator('[data-dice-quick-palette] [data-dice-custom-toolbar]').isDisabled(),true);
  assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
  console.log('CUSTOM_DICE_DISABLED_BROWSER_OK: existing standard formula remains available without Custom requests.');
  }else if(!faceImagesEnabled){
   await panel.locator('[data-dice-custom-toolbar]').click();
   const editor=page.locator('[data-custom-die-configurator]');
   await editor.waitFor();
   assert.equal(await editor.locator('[data-custom-die-upload]').first().isDisabled(),true);
   await editor.getByRole('textbox').first().fill('Custom senza immagini');
   await editor.locator('[data-custom-die-text-select]').first().click();
   await editor.locator('[data-custom-die-text-input]').first().fill('Testo QA');
   await editor.getByRole('button',{name:'Salva dado',exact:true}).click();
   await editor.waitFor({state:'detached'});
   await panel.locator('[data-saved-custom-die]').filter({hasText:'Custom senza immagini'}).waitFor();
   assert.equal(dice.size,1);
   assert.equal(requests.filter(r=>r.path.includes('/face-images')).length,0);
   assert.equal([...dice.values()][0].faces[0].visual.text,'Testo QA');
   assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
   console.log('CUSTOM_DICE_IMAGES_DISABLED_BROWSER_OK: text/icon Custom stays usable while image upload is disabled.');
  }else{
 await panel.locator('[data-dice-custom-toolbar]').click();
 const editor=page.locator('[data-custom-die-configurator]');
 await editor.waitFor();
 await editor.getByRole('textbox').first().fill('Dado immagini QA');
 const png=await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=800;c.height=400;
  const ctx=c.getContext('2d');ctx.fillStyle='#c83366';ctx.fillRect(0,0,800,400);
  ctx.fillStyle='white';ctx.font='80px sans-serif';ctx.fillText('6',340,240);
  return c.toDataURL('image/png').split(',')[1];
 });
 await editor.locator('[data-custom-die-upload]').first().setInputFiles({
  name:'face.png',mimeType:'image/png',buffer:Buffer.from(png,'base64'),
 });
  await editor.locator('[data-custom-die-image-preview]').first().waitFor();
  // Copy the uploaded image to every face using the original drag behavior:
  // results then always exercise actual image rendering without rigging RNG.
  for(let pos=1;pos<6;pos++){
   await editor.locator('[data-custom-die-face-drag-source]').first().dragTo(editor.locator('[data-custom-die-face]').nth(pos));
  }
  assert.equal(await editor.locator('[data-custom-die-image-preview]').count(),6);
  // Arithmetic with Custom dice requires explicit numeric face contributions.
  for(let pos=0;pos<6;pos++)
   await editor.locator('[data-custom-die-face]').nth(pos).getByPlaceholder('Valore',{exact:true}).fill(String(pos+1));
 await editor.getByRole('button',{name:'Salva dado',exact:true}).click();
 await editor.waitFor({state:'detached'});
 const card=panel.locator('[data-saved-custom-die]').filter({hasText:'Dado immagini QA'});
 await card.waitFor();
 assert.equal(dice.size,1);
 assert.equal([...dice.values()][0].faces[0].visual.kind,'image');
 assert.equal(images.size,1);
 await card.getByRole('button',{name:'Menu dado Custom'}).click();
 await page.getByRole('menuitem',{name:'Duplica',exact:true}).click();
 await panel.locator('[data-saved-custom-die]').filter({hasText:'Copia di Dado immagini QA'}).waitFor();
 assert.equal(dice.size,2);
  assert.equal(images.size,1,'Duplicate references existing bytes instead of uploading another image');
  await panel.locator('[data-dice-new-folder]').click();
  await page.locator('[data-dice-folder-name-input]').fill('Cartella Custom QA');
  await page.getByRole('button',{name:'Salva',exact:true}).click();
  const folder=panel.locator('[data-dice-formula-folder]').filter({hasText:'Cartella Custom QA'});
  await folder.waitFor();
  const original=panel.locator('[data-saved-custom-die]').filter({has:page.getByText('Dado immagini QA',{exact:true})});
  const originalId=[...dice.values()].find(d=>d.name==='Dado immagini QA').id;
  const moveResponse=page.waitForResponse(r=>r.url().endsWith('/dice-library/move'));
  await original.dragTo(folder);
  await moveResponse;
  assert.equal(dice.get(originalId).folderId,[...folders.keys()][0]);
  // Disable animation for history/engine assertions; 3D itself is not accepted
  // by this scenario.
  await page.locator('[data-dice-history-toggle]').click();
  await page.locator('[data-dice-3d-toggle]').click();
  await page.locator('[data-dice-history-toggle]').click();
  const rollSent=page.waitForResponse(r=>r.url().endsWith('/chat')&&r.request().method()==='POST');
  // Moving into a closed folder may require expansion first.
  if(!await original.isVisible())await folder.getByRole('button',{name:'Apri Cartella Custom QA'}).click();
  await original.getByRole('button').first().click();
  await rollSent;
  await page.locator('[data-dice-history-toggle]').click();
  const history=page.locator('[data-dice-history-drawer]');
  await history.locator('[data-custom-die-face-result] img').first().waitFor();
  assert.equal(await history.locator('[data-dice-roll-history-card]').count(),1);
  const rerollSent=page.waitForResponse(r=>r.url().endsWith('/chat')&&r.request().method()==='POST');
  await history.locator('[data-dice-reroll]').first().click();
  await rerollSent;
  assert.equal(await history.locator('[data-dice-roll-history-card]').count(),2);
  await page.locator('[data-dice-history-toggle]').click();
  await panel.getByRole('button',{name:'Aggiungi d6',exact:true}).click();
  await panel.getByRole('button',{name:'Aggiungi d20',exact:true}).click();
  await panel.getByRole('combobox',{name:'Tipo elemento formula'}).nth(1).selectOption('custom-die');
  await panel.locator('[data-dice-custom-formula-select]').selectOption(originalId);
  await panel.locator('[data-dice-modifier-add]').click();
  await page.getByRole('menuitem',{name:'Modificatore',exact:true}).click();
  await panel.locator('[aria-label="Valore modificatore"]').fill('3');
  await panel.getByRole('textbox',{name:'Nome formula'}).fill('Mista QA');
  await panel.locator('[data-dice-save-formula]').click();
  await panel.locator('[data-saved-dice-formula]').filter({hasText:'Mista QA'}).waitFor();
  assert.deepEqual([...formulas.values()][0].items.map(i=>i.kind),['dice','custom-die','modifier']);
  const mixedSent=page.waitForResponse(r=>r.url().endsWith('/chat')&&r.request().method()==='POST');
  await panel.locator('[data-dice-roll-builder]').click();await mixedSent;
  const publicRolls=requests.filter(r=>r.path.endsWith('/chat')&&r.method==='POST');
  assert.equal(publicRolls.length,3);
  const mixed=publicRolls[2].body.roll;
  assert.equal(mixed.sourceItems[1].customDie.faces[0].visual.kind,'image');
  assert.equal(mixed.diceGroups[1].customDieSnapshot.faces[0].visual.kind,'image');
  const savedFormula=panel.locator('[data-saved-dice-formula]').filter({has:page.getByText('Mista QA',{exact:true})});
  const formulaMoved=page.waitForResponse(r=>r.url().endsWith('/dice-library/move'));
  await savedFormula.dragTo(folder);await formulaMoved;
  await savedFormula.getByRole('button',{name:'Menu formula',exact:true}).click();
  await page.getByRole('menuitem',{name:'Duplica',exact:true}).click();
  await panel.locator('[data-saved-dice-formula]').filter({hasText:'Copia di Mista QA'}).waitFor();
  assert.equal([...formulas.values()].find(f=>f.name==='Copia di Mista QA').folderId,[...folders.keys()][0],
   'Duplicating a formula must retain its folder instead of silently moving it to root');
  // Secret quick roll must remain local even though public chat is enabled.
  await page.locator('[data-dice-quick-toggle]').click();
  const palette=page.locator('[data-dice-quick-palette]');
  await palette.locator('[data-dice-custom-toolbar]').click();
  await page.locator('[data-dice-custom-selector-popover]').getByRole('button',{name:/^Dado immagini QA/}).click();
  await page.keyboard.press('Escape');
  await palette.getByRole('button',{name:'Tiro pubblico',exact:true}).click();
  await palette.getByRole('button',{name:'Tira',exact:true}).click();
  await page.locator('[data-dice-history-toggle]').click();
  await history.locator('[data-dice-roll-secret]').waitFor();
  assert.equal(await history.locator('[data-dice-roll-history-card]').count(),4);
  assert.equal(requests.filter(r=>r.path.endsWith('/chat')&&r.method==='POST').length,3);
  await page.locator('[data-dice-history-toggle]').click();
  if(await palette.isVisible())await page.locator('[data-dice-quick-toggle]').click();
   await page.locator('.session-rail-link[aria-label="Chat"]').click();
  await page.locator('[data-chat-online-count]').filter({hasText:'1'}).waitFor();
  assert.match(await page.locator('[data-chat-online-count]').innerText(),/1/);
  const chatRoll=page.locator('[data-dice-roll-history-card]').filter({hasText:'1d6'});
  await chatRoll.waitFor();
  await chatRoll.hover();
  // The action menu is in the timeline row's gutter, beside the roll card.
  const timelineRow=chatRoll.locator('..').locator('..');
  await timelineRow.getByRole('button',{name:'Menu azioni',exact:true}).click();
  await page.getByRole('button',{name:'Citazione',exact:true}).click();
  const reply=page.getByPlaceholder('Rispondi...', {exact:true});
  await reply.fill('Citazione Custom QA');
  const quoteSent=page.waitForResponse(r=>r.url().endsWith('/chat')&&r.request().method()==='POST');
  await reply.press('Enter');await quoteSent;
  const quote=messages.find(m=>m.content==='Citazione Custom QA');
  assert.equal(quote.quote.diceFaces[0].face.visual.kind,'image');
  const quoteImage=page.locator('img[src="'+quote.quote.diceFaces[0].face.visual.publicUrl+'"]');
  assert.ok(await quoteImage.count()>0);
  // The mounted original history (not the unused ArubaQuickDice component)
  // must ingest another member's authorized public roll, newest at the bottom.
  const publicRoll=messages.find(message=>message.kind==='roll');
  assert.ok(publicRoll?.roll);
  const remoteId=randomUUID();
  messages.push({...publicRoll,id:remoteId,senderId:randomUUID(),senderName:'Altro giocatore',
   roll:{...publicRoll.roll,id:remoteId,rollerId:randomUUID(),rollerName:'Altro giocatore',
    createdAt:Date.now()+60000}});
  await page.locator('[data-dice-history-toggle]').click();
  await history.locator('[data-dice-roll-history-card]').filter({hasText:'Altro giocatore'}).waitFor({timeout:10000});
  assert.match(await history.locator('[data-dice-roll-history-card]').last().innerText(),/Altro giocatore/);
  await page.locator('[data-dice-history-toggle]').click();
  if(process.argv.includes('--with-3d')){
   await page.locator('[data-dice-history-toggle]').click();
   await page.locator('[data-dice-3d-toggle]').click();
   await page.locator('[data-dice-history-toggle]').click();
   if(!await palette.isVisible())await page.locator('[data-dice-quick-toggle]').click();
   await palette.locator('[data-dice-custom-toolbar]').click();
   await page.locator('[data-dice-custom-selector-popover]').getByRole('button',{name:/^Dado immagini QA/}).click();
   await page.keyboard.press('Escape');
   if(await palette.getByRole('button',{name:'Tiro segreto',exact:true}).count())
    await palette.getByRole('button',{name:'Tiro segreto',exact:true}).click();
   const sent3d=page.waitForResponse(r=>r.url().endsWith('/chat')&&r.request().method()==='POST');
   await page.locator('[data-dice-quick-palette]').getByRole('button',{name:'Tira',exact:true}).click();
   await sent3d;
   await page.locator('[data-dice-3d-overlay][data-dice-3d-state="complete"] canvas').waitFor({timeout:30000});
   assert.equal(await page.locator('.aruba-dice-error').count(),0);
   assert.ok(await page.locator('[data-dice-3d-overlay] canvas').first().evaluate(c=>c.width>0&&c.height>0));
   await page.locator('[data-dice-history-toggle]').click();
   await page.locator('[data-dice-3d-toggle]').click();
   await page.locator('[data-dice-history-toggle]').click();
   if(await palette.isVisible())await page.locator('[data-dice-quick-toggle]').click();
  }
   await page.locator('.session-rail-link[aria-label="Chat"]').click();
  // Escape from the quick selector also closes the slide-over: reopen as needed.
  if(!await panel.isVisible())await page.getByRole('button',{name:'Dadi',exact:true}).click();
 const uploadFile={name:'face.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
 await panel.locator('[data-dice-custom-toolbar]').click();
 await editor.waitFor();
 await editor.locator('[data-custom-die-upload]').nth(0).setInputFiles(uploadFile);
 await editor.locator('[data-custom-die-image-preview]').nth(0).waitFor();
 await editor.locator('[data-custom-die-upload]').nth(1).setInputFiles(uploadFile);
 await editor.locator('[data-custom-die-image-preview]').nth(1).waitFor();
 assert.equal(leases.size,2,'Deduplicated uploads have two independent pending leases');
 const releasedA=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().includes('/face-images/'));
 const releasesBefore=requests.filter(r=>r.method==='DELETE').length;
 await editor.getByRole('button',{name:'Annulla',exact:true}).click();
 await releasedA;
 await page.waitForFunction(()=>!document.querySelector('[data-custom-die-configurator]'));
 // Wait on the second response, not arbitrary UI timing.
 if(leases.size)await page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().includes('/face-images/'));
 assert.equal(leases.size,0);
 const released=requests.filter(r=>r.method==='DELETE').slice(releasesBefore);
 assert.equal(new Set(released.map(r=>r.body.leaseId)).size,2);
 assert.equal(images.size,1,'Cancel never removes shared canonical bytes in this fixture');
 // Complete an upload only after its configurator has been cancelled.
 let resume,started;
 pausedUpload=new Promise(resolve=>{resume=resolve;});
 const waiting=new Promise(resolve=>{uploadStarted=resolve;});
 await panel.locator('[data-dice-custom-toolbar]').click();
 await editor.locator('[data-custom-die-upload]').first().setInputFiles(uploadFile);
 await waiting;
 await editor.getByRole('button',{name:'Annulla',exact:true}).click();
 const lateRelease=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().includes('/face-images/'));
 resume();pausedUpload=null;uploadStarted=null;
 await lateRelease;
 assert.equal(leases.size,0,'Late completion releases its own lease');
 assert.equal(dice.size,2,'Cancelled configurators never create a saved die');
 // Repeat with a real campaign transition while the upload is in flight.
 pausedUpload=new Promise(resolve=>{resume=resolve;});
 const switching=new Promise(resolve=>{uploadStarted=resolve;});
 await panel.locator('[data-dice-custom-toolbar]').click();
 await editor.locator('[data-custom-die-upload]').first().setInputFiles(uploadFile);
 await switching;
 await page.keyboard.press('Escape'); // closes the owning SlideOverPanel
 await editor.waitFor({state:'detached'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna'}).nth(1).click();
 await page.getByRole('button',{name:'Entra nella campagna'}).click();
 const nextLibrary=page.waitForResponse(r=>r.url().includes(`/campaigns/${otherCampaign}/dice-folders`)&&r.request().method()==='GET');
 await page.getByRole('button',{name:'Dadi',exact:true}).click();
 await panel.waitFor();
 await nextLibrary;
 assert.equal(await panel.locator('[data-saved-custom-die]').count(),0,'Other campaign cannot inherit the first private library');
 const scopedRelease=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().includes(`/campaigns/${campaign}/custom-dice/`));
 resume();pausedUpload=null;uploadStarted=null;
 await scopedRelease;
 assert.equal(leases.size,0,'Scope switch releases only the lease in the original campaign');
 assert.equal(dice.size,2);
 assert.equal(await editor.count(),0,'Late old-scope upload never reopens a configurator');
 assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
  console.log('CUSTOM_DICE_BROWSER_OK: image create/copy/duplicate, folder create/move, mixed formula save/roll, history/reroll, public chat/quote UI, local secret quick roll, upload cancellation and scope switch; isolated mock API.',
  JSON.stringify({dice:dice.size,images:images.size,leases:leases.size,requests:requests.length}));
 }
}catch(error){
  console.error('CUSTOM_DICE_BROWSER_DIAGNOSTICS',JSON.stringify({errors,unknown,requests:requests.slice(-15).map(r=>({
   path:r.path,method:r.method,body:r.body.roll?{kind:r.body.kind,visibility:r.body.roll.visibility,
    sourceKinds:r.body.roll.sourceItems?.map(i=>i.kind)}:r.body.faces?{name:r.body.name,faceCount:r.body.faces.length}:
    {...r.body,dataBase64:r.body.dataBase64?'[optimized bytes]':undefined},
  }))}));
 throw error;
}finally{await browser.close();}
