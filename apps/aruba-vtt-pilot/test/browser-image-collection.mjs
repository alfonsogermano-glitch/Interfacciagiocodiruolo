import {build} from 'esbuild';
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const result=await build({stdin:{contents:`
 import React from 'react';import {createRoot} from 'react-dom/client';
 import {ArubaImageCollection} from './apps/aruba-vtt-pilot/src/ArubaImageCollection';
 function App(){const [images,setImages]=React.useState([
  {id:'used',name:'Copertina QA',usage:['Copertina campagna'],confirmation:'one',imageDataUrl:''},
  {id:'unused',name:'Libera QA',usage:[],confirmation:'two',imageDataUrl:''}]);
 return <ArubaImageCollection images={images} campaignName="La scuola degli Orrori" onClose={()=>{window.collectionClosed=true}}
 onSelect={()=>{window.selected=true}}
 onDelete={async image=>{window.deleted=image.id;setImages(old=>old.filter(x=>x.id!==image.id));}}/>}
 createRoot(document.getElementById('root')).render(<App/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,jsx:'automatic',
 alias:{react:resolve('apps/aruba-vtt-pilot/node_modules/react'),
 'react-dom':resolve('apps/aruba-vtt-pilot/node_modules/react-dom')}});
const html=`<html><body><div id="root"></div><script>${result.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></body></html>`;
const server=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'Elimina Copertina QA',exact:true}).click();
 await page.getByRole('alertdialog').waitFor();
 assert.match(await page.getByRole('alertdialog').innerText(),/spazio vuoto o l’immagine predefinita/);
 assert.equal(await page.evaluate(()=>window.deleted),undefined);
 await page.getByRole('button',{name:'Annulla',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.deleted),undefined);
 await page.getByRole('button',{name:'Elimina Libera QA',exact:true}).click();
 assert.match(await page.getByRole('alertdialog').innerText(),/non risulta utilizzata/);
 await page.getByRole('button',{name:'Elimina definitivamente',exact:true}).click();
 await page.getByRole('button',{name:'Elimina Libera QA',exact:true}).waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>window.deleted),'unused');
 assert.equal(await page.evaluate(()=>window.selected),undefined);
 assert.equal(await page.evaluate(()=>window.collectionClosed),undefined);
 await page.getByRole('dialog',{name:'Raccolta immagini'}).waitFor();
 await page.getByLabel('In uso nella campagna: La scuola degli Orrori.').hover();
 assert.equal((await page.locator('[data-slot=tooltip-content]').innerText()).trim().split('\n')[0],
  'In uso nella campagna: La scuola degli Orrori.');
 const tile=page.locator('.aruba-collection-tile').first();
 assert.equal(await tile.locator('[aria-label="In uso nella campagna: La scuola degli Orrori."]').count(),1);
 await page.getByRole('button',{name:'Elimina Copertina QA',exact:true}).hover();
 assert.equal(await tile.locator('[aria-label="Elimina Copertina QA"]').count(),1);
 const tipStyle=await page.locator('[data-slot=tooltip-content]').evaluate(el=>{
  const s=getComputedStyle(el);return {color:s.color,background:s.backgroundColor};});
 assert.equal(tipStyle.color,'rgb(248, 113, 113)');
 assert.equal(tipStyle.background,'rgb(32, 32, 32)');
 assert.deepEqual(errors,[]);
 console.log('IMAGE_COLLECTION_BROWSER_OK: used and unused disclaimers, cancel, explicit delete, no accidental selection');
}finally{await browser.close();await new Promise(r=>server.close(r));}
