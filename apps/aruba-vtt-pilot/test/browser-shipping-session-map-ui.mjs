import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {extname,join,normalize} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.HG_PLAYWRIGHT_MODULE
 ?pathToFileURL(process.env.HG_PLAYWRIGHT_MODULE).href:'playwright');
import {createSignalingWebSocketGateway} from '../../aruba-api/src/signaling-websocket-gateway.mjs';

const campaignId='33333333-3333-4333-8333-333333333333';
const gmId='11111111-1111-4111-8111-111111111111';
const playerId='22222222-2222-4222-8222-222222222222';
const gmToken='G'.repeat(43),playerToken='P'.repeat(43);
const timestamp='2026-11-16T12:00:00.000Z';
const mapFixture=process.env.HG_SESSION_MAP_FIXTURE==='1';
const notesFixture=process.env.HG_SESSION_NOTES_FIXTURE==='1';
const chatFixture=process.env.HG_SESSION_CHAT_FIXTURE==='1';
const privateChatFixture=chatFixture&&process.env.HG_SESSION_PRIVATE_CHAT_FIXTURE==='1';
const diceRollFixture=chatFixture&&process.env.HG_SESSION_DICE_ROLL_FIXTURE==='1';
const encounterFixture=mapFixture&&process.env.HG_SESSION_NARRATIVE_TOKEN_FIXTURE==='1'&&process.env.HG_SESSION_ENCOUNTER_FIXTURE==='1';
const combatMutationFixture=encounterFixture&&process.env.HG_SESSION_COMBAT_MUTATION_FIXTURE==='1';
const chapterId='44444444-4444-4444-8444-444444444444';
const encounterSceneId='55555555-5555-4555-8555-555555555556';
const chapter={id:chapterId,campaignId,title:'Capitolo di prova',description:'Mappa di prova',notes:'',
  kind:'standard',isActive:true,nextChapterIds:[],mapUrl:'/vtt/footer-pattern.png',mapMetadata:{},locationMetadata:{},
  createdAt:timestamp,updatedAt:timestamp};
const encounterScene={id:encounterSceneId,campaignId,chapterId,title:'Atrio incontro prova',
 description:'Scena consultiva fixture',notes:'',status:'ready',environmentId:null,imageUrl:null,
 sortOrder:0,nextSceneIds:[],mapRegions:[],contextMetadata:{timeOfDay:'',weather:'',lighting:'',condition:''},
 sourceEnvironment:null,createdAt:timestamp,updatedAt:timestamp};
const fixtureCharacter={id:'88888888-8888-4888-8888-888888888888',campaignId,ownerId:gmId,
 name:'Custode prova',status:'active',createdAt:timestamp,updatedAt:timestamp,
 sheetData:{style:'Jock',viaggio:'Custode',ambiti:{Fisico:2,Scuola:1,Carisma:1,Strada:1},
  abilita:{Muscoli:1},tratti:[],equipment:[],freschezza:12,maxFreschezza:12,
  follia:0,maxFollia:9,conditions:[],turbe:[],audacia:3,prodigi:0}};
const fixtureNarrative={
 npcs:{id:'99999999-9999-4999-8999-999999999999',campaignId,name:'PNG prova',role:'Testimone',visibleToPlayers:true},
 monsters:{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',campaignId,name:'Mostro prova',visibleToPlayers:false}
};
const sharedNoteId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const privateNoteId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const createdNoteId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const playerCreatedNoteId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const noteRows=[
 {id:sharedNoteId,title:'Nota condivisa prova',parentId:null,scope:'shared',visibility:'all',
  position:0,folderId:null,creatorId:gmId,editorOwnerId:gmId,contentRich:null,updatedAt:timestamp},
 {id:privateNoteId,title:'Segreto GM prova',parentId:null,scope:'gm',visibility:'private',
  position:1,folderId:null,creatorId:gmId,editorOwnerId:gmId,contentRich:null,updatedAt:timestamp}
];
const campaign={id:campaignId,ownerId:gmId,name:'Il Varco Live',description:'Fixture UI shipping verificata',ruleset:'hsc',createdAt:timestamp};
const capabilities={campaigns:{read:true,write:true},campaignInvites:{read:false,write:false},characters:{read:true,write:true},
   chapters:{read:mapFixture,write:mapFixture},scenes:{read:mapFixture,write:mapFixture},narrativeContent:{read:process.env.HG_SESSION_NARRATIVE_TOKEN_FIXTURE==='1',write:process.env.HG_SESSION_NARRATIVE_TOKEN_FIXTURE==='1'},equipmentCatalog:{read:false,write:false},
  campaignDocuments:{read:true,write:true},visualAssets:{read:false,write:false},campaignRoster:{read:true,write:false},
  campaignChat:{read:chatFixture,write:chatFixture},
  campaignNotes:{read:notesFixture,write:notesFixture},
  campaignNoteFolders:{read:notesFixture,write:notesFixture},
  originalNotesPanel:{read:notesFixture,write:notesFixture},
  characterAvailability:{read:true,write:true},characterAssignments:{read:true,write:true},playerCharacters:{read:true,write:false},
  characterPortraits:{read:process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1',write:process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1'},gameSession:true};
const dist=join(import.meta.dirname,'../../../deploy/aruba/dist/vtt-pilot');
const temp=mkdtempSync(join(tmpdir(),'hg-shipping-ui-'));
const screenshots=process.env.HG_SESSION_SCREENSHOTS||join(import.meta.dirname,'../../../deploy/aruba/qa/screenshots');
mkdirSync(screenshots,{recursive:true});
const viewports=[[360,800],[390,844],[768,1024],[1280,720],[1440,900],[1920,1080]];
let server,gateway,browser;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
try{
 const openssl=process.env.HG_OPENSSL||['C:\\Program Files\\Git\\usr\\bin\\openssl.exe','C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe'].find(existsSync);
 if(!openssl)throw new Error('OpenSSL unavailable');
 execFileSync(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(temp,'key.pem'),'-out',join(temp,'cert.pem'),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore'});
 server=createServer({key:readFileSync(join(temp,'key.pem')),cert:readFileSync(join(temp,'cert.pem'))},(req,res)=>{
  const pathname=new URL(req.url,'https://localhost').pathname;
  let relative=pathname.replace(/^\/vtt\/?/,'');if(!relative||relative==='index.html')relative='index.html';
  const file=normalize(join(dist,relative));
  if(file.startsWith(normalize(dist))&&existsSync(file)){
   res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(readFileSync(file));return;
  }
  if(pathname.startsWith('/vtt/')){res.writeHead(404,{'content-type':'application/json'});res.end('{"error":"Endpoint non previsto"}');return;}
  res.writeHead(302,{location:'/vtt/'});res.end();
 });
 server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const origin=`https://127.0.0.1:${server.address().port}`,base=origin+'/vtt/';
 const revoked=new Set();
 const identity={async verify({sessionToken,campaignId:requested,connectionRole}){
  if(revoked.has(sessionToken)||requested!==campaignId)throw Error('Unauthorized');
  if(sessionToken===gmToken&&connectionRole==='host')return {userId:gmId,campaignId,role:'gm'};
  if(sessionToken===playerToken&&connectionRole==='player')return {userId:playerId,campaignId,role:'player'};
  throw Error('Unauthorized');
 }};
 gateway=createSignalingWebSocketGateway({server,origin,identity,revalidateIntervalMs:100});
 const executable=process.env.HG_BROWSER_EXECUTABLE||join(process.env.LOCALAPPDATA||'','ms-playwright','chromium-1228','chrome-win64','chrome.exe');
 browser=await chromium.launch({headless:true,executablePath:executable,args:['--no-sandbox','--ignore-certificate-errors','--allow-insecure-localhost','--no-proxy-server']});
 const gmContext=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}});
 const playerContext=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844}});
 const localIceFixture=()=>{const Native=window.RTCPeerConnection;window.__qaFrames=[];window.RTCPeerConnection=class extends Native{
  constructor(){super({iceServers:[]});this.addEventListener('datachannel',event=>{event.channel.addEventListener('message',message=>window.__qaFrames.push(['in',message.data]));event.channel.addEventListener('close',()=>window.__qaFrames.push(['close']));});}
  createDataChannel(label,options){const channel=super.createDataChannel(label,options),send=channel.send.bind(channel);channel.send=data=>{window.__qaFrames.push(['out',data]);return send(data);};channel.addEventListener('message',message=>window.__qaFrames.push(['in',message.data]));channel.addEventListener('close',()=>window.__qaFrames.push(['close']));return channel;}
 };};
 await Promise.all([gmContext.addInitScript(localIceFixture),playerContext.addInitScript(localIceFixture)]);
 await gmContext.addCookies([{name:'__Host-hg_session',value:gmToken,url:origin}]);
 await playerContext.addCookies([{name:'__Host-hg_session',value:playerToken,url:origin}]);
  const errors={gm:[],player:[]},ownerOnlyPlayerRequests=[];
  const portraitBytes=readFileSync(join(dist,'icon-source-1024.png'));
    const documents=new Map(),documentWrites=[],combatEvents=[],encounterEvents=[];
    let activeEncounterEntities=false;
   const chatMessages=[];
   const privateMessages=privateChatFixture?[{id:'ffffffff-ffff-4fff-8fff-ffffffffffff',
    campaignId,kind:'message',senderId:gmId,senderName:'GM Fixture',
    recipientId:playerId,recipientName:'Player Fixture',content:'Segreto iniziale prova',
    createdAt:timestamp}]:[];
  if(mapFixture&&process.env.HG_SESSION_TOKEN_FIXTURE==='1'){
   const baseToken={entityKind:'png',entityId:'55555555-5555-4555-8555-555555555555',
    name:'Pedina di prova',x:120,y:100,size:45,locked:false,visible:true,
    createdByProfileId:gmId,createdAt:timestamp,updatedAt:timestamp};
   documents.set('session-map-tokens',{[chapterId]:[
    {...baseToken,id:'66666666-6666-4666-8666-666666666666',name:'Pedina pubblica'},
    {...baseToken,id:'77777777-7777-4777-8777-777777777777',name:'Pedina privata',x:220,visible:false,hiddenFromPlayers:true}
   ]});
  }
 const installApi=async(context,role)=>context.route('**/vtt/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
   if(path==='/vtt/'||path==='/vtt/index.html'||path.startsWith('/vtt/assets/')||/\.(?:png|svg|webp|jpg|jpeg|woff2?)$/i.test(path))return route.continue();
   if(process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1'&&
    path===`/vtt/character-portrait/${fixtureCharacter.id}/image`){
    if(role==='player'&&revoked.has(playerToken))
     return route.fulfill({status:401,contentType:'application/json',body:'{"error":"Non autenticato"}'});
    return route.fulfill({status:200,contentType:'image/png',body:portraitBytes});
   }
   let status=200,payload={};
  if(path==='/vtt/bootstrap')payload={backend:'aruba-staging',user:{id:role==='gm'?gmId:playerId,email:`${role}@example.invalid`,displayName:role==='gm'?'GM Fixture':'Player Fixture',role:'standard'},capabilities:role==='gm'?capabilities:{...capabilities,campaignDocuments:{read:false,write:false}},campaignMemberships:[{userId:role==='gm'?gmId:playerId,campaignId,role:role==='gm'?'gm':'player'}]};
  else if(path==='/vtt/campaigns')payload={campaigns:role==='gm'?[campaign]:[]};
  else if(path==='/vtt/player-campaigns')payload={campaigns:role==='player'?[campaign]:[]};
   else if(path==='/vtt/player-characters')payload={characters:[]};
   else if(path===`/vtt/campaigns/${campaignId}/chapters`&&role==='gm')payload={chapters:[chapter]};
     else if(path===`/vtt/campaigns/${campaignId}/scenes`&&role==='gm')payload={
      scenes:encounterFixture?[encounterScene]:[]};
    else if(path===`/vtt/campaigns/${campaignId}/narrative/npcs`&&role==='gm')payload={
     items:[activeEncounterEntities?{...fixtureNarrative.npcs,chapterId,sceneId:encounterSceneId}:fixtureNarrative.npcs]};
    else if(path===`/vtt/campaigns/${campaignId}/narrative/monsters`&&role==='gm')payload={
     items:[activeEncounterEntities?{...fixtureNarrative.monsters,chapterId,sceneId:encounterSceneId}:fixtureNarrative.monsters]};
    else if(encounterFixture&&role==='gm'&&(
     path===`/vtt/campaigns/${campaignId}/narrative/clues`||
     path===`/vtt/campaigns/${campaignId}/narrative/events`))payload={items:[]};
  else if(path===`/vtt/campaigns/${campaignId}/roster`)payload={members:[{userId:gmId,displayName:'GM Fixture',role:'gm'},{userId:playerId,displayName:'Player Fixture',role:'player'}]};
   else if(path==='/vtt/characters')payload={characters:role==='gm'&&process.env.HG_SESSION_TOKEN_CREATE_FIXTURE==='1'?[fixtureCharacter]:[]};
   else if(path==='/vtt/character-availability')payload={characters:[]};
   else if(path==='/vtt/character-assignments')payload={assignments:[]};
   else if(chatFixture&&path===`/vtt/campaigns/${campaignId}/chat`){
    if(request.method()==='GET')payload={messages:chatMessages};
    else if(request.method()==='POST'){
     const body=request.postDataJSON();
     const message={id:body.id??crypto.randomUUID(),campaignId,kind:body.kind??'message',
      senderId:role==='gm'?gmId:playerId,senderName:role==='gm'?'GM Fixture':'Player Fixture',
      content:body.content,createdAt:new Date().toISOString(),reactions:[],
      ...(body.roll?{roll:body.roll}:{})};
     chatMessages.push(message);payload={message};
    }else{status=405;payload={error:'Metodo non previsto'};}
   }
   else if(chatFixture&&path===`/vtt/campaigns/${campaignId}/chat/private`){
    if(request.method()==='GET')payload={messages:privateMessages.filter(message=>
     message.senderId===(role==='gm'?gmId:playerId)||message.recipientId===(role==='gm'?gmId:playerId))};
    else if(privateChatFixture&&request.method()==='POST'){
     const body=request.postDataJSON();
     const senderId=role==='gm'?gmId:playerId;
     if(body.recipientId!==(role==='gm'?playerId:gmId)){status=404;payload={error:'Destinatario non autorizzato'};}
     else{
      const message={id:crypto.randomUUID(),campaignId,kind:'message',
       senderId,senderName:role==='gm'?'GM Fixture':'Player Fixture',recipientId:body.recipientId,
       recipientName:role==='gm'?'Player Fixture':'GM Fixture',
       content:body.content,createdAt:new Date().toISOString()};
      privateMessages.push(message);payload={message};
     }
    }else{status=405;payload={error:'Metodo non previsto'};}
   }
   else if(privateChatFixture&&path.startsWith(`/vtt/campaigns/${campaignId}/chat/private/`)){
    const peer=path.split('/').at(-1),self=role==='gm'?gmId:playerId;
    payload={messages:privateMessages.filter(message=>
     message.senderId===self&&message.recipientId===peer||
     message.recipientId===self&&message.senderId===peer)};
   }
   else if(chatFixture&&path===`/vtt/campaigns/${campaignId}/chat/participants`)
    payload={participants:[{id:gmId,name:'GM Fixture',isGm:true},{id:playerId,name:'Player Fixture',isGm:false}]};
   else if(notesFixture&&path==='/vtt/campaign-notes'){
    if(request.method()==='GET')payload={notes:noteRows.filter(note=>
     note.parentId===(url.searchParams.get('parentId')??null)&&
     (role==='gm'||note.scope==='shared'&&note.visibility==='all'))};
    else if(request.method()==='POST'&&(role==='gm'||role==='player'&&request.postDataJSON()?.scope==='shared')){
     const body=request.postDataJSON();
     const note={id:role==='gm'?createdNoteId:playerCreatedNoteId,title:body.title,parentId:null,scope:body.scope,
      visibility:body.scope==='gm'?'private':'all',position:noteRows.length,folderId:null,
      creatorId:role==='gm'?gmId:playerId,editorOwnerId:role==='gm'?gmId:playerId,
      contentRich:null,updatedAt:timestamp};
     noteRows.push(note);payload={note};
    }else{status=403;payload={error:'Non autorizzato'};}
   }
   else if(notesFixture&&path==='/vtt/campaign-note-folders')payload={folders:[]};
   else if(notesFixture&&path==='/vtt/campaign-notes/trash')payload={notes:[],folders:[]};
   else if(process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1'&&
    path===`/vtt/character-portrait/${fixtureCharacter.id}`)
    payload={characterId:fixtureCharacter.id,mimeType:'image/png',dataBase64:portraitBytes.toString('base64')};
  else if(path==='/vtt/ice-credentials')payload={expiresAt:Math.floor(Date.now()/1000)+300,iceServers:[{urls:['turn:127.0.0.1:9?transport=udp'],username:'fixture',credential:'fixture-only'}]};
    else if(path.includes('/documents/')&&role==='gm'){
      const key=path.split('/documents/')[1];
      if(key==='combat')combatEvents.push({method:request.method(),value:request.postDataJSON()?.value??null});
      if(key==='active-encounter')encounterEvents.push({method:request.method(),value:request.postDataJSON()?.value??null});
    if(request.method()==='GET')payload={value:mapFixture?(documents.get(key)??null):null};
    else if(request.method()==='PUT'){
     const value=request.postDataJSON()?.value;
     if(mapFixture){documents.set(key,value);documentWrites.push(key);}
     payload={ok:true};
    }else if(request.method()==='DELETE'){
     if(mapFixture)documents.delete(key);
     payload={ok:true};
    }else{status=405;payload={error:'Metodo non previsto'};}
   }
  else {if(role==='player'&&(path.includes('/documents/')||path==='/vtt/characters'||path.includes('/roster')))ownerOnlyPlayerRequests.push(path);status=404;payload={error:'Endpoint non previsto'};}
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(payload)});
 });
 await Promise.all([installApi(gmContext,'gm'),installApi(playerContext,'player')]);
 const gm=await gmContext.newPage(),player=await playerContext.newPage();
  gm.on('pageerror',error=>errors.gm.push(error.message));player.on('pageerror',error=>errors.player.push(error.message));
  const encounterConsoleErrors=[];gm.on('console',message=>{if(message.type()==='error')encounterConsoleErrors.push(message.text());});
 await Promise.all([gm.goto(base,{waitUntil:'domcontentloaded'}),player.goto(base,{waitUntil:'domcontentloaded'})]);
  const enter=async(page,name)=>{
   try{await page.getByRole('button',{name:'Campagne',exact:true}).click({timeout:8000});}
   catch(error){throw new Error('Campaign navigation missing: '+(await page.locator('body').innerText()).slice(0,2000),{cause:error});}
   try{await page.locator(`[data-campaign-id="${campaignId}"]`).click({timeout:10000});}
   catch(error){throw new Error('Campaign selection missing: '+(await page.locator('body').innerText()).slice(0,2000),{cause:error});}
   if(!(await page.locator('[data-aruba-campaign-home]').count()))
    await page.getByRole('button',{name:'Entra nella campagna'}).click();
  await page.locator('[data-aruba-campaign-home]').waitFor();
 };
  await Promise.all([enter(gm,campaign.name),enter(player,campaign.name)]);
  const gmHome=gm.locator('[data-aruba-campaign-home]'),playerHome=player.locator('[data-aruba-campaign-home]');
  if(mapFixture&&process.env.HG_SESSION_PHASE_FIXTURE==='1'){
   const phasePage=await gmContext.newPage();
   phasePage.on('pageerror',error=>errors.gm.push(error.message));
   await phasePage.goto(base,{waitUntil:'domcontentloaded'});
   await phasePage.getByRole('button',{name:'Campagne',exact:true}).click();
   await phasePage.locator(`[data-campaign-id="${campaignId}"]`).click();
   await phasePage.getByRole('button',{name:'Campagne',exact:true}).click();
   try{await phasePage.getByRole('button',{name:'Fasi di Gioco',exact:true}).click({timeout:8000});}
   catch(error){throw new Error('Phases navigation missing: '+(await phasePage.locator('body').innerText()).slice(0,2000),{cause:error});}
   const phases=phasePage.getByRole('region',{name:'Fasi di Gioco Aruba'});
   await phases.waitFor({state:'visible',timeout:15000});
   const savedPhase=phasePage.waitForResponse(response=>
    response.request().method()==='PUT'&&response.url().includes('/documents/phases')&&
    response.request().postDataJSON()?.value?.currentPhase===1,{timeout:15000});
   await phases.getByRole('button',{name:'Successiva'}).click();
   await savedPhase;
   assert.equal(documents.get('phases')?.currentPhase,1);
   const phaseColor=await phases.locator('[class*="border-[#6b1515]"]').first().evaluate(element=>
    getComputedStyle(element).borderTopColor);
   assert.notEqual(phaseColor,'rgb(107, 21, 21)',
    'Noir phases must not retain the original crimson border');
   await phasePage.getByRole('button',{name:'Campagne',exact:true}).click();
   await phasePage.getByRole('button',{name:'Fasi di Gioco',exact:true}).click();
   await phases.getByRole('heading',{name:'Investigazione'}).first().waitFor({state:'visible',timeout:15000});
   assert.equal(documents.get('phases')?.currentPhase,1);
   await phasePage.close();
  }
 await Promise.all([gmHome.getByRole('button',{name:'Avvia sessione'}).click(),playerHome.getByRole('button',{name:'Entra nella sessione'}).click()]);
 const gmMap=gmHome.getByRole('button',{name:'Apri mappa'}),playerMap=playerHome.getByRole('button',{name:'Apri mappa'});
 await Promise.all([gmMap.waitFor({state:'visible'}),playerMap.waitFor({state:'visible'})]);
  const waitReady=(page,timeout)=>page.waitForFunction(()=>{
   const button=[...document.querySelectorAll('[data-aruba-campaign-home] button')]
    .find(node=>node.textContent?.trim()==='Apri mappa');
   return button&&!button.disabled;
  },null,{timeout});
 try{await Promise.all([waitReady(gm,10000),waitReady(player,10000)]);}catch{
  const exit=playerHome.getByRole('button',{name:'Esci dalla sessione'});if(await exit.count())await exit.click();
  await playerHome.getByRole('button',{name:'Entra nella sessione'}).click();
 }
  try{await Promise.all([waitReady(gm,20000),waitReady(player,20000)]);}
  catch(error){throw new Error('UI channel readiness failed: '+JSON.stringify(await Promise.all([
   gm.locator('body').innerText(),player.locator('body').innerText(),
  ])),{cause:error});}
  const exerciseRail=async(page,role,surface)=>{
   const rail=page.getByRole('complementary',{name:'Strumenti sessione'});
   await rail.waitFor({state:'visible'});
    const notesButton=rail.getByRole('button',{name:'Note'});
    assert.equal(await notesButton.isDisabled(),!notesFixture,
     `${surface} ${role} Note availability must reflect backend capability`);
    if(notesFixture){
     await notesButton.click();
     await page.locator('[data-note-split-panel="true"]').waitFor({state:'visible',timeout:15000});
     await page.getByText('Nota condivisa prova',{exact:true}).first().waitFor({state:'visible'});
     assert.equal(await page.getByText('Segreto GM prova',{exact:true}).count()>0,role==='gm',
      'private GM note must not render in the player panel');
     if(surface==='map'&&role==='gm'){
      const saved=page.waitForResponse(response=>
       response.request().method()==='POST'&&new URL(response.url()).pathname==='/vtt/campaign-notes',
       {timeout:15000});
      await page.locator('[data-note-sidebar="true"] button[aria-label="Nuova nota"]').last().click();
      await saved;
      assert.equal(noteRows.find(note=>note.id===createdNoteId)?.scope,'shared');
      await page.locator(`[data-tab-id="${createdNoteId}"]`).waitFor({state:'visible'});
     }
     if(surface==='map'&&role==='player')
      await page.getByText(noteRows.find(note=>note.id===createdNoteId)?.title??'',
       {exact:true}).first().waitFor({state:'visible'});
     if(surface==='map'&&role==='player'){
      const saved=page.waitForResponse(response=>
       response.request().method()==='POST'&&new URL(response.url()).pathname==='/vtt/campaign-notes',
       {timeout:15000});
      await page.locator('[data-note-sidebar="true"] button[aria-label="Nuova nota"]').last().click();
      await saved;
      assert.equal(noteRows.find(note=>note.id===playerCreatedNoteId)?.creatorId,playerId);
      await page.locator(`[data-tab-id="${playerCreatedNoteId}"]`).waitFor({state:'visible'});
     }
     await notesButton.click();
     await page.locator('[data-note-split-panel="true"]').waitFor({state:'detached',timeout:15000});
    }
    const chatButton=rail.getByRole('button',{name:'Chat'});
    assert.equal(await chatButton.isDisabled(),!chatFixture,
     `${surface} ${role} Chat availability must reflect backend capability`);
    if(chatFixture&&surface==='map'){
     await chatButton.click();
     const composer=page.getByPlaceholder('Scrivi qualcosa...');
     await composer.waitFor({state:'visible',timeout:15000});
     if(role==='gm'){
      const saved=page.waitForResponse(response=>
       response.request().method()==='POST'&&new URL(response.url()).pathname===`/vtt/campaigns/${campaignId}/chat`,
       {timeout:15000});
      await composer.fill('Messaggio GM prova Sessione');
      await composer.press('Enter');
      await saved;
      assert.equal(chatMessages.at(-1)?.senderId,gmId);
     }else{
      await page.getByText('Messaggio GM prova Sessione',{exact:true}).first().waitFor({state:'visible'});
      const saved=page.waitForResponse(response=>
       response.request().method()==='POST'&&new URL(response.url()).pathname===`/vtt/campaigns/${campaignId}/chat`,
       {timeout:15000});
      await composer.fill('Risposta player prova Sessione');
      await composer.press('Enter');
      await saved;
      assert.equal(chatMessages.at(-1)?.senderId,playerId);
     }
     if(privateChatFixture){
      const peer=role==='gm'?'Player Fixture':'GM Fixture';
      const thread=page.getByRole('button',{name:new RegExp('^'+peer)}).last();
      try{await thread.click({timeout:8000});}
      catch(error){throw new Error('Private thread missing '+role+': '+
       (await page.locator('body').innerText()).slice(-1400),{cause:error});}
      await page.getByText('Segreto iniziale prova',{exact:true}).first().waitFor({state:'visible',timeout:15000});
      assert.equal(await page.getByText('Segreto iniziale prova',{exact:true}).count()>0,true);
      if(role==='player'){
       const savedPrivate=page.waitForResponse(response=>
        response.request().method()==='POST'&&new URL(response.url()).pathname===`/vtt/campaigns/${campaignId}/chat/private`,
        {timeout:15000});
       await page.getByPlaceholder(`Messaggio privato a ${peer}`).fill('Risposta privata player prova');
       await page.getByRole('button',{name:'Invia messaggio privato'}).click();
       await savedPrivate;
       assert.equal(privateMessages.at(-1)?.recipientId,gmId);
      }
     }
     await chatButton.click();
    }
   await rail.getByRole('button',{name:'Schede'}).click();
   if(role==='gm'){
    await page.locator('[data-session-slide-over="true"]').waitFor({state:'visible'});
    await page.keyboard.press('Escape');
    await page.locator('[data-session-slide-over="true"]').waitFor({state:'detached'});
   }else{
     await page.getByText("Seleziona una scheda dall'elenco a sinistra.").waitFor({state:'visible'});
     await rail.getByRole('button',{name:'Schede'}).click();
     await page.getByText("Seleziona una scheda dall'elenco a sinistra.").waitFor({state:'detached'});
   }
    await rail.getByRole('button',{name:'Dadi'}).click();
     await page.getByText('La libreria formule non è autorizzata. Il tiro rapido resta disponibile.').waitFor({state:'visible'});
     await rail.getByRole('button',{name:'Dadi'}).click();
    if(encounterFixture&&(surface==='map'||combatMutationFixture&&surface==='session')){
     for(const [label,title] of [['Incontri','Scene & Encounter'],['Combatti','Tracker Combattimento']]){
      const button=rail.getByRole('button',{name:label});
      if(role==='player'){assert.equal(await button.count(),0,`${label} must not appear in player rail`);continue;}
      assert.equal(await button.isDisabled(),false,`${label} must be available to GM with backend capability`);
      await button.click();
      await page.getByText(title,{exact:true}).first().waitFor({state:'visible',timeout:15000});
      if(label==='Incontri'&&surface==='map'){
       const encounterPanel=page.locator('[data-session-slide-over="true"]');
       try{await encounterPanel.locator('select').selectOption(encounterSceneId,{timeout:8000});}
       catch(error){throw new Error('Encounter scene unavailable: '+JSON.stringify({
        options:await encounterPanel.locator('select option').allTextContents(),
        body:(await encounterPanel.innerText()).slice(0,1200)}),{cause:error});}
       await encounterPanel.getByRole('heading',{name:encounterScene.title}).waitFor({state:'visible',timeout:15000});
       await encounterPanel.getByText(encounterScene.description,{exact:true}).waitFor({state:'visible'});
       assert.equal(documents.has('active-encounter'),false,
        'consultative scene selection must not invent an active encounter document');
      }
      if(label==='Combatti'&&combatMutationFixture&&surface==='session'){
       const saved=page.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/combat'),
        {timeout:15000});
       await page.getByRole('button',{name:'+ PG'}).click();
       const savedResponse=await saved;
       assert.equal(savedResponse.status(),200,
        'combat write must succeed: '+savedResponse.url()+' '+await savedResponse.text());
       assert.equal(documents.get('combat')?.combatants?.length,1,
        'combatant added from GM panel must persist to owner document');
      }
      if(label==='Combatti'&&combatMutationFixture&&surface==='map'){
       try{await page.locator('[data-session-slide-over="true"] input[type="text"]')
        .first().waitFor({state:'visible',timeout:8000});}
       catch(error){throw new Error('Combat restore missing: '+JSON.stringify({
        document:documents.get('combat'),body:(await page.locator('body').innerText()).slice(-1800),
        events:combatEvents}),{cause:error});}
       assert.equal(await page.locator('[data-session-slide-over="true"] input[type="text"]').first().inputValue(),
        'Nuovo PG','GM combat panel must restore the saved combatant');
       assert.equal(documents.get('combat')?.combatants?.length,1,
        'combat state must survive switching from session home to map');
       const started=page.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/combat')&&
        response.request().postDataJSON()?.value?.inCombat===true,{timeout:15000});
       await page.getByRole('button',{name:'Inizia Combattimento'}).click();
       await started;
       assert.equal(documents.get('combat')?.inCombat,true);
       const advanced=page.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/combat')&&
        response.request().postDataJSON()?.value?.round===2,{timeout:15000});
       await page.getByRole('button',{name:'Prossimo Turno'}).click();
       await advanced;
       assert.equal(documents.get('combat')?.round,2,'single combatant advances to the next round');
       const finished=page.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/combat')&&
        response.request().postDataJSON()?.value?.inCombat===false,{timeout:15000});
       await page.getByRole('button',{name:'Termina Combattimento'}).click();
       await finished;
       assert.equal(documents.get('combat')?.round,1);
       assert.equal(documents.get('combat')?.combatants?.length,1,
        'ending combat must retain its roster');
      }
      await page.keyboard.press('Escape');
      await page.locator('[data-session-slide-over="true"]').waitFor({state:'detached',timeout:15000});
     }
    }
  };
  await exerciseRail(gm,'gm','session');await exerciseRail(player,'player','session');
 const capture=async(page,role,surface)=>{
  for(const [width,height] of viewports){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>{for(const node of document.querySelectorAll('.content,.aruba-campaign-home'))node.scrollTop=0;});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,`${surface} ${role} ${width}x${height} document overflow`);
   await page.screenshot({path:join(screenshots,`shipping-${surface}-${role}-${width}x${height}.png`),fullPage:true,animations:'disabled'});
  }
 };
 await capture(gm,'gm','session');await capture(player,'player','session');
  await Promise.all([gm.setViewportSize({width:1440,height:900}),player.setViewportSize({width:390,height:844})]);
  if(await playerMap.isDisabled())throw new Error('Player map readiness lost: '+JSON.stringify(await Promise.all([
   gm.locator('body').innerText(),player.locator('body').innerText(),
   gm.evaluate(()=>window.__qaFrames),player.evaluate(()=>window.__qaFrames)
  ])));
  await playerMap.click();
 await player.getByRole('region',{name:'Workspace mappa giocatore Aruba'}).waitFor({timeout:20000});
 await gmMap.click();
 try{await Promise.all([gm.getByRole('region',{name:'Workspace mappa Aruba'}).waitFor({timeout:20000}),player.getByRole('region',{name:'Workspace mappa giocatore Aruba'}).waitFor({timeout:20000})]);}
   catch(error){
  const campaignButton=player.getByRole('button',{name:campaign.name,exact:true});
  if(await campaignButton.count()){await campaignButton.first().click();const enterButton=player.getByRole('button',{name:'Entra nella campagna'});if(await enterButton.count())await enterButton.click();}
    throw new Error('UI map navigation failed: '+JSON.stringify(await Promise.all([gm.locator('body').innerText(),player.locator('body').innerText(),gm.evaluate(()=>window.__qaFrames),player.evaluate(()=>window.__qaFrames)])),{cause:error});
   }
   if(mapFixture){
      await gm.getByText('Capitolo di prova').first().waitFor({state:'visible'});
      assert.equal(await player.locator('[data-session-map-toolbar] [data-map-tool="draw"]:not(:disabled)').count(),0,
       'player must not activate GM drawing tool');
      assert.equal(await player.locator('[data-session-map-toolbar] [data-map-tool="fog"]:not(:disabled)').count(),0,
       'player must not activate GM fog tool');
     const headingColor=await gm.getByText('Capitolo corrente').first().evaluate(node=>getComputedStyle(node).color);
     assert.notEqual(headingColor,'rgb(103, 232, 249)','legacy cyan chapter accent must be recolored on Aruba');
     const endButton=gm.getByRole('button',{name:'Termina sessione'});
     assert.notEqual(await endButton.evaluate(node=>getComputedStyle(node).color),'rgb(254, 202, 202)',
      'legacy red session control must be recolored on Aruba');
      try{
       await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>
        kind==='in'&&data.includes(`"chapterId":"${id}"`)),chapterId,{timeout:15000});
       await player.locator('[data-map-viewport]').waitFor({state:'visible',timeout:15000});
       if(process.env.HG_SESSION_TOKEN_FIXTURE==='1'){
        const publicId='66666666-6666-4666-8666-666666666666';
        const privateId='77777777-7777-4777-8777-777777777777';
        await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>{
         if(kind!=='in')return false;
         try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(token=>token.id===id);}catch{return false;}
        }),publicId,{timeout:15000});
        const published=await player.evaluate(()=>window.__qaFrames.filter(([kind])=>kind==='in').flatMap(([,data])=>{
         try{return [JSON.parse(data).payload?.activeScene];}catch{return [];}
        }).filter(scene=>scene?.mapTokens?.length));
        assert.ok(published.some(scene=>scene.mapTokens.some(token=>token.id===publicId)));
        assert.ok(published.every(scene=>!scene.mapTokens.some(token=>token.id===privateId)),
         'hidden GM token must never cross the verified player channel');
       }
       await gm.waitForFunction(()=>document.querySelector('[data-map-viewport]'),null,{timeout:15000});
       await gm.waitForFunction(async ({campaignId,chapterId})=>{
        const response=await fetch(`/vtt/campaigns/${campaignId}/documents/active-scene`,{credentials:'include'});
        return (await response.json()).value?.chapterId===chapterId;
       },{campaignId,chapterId},{timeout:15000});
       assert.equal(documents.get('active-scene')?.chapterId,chapterId,
        'GM must persist the chapter publication before it can be restored');
       assert.ok(documentWrites.includes('active-scene'),'active scene must be written through owner document API');
       const restored=await gm.evaluate(async id=>{
        const response=await fetch(`/vtt/campaigns/${id}/documents/active-scene`,{credentials:'include'});
        return (await response.json()).value;
       },campaignId);
       assert.equal(restored?.chapterId,chapterId,'subsequent document read must restore the published chapter');
      }
      catch(error){throw new Error('Chapter publication missing: '+JSON.stringify(await Promise.all([
       gm.locator('body').innerText(),player.locator('body').innerText(),
       gm.evaluate(()=>window.__qaFrames),player.evaluate(()=>window.__qaFrames)
      ])),{cause:error});}
      if(process.env.HG_SESSION_TOKEN_CREATE_FIXTURE==='1'){
    await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Schede'}).click();
    const source=gm.locator(`[data-token-drag-handle][title="Trascina token di ${fixtureCharacter.name}"]`);
    const premades=gm.getByRole('button',{name:/PRECOMPILATI\s*\(1\)/});
    await premades.waitFor({state:'visible',timeout:15000});
    if(!(await premades.evaluate(button=>!!button.parentElement?.nextElementSibling?.querySelector('[data-token-drag-handle]'))))
     await premades.click();
    await source.waitFor({state:'visible',timeout:15000});
       if(process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1')
        await gm.waitForFunction(()=>[...document.querySelectorAll('img[src^="data:image/"]')]
         .some(image=>image.complete&&image.naturalWidth>0),null,{timeout:15000});
       const from=await source.boundingBox(),to=await gm.locator('[data-map-viewport]').boundingBox();
       assert.ok(from&&to,'character row and map must both be visible for token placement');
       const panel=await gm.locator('[data-session-slide-over="true"]').boundingBox();
       assert.ok(panel&&to.x<panel.x,'fixture must leave visible map space beside sheet panel');
       const savedToken=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens'),{timeout:15000});
       const playerPortrait=process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1'
        ?player.waitForResponse(response=>response.url().includes(`/character-portrait/${fixtureCharacter.id}/image`)&&response.ok(),{timeout:15000})
        :null;
       await gm.mouse.move(from.x+from.width/2,from.y+from.height/2);
       await gm.mouse.down();
       await gm.mouse.move(to.x+(panel.x-to.x)*.5,to.y+to.height*.5,{steps:16});
       await gm.mouse.up();
       await savedToken;
       assert.equal(await gm.locator('[data-session-slide-over="true"]').evaluate(node=>node.style.opacity),'',
        'character panel must restore its opacity after token drop');
       const placed=documents.get('session-map-tokens')?.[chapterId]?.find(item=>
        item.entityId===fixtureCharacter.id);
       assert.ok(placed,'dragging a GM character must create a persisted map token');
       if(playerPortrait){
        assert.equal(placed.portraitImageUrl,
         `/vtt/character-portrait/${fixtureCharacter.id}/image?campaignId=${campaignId}`);
        await playerPortrait;
       }
       await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(item=>item.id===id);}catch{return false;}
       }),placed.id,{timeout:15000});
       await gm.keyboard.press('Escape');
       await gm.locator('[data-session-slide-over="true"]').waitFor({state:'detached'});
      }
      if(process.env.HG_SESSION_NARRATIVE_TOKEN_FIXTURE==='1'){
       await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Schede'}).click();
        for(const [kind,item] of Object.entries(fixtureNarrative)){
         const source=gm.locator(`[data-token-drag-handle][title="Trascina token di ${item.name}"]`);
         const header=gm.getByRole('button',{name:new RegExp(kind==='npcs'?'PNG\\s*\\(1\\)':'MOSTRI\\s*\\(1\\)','i')});
         await header.waitFor({state:'visible',timeout:15000});
         const open=await header.evaluate(button=>!!button.parentElement?.nextElementSibling?.querySelector('[data-token-drag-handle]'));
         if(!open)await header.click();
         try{await source.waitFor({state:'visible',timeout:15000});}
         catch(error){throw new Error('Narrative token source missing '+kind+': '+
          (await gm.locator('body').innerText()).slice(-1800),{cause:error});}
        const from=await source.boundingBox(),to=await gm.locator('[data-map-viewport]').boundingBox();
        const panel=await gm.locator('[data-session-slide-over="true"]').boundingBox();
        assert.ok(from&&to&&panel&&to.x<panel.x);
        const framesBefore=await player.evaluate(()=>window.__qaFrames.length);
        const saved=gm.waitForResponse(response=>
         response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens'),{timeout:15000});
        await gm.mouse.move(from.x+from.width/2,from.y+from.height/2);
        await gm.mouse.down();
        await gm.mouse.move(to.x+to.width*.75,to.y+to.height*(kind==='npcs'?.35:.65),{steps:16});
        await gm.mouse.up();
        await saved;
        const placed=documents.get('session-map-tokens')?.[chapterId]?.find(token=>token.entityId===item.id);
        assert.equal(placed?.entityKind,kind==='npcs'?'png':'mostro');
        assert.equal(placed.visible,item.visibleToPlayers!==false,
         'newly placed token must inherit source visibility once');
        await player.waitForFunction(({id,visible,framesBefore})=>
         window.__qaFrames.slice(framesBefore).some(([event,data])=>{
         if(event!=='in')return false;
         try{const scene=JSON.parse(data).payload?.activeScene;
          return scene?.mapObjectOrder?.length>0&&scene.mapTokens?.some(token=>token.id===id)===visible;
         }catch{return false;}
        }),{id:placed.id,visible:item.visibleToPlayers!==false,framesBefore},{timeout:15000});
       }
       assert.equal(await player.evaluate(()=>window.__qaFrames.some(([event,data])=>{
        if(event!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(token=>
         token.entityId==='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');}catch{return false;}
       })),false,'private monster token must never cross player channel');
       await gm.keyboard.press('Escape');
       await gm.locator('[data-session-slide-over="true"]').waitFor({state:'detached'});
      }
      if(process.env.HG_SESSION_TOKEN_TOGGLE_FIXTURE==='1'){
       assert.equal(process.env.HG_SESSION_TOKEN_FIXTURE,'1','token visibility scenario requires seeded tokens');
       const privateId='77777777-7777-4777-8777-777777777777';
       const token=gm.getByRole('button',{name:'Token di Pedina privata'});
       await token.locator('[data-map-interactive]').click({button:'right'});
       const reveal=gm.getByRole('button',{name:'Mostra token ai giocatori'});
       await reveal.waitFor({state:'visible',timeout:10000});
       const savedReveal=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens'),{timeout:15000});
       await reveal.click();
       await savedReveal;
       assert.equal(documents.get('session-map-tokens')?.[chapterId]?.find(item=>item.id===privateId)?.visible,true);
       await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(item=>item.id===id);}catch{return false;}
       }),privateId,{timeout:15000});
       await token.locator('[data-map-interactive]').click({button:'right'});
       const hide=gm.getByRole('button',{name:'Nascondi token ai giocatori'});
       await hide.waitFor({state:'visible',timeout:10000});
       const savedHide=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens'),{timeout:15000});
       await hide.click();
       await savedHide;
       assert.equal(documents.get('session-map-tokens')?.[chapterId]?.find(item=>item.id===privateId)?.visible,false);
       await player.waitForFunction(id=>{
        const scenes=window.__qaFrames.filter(([kind])=>kind==='in').flatMap(([,data])=>{
         try{return [JSON.parse(data).payload?.activeScene];}catch{return [];}
        }).filter(scene=>scene?.mapTokens);
        const revealed=scenes.findIndex(scene=>scene.mapTokens.some(item=>item.id===id));
        return revealed>=0&&scenes.slice(revealed+1).some(scene=>!scene.mapTokens.some(item=>item.id===id));
       },privateId,{timeout:15000});
      }
      if(process.env.HG_SESSION_TOKEN_MOVE_FIXTURE==='1'){
       assert.equal(process.env.HG_SESSION_TOKEN_FIXTURE,'1','token movement requires seeded tokens');
       const publicId='66666666-6666-4666-8666-666666666666';
       const previous=documents.get('session-map-tokens')[chapterId].find(item=>item.id===publicId);
       const token=gm.getByRole('button',{name:'Token di Pedina pubblica'})
        .locator('[data-map-interactive]');
       const box=await token.boundingBox();
       assert.ok(box?.width>10&&box?.height>10,'public token must render on GM map');
       const savedMove=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens')&&
        Math.abs((response.request().postDataJSON()?.value?.[chapterId]?.find(item=>item.id===publicId)?.x??previous.x)-previous.x)>10,
        {timeout:15000});
       await gm.mouse.move(box.x+box.width/2,box.y+box.height/2);
       await gm.mouse.down();
       await gm.mouse.move(box.x+box.width/2+55,box.y+box.height/2+35,{steps:10});
       await gm.mouse.up();
       await savedMove;
       const moved=documents.get('session-map-tokens')?.[chapterId]?.find(item=>item.id===publicId);
       assert.ok(moved&&Math.hypot(moved.x-previous.x,moved.y-previous.y)>10,
        'GM movement must persist changed token coordinates');
       await player.waitForFunction(({id,x,y})=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(item=>
         item.id===id&&item.x===x&&item.y===y);}catch{return false;}
       }),{id:publicId,x:moved.x,y:moved.y},{timeout:15000});
      }
      if(process.env.HG_SESSION_TOKEN_RESIZE_FIXTURE==='1'){
       assert.equal(process.env.HG_SESSION_TOKEN_FIXTURE,'1','token transform requires seeded tokens');
       const publicId='66666666-6666-4666-8666-666666666666';
       const token=gm.getByRole('button',{name:'Token di Pedina pubblica'})
        .locator('[data-map-interactive]');
       const before=documents.get('session-map-tokens')[chapterId].find(item=>item.id===publicId).size;
       await token.click({button:'right'});
       await gm.getByRole('button',{name:'Dimensione e rotazione'}).click();
       const handle=gm.getByRole('slider',{name:'Ridimensiona token'}).first();
       const box=await handle.boundingBox();
       assert.ok(box,'token resize handle must be visible');
       const savedResize=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens')&&
        Math.abs((response.request().postDataJSON()?.value?.[chapterId]?.find(item=>item.id===publicId)?.size??before)-before)>5,
        {timeout:15000});
       await gm.mouse.move(box.x+box.width/2,box.y+box.height/2);
       await gm.mouse.down();
       await gm.mouse.move(box.x+box.width/2+35,box.y+box.height/2+35,{steps:8});
       await gm.mouse.up();
       await savedResize;
       const resized=documents.get('session-map-tokens')?.[chapterId]?.find(item=>item.id===publicId);
       assert.ok(resized&&Math.abs(resized.size-before)>5,'token resize must persist changed size');
       await player.waitForFunction(({id,size})=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(item=>
         item.id===id&&item.size===size);}catch{return false;}
       }),{id:publicId,size:resized.size},{timeout:15000});
      }
      if(process.env.HG_SESSION_TOKEN_ROTATE_FIXTURE==='1'){
       assert.equal(process.env.HG_SESSION_TOKEN_FIXTURE,'1','token rotation requires seeded tokens');
       const publicId='66666666-6666-4666-8666-666666666666';
       const token=gm.getByRole('button',{name:'Token di Pedina pubblica'})
        .locator('[data-map-interactive]');
       const before=documents.get('session-map-tokens')[chapterId].find(item=>item.id===publicId).rotation??0;
       if(!(await gm.getByRole('slider',{name:'Ruota token'}).count())){
        await token.click({button:'right'});
        await gm.getByRole('button',{name:'Dimensione e rotazione'}).click();
       }
       const handle=gm.getByRole('slider',{name:'Ruota token'});
       const box=await handle.boundingBox();
       assert.ok(box,'token rotation handle must be visible');
       const savedRotation=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens')&&
        Math.abs((response.request().postDataJSON()?.value?.[chapterId]?.find(item=>item.id===publicId)?.rotation??before)-before)>5,
        {timeout:15000});
       await gm.mouse.move(box.x+box.width/2,box.y+box.height/2);
       await gm.mouse.down();
       await gm.mouse.move(box.x+box.width/2+45,box.y+box.height/2+15,{steps:8});
       await gm.mouse.up();
       await savedRotation;
       const rotated=documents.get('session-map-tokens')?.[chapterId]?.find(item=>item.id===publicId);
       assert.ok(rotated&&Math.abs((rotated.rotation??0)-before)>5,'token rotation must persist changed angle');
       await player.waitForFunction(({id,rotation})=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapTokens?.some(item=>
         item.id===id&&item.rotation===rotation);}catch{return false;}
       }),{id:publicId,rotation:rotated.rotation},{timeout:15000});
      }
      if(process.env.HG_SESSION_DRAW_FIXTURE==='1'){
       const draw=gm.locator('[data-session-map-toolbar] [data-map-tool="draw"]');
       await draw.click();
        await gm.locator('[data-session-draw-panel]').getByRole('button',{name:'Linea',exact:true}).click();
       const viewport=gm.locator('[data-map-viewport]');
       assert.equal(await viewport.getAttribute('data-map-tool-active'),'draw','drawing tool must reach map viewport');
        const box=await viewport.boundingBox();
        assert.ok(box&&box.width>250&&box.height>200,'GM map viewport must have drawing space');
        const start={x:box.x+box.width*.38,y:box.y+box.height*.38};
        const savedDrawing=gm.waitForResponse(response=>
         response.request().method()==='PUT'&&response.url().includes('/documents/session-map-drawings'),{timeout:15000});
        await gm.mouse.click(start.x,start.y);
        await gm.mouse.click(start.x+70,start.y+65);
        await savedDrawing;
        assert.ok(documents.get('session-map-drawings')?.[chapterId]?.length>0,
         'drawing must persist through owner document API; writes: '+documentWrites.join(','));
        const drawingId=documents.get('session-map-drawings')[chapterId][0].id;
        await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>{
         if(kind!=='in')return false;
         try{return JSON.parse(data).payload?.activeScene?.mapDrawings?.some(drawing=>drawing.id===id);}catch{return false;}
        }),drawingId,{timeout:15000});
        const undo=gm.getByRole('button',{name:'Annulla modifica mappa'});
        const undoSaved=gm.waitForResponse(response=>
         response.request().method()==='PUT'&&response.url().includes('/documents/session-map-drawings'),{timeout:15000});
        await undo.click();
        await undoSaved;
        assert.equal(documents.get('session-map-drawings')?.[chapterId]?.length,0,'undo must save an empty drawing list');
        const redo=gm.getByRole('button',{name:'Ripristina modifica mappa'});
        const redoSaved=gm.waitForResponse(response=>
         response.request().method()==='PUT'&&response.url().includes('/documents/session-map-drawings'),{timeout:15000});
        await redo.click();
        await redoSaved;
        assert.ok(documents.get('session-map-drawings')?.[chapterId]?.some(drawing=>drawing.id===drawingId),
         'redo must restore the same drawing in persisted owner document');
        assert.ok(documentWrites.filter(key=>key==='session-map-drawings').length>=3,
         'create, undo and redo must each write the owner document: '+documentWrites.join(','));
        await player.waitForFunction(id=>{
         const snapshots=window.__qaFrames.filter(([kind])=>kind==='in').flatMap(([,data])=>{
          try{return [JSON.parse(data).payload?.activeScene];}catch{return [];}
         }).filter(scene=>scene?.chapterId);
         const created=snapshots.findIndex(scene=>scene.mapDrawings?.some(drawing=>drawing.id===id));
         const undone=snapshots.findIndex((scene,index)=>index>created&&scene.mapDrawings?.length===0);
         return created>=0&&undone>created&&snapshots.slice(undone+1).some(scene=>
          scene.mapDrawings?.some(drawing=>drawing.id===id));
        },drawingId,{timeout:15000});
        if(process.env.HG_SESSION_LAYER_FIXTURE==='1'){
         const nextSaved=gm.waitForResponse(response=>
          response.request().method()==='PUT'&&response.url().includes('/documents/session-map-drawings'),{timeout:15000});
         await gm.mouse.click(start.x+135,start.y);
         await gm.mouse.click(start.x+205,start.y+65);
         await nextSaved;
         const drawings=documents.get('session-map-drawings')?.[chapterId];
         assert.equal(drawings?.length,2,'two drawings required to test layer ordering');
         const before=documents.get('session-map-object-order')?.[chapterId];
         const drawing=gm.locator('[data-map-viewport] svg > g[data-map-interactive]').first();
         await drawing.click({button:'right'});
         const menu=gm.getByRole('menu').filter({has:gm.getByRole('button',{name:'Livelli'})});
         await menu.waitFor({state:'visible',timeout:10000});
         await menu.getByRole('button',{name:'Livelli'}).click();
         const orderSaved=gm.waitForResponse(response=>
          response.request().method()==='PUT'&&response.url().includes('/documents/session-map-object-order'),{timeout:15000});
         await menu.getByRole('button',{name:'In primo piano'}).click();
         await orderSaved;
         const after=documents.get('session-map-object-order')?.[chapterId];
         assert.ok(Array.isArray(after)&&drawings.every(item=>
          after.some(ref=>ref.family==='drawing'&&ref.id===item.id)),
          'layer order must persist both drawing references alongside any seeded tokens');
         assert.notDeepEqual(after,before,'layer action must actually change persisted ordering');
         const visibleTokenIds=new Set(documents.get('session-map-tokens')?.[chapterId]
          ?.filter(item=>item.visible!==false).map(item=>item.id)??[]);
         const publicOrder=after.filter(ref=>ref.family!=='token'||visibleTokenIds.has(ref.id));
         await player.waitForFunction(expected=>window.__qaFrames.some(([kind,data])=>{
          if(kind!=='in')return false;
          try{return JSON.stringify(JSON.parse(data).payload?.activeScene?.mapObjectOrder)===expected;}catch{return false;}
         }),JSON.stringify(publicOrder),{timeout:15000});
        }
      }
      if(process.env.HG_SESSION_FOG_FIXTURE==='1'){
       await gm.locator('[data-session-map-toolbar] [data-map-tool="fog"]').click();
       const fogPanel=gm.locator('[data-session-fog-panel]');
       const savedCover=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-fog'),{timeout:15000});
       await fogPanel.getByRole('button',{name:'Copri tutta la mappa'}).click();
       await savedCover;
       const fog=documents.get('session-map-fog')?.[chapterId];
       assert.ok(fog?.some(item=>item.fullMap),'full-map fog must persist in the GM document');
       const fogId=fog.find(item=>item.fullMap).id;
       await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapFog?.some(item=>item.id===id);}catch{return false;}
       }),fogId,{timeout:15000});
       const savedReveal=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-fog'),{timeout:15000});
       await fogPanel.getByRole('button',{name:'Scopri tutta la mappa'}).click();
       await savedReveal;
       assert.ok(!documents.get('session-map-fog')?.[chapterId]?.some(item=>item.id===fogId),
        'removing full-map fog must persist');
       await player.waitForFunction(id=>{
        const snapshots=window.__qaFrames.filter(([kind])=>kind==='in').flatMap(([,data])=>{
         try{return [JSON.parse(data).payload?.activeScene];}catch{return [];}
        }).filter(scene=>scene?.chapterId);
        const covered=snapshots.findIndex(scene=>scene.mapFog?.some(item=>item.id===id));
        return covered>=0&&snapshots.slice(covered+1).some(scene=>
         Array.isArray(scene.mapFog)&&!scene.mapFog.some(item=>item.id===id));
       },fogId,{timeout:15000});
      }
      if(process.env.HG_SESSION_PARTIAL_FOG_FIXTURE==='1'){
       const fogTool=gm.locator('[data-session-map-toolbar] [data-map-tool="fog"]');
       if(!(await gm.locator('[data-session-fog-panel]').isVisible()))await fogTool.click();
       await gm.locator('[data-session-fog-panel]').getByRole('button',{name:'Rettangolo'}).click();
       const viewport=gm.locator('[data-map-viewport]');
       assert.equal(await viewport.getAttribute('data-map-tool-active'),'fog');
       const box=await viewport.boundingBox();
       assert.ok(box&&box.width>250&&box.height>200);
       const savedFog=gm.waitForResponse(response=>
        response.request().method()==='PUT'&&response.url().includes('/documents/session-map-fog'),{timeout:15000});
       await gm.mouse.move(box.x+box.width*.55,box.y+box.height*.55);
       await gm.mouse.down();
       await gm.mouse.move(box.x+box.width*.55+85,box.y+box.height*.55+70,{steps:8});
       await gm.mouse.up();
       await savedFog;
       const partial=documents.get('session-map-fog')?.[chapterId]?.find(item=>!item.fullMap&&item.kind==='rectangle');
       assert.ok(partial,'partial fog rectangle must persist through owner API');
       await player.waitForFunction(id=>window.__qaFrames.some(([kind,data])=>{
        if(kind!=='in')return false;
        try{return JSON.parse(data).payload?.activeScene?.mapFog?.some(item=>item.id===id);}catch{return false;}
       }),partial.id,{timeout:15000});
      }
    }
   const closesBefore=await Promise.all([gm.evaluate(()=>window.__qaFrames.filter(frame=>frame[0]==='close').length),player.evaluate(()=>window.__qaFrames.filter(frame=>frame[0]==='close').length)]);
   await exerciseRail(gm,'gm','map');await exerciseRail(player,'player','map');
   if(diceRollFixture){
    await gm.locator('[data-dice-quick-toggle]').click();
    const palette=gm.locator('[data-dice-quick-palette]');
    await palette.waitFor({state:'visible',timeout:15000});
    await palette.locator('button').first().click();
    assert.equal(await palette.getByRole('button',{name:'Tiro pubblico'}).count(),1,
     'fixture quick roll must be public before asserting a chat write');
    const savedRoll=gm.waitForResponse(response=>
     response.request().method()==='POST'&&new URL(response.url()).pathname===`/vtt/campaigns/${campaignId}/chat`&&
     response.request().postDataJSON()?.kind==='roll',{timeout:15000});
    await palette.getByRole('button',{name:'Tira',exact:true}).click();
    await savedRoll;
    assert.equal(chatMessages.at(-1)?.kind,'roll');
    assert.equal(chatMessages.at(-1)?.senderId,gmId);
    await player.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Chat'}).click();
    await player.locator('[data-dice-roll-history-card]').first().waitFor({state:'visible',timeout:15000});
    await player.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Chat'}).click();
    const publicCount=chatMessages.length;
    await gm.locator('[data-dice-quick-toggle]').click();
    const secretPalette=gm.locator('[data-dice-quick-palette]');
    await secretPalette.locator('button').first().click();
    await secretPalette.getByRole('button',{name:'Tiro pubblico'}).click();
    await secretPalette.getByRole('button',{name:'Tira',exact:true}).click();
    await gm.locator('[data-dice-history-toggle]').click();
    await gm.locator('[data-dice-roll-secret]').first().waitFor({state:'visible',timeout:15000});
    assert.equal(chatMessages.length,publicCount,'secret roll must not be sent to public chat');
    await gm.locator('[data-dice-history-toggle]').click();
   }
   if(notesFixture){
    await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Note'}).click();
    await gm.locator(`[data-tab-id="${playerCreatedNoteId}"]`).waitFor({state:'visible',timeout:15000});
    await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Note'}).click();
   }
    if(chatFixture){
     await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Chat'}).click();
     await gm.getByText('Risposta player prova Sessione',{exact:true}).first().waitFor({state:'visible',timeout:15000});
     if(privateChatFixture){
      assert.equal(await gm.getByText('Risposta privata player prova',{exact:true}).count(),0,
       'private reply must not appear in public chat');
      await gm.getByRole('button',{name:/^Player Fixture/}).last().click();
      await gm.getByText('Risposta privata player prova',{exact:true}).first().waitFor({state:'visible',timeout:15000});
     }
     await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Chat'}).click();
   }
  assert.equal(await gm.getByRole('region',{name:'Workspace mappa Aruba'}).count(),1,'GM map workspace must survive rail routing');
  assert.equal(await player.getByRole('region',{name:'Workspace mappa giocatore Aruba'}).count(),1,'player map workspace must survive rail routing');
  assert.deepEqual(await Promise.all([gm.evaluate(()=>window.__qaFrames.filter(frame=>frame[0]==='close').length),player.evaluate(()=>window.__qaFrames.filter(frame=>frame[0]==='close').length)]),closesBefore,'rail routing must not close the verified DataChannel');
  await capture(gm,'gm','map');await capture(player,'player','map');
  await Promise.all([gm.setViewportSize({width:1440,height:900}),player.setViewportSize({width:390,height:844})]);
   if(mapFixture&&process.env.HG_SESSION_MOBILE_TOKEN_FIXTURE==='1'){
    assert.equal(process.env.HG_SESSION_TOKEN_CREATE_FIXTURE,'1','mobile placement requires character fixture');
    const playerMobileMap=await player.locator('[data-map-viewport]').boundingBox();
    assert.ok(playerMobileMap&&playerMobileMap.height>500,
     'player mobile map must fill the workspace after the shared Aruba wrapper fix');
    await gm.setViewportSize({width:390,height:844});
   const mobileMapBefore=await gm.locator('[data-map-viewport]').boundingBox();
   assert.ok(mobileMapBefore&&mobileMapBefore.height>250,
    'mobile map must remain usable with chapter tree open; wrapper must fill its host');
   await gm.getByRole('button',{name:'Nascondi pannello Capitoli e Scene'}).click();
   const mobileMapExpanded=await gm.locator('[data-map-viewport]').boundingBox();
   const mobileMapAncestors=await gm.locator('[data-map-viewport]').evaluate(node=>{
    const result=[];for(let el=node;el&&result.length<7;el=el.parentElement)
     result.push({tag:el.tagName,className:String(el.className).slice(0,100),height:Math.round(el.getBoundingClientRect().height)});
    return result;
   });
    assert.ok(mobileMapExpanded&&mobileMapExpanded.height>mobileMapBefore.height+150,
     'hiding the original chapter tree must restore usable map height on mobile: '+
     JSON.stringify({before:mobileMapBefore,expanded:mobileMapExpanded,ancestors:mobileMapAncestors}));
    await gm.getByRole('complementary',{name:'Strumenti sessione'}).getByRole('button',{name:'Schede'}).click();
    const source=gm.locator(`[data-token-drag-handle][title="Trascina token di ${fixtureCharacter.name}"]`);
    const mobilePremades=gm.getByRole('button',{name:/PRECOMPILATI\s*\(1\)/});
    await mobilePremades.waitFor({state:'visible',timeout:15000});
    if(!(await mobilePremades.evaluate(button=>!!button.parentElement?.nextElementSibling?.querySelector('[data-token-drag-handle]'))))
     await mobilePremades.click();
    await source.waitFor({state:'visible',timeout:15000});
   const from=await source.boundingBox(),to=await gm.locator('[data-map-viewport]').boundingBox();
   assert.ok(from&&to&&to.width>100&&to.height>60,
    'mobile map and character source must render: '+JSON.stringify({from,to,body:(await gm.locator('body').innerText()).slice(-800)}));
   const count=documents.get('session-map-tokens')?.[chapterId]?.length??0;
   const saved=gm.waitForResponse(response=>
    response.request().method()==='PUT'&&response.url().includes('/documents/session-map-tokens')&&
    (response.request().postDataJSON()?.value?.[chapterId]?.length??0)>count,{timeout:15000});
   if(process.env.HG_SESSION_TOUCH_TOKEN_FIXTURE==='1'){
    const cdp=await gmContext.newCDPSession(gm);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    const sourcePoint={x:Math.round(from.x+from.width/2),y:Math.round(from.y+from.height/2)};
    const targetPoint={x:Math.round(to.x+to.width*.5),y:Math.round(to.y+to.height*.55)};
    const sendTouch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
     type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
    try{
     await sendTouch('touchStart',sourcePoint.x,sourcePoint.y);
     for(let step=1;step<=16;step++){
      const ratio=step/16;
      await sendTouch('touchMove',Math.round(sourcePoint.x+(targetPoint.x-sourcePoint.x)*ratio),
       Math.round(sourcePoint.y+(targetPoint.y-sourcePoint.y)*ratio));
     }
     await sendTouch('touchEnd',targetPoint.x,targetPoint.y);
    }finally{
     await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
     await cdp.detach();
    }
   }else{
    await gm.mouse.move(from.x+from.width/2,from.y+from.height/2);
    await gm.mouse.down();
    await gm.mouse.move(to.x+to.width*.5,to.y+to.height*.55,{steps:16});
    await gm.mouse.up();
   }
   await saved;
   assert.equal(await gm.locator('[data-session-slide-over="true"]').evaluate(node=>node.style.opacity),'',
    'mobile drag must restore the character panel');
   assert.ok((documents.get('session-map-tokens')?.[chapterId]?.length??0)>count,'mobile drop must create a token');
   await gm.keyboard.press('Escape');
   await gm.locator('[data-session-slide-over="true"]').waitFor({state:'detached'});
   await gm.getByRole('button',{name:'Mostra pannello Capitoli e Scene'}).click();
   await gm.setViewportSize({width:1440,height:900});
  }
   if(mapFixture&&process.env.HG_SESSION_REFRESH_FIXTURE==='1'){
    const portraitToken=process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1'
     ?documents.get('session-map-tokens')?.[chapterId]?.find(item=>item.entityId===fixtureCharacter.id&&item.portraitImageUrl)
     :null;
    if(process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1')assert.ok(portraitToken,'portrait token must be persisted before refresh');
    await gm.reload({waitUntil:'domcontentloaded'});
   if(!(await gm.locator('[data-aruba-campaign-home]').count()))await enter(gm,campaign.name);
   const restored=await gm.evaluate(async id=>{
    const response=await fetch(`/vtt/campaigns/${id}/documents/active-scene`,{credentials:'include'});
    return (await response.json()).value;
   },campaignId);
    assert.equal(restored?.chapterId,chapterId,'GM refresh must retain the saved publication document');
    if(portraitToken){
     const restoredTokens=await gm.evaluate(async({campaignId,chapterId})=>{
      const response=await fetch(`/vtt/campaigns/${campaignId}/documents/session-map-tokens`,{credentials:'include'});
      return (await response.json()).value?.[chapterId];
     },{campaignId,chapterId});
     assert.equal(restoredTokens?.find(item=>item.id===portraitToken.id)?.portraitImageUrl,
      portraitToken.portraitImageUrl,'GM refresh must restore the portrait reference');
     const playerImage=await player.evaluate(async url=>{
      const response=await fetch(url,{credentials:'include'});
      return {status:response.status,type:response.headers.get('content-type'),bytes:(await response.arrayBuffer()).byteLength};
     },portraitToken.portraitImageUrl);
     assert.ok(playerImage.status===200&&playerImage.type?.startsWith('image/')&&playerImage.bytes>0,
      'player must still read the persisted portrait URL after GM refresh');
    }
  }
   if(encounterFixture&&process.env.HG_SESSION_ACTIVE_ENCOUNTER_FIXTURE==='1'){
    activeEncounterEntities=true;
    await gm.getByRole('button',{name:encounterScene.title,exact:true}).click();
    await gm.getByText(encounterScene.title,{exact:true}).last().waitFor({state:'visible',timeout:15000});
    const start=gm.waitForResponse(response=>
     response.request().method()==='PUT'&&response.url().includes('/documents/active-encounter')&&
     response.request().postDataJSON()?.value?.status==='running',{timeout:15000});
    await gm.getByRole('button',{name:`Avvia incontro ${encounterScene.title}`}).click();
    try{await start;}catch(error){throw new Error('Encounter start failed: '+JSON.stringify({
     errors:errors.gm,body:(await gm.locator('body').innerText()).slice(-1800),
     document:documents.get('active-encounter'),events:encounterEvents,
     console:encounterConsoleErrors.slice(-8)}),{cause:error});}
    assert.equal(documents.get('active-encounter')?.sceneId,encounterSceneId);
    assert.deepEqual(documents.get('active-encounter')?.npcIds,[fixtureNarrative.npcs.id],
     'encounter must include the linked NPC from the authenticated narrative endpoint');
    assert.deepEqual(documents.get('active-encounter')?.monsterIds,[fixtureNarrative.monsters.id],
     'encounter must include the linked monster from the authenticated narrative endpoint');
    await player.waitForFunction(sceneId=>window.__qaFrames.some(([kind,data])=>{
     if(kind!=='in')return false;
     try{return JSON.parse(data).payload?.activeScene?.sceneId===sceneId;}catch{return false;}
    }),encounterSceneId,{timeout:15000});
    const playerSceneFrames=await player.evaluate(sceneId=>window.__qaFrames
     .filter(([kind])=>kind==='in').map(([,data])=>{
      try{return JSON.parse(data);}catch{return null;}
     }).filter(frame=>frame?.payload?.activeScene?.sceneId===sceneId),encounterSceneId);
    assert.ok(playerSceneFrames.length>0,'player must receive the selected encounter scene');
    assert.ok(playerSceneFrames.every(frame=>!JSON.stringify(frame).includes(fixtureNarrative.monsters.id)),
     'hidden monster ID must not cross the player channel when the encounter starts');
    const paused=gm.waitForResponse(response=>
     response.request().method()==='PUT'&&response.url().includes('/documents/active-encounter')&&
     response.request().postDataJSON()?.value?.status==='paused',{timeout:15000});
    await gm.getByRole('button',{name:`Metti in pausa incontro ${encounterScene.title}`}).click();
    await paused;
    const resumed=gm.waitForResponse(response=>
     response.request().method()==='PUT'&&response.url().includes('/documents/active-encounter')&&
     response.request().postDataJSON()?.value?.status==='running',{timeout:15000});
    await gm.getByRole('button',{name:`Riprendi incontro ${encounterScene.title}`}).click();
    await resumed;
    const ended=gm.waitForResponse(response=>
     response.request().method()==='DELETE'&&response.url().includes('/documents/active-encounter')||
     response.request().method()==='PUT'&&response.url().includes('/documents/active-encounter')&&
     response.request().postDataJSON()?.value===null,{timeout:15000});
    await gm.getByRole('button',{name:`Termina incontro ${encounterScene.title}`}).click();
    await ended;
    assert.equal(documents.get('active-encounter')??null,null);
   }
   assert.deepEqual(ownerOnlyPlayerRequests,[],'player must not request owner documents or owner endpoints');
  revoked.add(playerToken);
  await player.getByRole('region',{name:'Workspace mappa giocatore Aruba'}).waitFor({state:'detached',timeout:10000});
  if(process.env.HG_SESSION_PORTRAIT_TOKEN_FIXTURE==='1'){
   const denied=await player.evaluate(async({characterId,campaignId})=>
    (await fetch(`/vtt/character-portrait/${characterId}/image?campaignId=${campaignId}`,
     {credentials:'include',cache:'no-store'})).status,{characterId:fixtureCharacter.id,campaignId});
   assert.equal(denied,401,'revoked player must not retrieve portrait from fixture');
  }
  if(!(mapFixture&&process.env.HG_SESSION_REFRESH_FIXTURE==='1'))
   assert.equal(await gm.getByRole('region',{name:'Workspace mappa Aruba'}).count(),1,'GM workspace must survive player revocation');
  assert.deepEqual(errors,{gm:[],player:[]});
  console.log('BROWSER_SHIPPING_SESSION_MAP_UI_SUCCESS: entry, ready gate, cross-panel rail, map workspaces, 24 screenshots, revocation');
 await Promise.all([gmContext.close(),playerContext.close()]);
}finally{
 if(browser)await browser.close();if(gateway)gateway.close();if(server)await new Promise(resolve=>server.close(resolve));rmSync(temp,{recursive:true,force:true});
}
