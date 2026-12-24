import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const id=n=>'e9100000-0000-4000-8000-'+String(n).padStart(12,'0');
const [gm,owner,campaign,personal,native,linked]=[1,2,3,4,5,6].map(id);
const stamp='2026-12-01T10:00:00.000Z';
const sheet=(characterId,name,extra={})=>({
 id:characterId,campaignId:campaign,ownerId:gm,name,status:'active',createdAt:stamp,updatedAt:stamp,
 sheetData:{style:'Jock',viaggio:'Campione',ambiti:{Fisico:2,Scuola:1,Carisma:1,Strada:1},
  abilita:{Muscoli:1},tratti:[],equipment:[],freschezza:12,maxFreschezza:12,follia:0,
  maxFollia:9,conditions:[],turbe:[],audacia:3,prodigi:0},...extra,
});
const rows=[sheet(personal,'Personale collegato',{personalOwnerId:owner,personalOwnerDisplayName:'Player QA',
 canEditPersonal:false,personalRevision:1}),sheet(native,'Importato non assegnato'),
 sheet(linked,'PG assegnato')];
const unexpected=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/vtt/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))return route.continue();
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',
   user:{id:gm,email:'gm@example.invalid',displayName:'GM QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,
    campaignRoster:ro,playerCharacters:ro,characterPortraits:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:[{id:campaign,ownerId:gm,name:'GM groups QA',
   description:'Isolated',ruleset:'hsc',createdAt:stamp}]};
  else if(path==='/vtt/player-campaigns')value={campaigns:[]};
  else if(path===`/vtt/campaigns/${campaign}/roster`)value={members:[
   {userId:gm,displayName:'GM QA',role:'gm'},{userId:owner,displayName:'Player QA',role:'player'}]};
  else if(path==='/vtt/characters')value={characters:rows};
  else if(path==='/vtt/character-availability')value={characters:[]};
  else if(path==='/vtt/character-assignments')value={assignments:[
   {characterId:personal,playerId:owner},{characterId:linked,playerId:owner}]};
  else if(path.startsWith('/vtt/character-portrait/'))
   return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  else{unexpected.push(path);return route.fulfill({status:404,contentType:'application/json',body:'{}'});}
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 const open=async()=>{
  await page.getByRole('button',{name:'Campagne',exact:true}).click();
  await page.getByRole('button',{name:'Apri campagna'}).click();
  await page.getByRole('button',{name:'Entra nella campagna'}).click();
  await page.locator('.session-rail-link[aria-label="Schede"]').click();
  await page.locator('[data-session-sheets-available]').waitFor();
 };
 await page.goto(process.env.HG_E2E_BASE??'http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await open();
 assert.equal(await page.getByRole('button',{name:'Apri scheda di Importato non assegnato'}).count(),0);
 await page.locator('[data-session-sheets-available]').getByText('PERSONAGGI DISPONIBILI').click();
 await page.getByRole('button',{name:'Apri scheda di Importato non assegnato'}).waitFor();
 const available=page.locator('[data-session-sheets-available]');
 assert.equal(await available.getByRole('button',{name:'Apri scheda di PG assegnato'}).count(),0);
 assert.equal(await available.getByRole('button',{name:'Apri scheda di Personale collegato'}).count(),0);
 await page.reload({waitUntil:'domcontentloaded'});
 await open();
 await page.getByRole('button',{name:'Apri scheda di Importato non assegnato'}).waitFor();
 assert.deepEqual({unexpected,errors},{unexpected:[],errors:[]});
 console.log('GM_SESSION_GROUPS_BROWSER_OK: server assignment split and persisted expansion after reload');
}finally{await browser.close();}
