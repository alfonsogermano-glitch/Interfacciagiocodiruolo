// Browser contract with synthetic API fixtures. NOT production acceptance.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright-core';
const directory=resolve(process.argv[2]??'../../deploy/aruba/dist/vtt-pilot');
assert.ok(existsSync(resolve(directory,'index.html')),'Build original catalog contract first');
const owner='11111111-1111-4111-8111-111111111111';
const npcId='22222222-2222-4222-8222-222222222222',monsterId='33333333-3333-4333-8333-333333333333';
const createdId='44444444-4444-4444-8444-444444444444';
const createdPgId='55555555-5555-4555-8555-555555555555';
const logicalCharacters=[];
const personalMedia={};
let mediaSaves=0;
const date='2026-11-23T12:00:00.000Z';
const joinedId='66666666-6666-4666-8666-666666666666';
const joinedCampaign={id:joinedId,ownerId:'77777777-7777-4777-8777-777777777777',
 name:'Campagna di un altro GM QA',description:'Joined only',ruleset:'hsc',createdAt:date};
let attaches=0;
const entry=(kind,id,name,data={})=>({kind,id,name,data,ownerId:owner,campaignId:null,ruleset:'hsc',
 revision:1,status:'active',media:[],createdAt:date,updatedAt:date});
const entries={characters:[],npcs:[entry('npcs',npcId,'Custode QA',{description:'PNG originale',notes:'',freschezza:12})],
 monsters:[entry('monsters',monsterId,'Ombra QA',{description:'Mostro originale',notes:'',freschezza:12,attacco:'Base'})]};
const executablePath=process.env.HG_BROWSER_EXECUTABLE??
 ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync);
const browser=await chromium.launch({headless:true,args:['--disable-extensions','--disable-component-extensions-with-background-pages'],
 ...(executablePath?{executablePath}:{})});
// Static fixture server, not Vite preview (which inherits API proxy settings).
const server=createServer((request,response)=>{
 try{
  const path=new URL(request.url,'http://localhost').pathname;
  const relative=path==='/vtt/'?'index.html':decodeURIComponent(path.replace(/^\/vtt\//,''));
  const file=resolve(directory,relative);
  if(!file.startsWith(directory+sep))throw Error('Outside fixture directory');
  const bytes=readFileSync(file);
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
  // Block unrelated host-injected inline scripts, not application errors.
  response.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream',
   'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'"});response.end(bytes);
 }catch{response.writeHead(404);response.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}/vtt/`;
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[],unexpected=[],external=[];
   let creates=0,updates=0,pgCreates=0,pgAttempts=0;
 page.on('pageerror',error=>errors.push({message:error.message,stack:error.stack?.slice(0,1800)}));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(url.origin!==new URL(base).origin){external.push(url.origin);return route.abort();}
   // Serve exact built document bytes, not host-proxy injected HTML. Retain
   // strict CSP and external-request rejection; never ignore app errors.
   if(path==='/vtt/'||path==='/vtt/index.html')return route.fulfill({status:200,
    contentType:'text/html',body:readFileSync(resolve(directory,'index.html')),
    headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'"}});
    if(path==='/vtt/catalog/events')return route.fulfill({status:204,body:''});
    if(path.startsWith('/vtt/assets/')||
   /\.(?:png|svg|woff2?|ico)$/.test(path))return route.continue();
  let payload;
  if(path==='/vtt/bootstrap')payload={backend:'aruba-staging',
    user:{id:owner,email:'qa@example.invalid',displayName:'Player QA',role:'standard'},
   capabilities:{campaigns:{read:true,write:true},characters:{read:true,write:true},
     logicalCharacters:{read:true,write:true},logicalCharacterCatalog:{read:true,write:true},
     personalCharacterWizardMedia:{read:true,write:true},playerCharacters:{read:true,write:false},
     characterAvailability:{read:true,write:true},characterAssignments:{read:true,write:true},campaignRoster:{read:true,write:false},
     nativeCatalog:{read:true,write:true},gameSession:false}};
    else if(path==='/vtt/catalog/claimed-custody')payload={characters:[]};
    else if(path==='/vtt/campaigns')payload={campaigns:[]};
   else if(path==='/vtt/player-campaigns')payload={campaigns:[joinedCampaign]};
   else if(path==='/vtt/player-character-claims')payload={characters:[]};
   else if(path===`/vtt/campaigns/${joinedId}/chapters`)payload={chapters:[]};
   else if(path===`/vtt/characters/${createdPgId}/campaign`&&request.method()==='PATCH'){
    const body=request.postDataJSON();
    assert.deepEqual(body,{campaignId:joinedId});
    logicalCharacters[0].campaignId=joinedId;attaches++;
    payload={characterId:createdPgId,assignment:{outcome:'assigned',campaignId:joinedId,ruleset:'hsc'}};
   }
   else if(path===`/vtt/catalog/logical-characters/${createdPgId}`&&request.method()==='GET')payload={character:logicalCharacters[0]};
   else if(path==='/vtt/catalog/logical-characters'&&request.method()==='GET')payload={characters:logicalCharacters,nextCursor:null};
    else if(path==='/vtt/catalog/logical-characters/wizard'&&request.method()==='POST'){
     const body=request.postDataJSON();
     assert.deepEqual(Object.keys(body).sort(),['media','name','requestId','ruleset','sheetData']);
     assert.deepEqual(Object.keys(body.media).sort(),['cover','portrait','source']);
     assert.equal(body.sheetData.portraitImageUrl,undefined);
     assert.equal(body.sheetData.coverImageUrl,undefined);
     pgAttempts++;
     if(pgAttempts===1)return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Simulated wizard save failure"}'});
     for(const [role,image] of Object.entries(body.media)){
      assert.equal(image.revision,0);
      personalMedia[role]={...image,revision:1};
     }
    assert.equal(body.ruleset,'hsc');assert.equal(body.name,'PG personale QA');
    assert.equal(body.sheetData.tratti.length,3);
    const character={id:createdPgId,ownerId:owner,logicalOwnerId:owner,originalOwnerId:null,
     campaignId:null,name:body.name,ruleset:body.ruleset,sheetData:body.sheetData,status:'active',
      revision:1,personalMedia:{portrait:1,source:1,cover:1},availableForPlayers:false,claimableOrigin:false,createdAt:date,updatedAt:date};
    logicalCharacters.push(character);pgCreates++;payload={character};
   }
   else if(path===`/vtt/catalog/logical-characters/${createdPgId}`&&request.method()==='PUT'){
    const body=request.postDataJSON(),current=logicalCharacters[0];
    assert.equal(body.revision,current.revision);
    assert.equal(body.sheetData.portraitImageUrl,undefined,'Media bytes/URLs must not enter sheet JSON');
    logicalCharacters[0]={...current,...body,revision:current.revision+1};
    payload={character:logicalCharacters[0]};
   }
   else if(path.startsWith(`/vtt/catalog/logical-characters/${createdPgId}/media/`)){
    const role=path.split('/media/')[1];
    if(role==='portrait-bundle'&&request.method()==='PUT'){
     const body=request.postDataJSON();
     assert(body.source,'Full source and crop must be committed together');
     for(const key of ['portrait','source']){
      assert.equal(body[key].revision,personalMedia[key]?.revision??0);
      personalMedia[key]={...body[key],revision:body[key].revision+1};
      logicalCharacters[0].personalMedia[key]=personalMedia[key].revision;
     }
     mediaSaves++;payload={stored:true,characterId:createdPgId,media:{portrait:personalMedia.portrait.revision,source:personalMedia.source.revision}};
    }else{
     const key=role.replace('/content',''),image=personalMedia[key];
     if(!image)return route.fulfill({status:404,contentType:'application/json',body:'{"error":"No image"}'});
     if(role.endsWith('/content'))return route.fulfill({status:200,contentType:image.mimeType,body:Buffer.from(image.dataBase64,'base64')});
     payload=image;
    }
   }
   else{
   const match=/^\/vtt\/catalog\/native\/(characters|npcs|monsters)$/.exec(path);
   if(match&&request.method()==='GET')payload={items:entries[match[1]],nextCursor:null};
   else if(match&&request.method()==='POST'){
    creates++;
    if(creates===1)return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Simulated create failure"}'});
    const body=request.postDataJSON();
    assert.equal(match[1],'npcs');assert.equal(body.ruleset,'hsc');
    assert.equal(body.revision,undefined);assert.equal(body.data.ownerProfileId,undefined);
    const item=entry('npcs',createdId,body.name,body.data);
    entries.npcs.push(item);payload={item};
   }else if(path===`/vtt/catalog/native/npcs/${createdId}`&&request.method()==='PUT'){
    updates++;
    const body=request.postDataJSON();
    assert.equal(body.revision,1);assert.equal(body.name,'PNG modificato QA');
    const item={...entries.npcs.at(-1),name:body.name,data:body.data,revision:2};
    entries.npcs[entries.npcs.length-1]=item;payload={item};
   }else{unexpected.push(request.method()+' '+path);return route.fulfill({status:404,contentType:'application/json',body:'{"error":"Unexpected fixture endpoint"}'});}
  }
  await route.fulfill({status:request.method()==='POST'?201:200,contentType:'application/json',body:JSON.stringify(payload)});
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Personaggi',exact:true}).click();
  await page.getByRole('button',{name:'Nuovo personaggio',exact:true}).waitFor();
  assert.equal(await page.locator('[data-player-sheets]').count(),0,'personal page is not the campaign sheet panel');
  mkdirSync('.local/personal-catalog-qa',{recursive:true});
  await page.screenshot({path:'.local/personal-catalog-qa/personal-page.png'});
  await page.getByRole('button',{name:'Nuovo personaggio',exact:true}).click();
  await page.getByRole('button',{name:/High School Cthulhu/}).click();
  await page.getByPlaceholder('Es. Takeshi Yamada').fill('PG personale QA');
  await page.screenshot({path:'.local/personal-catalog-qa/personal-wizard.png'});
  await page.getByRole('button',{name:'Avanti',exact:true}).click();
  await page.getByRole('button',{name:'Jock',exact:true}).click();
  await page.getByRole('button',{name:'Avanti',exact:true}).click();
  await page.getByRole('button',{name:'Seleziona in seguito',exact:true}).click();
  await page.getByRole('combobox').filter({has:page.locator('option[value="LATER"]')}).selectOption('LATER');
  await page.getByRole('button',{name:'Avanti',exact:true}).click();
  await page.getByRole('button',{name:'Seleziona in seguito',exact:true}).click();
  await page.getByRole('button',{name:'Avanti',exact:true}).click();
  for(let i=0;i<30&&!(await page.getByRole('button',{name:'Avanti',exact:true}).isEnabled());i++)
   await page.getByRole('button',{name:'+',exact:true}).filter({visible:true}).and(page.locator(':enabled')).first().click();
   await page.getByRole('button',{name:'Avanti',exact:true}).click();
   // EXACT reported path: step 6 of the original wizard, before any PG exists.
   await page.getByRole('button',{name:'Nessun portrait',exact:true}).click();
   await page.locator('input[type="file"]').last().setInputFiles({
    name:'wizard-portrait.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64'),
   });
   await page.locator('[data-image-crop-action="confirm"]').click();
   await page.getByRole('img',{name:'Anteprima portrait',exact:true}).waitFor();
   await page.getByRole('button',{name:/Nessuno sfondo selezionato/}).click();
   await page.locator('input[type="file"]').last().setInputFiles({
    name:'wizard-cover.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64'),
   });
   await page.locator('[data-image-crop-action="confirm"]').click();
   await page.getByRole('img',{name:'Anteprima sfondo personaggio',exact:true}).waitFor();
   assert.equal(pgCreates,0,'Wizard image confirmation must not create an early PG');
   assert.equal(Object.keys(personalMedia).length,0,'Wizard previews are not server uploads');
   await page.getByRole('button',{name:'Avanti',exact:true}).click();
  await page.getByRole('button',{name:'Avanti',exact:true}).click();
  await page.getByText('Tratto di Stile',{exact:true}).locator('..').getByRole('button').first().click();
  const journey=page.getByText('Tratti di Viaggio',{exact:true}).locator('..').getByRole('button');
  await journey.nth(0).click();await journey.nth(1).click();
  assert.equal(pgCreates,0,'wizard does not persist until confirmed');
   await page.getByRole('button',{name:'Crea Personaggio',exact:true}).click();
   await page.getByRole('alert').filter({hasText:'Operazione personaggio non riuscita (503).'}).waitFor();
   assert.equal(pgCreates,0);
   assert.equal(logicalCharacters.length,0);
   await page.getByRole('button',{name:'Crea Personaggio',exact:true}).click();
   await page.getByRole('heading',{name:'PG personale QA'}).waitFor();
  assert.equal(pgCreates,1);
   assert.equal(logicalCharacters[0].campaignId,null,'personal creation is not campaign assignment');
    await page.getByRole('heading',{name:'PG personale QA'}).click();
   await page.getByRole('button',{name:'Immagine',exact:true}).click();
   const personalEditor=page.getByRole('region',{name:'Immagine personale di PG personale QA'});
   await personalEditor.locator('input[type="file"]').setInputFiles({
    name:'personal.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64'),
   });
   const imageSaved=page.waitForResponse(response=>response.url().endsWith('/media/portrait-bundle')&&response.request().method()==='PUT');
   await personalEditor.locator('[data-image-crop-action="confirm"]').click();
   try{await imageSaved;}catch(error){
    console.error('PERSONAL_MEDIA_BROWSER_DIAGNOSTICS',JSON.stringify({text:await page.locator('body').innerText(),errors,unexpected}));
    throw error;
   }
    await page.waitForFunction(()=>document.querySelector(
     'img[src*="/media/portrait/content"],img[src*="/media/source/content"]')!==null);
   assert.equal(mediaSaves,1);
   assert.equal(logicalCharacters[0].campaignId,null,'Portrait does not assign a campaign');
   await page.getByRole('button',{name:/^Torna ai personaggi$/i}).click();
   await page.reload({waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Personaggi',exact:true}).click();
     await page.locator(`[data-polaroid-portrait] img[src*="/${createdPgId}/media/"]`).first().waitFor();
     await page.screenshot({path:resolve('../../.local/qa-personaggi-polaroid.png')});
    await page.locator('[data-menu-dots="true"]').click();
    await page.getByRole('button',{name:'Assegna alla campagna',exact:true}).click();
    await page.getByRole('button',{name:/Campagna di un altro GM QA/}).filter({visible:true}).last().click();
    await page.getByRole('heading',{name:'Assegna alla campagna',exact:true}).waitFor({state:'detached'});
    assert.equal(attaches,1);
    assert.equal(logicalCharacters[0].ownerId,owner,'Campaign assignment does not transfer personal ownership');
     await page.reload({waitUntil:'domcontentloaded'});
     await page.getByRole('button',{name:'Personaggi',exact:true}).click();
     const campaignFolder=page.getByRole('button',{name:/Campagna di un altro GM QA.*1 personaggi/});
     await campaignFolder.click();
      await page.getByRole('heading',{name:'PG personale QA'}).waitFor();
     await campaignFolder.click();
     await page.getByRole('heading',{name:'PG personale QA'}).waitFor({state:'detached'});
     await campaignFolder.click();
    assert.equal(logicalCharacters[0].campaignId,joinedId);
     await page.locator(`[data-polaroid-portrait] img[src*="/${createdPgId}/media/"]`).first().waitFor();
  await page.getByRole('button',{name:'PNG',exact:true}).click();
   await page.getByRole('heading',{name:'Custode QA'}).waitFor();
  assert.equal(await page.locator('[data-polaroid-portrait] [data-polaroid-frame]').count(),1);
  assert.equal(await page.locator('[data-polaroid-portrait] img[src$="/icon-source-1024.png"]').count(),1);
  await page.screenshot({path:resolve('../../.local/qa-png-polaroid.png')});
  await page.getByRole('button',{name:'Mostri',exact:true}).click();
   await page.getByRole('heading',{name:'Ombra QA'}).waitFor();
  assert.equal(await page.locator('[data-polaroid-portrait] [data-polaroid-frame]').count(),1);
 assert.equal(creates,0,'Browsing tabs must not write anything');
 await page.getByRole('button',{name:'PNG',exact:true}).click();
 await page.getByRole('button',{name:'Nuovo PNG',exact:true}).click();
 await page.getByRole('button',{name:/High School Cthulhu/}).click();
 await page.getByRole('button',{name:'Crea PNG',exact:true}).waitFor();
 assert.equal(creates,0,'Opening a draft must not persist it');
 await page.getByPlaceholder('Nome del PNG',{exact:true}).fill('Nuovo PNG QA');
 await page.getByRole('button',{name:'Crea PNG',exact:true}).click();
 await page.getByText('Operazione catalogo non riuscita (503).',{exact:true}).waitFor();
 assert.equal(await page.getByPlaceholder('Nome del PNG',{exact:true}).inputValue(),'Nuovo PNG QA');
 assert.equal(entries.npcs.length,1,'Failed create must not become a saved card');
 await page.getByRole('button',{name:'Crea PNG',exact:true}).click();
 await page.getByRole('button',{name:'Crea PNG',exact:true}).waitFor({state:'detached'});
 const saved=page.waitForResponse(response=>response.url().endsWith(`/vtt/catalog/native/npcs/${createdId}`)&&response.request().method()==='PUT');
 await page.getByPlaceholder('Nome del PNG',{exact:true}).fill('PNG modificato QA');
 await saved;
 await page.getByRole('button',{name:'Torna ai PNG',exact:true}).click();
  await page.getByRole('heading',{name:'PNG modificato QA'}).waitFor();
 assert.equal(creates,2,'One failed attempt plus one explicit retry');
 assert.equal(updates,1,'Saved draft must update the canonical ID, not create another entity');
 assert.deepEqual({errors,unexpected,external},{errors:[],unexpected:[],external:[]});
 console.log('Original catalog Chromium contract passed: original tabs, no campaign required, failed draft retained, explicit retry and canonical-ID edit, no legacy requests.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
