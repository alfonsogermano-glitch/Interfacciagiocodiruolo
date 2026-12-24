// Real GM UI with isolated responses. SQL authorization tested separately.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const id=n=>'e9000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [gm,owner,campaign,pg]=[1,2,3,4].map(id),stamp='2026-12-01T10:00:00.000Z';
const sheet={id:pg,campaignId:campaign,ownerId:gm,personalOwnerId:owner,personalOwnerDisplayName:'Player QA',
 canEditPersonal:false,personalRevision:1,name:'PG personale condiviso',status:'active',createdAt:stamp,updatedAt:stamp,
 sheetData:{style:'Jock',viaggio:'Campione',ambiti:{Fisico:2,Scuola:1,Carisma:1,Strada:1},abilita:{Muscoli:1},
  tratti:[],equipment:[],freschezza:12,maxFreschezza:12,follia:0,maxFollia:9,conditions:[],turbe:[],audacia:3,prodigi:0}};
const errors=[],unexpected=[],writes=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/vtt/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))return route.continue();
  if(request.method()!=='GET')writes.push(path);
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',user:{id:gm,email:'gm@example.invalid',displayName:'GM QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,campaignRoster:ro,
    playerCharacters:ro,characterPortraits:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:[{id:campaign,ownerId:gm,name:'GM personal attachment QA',description:'Isolated',
   ruleset:'hsc',createdAt:stamp}]};
  else if(path==='/vtt/player-campaigns')value={campaigns:[]};
  else if(path===`/vtt/campaigns/${campaign}/roster`)value={members:[
   {userId:gm,displayName:'GM QA',role:'gm'},{userId:owner,displayName:'Player QA',role:'player'}]};
  else if(path==='/vtt/characters')value={characters:[sheet]};
  else if(path==='/vtt/character-availability')value={characters:[]};
  else if(path==='/vtt/character-assignments')value={assignments:[{characterId:pg,playerId:owner}]};
  else if(path===`/vtt/character-portrait/${pg}`)value={characterId:pg,mimeType:'image/png',
   dataBase64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII='};
  else{unexpected.push(path);return route.fulfill({status:404,contentType:'application/json',body:'{}'});}
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto(process.env.HG_E2E_BASE??'http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna'}).click();
 await page.getByRole('button',{name:'Entra nella campagna'}).click();
 try{await page.getByText(sheet.name,{exact:true}).waitFor();}
 catch(error){console.error('GM_PERSONAL_DIAGNOSTICS',JSON.stringify({text:await page.locator('body').innerText(),errors,unexpected}));throw error;}
 await page.getByRole('button',{name:'Precompilati',exact:true}).click();
 assert.equal(await page.getByText(sheet.name,{exact:true}).count(),0,'Personal attachment is not an available premade');
 await page.getByRole('button',{name:'Menu campagna',exact:true}).click();
 await page.getByRole('menuitem',{name:'Gestione campagna'}).click();
 await page.getByRole('button',{name:'Schede',exact:true}).click();
 await page.getByRole('region',{name:'Partecipante Player QA'}).getByText(sheet.name,{exact:true}).waitFor();
 assert.equal(await page.getByRole('region',{name:'Partecipante GM QA'}).getByText(sheet.name,{exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Disponibilità di '+sheet.name,exact:true}).count(),0);
 await page.getByRole('button',{name:'GM personal attachment QA',exact:true}).click();
 await page.getByRole('button',{name:'Entra nella campagna',exact:true}).click();
 await page.locator('.session-rail-link[aria-label="Schede"]').click();
 await page.getByRole('button',{name:'Apri scheda di '+sheet.name,exact:true}).click();
 const detail=page.locator('[data-session-sheet-detail="pg"]');
 await detail.waitFor();
 assert.equal(await detail.locator('input:not([disabled]),textarea:not([disabled])').count(),0,'GM cannot edit personal PG');
 assert.equal(await page.getByRole('button',{name:'Rinomina',exact:true}).count(),0);
 assert.deepEqual({errors,unexpected,writes},{errors:[],unexpected:[],writes:[]});
 console.log('PERSONAL_CAMPAIGN_GM_BROWSER_OK: player grouping, original session sheet, GM readonly, no writes');
}finally{await browser.close();}
