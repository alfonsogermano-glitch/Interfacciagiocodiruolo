import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const id=n=>'e9400000-0000-4000-8000-'+String(n).padStart(12,'0');
const [player,gm,campaign,logo,cover]=[1,2,3,4,5].map(id);
const asset=assetId=>`/vtt/campaigns/${campaign}/visual-assets/${assetId}/content`;
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==','base64');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:950}});
 const errors=[],requested=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/vtt/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))
   return route.continue();
  if(path===asset(logo)||path===asset(cover)){
   requested.push(path);
   return route.fulfill({status:200,contentType:'image/png',body:image});
  }
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',
   user:{id:player,email:'p@example.invalid',displayName:'Vincenzo QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,
    campaignRoster:ro,playerCharacters:ro,characterClaims:rw,visualAssets:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:[]};
  else if(path==='/vtt/player-campaigns')value={campaigns:[{id:campaign,ownerId:gm,
   name:'Campagna con immagini',description:'Verifica overview',ruleset:'hsc',
   createdAt:'2026-12-01T10:00:00Z',logoUrl:asset(logo),coverImageUrl:asset(cover)}]};
  else throw Error('Unexpected request: '+path);
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto(process.env.HG_E2E_BASE??'http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 const card=page.locator('.home-campaign-card');
 await card.waitFor({timeout:15000}).catch(async error=>{
  console.error('OVERVIEW_DIAGNOSTIC',await page.locator('body').innerText(),errors);
  throw error;
 });
 await page.waitForFunction(()=>[...document.querySelectorAll('.home-campaign-card img')].filter(
  img=>img.getAttribute('src')?.startsWith('/vtt/campaigns/')).every(img=>img.complete));
 const urls=await card.locator('img').evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src')));
 assert.ok(urls.includes(asset(logo))&&urls.includes(asset(cover)));
 assert.deepEqual(requested.sort(),[asset(logo),asset(cover)].sort());
 const box=await card.boundingBox();
 assert.ok(box&&box.height<=205,`recent card too tall: ${box?.height}`);
 assert.deepEqual(errors,[]);
 console.log('PLAYER_OVERVIEW_BRANDING_BROWSER_OK: both authorized images and compact card');
}finally{await browser.close();}
