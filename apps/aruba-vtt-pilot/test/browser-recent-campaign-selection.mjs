import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';

const id=n=>'e9700000-0000-4000-8000-'+String(n).padStart(12,'0');
const [player,gm,olderCampaign,newerCampaign,logo,cover]=[1,2,3,4,5,6].map(id);
const asset=(campaignId,assetId)=>`/vtt/campaigns/${campaignId}/visual-assets/${assetId}/content`;
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==','base64');
// Deliberately tall portrait: object-cover would crop it, object-contain must not.
const portrait=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="100"><rect width="40" height="100" fill="#c00"/><circle cx="20" cy="50" r="12" fill="#fff"/></svg>');
const campaigns=[
 {id:olderCampaign,ownerId:gm,name:'Campagna precedente',description:'Aperta per ultima',ruleset:'hsc',
  createdAt:'2026-11-20T10:00:00Z',logoUrl:asset(olderCampaign,logo),coverImageUrl:asset(olderCampaign,cover)},
 {id:newerCampaign,ownerId:gm,name:'Campagna più nuova',description:'Creata dopo',ruleset:'hsc',
  createdAt:'2026-12-01T10:00:00Z',logoUrl:asset(newerCampaign,logo),coverImageUrl:asset(newerCampaign,cover)},
];

async function scenario(browser,{userId,role}){
 const context=await browser.newContext({viewport:{width:1600,height:950}});
 const page=await context.newPage();
 const errors=[],unexpected=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/vtt/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))return route.continue();
  if(campaigns.some(campaign=>path===asset(campaign.id,logo)))
   return route.fulfill({status:200,contentType:'image/svg+xml',body:portrait});
  if(campaigns.some(campaign=>path===asset(campaign.id,cover)))
   return route.fulfill({status:200,contentType:'image/png',body:image});
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',
   user:{id:userId,email:role+'@example.invalid',displayName:role==='gm'?'GM QA':'Vincenzo QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,
    campaignRoster:ro,playerCharacters:role==='gm'?{read:false,write:false}:ro,
    characterClaims:role==='gm'?{read:false,write:false}:rw,visualAssets:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:role==='gm'?campaigns:[]};
  else if(path==='/vtt/player-campaigns')value={campaigns:role==='player'?campaigns:[]};
   else if(path==='/vtt/characters'||path==='/vtt/player-characters'||path==='/vtt/player-character-claims')value={characters:[]};
   else if(path==='/vtt/character-availability')value={characters:[]};
   else if(path==='/vtt/character-assignments')value={assignments:[]};
   else if(path==='/vtt/owned-character-claims')value={claims:[]};
  else if(/^\/vtt\/campaigns\/[0-9a-f-]{36}\/roster$/i.test(path))value={members:[]};
  else{unexpected.push(path);return route.fulfill({status:404,contentType:'application/json',body:'{}'});}
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto(process.env.HG_E2E_BASE??'http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 const homeCard=page.locator('.home-campaign-card');
 await homeCard.waitFor();
 assert.equal(await homeCard.getAttribute('data-campaign-id'),newerCampaign,'newest campaign is the initial fallback');

 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 const cards=page.locator('.aruba-campaign-card');
 await cards.first().waitFor();
 await page.waitForFunction(()=>{
  const card=document.querySelector('.aruba-campaign-card');
  const portrait=card?.firstElementChild;
  const img=card?.querySelector('img[alt^="Logo di"]');
   return !!portrait&&!!img?.complete&&img.naturalWidth>0&&Math.round(portrait.getBoundingClientRect().width)===154;
 });
 const layout=await cards.first().evaluate(card=>{
  const cardBox=card.getBoundingClientRect(),imageBox=card.firstElementChild.getBoundingClientRect();
  const parentStyle=getComputedStyle(card.parentElement);
  const img=card.querySelector('img[alt^="Logo di"]');
  return {cardWidth:cardBox.width,cardHeight:cardBox.height,parentWidth:card.parentElement.getBoundingClientRect().width,
   imageWidth:imageBox.width,imageHeight:imageBox.height,
   imageTop:imageBox.top-cardBox.top,imageLeft:imageBox.left-cardBox.left,
    cardBorder:getComputedStyle(card).borderRightColor,
   display:parentStyle.display,flexDirection:parentStyle.flexDirection,
   objectFit:img?getComputedStyle(img).objectFit:null,
   naturalWidth:img?.naturalWidth??0,naturalHeight:img?.naturalHeight??0};
 });
 assert.equal(layout.display,'flex');
 assert.equal(layout.flexDirection,'column');
  assert.equal(Math.round(layout.cardHeight),156,'original campaign card height');
  assert.equal(Math.round(layout.imageWidth),154,'original portrait column width');
  assert.equal(Math.round(layout.imageHeight),152,'square portrait height');
 assert.equal(Math.round(layout.imageTop),2,'no top gap above the portrait');
 assert.equal(Math.round(layout.imageLeft),2,'no left gap beside the portrait');
 assert.equal(layout.naturalWidth,40,'fixture portrait is not square');
 assert.equal(layout.naturalHeight,100,'fixture portrait is not square');
  assert.equal(layout.objectFit,'cover','the square portrait fills without letterbox bands');
  const cardColors=await page.locator('.aruba-campaigns-page').evaluate(element=>{
   const workspace=element.closest('.workspace');
   return {palette:workspace.dataset.dashboardPalette,
    card:getComputedStyle(element.querySelector('.aruba-campaign-card')).backgroundColor,
    expected:getComputedStyle(workspace).getPropertyValue('--dash-surface').trim()};
  });
  assert.equal(cardColors.palette,'noir');
  assert.equal(cardColors.card,'rgb(35, 30, 23)','the new Noir black/gold card surface remains unchanged');
  assert.equal(cardColors.expected,'#231e17');
  if(role==='gm')await page.screenshot({path:resolve(import.meta.dirname,'../../../.local/qa-campaigns-parity-local.png')});
 assert.ok(Math.abs(layout.cardWidth-layout.parentWidth)<1,'one campaign card per row');
 const cameraButtons=page.locator('.aruba-campaign-card button[aria-label^="Modifica il logo"]');
 assert.equal(await cameraButtons.count(),role==='gm'?campaigns.length:0,
  'only the campaign creator can see the logo edit control');
 await page.setViewportSize({width:760,height:950});
 const narrow=await cards.first().evaluate(card=>{
  const box=card.getBoundingClientRect();
  return {width:box.width,parentWidth:card.parentElement.getBoundingClientRect().width,
   height:box.height,scrollWidth:document.documentElement.scrollWidth,innerWidth:window.innerWidth};
 });
  assert.equal(Math.round(narrow.height),156);
 assert.ok(Math.abs(narrow.width-narrow.parentWidth)<1,'narrow cards keep one per row');
 assert.ok(narrow.scrollWidth<=narrow.innerWidth+1,'narrow layout must not overflow horizontally');
 await page.setViewportSize({width:1600,height:950});

 const olderCard=page.locator(`.aruba-campaign-card[data-campaign-id="${olderCampaign}"]`);
 await olderCard.click();
 await page.getByRole('button',{name:'Panoramica',exact:true}).click();
 await page.locator('.home-campaign-card').waitFor();
 assert.equal(await page.locator('.home-campaign-card').getAttribute('data-campaign-id'),olderCampaign,
  'the last opened campaign replaces the newest-created fallback');
 const sources=await page.locator('.home-campaign-card img').evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src')));
 assert.ok(sources.includes(asset(olderCampaign,logo))&&sources.includes(asset(olderCampaign,cover)),
  'the last opened campaign keeps both authorized images');
 const homeBox=await page.locator('.home-campaign-card').boundingBox();
 assert.ok(homeBox&&homeBox.height<=205,`overview campaign card is too tall: ${homeBox?.height}`);

 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('.home-campaign-card').waitFor();
 assert.equal(await page.locator('.home-campaign-card').getAttribute('data-campaign-id'),olderCampaign,
  'the last opened campaign survives reload for the same account');
 assert.deepEqual(errors,[]);
 assert.deepEqual(unexpected,[]);
 await context.close();
 console.log(`RECENT_CAMPAIGN_${role.toUpperCase()}_BROWSER_OK`);
}

const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 await scenario(browser,{userId:player,role:'player'});
 await scenario(browser,{userId:gm,role:'gm'});
}finally{await browser.close();}
