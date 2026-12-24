// Isolated browser acceptance: fake login responses, no real accounts.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from '../../aruba-vtt-pilot/node_modules/playwright-core/index.mjs';
const root=resolve(import.meta.dirname,'..');
const files={
 '/login':['index.trial.html','text/html'],
 '/auth-ui/app.mjs':['app.mjs','text/javascript'],
 '/auth-ui/flow.mjs':['flow.mjs','text/javascript'],
 '/auth-ui/styles.css':['styles.css','text/css'],
 '/vtt/assets/hg-paper141-decorations.mjs':['paper-decorations.mjs','text/javascript'],
};
const server=createServer((req,res)=>{
 const [name,type]=files[new URL(req.url,'http://localhost').pathname]??[];
 if(!name){res.writeHead(404);res.end();return;}
 let body=readFileSync(resolve(root,name));
 // Only the isolated HTTP fixture bypasses the production HTTPS assertion.
 if(name==='flow.mjs')body=Buffer.from(body.toString().replace(
  "parsed.protocol!=='https:'","!['https:','http:'].includes(parsed.protocol)"));
 res.writeHead(200,{'content-type':type});res.end(body);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--no-proxy-server'],
  executablePath:process.env.CHROME_PATH??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'});
 const page=await browser.newPage({ignoreHTTPSErrors:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/auth/login',route=>route.fulfill({
   status:403,contentType:'application/json',body:JSON.stringify({error:'Account momentaneamente bloccato'}),
 }));
 const url=`http://127.0.0.1:${server.address().port}/login`;
 await page.goto(url);
 await page.locator('#auth-overlay').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
 assert.equal(await page.locator('#login-form').getAttribute('hidden'),null);
 await page.locator('#login-form input[name="email"]').fill('blocked@fixture.invalid');
 await page.locator('#login-form input[name="password"]').fill('correct-password-fixture');
 await page.locator('#login-form button[type="submit"]').click();
 const dialog=page.getByRole('dialog',{name:'Account bloccato'});
 await dialog.waitFor();
 assert.equal(await dialog.getByText('admin@hollowgate.quest').getAttribute('href'),'mailto:admin@hollowgate.quest');
  assert.match(await dialog.textContent(),/temporaneamente bloccato/);
 await dialog.screenshot({path:resolve(root,'../../.local/qa-blocked-login.png')});
 await dialog.getByRole('button',{name:'Chiudi'}).click();
 await dialog.waitFor({state:'hidden'});
 await page.goto(url+'?oauth=blocked');
 await page.getByRole('dialog',{name:'Account bloccato'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('BLOCKED_LOGIN_BROWSER_QA_OK');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
