import {chromium} from 'playwright-core';
const id=n=>'e9700000-0000-4000-8000-'+String(n).padStart(12,'0');
const [gm,campaign]=[1,2].map(id);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1400,height:900}});
 await page.route('**/vtt/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/vtt/'||path.startsWith('/vtt/assets/'))return route.continue();
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',user:{id:gm,email:'gm@example.invalid',displayName:'GM QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,campaignRoster:ro,playerCharacters:ro,characterClaims:rw,visualAssets:rw,campaignChat:rw,campaignDelete:{read:false,write:true},gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:[{id:campaign,ownerId:gm,name:'QA campaign',description:'',ruleset:'hsc',createdAt:'2026-12-01T10:00:00Z'}]};
  else if(path==='/vtt/player-campaigns')value={campaigns:[]};
  else if(path==='/vtt/characters'||path==='/vtt/player-characters')value={characters:[]};
  else if(path===`/vtt/campaigns/${campaign}/roster`)value={members:[]};
  else return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto('http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await page.addStyleTag({content:'[data-dashboard-palette]{--dash-danger-text:#ffd7d7;--dash-danger-border:#8f2323}'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.locator('.aruba-campaign-card').first().waitFor();
 await page.getByRole('button',{name:'Menu campagna QA campaign'}).click();
 const item=page.getByRole('menuitem',{name:/Cancella campagna/});
 const info=await item.evaluate(el=>{
  const s=getComputedStyle(el);
  const root=document.querySelector('[data-dashboard-palette]');
  const rs=root?getComputedStyle(root):null;
  return {classes:el.className,color:s.color,filter:s.filter,
   dangerMenu:rs?.getPropertyValue('--dash-danger-menu'),dangerText:rs?.getPropertyValue('--dash-danger-text')};
 });
 console.log(JSON.stringify(info));
}finally{await browser.close();}
