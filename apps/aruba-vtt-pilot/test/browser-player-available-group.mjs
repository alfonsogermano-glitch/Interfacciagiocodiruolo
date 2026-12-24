import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const id=n=>'e9200000-0000-4000-8000-'+String(n).padStart(12,'0');
const [player,gm,campaign,personal,available,second]=[1,2,3,4,5,6].map(id);
const stamp='2026-12-01T10:00:00.000Z';
const sheet=(characterId,name)=>({id:characterId,campaignId:campaign,ownerId:gm,name,
 status:'active',sheetData:{style:'Jock'},createdAt:stamp,updatedAt:stamp});
const browser=await chromium.launch({channel:'chrome',headless:true});
const unexpected=[],errors=[];
const claimed=new Set();
let revoked=false;
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/vtt/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))
   return route.continue();
  const send=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
  const rw={read:true,write:true},ro={read:true,write:false};
  if(path==='/vtt/bootstrap')return send({backend:'aruba-staging',
   user:{id:player,email:'p@example.invalid',displayName:'Player QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,
    campaignRoster:ro,playerCharacters:ro,characterClaims:rw,gameSession:false}});
  if(path==='/vtt/campaigns')return send({campaigns:[]});
  if(path==='/vtt/player-campaigns')return send({campaigns:revoked?[]:
   [{id:campaign,ownerId:gm,name:'Player group QA',description:'Isolated',ruleset:'hsc',createdAt:stamp}]});
  if(path==='/vtt/player-characters')return send({characters:[]});
   if(path==='/vtt/my-character-claims')return send({claims:revoked?[]:[...claimed].map(characterId=>({characterId,claimedAt:stamp}))});
   if(path==='/vtt/player-character-claims')return send({characters:revoked?[]:
    [[available,'Premade sicuro'],[second,'Secondo PG']].filter(([key])=>!claimed.has(key))
     .map(([key,name])=>sheet(key,name))});
  if(path==='/vtt/player-sheets')return send({characters:revoked?[]:
    [sheet(personal,'PG personale'),...([...claimed].map(key=>sheet(key,key===available?'Premade sicuro':'Secondo PG')))],npcs:[],monsters:[]});
   if([available,second].some(key=>path===`/vtt/player-characters/${key}/claim`)&&request.method()==='POST'){
    const key=path.split('/')[3];
    if(claimed.has(key)||revoked)return send({error:'Unavailable'},409);
    claimed.add(key);return send({characterId:key,campaignId:campaign});
   }
   if([available,second].some(key=>path===`/vtt/player-characters/${key}/release`)&&request.method()==='POST'){
    const key=path.split('/')[3];
    if(!claimed.has(key))return send({error:'Not owned'},409);
    claimed.delete(key);return send({characterId:key});
   }
  unexpected.push([path,request.method()]);return send({error:'Unexpected fixture route'},404);
 });
 const open=async()=>{
  await page.getByRole('button',{name:'Campagne',exact:true}).click();
  await page.getByRole('button',{name:'Apri campagna'}).first().click();
  await page.getByRole('button',{name:'Entra nella campagna'}).click();
  await page.getByRole('button',{name:'Schede',exact:true}).click();
  await page.locator('[data-player-available-characters]').waitFor();
 };
 await page.goto(process.env.HG_E2E_BASE??'http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await open();
 assert.equal(await page.getByRole('button',{name:'Reclama Premade sicuro'}).count(),0,'available group starts closed');
  await page.locator('[data-player-available-characters]').getByText('PERSONAGGI DISPONIBILI').click();
  await page.getByRole('button',{name:'Reclama Premade sicuro'}).waitFor();
  const availableRow=page.locator('[data-player-available-characters] .rounded-xl').first();
  assert.equal(await availableRow.locator('img').count()>0,true,'available character has a portrait or fallback');
  const portraitBox=await availableRow.locator('img').first().boundingBox();
  const nameBox=await availableRow.getByText('Premade sicuro').boundingBox();
  assert.ok(portraitBox&&nameBox&&nameBox.x>portraitBox.x+portraitBox.width-3,
   'name aligns to the right of the portrait');
 assert.equal(await page.getByRole('button',{name:'Apri scheda di Premade sicuro'}).count(),0,
  'available preview is not an assigned sheet');
 await page.reload({waitUntil:'domcontentloaded'});
 await open();
 await page.getByRole('button',{name:'Reclama Premade sicuro'}).waitFor();
 await page.getByRole('button',{name:'Reclama Premade sicuro'}).click();
  await page.getByRole('button',{name:'Apri scheda di Premade sicuro'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Reclama Premade sicuro'}).count(),0);
  await page.getByRole('button',{name:'Reclama Secondo PG'}).waitFor();
  await page.getByRole('button',{name:'Reclama Secondo PG'}).click();
  await page.getByRole('button',{name:'Apri scheda di Secondo PG'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Apri scheda di Premade sicuro'}).count(),1);
  const empty=page.locator('[data-player-available-characters]').getByText('Nessun personaggio disponibile.');
  await empty.waitFor();
  const emptyStyle=await empty.evaluate(element=>({fontSize:getComputedStyle(element).fontSize,
   paddingLeft:getComputedStyle(element).paddingLeft}));
  assert.deepEqual(emptyStyle,{fontSize:'12px',paddingLeft:'12px'});
  await page.locator(`[data-player-character-id="${available}"] [data-menu-dots]`).click();
  await page.getByRole('button',{name:'Rilascia al GM'}).click();
  await page.getByRole('button',{name:'Reclama Premade sicuro'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Apri scheda di Secondo PG'}).count(),1);
  assert.equal(await page.getByText('Conferma richiesta personaggio non valida').count(),0);
 assert.deepEqual({unexpected,errors},{unexpected:[],errors:[]});
  console.log('PLAYER_AVAILABLE_GROUP_BROWSER_OK: two distinct claims and persisted group');
}finally{await browser.close();}
