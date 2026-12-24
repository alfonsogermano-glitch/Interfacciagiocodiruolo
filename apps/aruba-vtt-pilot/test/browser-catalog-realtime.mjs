// Actual built catalog UI and real EventSource, with synthetic catalog data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.HG_PLAYWRIGHT_MODULE?
 pathToFileURL(process.env.HG_PLAYWRIGHT_MODULE).href:'playwright-core');
const owner='a8600000-0000-4000-8000-000000000001';
const id='a8600000-0000-4000-8000-000000000002';
const root=resolve('deploy/aruba/dist/vtt-pilot'),streams=new Set();
const items={characters:[],npcs:[],monsters:[]};
let logical=[],custody=[],reads=0;
const json=(response,data)=>{response.writeHead(200,{'content-type':'application/json'});response.end(JSON.stringify(data));};
const push=()=>{for(const response of streams)response.write('event: catalog-changed\ndata: {}\n\n');};
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/vtt/catalog/events'){
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});
  streams.add(res);res.on('close',()=>streams.delete(res));
  res.write('event: catalog-changed\ndata: {}\n\n');return;
 }
 if(path==='/vtt/bootstrap'){
  const rw={read:true,write:true};
  return json(res,{backend:'aruba-staging',user:{id:owner,email:'qa@fixture.invalid',displayName:'QA',role:'standard'},
   capabilities:{campaigns:rw,characters:rw,logicalCharacters:rw,logicalCharacterCatalog:rw,nativeCatalog:rw,gameSession:false}});
 }
 if(path==='/vtt/campaigns'||path==='/vtt/player-campaigns')return json(res,{campaigns:[]});
 if(path==='/vtt/catalog/logical-characters'){reads++;return json(res,{characters:logical,nextCursor:null});}
 if(path===`/vtt/catalog/logical-characters/${id}/duplicate`&&req.method==='POST'){
  const copy={...logical[0],id:'a8600000-0000-4000-8000-000000000003',name:'Copia personale QA',
   ownerId:owner,logicalOwnerId:owner,originalOwnerId:null,campaignId:null,claimableOrigin:false,
   availableForPlayers:false,revision:1};
  logical.push(copy);return json(res,{character:copy});
 }
 if(path==='/vtt/catalog/claimed-custody')return json(res,{characters:custody});
 if(path===`/vtt/catalog/claimed-custody/${id}/reclaim`&&req.method==='POST'){
  const original=custody[0];
  logical=[{...original,logicalOwnerId:owner,catalogCustodian:false,requestedBy:undefined,requestedByName:undefined,
   revision:original.revision+1,availableForPlayers:true}];
  custody=[];push();return json(res,{character:logical[0]});
 }
 const native=/^\/vtt\/catalog\/native\/(characters|npcs|monsters)$/.exec(path);
 if(native){reads++;return json(res,{items:items[native[1]],nextCursor:null});}
 try{
  const file=resolve(root,path==='/vtt/'?'index.html':path.replace(/^\/vtt\//,''));
  if(!file.startsWith(root+sep)){res.writeHead(404);res.end();return;}
  const bytes=await readFile(file);
  res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.css':'text/css',
   '.png':'image/png','.svg':'image/svg+xml'})[extname(file)]??'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const browser=await chromium.launch({channel:'chrome',headless:true});
const date='2026-12-06T12:00:00Z';
const entry=kind=>({id,kind,ownerId:owner,name:`Realtime ${kind}`,campaignId:null,ruleset:'hsc',
 status:'active',revision:1,data:{},media:[],createdAt:date,updatedAt:date});
try{
 const pages=await Promise.all([browser.newPage(),browser.newPage()]);
 const errors=[];pages.forEach(page=>page.on('pageerror',error=>errors.push(error.message)));
 for(const page of pages){
  await page.goto(`http://127.0.0.1:${server.address().port}/vtt/`);
  await page.getByRole('button',{name:'Personaggi',exact:true}).click();
  await page.getByRole('button',{name:'Nuovo personaggio',exact:true}).waitFor();
 }
 for(const [kind,label] of [['characters','Personaggi'],['npcs','PNG'],['monsters','Mostri']]){
  for(const page of pages)await page.getByRole('button',{name:label,exact:true}).last().click();
  items[kind]=[entry(kind)];push();
  for(const page of pages)await page.getByRole('heading',{name:`Realtime ${kind}`,exact:true}).waitFor();
  items[kind]=[];push();
  for(const page of pages)await page.getByRole('heading',{name:`Realtime ${kind}`,exact:true}).waitFor({state:'detached'});
 }
 // Claim/release changes the logical catalog without transferring physical ownership.
 for(const page of pages)await page.getByRole('button',{name:'Personaggi',exact:true}).last().click();
 logical=[{id,ownerId:'a8600000-0000-4000-8000-000000000099',logicalOwnerId:owner,
  originalOwnerId:'a8600000-0000-4000-8000-000000000099',name:'Claim realtime',campaignId:null,ruleset:'hsc',
  status:'active',revision:1,sheetData:{},claimableOrigin:true,availableForPlayers:false,createdAt:date,updatedAt:date}];
 push();
 for(const page of pages){
  try{await page.getByRole('heading',{name:'Claim realtime',exact:true}).waitFor({timeout:8000});}
  catch(error){console.error(JSON.stringify({errors,text:await page.locator('body').innerText()},null,2));throw error;}
 }
 await pages[0].locator('[data-menu-dots="true"]').first().click();
 await pages[0].getByText('Duplica',{exact:true}).click();
 const copyHeading=pages[0].getByRole('heading',{name:'Copia personale QA',exact:true});
 await copyHeading.waitFor();
 const copyCard=copyHeading.locator('xpath=ancestor::div[.//button[@data-menu-dots="true"]][1]');
 await copyCard.locator('[data-menu-dots="true"]').click();
 assert.equal(await pages[0].getByText('Rilascia al GM',{exact:true}).count(),0);
 await pages[0].getByText('Elimina',{exact:true}).waitFor();
 await pages[0].keyboard.press('Escape');
 logical=[];push();
 for(const page of pages)await page.getByRole('heading',{name:'Claim realtime',exact:true}).waitFor({state:'detached'});
 custody=[{id,ownerId:owner,logicalOwnerId:'a8600000-0000-4000-8000-000000000099',
  originalOwnerId:owner,name:'Originale GM richiesto',campaignId:null,ruleset:'hsc',
  status:'active',revision:3,sheetData:{description:'Descrizione originale conservata'},claimableOrigin:true,availableForPlayers:false,
  catalogCustodian:true,requestedBy:'a8600000-0000-4000-8000-000000000099',requestedByName:'Giocatrice QA',
  createdAt:date,updatedAt:date}];push();
 for(const page of pages){
  await page.getByRole('button',{name:'Richiesto da Giocatrice QA',exact:true}).waitFor();
  await page.getByText('Descrizione originale conservata',{exact:true}).waitFor();
 }
 await pages[0].getByRole('button',{name:'Richiesto da Giocatrice QA',exact:true}).hover();
 const tooltip=pages[0].getByRole('tooltip').filter({hasText:'Richiesto da Giocatrice QA'});
 await tooltip.waitFor();
 const overlap=await pages[0].evaluate(()=>{
  const tip=document.querySelector('[role="tooltip"]');
  // pointer-events:none is correct for a tooltip but excludes it from hit
  // testing. Probe stacking with hit testing temporarily enabled.
  const pointerEvents=tip.style.pointerEvents;
  tip.style.pointerEvents='auto';
  const box=tip.getBoundingClientRect();
  const points=[[.5,.5],[.5,.1],[.5,.9]].map(([x,y])=>{
   const node=document.elementFromPoint(box.x+box.width*x,box.y+box.height*y);
   return {point:[x,y],covered:!(node===tip||tip.contains(node)),by:node?.closest('h3')?.textContent??node?.className?.toString().slice(0,80)};
  });
  tip.style.pointerEvents=pointerEvents;
  return {portaled:tip.parentElement===document.body,placement:tip.dataset.placement,
   background:getComputedStyle(tip).backgroundColor,
   position:getComputedStyle(tip).position,zIndex:getComputedStyle(tip).zIndex,
   rect:{x:box.x,y:box.y,w:box.width,h:box.height},points};
 });
 assert.equal(overlap.portaled,true,'tooltip must escape the card overflow');
 assert.equal(overlap.position,'fixed');
 assert.equal(overlap.placement,'bottom');
 assert.notEqual(overlap.background,'rgba(0, 0, 0, 0)','tooltip must keep its themed background');
 assert.ok(overlap.points.every(point=>!point.covered),'tooltip is covered: '+JSON.stringify(overlap));
 await pages[0].locator('[data-menu-dots="true"]').first().click();
 await pages[0].getByText('Riprendi personaggio',{exact:true}).click();
 await pages[0].getByRole('button',{name:'Riprendi personaggio',exact:true}).click();
 await pages[0].getByRole('button',{name:'Richiesto da Giocatrice QA',exact:true}).waitFor({state:'detached'});
 await pages[0].getByRole('heading',{name:'Originale GM richiesto',exact:true}).waitFor();
 assert.ok(reads>0);assert.deepEqual(errors,[]);
 console.log('CATALOG_REALTIME_BROWSER_OK: two pages, lists, claimant personal duplicate menu, retained GM original and reclaim confirmation');
}finally{
 await browser.close();for(const response of streams)response.end();
 server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
