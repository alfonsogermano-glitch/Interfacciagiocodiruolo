import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const {chromium}=await import(process.env.HG_PLAYWRIGHT_MODULE?
 pathToFileURL(process.env.HG_PLAYWRIGHT_MODULE).href:'playwright-core');

const id=n=>'e9600000-0000-4000-8000-'+String(n).padStart(12,'0');
const [gm,player,campaign,character,premade]=[1,2,3,4,5].map(id);
let playerOnline=false;
let directoryCalls=0;
const streams=new Set();
let characterName='Investigatrice QA';
const presence=()=>({participants:[{id:gm,name:'GM QA',isGm:true,isOnline:true},
 {id:player,name:'Giocatrice QA',isGm:false,isOnline:playerOnline}]});
const push=(type='presence')=>{
 for(const response of streams)response.write(`event: ${type}\ndata: ${JSON.stringify(type==='presence'?presence():{})}\n\n`);
};
const root=resolve('deploy/aruba/dist/vtt-pilot');
const server=createServer(async(req,res)=>{
 if(req.url?.includes('/chat/presence-stream')){
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});
  streams.add(res);res.on('close',()=>streams.delete(res));
  res.write(`event: presence\ndata: ${JSON.stringify(presence())}\n\n`);return;
 }
 try{
  const url=new URL(req.url,'http://localhost');
  const file=resolve(root,url.pathname==='/vtt/'?'index.html':url.pathname.replace(/^\/vtt\//,''));
  if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  const bytes=await readFile(file);
  res.writeHead(200,{'content-type':({'.js':'text/javascript','.css':'text/css','.html':'text/html',
   '.png':'image/png','.svg':'image/svg+xml'})[extname(file)]??'application/octet-stream'});
  res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
server.listen(4189,'127.0.0.1');await once(server,'listening');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:900}});
 const errors=[];
 page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
 await page.route('**/vtt/**',route=>{
  const url=new URL(route.request().url()),path=url.pathname;
   if(path==='/vtt/'||path.startsWith('/vtt/assets/')||path.endsWith('/presence-stream')||/\.(png|svg|webp|gif)$/.test(path))return route.continue();
  const rw={read:true,write:true},ro={read:true,write:false};
  let value;
  if(path==='/vtt/bootstrap')value={backend:'aruba-staging',
   user:{id:gm,email:'gm@example.invalid',displayName:'GM QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,characterAvailability:rw,characterAssignments:rw,
    campaignRoster:ro,playerCharacters:ro,characterClaims:rw,visualAssets:rw,campaignChat:rw,gameSession:false}};
  else if(path==='/vtt/campaigns')value={campaigns:[{id:campaign,ownerId:gm,name:'Campagna presenza',
   description:'',ruleset:'hsc',createdAt:'2026-12-01T10:00:00Z'}]};
  else if(path==='/vtt/player-campaigns')value={campaigns:[]};
  else if(path===`/vtt/campaigns/${campaign}/roster`)value={members:[
   {userId:gm,displayName:'GM QA',role:'gm'},
   {userId:player,displayName:'Giocatrice QA',role:'player'}]};
  else if(path==='/vtt/characters')value={characters:[{id:character,campaignId:campaign,ownerId:gm,
    name:characterName,status:'active',sheetData:{}},
   {id:premade,campaignId:campaign,ownerId:gm,name:'Precompilato non assegnato QA',status:'active',sheetData:{}}]};
  else if(path==='/vtt/character-availability')value={characters:[{id:character,availableForPlayers:true},{id:premade,availableForPlayers:true}]};
  else if(path==='/vtt/character-assignments')value={assignments:[{characterId:character,playerId:player}]};
  else if(path==='/vtt/owned-character-claims')value={claims:[]};
  else if(path===`/vtt/campaigns/${campaign}/chat/participants`){
   directoryCalls++;
   value={participants:[{id:gm,name:'GM QA',isGm:true,isOnline:true},
    {id:player,name:'Giocatrice QA',isGm:false,isOnline:playerOnline}]};
  }else if(path===`/vtt/campaigns/${campaign}/characters/${character}/portrait`)
   return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  else return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(value)});
 });
 await page.goto('http://127.0.0.1:4189/vtt/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 const campaignCard=page.locator(`[data-campaign-id="${campaign}"].aruba-campaign-card`);
 await campaignCard.getByRole('button',{name:'Menu campagna Campagna presenza'}).click();
 await page.getByRole('menuitem',{name:'Impostazioni Campagna'}).click();
 await page.getByRole('form',{name:'Modifica campagna'}).waitFor();
 await page.getByRole('button',{name:'Annulla',exact:true}).click();
 assert.equal(await page.locator('.selected-campaign').count(),0);
 await campaignCard.getByRole('status',{name:'Offline'}).waitFor();
 assert.equal(await campaignCard.getByText('Precompilato non assegnato QA',{exact:true}).count(),0);
  playerOnline=true;
  push();
 await campaignCard.getByRole('status',{name:'Dentro la campagna'}).waitFor({timeout:9000});
  playerOnline=false;
  push();
 await campaignCard.getByRole('status',{name:'Offline'}).waitFor({timeout:9000});
 await page.getByRole('button',{name:'Apri campagna'}).click();
 await page.locator('.aruba-campaign-home').waitFor();
 await page.locator('.aruba-campaign-home').waitFor();
 const characterCard=page.locator(`[data-campaign-character-id="${character}"]`);
 await characterCard.getByRole('status',{name:'Offline'}).waitFor();
  assert.equal(directoryCalls,0,'healthy presence uses stream, not directory polling');
  playerOnline=true;
  push();
 await characterCard.getByRole('status',{name:'Dentro la campagna'}).waitFor({timeout:9000});
  playerOnline=false;
  push();
 await characterCard.getByRole('status',{name:'Offline'}).waitFor({timeout:9000});
  characterName='Investigatrice aggiornata QA';
  push('campaign-changed');
  await characterCard.getByRole('heading',{name:characterName,exact:true}).waitFor();
  await page.getByRole('button',{name:'Campagne',exact:true}).click();
  await page.getByRole('button',{name:characterName}).click();
 const row=page.locator(`[data-campaign-member-id="${player}"]`);
 await row.getByRole('status',{name:'Offline'}).first().waitFor();
  playerOnline=true;
  push();
 await row.getByRole('status',{name:'Dentro la campagna'}).first().waitFor({timeout:9000});
 assert.deepEqual(errors,[]);
 console.log('CAMPAIGN_ONLINE_INDICATORS_BROWSER_OK');
}finally{
 await browser.close();
 for(const response of streams)response.end();
 server.closeAllConnections();
 await new Promise(resolve=>server.close(resolve));
}
