import {resolve} from 'node:path';
import {preview} from 'vite';
import {chromium} from 'playwright-core';
const root=resolve(import.meta.dirname,'..');
const id=n=>'e9800000-0000-4000-8000-'+String(n).padStart(12,'0');
const [user,campaign,invite,owner]=[1,2,3,4].map(id);
const vite=await preview({configFile:resolve(root,'vite.config.mjs'),preview:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 const address=vite.httpServer.address();
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.CHROME_PATH??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 page.on('console',message=>console.log('CONSOLE',message.type(),message.text()));
 page.on('pageerror',error=>console.log('PAGEERROR',error.message));
 await page.route('**/vtt/bootstrap',route=>route.fulfill({json:{backend:'aruba-staging',
  user:{id:user,email:'invitato@example.invalid',displayName:'Invitato QA',role:'standard'},
  capabilities:{campaigns:{read:true,write:true},characters:{read:false,write:false},
   campaignInvites:{read:true,write:true},campaignInviteNotifications:{read:true,write:true},gameSession:false}}}));
 await page.route('**/vtt/campaigns',route=>route.fulfill({json:{campaigns:[]}}));
 await page.route('**/vtt/campaign-invites',route=>{console.log('LIST CALLED');return route.fulfill({json:{invites:[{id:invite,campaignId:campaign,campaignName:'La scuola degli Orrori',ownerId:owner,ownerDisplayName:'Game Master QA',status:'pending',createdAt:'2026-12-12T18:00:00Z',read:false}]}});});
 await page.route('**/vtt/campaign-invites/respond',route=>route.fulfill({json:{invite:{id:invite,campaignId:campaign,campaignName:'La scuola degli Orrori',status:'accepted'}}}));
 await page.goto(`http://127.0.0.1:${address.port}/vtt/`,{waitUntil:'domcontentloaded'});
 await page.getByText('Invitato QA').first().waitFor();
 const bell=page.locator('button[data-notification-button]');
 await bell.waitFor();
 console.log('ARIA',await bell.getAttribute('aria-label'));
 await bell.click();
 await page.waitForTimeout(800);
 const text=await page.evaluate(()=>document.body.innerText.slice(0,800));
 console.log('BODY',JSON.stringify(text));
}finally{if(browser)await browser.close();await new Promise(resolve=>vite.httpServer.close(resolve));}
