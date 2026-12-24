import {chromium} from 'playwright-core';
const id=n=>'e9500000-0000-4000-8000-'+String(n).padStart(12,'0');
const [gm,campaign,logo,cover]=[1,2,3,4].map(id);
const asset=assetId=>`/vtt/campaigns/${campaign}/visual-assets/${assetId}/content`;
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==','base64');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:950}});
 await page.route('**/vtt/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))return route.continue();
  if(path===asset(logo)||path===asset(cover))return route.fulfill({status:200,contentType:'image/png',body:image});
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',user:{id:gm,email:'gm@example.invalid',displayName:'GM QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,campaignRoster:ro,playerCharacters:ro,characterClaims:rw,visualAssets:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:[{id:campaign,ownerId:gm,name:'Campagna del Game Master',description:'Descrizione campagna GM',ruleset:'hsc',createdAt:'2026-12-01T10:00:00Z',updatedAt:'2026-12-02T10:00:00Z',lastOpenedAt:'2026-12-02T11:00:00Z',logoUrl:asset(logo),coverImageUrl:asset(cover)}]};
  else if(path==='/vtt/player-campaigns')value={campaigns:[]};
  else if(path===`/vtt/campaigns/${campaign}/roster`)value={members:[]};
  else if(path==='/vtt/characters')value={characters:[]};
  else if(path==='/vtt/character-availability')value={characters:[]};
  else if(path==='/vtt/character-assignments')value={assignments:[]};
  else return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto('http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await page.locator('.home-campaign-card').waitFor();
 await page.screenshot({path:'.local/diag-gm-home.png',fullPage:true});
 const home=await page.locator('.home-campaign-card').boundingBox();
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.locator('.aruba-campaigns-page').waitFor();
 await page.screenshot({path:'.local/diag-gm-campaigns.png',fullPage:true});
 const card=await page.getByRole('button',{name:'Apri campagna'}).boundingBox();
 console.log(JSON.stringify({home,card}));
}finally{await browser.close();}
