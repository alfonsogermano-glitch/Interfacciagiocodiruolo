// Real shipping UI, isolated HTTP fixtures. NOT a live authorization test.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright-core';
const id=n=>'e4000000-0000-4000-8000-'+String(n).padStart(12,'0');
const player=id(1),gm=id(2),campaign=id(3),pg=id(4),npc=id(5),monster=id(6),other=id(7);
const stamp='2026-12-01T10:00:00.000Z';
const campaignRow={id:campaign,ownerId:gm,name:'Campagna Schede QA',description:'UI isolata',ruleset:'hsc',createdAt:stamp};
const sheetData={style:'Jock',viaggio:'Campione',description:'Descrizione PG pubblica',
 ambiti:{Fisico:2,Scuola:1,Carisma:1,Strada:1},abilita:{Muscoli:1},tratti:[],equipment:[],
 freschezza:12,maxFreschezza:12,caselleFrischezzaCruciali:[8,12],
 follia:0,maxFollia:9,conditions:[],turbe:[],audacia:3,prodigi:0,legame:'',tutore:'',tipoSpeciale:''};
let claimed=null,revoked=false,savedName='Liam';
let personalActive=false,personalRevision=1;
const row=(characterId,name)=>({id:characterId,campaignId:campaign,ownerId:gm,name,status:'active',sheetData,createdAt:stamp,updatedAt:stamp,
 ...(personalActive&&characterId===pg?{personalOwnerId:player,personalOwnerDisplayName:'Giocatore QA',canEditPersonal:true,personalRevision}:{}),
});
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6l8AAAAASUVORK5CYII=';
const errors=[],unexpected=[],writes=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
mkdirSync('.local/player-sheets-visual-qa',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>errors.push(e.message));
 const send=(route,body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 await page.route('**/vtt/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|gif|webp)$/.test(path))return route.continue();
  if(request.method()!=='GET')writes.push({path,method:request.method(),body:request.postDataJSON()});
  const rw={read:true,write:true},ro={read:true,write:false};
  if(path==='/vtt/bootstrap')return send(route,{backend:'aruba-staging',
   user:{id:player,email:'player@example.invalid',displayName:'Giocatore QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,
    campaignRoster:ro,playerCharacters:ro,characterClaims:rw,characterPortraits:rw,
    visualAssets:rw,gameSession:false}});
  if(path==='/vtt/campaigns')return send(route,{campaigns:[]});
  if(path==='/vtt/player-campaigns')return send(route,{campaigns:revoked?[]:[campaignRow]});
  if(path==='/vtt/player-characters')return send(route,{characters:[]});
  if(path==='/vtt/player-character-claims')return send(route,{characters:[]});
  if(path==='/vtt/player-character-claim')return send(route,{claim:claimed?{characterId:claimed,claimedAt:stamp}:null});
  if(path==='/vtt/player-sheets')return send(route,{characters:revoked?[]:[row(pg,savedName),row(other,'Personaggio con nome lungo da visualizzare')],
   npcs:revoked?[]:[{id:npc,campaignId:campaign,name:'Custode',role:'Bibliotecario',description:'Descrizione PNG pubblica',
    personality:'Riservato',location:'Biblioteca',tratti:[],azioniSpeciali:[]}],
   monsters:revoked?[]:[{id:monster,campaignId:campaign,name:'Ombra',description:'Descrizione mostro pubblica',
    freschezza:6,maxFreschezza:6,audacia:1,attacco:'Base',difesa:'Base',tratti:[],traitIds:[],
    specialActionIds:[],customTraits:[],customSpecialActions:[],caselleFreschezzaCritiche:[]}]});
  if(path.startsWith('/vtt/player-claimed-sheet/'))return claimed&&!revoked?
   send(route,{character:row(pg,savedName)}):send(route,{error:'No claim'},404);
   if(path===`/vtt/player-characters/${pg}`&&request.method()==='PUT'&&claimed===pg&&!revoked){
   savedName=request.postDataJSON().name;
   return send(route,{character:{...row(pg,savedName),sheetData:request.postDataJSON().sheetData}});
   }
   if(path===`/vtt/campaigns/${campaign}/personal-character-sheets/${pg}`&&personalActive&&!revoked){
    if(request.method()==='PUT'){
     const body=request.postDataJSON();
     assert.equal(body.revision,personalRevision);personalRevision++;savedName=body.name;
     assert.equal(body.sheetData.portraitImageUrl,undefined);
     assert.equal(body.sheetData.notes,undefined);
    }
    return send(route,{character:row(pg,savedName)});
   }
  if(path.startsWith('/vtt/character-portrait/'))return revoked?send(route,{error:'Revoked'},404):
   send(route,{characterId:path.split('/').pop(),mimeType:'image/png',dataBase64:png});
  if(path===`/vtt/player-campaigns/${campaign}/visual-assets`)return send(route,{items:[]});
  unexpected.push({path,method:request.method()});return send(route,{error:'Unexpected fixture route'},404);
 });
 await page.goto(process.env.HG_E2E_BASE??'http://127.0.0.1:4188/vtt/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna'}).first().click();
 await page.getByRole('button',{name:'Entra nella campagna'}).click();
 await page.getByRole('button',{name:'Schede',exact:true}).click();
 await page.getByRole('button',{name:'Apri scheda di Liam',exact:true}).click();
 await page.locator('[data-session-sheet-detail="pg"]').waitFor();
 await page.screenshot({path:'.local/player-sheets-visual-qa/desktop-pg.png'});
 const geometry=await page.locator('[data-player-sheets]').evaluate(root=>{
  const aside=root.querySelector('aside').getBoundingClientRect();
  const content=root.querySelector('.aruba-session-sheet-content').getBoundingClientRect();
  const rows=[...root.querySelectorAll('.aruba-session-entity-row')].map(e=>e.getBoundingClientRect().height);
  return {aside:{x:aside.x,width:aside.width},content:{x:content.x,width:content.width},rows};
 });
 assert(geometry.content.x>geometry.aside.x+geometry.aside.width-2,'detail is beside list');
 assert(geometry.content.width>400,'detail has actual usable width');
 assert(geometry.rows.every(h=>h<85),'rows are compact, not archive cards');
 assert.equal(await page.locator('.aruba-player-character-cards').count(),0);
  assert.equal(await page.locator('[data-session-sheet-detail="pg"] input:not([disabled])').count(),0);
 await page.getByRole('separator',{name:'Larghezza elenco schede',exact:true}).focus();
 await page.keyboard.press('ArrowRight');
 assert.equal(await page.getByRole('separator',{name:'Larghezza elenco schede',exact:true}).getAttribute('aria-valuenow'),'272');
 await page.getByRole('button',{name:'Apri scheda di Custode',exact:true}).click();
 await page.locator('[data-session-sheet-detail="npcs"]').waitFor();
 await page.screenshot({path:'.local/player-sheets-visual-qa/desktop-npc.png'});
 await page.getByRole('button',{name:'Apri scheda di Ombra',exact:true}).click();
 await page.locator('[data-session-sheet-detail="monsters"]').waitFor();
 await page.screenshot({path:'.local/player-sheets-visual-qa/desktop-monster.png'});
 await page.setViewportSize({width:1000,height:800});
 await page.screenshot({path:'.local/player-sheets-visual-qa/narrow.png'});
 claimed=pg;
 await page.getByRole('button',{name:'Apri scheda di Liam',exact:true}).click();
 await page.locator('[data-session-sheet-detail="pg"] input:not([disabled])').first().waitFor();
 assert.equal(writes.length,0,'opening sheets never writes');
 await Promise.all([
  page.waitForResponse(r=>new URL(r.url()).pathname===`/vtt/player-characters/${pg}`&&r.request().method()==='PUT'),
  page.locator('[data-session-sheet-detail="pg"] input:not([disabled])').first().fill('Liam aggiornato'),
 ]);
 assert.equal(writes.length,1);
 assert.equal(writes[0].path,`/vtt/player-characters/${pg}`);
 assert.equal(writes[0].body.playerId,undefined);
 assert.equal(writes[0].body.ownerId,undefined);
 await page.getByRole('button',{name:'Apri scheda di Personaggio con nome lungo da visualizzare',exact:true}).click();
 await page.locator('[data-session-sheet-detail="pg"]').waitFor();
  assert.equal(await page.locator('[data-session-sheet-detail="pg"] input:not([disabled])').count(),0);
  personalActive=true;claimed=null;
  await page.getByRole('button',{name:'Apri scheda di Liam aggiornato',exact:true}).click();
  await page.locator('[data-session-sheet-detail="pg"] input:not([disabled])').first().waitFor();
  assert.equal(writes.length,1,'Personal open verifies permission without claim or write');
  await Promise.all([
   page.waitForResponse(r=>new URL(r.url()).pathname===`/vtt/campaigns/${campaign}/personal-character-sheets/${pg}`&&r.request().method()==='PUT'),
   page.locator('[data-session-sheet-detail="pg"] input:not([disabled])').first().fill('PG personale aggiornato'),
  ]);
  assert.equal(writes.length,2);
  assert.equal(writes[1].body.revision,1);
  assert.equal(writes[1].body.playerId,undefined);
  assert.equal(writes[1].body.ownerId,undefined);
  assert.equal(personalRevision,2);
  revoked=true;
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.locator('[data-session-sheet-detail="pg"]').waitFor({state:'detached'});
  assert.equal(writes.length,2,'Opening/revocation never writes or claims a personal PG');
 assert.deepEqual(errors,[]);
 assert.deepEqual(unexpected,[]);
 console.log('PLAYER_SHEETS_LAYOUT_BROWSER_OK: fixture-only geometry, PG/NPC/Monster detail, readonly, claim and revocation; screenshots in .local/player-sheets-visual-qa');
}finally{await browser.close();}
