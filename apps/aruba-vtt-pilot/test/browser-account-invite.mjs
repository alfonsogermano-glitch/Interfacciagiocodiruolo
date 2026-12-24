// Isolated browser QA for targeted campaign invites: fake accounts and
// intercepted network only, never real users or campaigns.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {preview} from 'vite';
import {chromium} from 'playwright-core';
const root=resolve(import.meta.dirname,'..');
const id=n=>'e9800000-0000-4000-8000-'+String(n).padStart(12,'0');
const [user,campaign,invite,owner]=[1,2,3,4].map(id);
const vite=await preview({configFile:resolve(root,'vite.config.mjs'),
 preview:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 const address=vite.httpServer.address();
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],
  executablePath:process.env.CHROME_PATH??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'});
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  await page.addInitScript(()=>{
   window.__emitNotificationChange=()=>{
    for(const source of window.__notificationSources??[])
     source.listeners.get('notifications-changed')?.();
   };
   window.__notificationSources=[];
   window.EventSource=class{
    constructor(url){
     this.listeners=new Map();
     if(String(url).includes('/vtt/notifications/events'))
      window.__notificationSources.push(this);
    }
    addEventListener(name,listener){this.listeners.set(name,listener);}
    close(){}
   };
  });
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 let status='pending',respondBody=null,campaignReads=0;
 await page.route('**/vtt/bootstrap',route=>route.fulfill({json:{
  backend:'aruba-staging',
  user:{id:user,email:'invitato@example.invalid',displayName:'Invitato QA',role:'standard'},
   capabilities:{campaigns:{read:true,write:true},characters:{read:false,write:false},
   campaignInvites:{read:true,write:true},campaignInviteNotifications:{read:true,write:true},
   gameSession:false},
 }}));
  await page.route('**/vtt/campaigns',route=>{
  campaignReads++;
  return route.fulfill({json:{campaigns:status==='accepted'?[{id:campaign,ownerId:owner,
   name:'La scuola degli Orrori',description:'Una scuola infestata',ruleset:'hsc',
   createdAt:'2026-06-24T10:00:00Z'}]:[]}});
  });
 await page.route('**/vtt/campaign-invites',route=>route.fulfill({json:{invites:[{
  id:invite,campaignId:campaign,campaignName:'La scuola degli Orrori',ownerId:owner,
   ownerDisplayName:'Game Master QA',status,createdAt:'2026-12-12T18:00:00Z',read:status!=='pending',
 }]}}));
 await page.route('**/vtt/campaign-invites/respond',route=>{
  respondBody=JSON.parse(route.request().postData());
  status=respondBody.action==='accept'?'accepted':'declined';
  return route.fulfill({json:{invite:{id:invite,campaignId:campaign,
   campaignName:'La scuola degli Orrori',status}}});
 });
 await page.goto(`http://127.0.0.1:${address.port}/vtt/`,{waitUntil:'domcontentloaded'});
 await page.getByText('Invitato QA').first().waitFor();
 const bell=page.locator('button[data-notification-button]');
 await bell.waitFor();
  assert.equal(await bell.getAttribute('aria-label'),'Nuove Notifiche','unread invite marks the bell');
  assert.equal(await bell.locator('[data-notification-unread]').count(),1,'palette-aligned unread dot exists');
 await bell.click();
 const invitation=page.getByText('Game Master QA ti ha invitato nella campagna "La scuola degli Orrori"');
 await invitation.waitFor();
 const before=campaignReads;
 await page.getByRole('button',{name:'Accetta',exact:true}).click();
  await page.getByRole('button',{name:'Accetta',exact:true}).waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.querySelector('[data-notification-button]')?.getAttribute('aria-label')==='Notifiche');
 assert.deepEqual(respondBody,{id:invite,action:'accept'},'response carries only the invite and action');
  assert.ok(campaignReads>before,'accepting reloads the authorized campaign list');
  await page.getByRole('button',{name:'Accetta',exact:true}).waitFor({state:'hidden'});
  assert.equal(await page.getByText('Notifiche',{exact:true}).count(),0,'notification panel closes after accepting');
  await page.waitForFunction(()=>document.querySelector('[data-notification-unread]')===null);
  status='pending';
  await page.evaluate(()=>window.__emitNotificationChange());
  await page.waitForFunction(()=>document.querySelector('[data-notification-unread]')!==null);
  assert.equal(await bell.getAttribute('aria-label'),'Nuove Notifiche','new invite appears without page reload');
 assert.deepEqual(errors,[]);
 await page.screenshot({path:resolve(root,'../../.local/qa-account-invite-accepted.png')});
 console.log('ACCOUNT_INVITE_BROWSER_QA_OK');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>vite.httpServer.close(resolve));
}
