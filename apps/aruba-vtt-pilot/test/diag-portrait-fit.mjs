import {chromium} from 'playwright-core';
const id=n=>'e9800000-0000-4000-8000-'+String(n).padStart(12,'0');
const [gm,c1,c2,c3,c4,c5,l1,l2,l3,l4,l5]=[1,2,3,4,5,6,7,8,9,10,11].map(id);
const asset=(campaignId,assetId)=>`/vtt/campaigns/${campaignId}/visual-assets/${assetId}/content`;
const svg=(w,h,label)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="1" y="1" width="${w-2}" height="${h-2}" fill="#2b1a12" stroke="#d8b36a" stroke-width="2"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/4}" fill="#c33"/><text x="${w/2}" y="${h-6}" font-size="8" fill="#fff" text-anchor="middle">${label}</text></svg>`);
const seal=(whiteBorder)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">${whiteBorder?'<rect width="100" height="100" fill="#fff"/><rect x="4" y="4" width="92" height="92" fill="#e8d9b5"/>':'<rect width="100" height="100" fill="#e8d9b5"/>'}<circle cx="50" cy="50" r="40" fill="#3a2414"/><circle cx="50" cy="50" r="33" fill="#e8d9b5"/><text x="50" y="55" font-size="10" fill="#3a2414" text-anchor="middle">SEAL</text></svg>`);
const logos=new Map([[l1,svg(40,100,'TALL')],[l2,svg(100,40,'WIDE')],[l3,svg(60,60,'SQUARE')],[l4,seal(false)],[l5,seal(true)]]);
const campaigns=[
 {id:c1,ownerId:gm,name:'Ritratto alto',description:'Logo 40x100',ruleset:'hsc',createdAt:'2026-12-05T10:00:00Z',logoUrl:asset(c1,l1)},
 {id:c2,ownerId:gm,name:'Ritratto largo',description:'Logo 100x40',ruleset:'hsc',createdAt:'2026-12-04T10:00:00Z',logoUrl:asset(c2,l2)},
 {id:c3,ownerId:gm,name:'Ritratto quadrato',description:'Logo 60x60',ruleset:'hsc',createdAt:'2026-12-03T10:00:00Z',logoUrl:asset(c3,l3)},
 {id:c4,ownerId:gm,name:'Sigillo bordo pieno',description:'Tondo su carta',ruleset:'hsc',createdAt:'2026-12-02T10:00:00Z',logoUrl:asset(c4,l4)},
 {id:c5,ownerId:gm,name:'Sigillo bordo bianco',description:'Tondo con margine bianco',ruleset:'hsc',createdAt:'2026-12-01T10:00:00Z',logoUrl:asset(c5,l5)},
];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:950}});
 await page.route('**/vtt/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/')||/\.(png|svg|webp|gif)$/.test(path))return route.continue();
  for(const [assetId,body] of logos)if(campaigns.some(c=>path===asset(c.id,assetId)))
   return route.fulfill({status:200,contentType:'image/svg+xml',body});
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',user:{id:gm,email:'gm@example.invalid',displayName:'GM QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,campaignRoster:ro,playerCharacters:ro,characterClaims:rw,visualAssets:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns};
  else if(path==='/vtt/player-campaigns')value={campaigns:[]};
  else if(path==='/vtt/characters'||path==='/vtt/player-characters')value={characters:[]};
  else if(/^\/vtt\/campaigns\/[0-9a-f-]{36}\/roster$/i.test(path))value={members:[]};
  else return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto('http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.locator('.aruba-campaign-card').first().waitFor();
 await page.waitForFunction(()=>[...document.querySelectorAll('.aruba-campaign-card')].every(card=>{
  const portrait=card.firstElementChild;
  const img=card.querySelector('img[alt^="Logo di"]');
  return !!portrait&&!!img?.complete&&img.naturalWidth>0&&Math.round(portrait.getBoundingClientRect().width)===147;
 }));
 await page.screenshot({path:'.local/diag-portrait-fit.png',fullPage:true});
 const fit=await page.locator('.aruba-campaign-card').evaluateAll(cards=>cards.map(card=>{
  const img=card.querySelector('img[alt^="Logo di"]');
  const box=card.firstElementChild.getBoundingClientRect();
  return {alt:img.alt,natural:[img.naturalWidth,img.naturalHeight],objectFit:getComputedStyle(img).objectFit,
   rendered:[Math.round(box.width),Math.round(box.height)]};
 }));
 console.log(JSON.stringify(fit));
}finally{await browser.close();}
