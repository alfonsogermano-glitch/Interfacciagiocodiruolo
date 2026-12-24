import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export async function exerciseNoteImageUpload(page,{store,noteId,parentId,campaignId}){
 const editor=page.locator('.tiptap-content').first();
 const uploadPath=`/vtt/campaigns/${campaignId}/notes/${noteId}/images`;
 const uploads=()=>store.requests.filter(r=>r.path===uploadPath&&r.method==='POST');
 const source=Buffer.from(await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=2400;c.height=1800;
  const ctx=c.getContext('2d');ctx.fillStyle='#243b55';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='#fff';ctx.font='90px sans-serif';ctx.fillText('Immagine locale Note QA',80,200);
  return c.toDataURL('image/png').split(',')[1];
 }),'base64');
 const open=async()=>{
  await editor.click();await editor.press('Control+End');await editor.press('Enter');await editor.pressSequentially('/');
  await page.getByRole('menu',{name:'Comandi Nota'}).getByRole('menuitem',{name:'Immagine',exact:true}).click();
  await page.locator('[data-note-contextual-picker]').getByRole('tab',{name:'Da file',exact:true}).click();
  return page.locator('[data-native-note-image-picker]');
 };
 let panel=await open();
 const before=uploads().length;
 const outerPicker=page.locator('[data-note-contextual-picker]');
 await outerPicker.getByRole('tab',{name:'Da URL',exact:true}).click();
 await outerPicker.getByPlaceholder('https://…').fill('file:///C:/private-local-source.png');
 await outerPicker.getByRole('button',{name:'Inserisci',exact:true}).click();
 await outerPicker.getByRole('alert').waitFor();
 assert.equal(uploads().length,before,'A local file path must not be inserted as a shared image URL');
 await outerPicker.getByRole('tab',{name:'Da file',exact:true}).click();
  store.rejectNextImageUpload=true;
  await panel.getByLabel('File immagine per la nota').setInputFiles({name:'source.png',mimeType:'image/png',buffer:source});
  await panel.getByRole('alert').waitFor();
  assert.ok((await panel.getByRole('alert').innerText()).includes('Quota immagini'));
  assert.equal(store.noteImages.size,0);
  assert.equal(await panel.getByRole('img').count(),0,'No preview or confirmation screen after file selection');
  assert.equal(uploads().length,before+1,'Selecting a valid file must start the upload directly');
  await panel.getByRole('button',{name:'Riprova inserimento',exact:true}).click();
 const srcPrefix=`/vtt/campaigns/${campaignId}/note-images/`;
 await page.waitForFunction(prefix=>{
  const img=document.querySelector('.tiptap-content img[src^="'+prefix+'"]');
  return img?.naturalWidth>0;
 },srcPrefix);
 const image=editor.locator('img[src^="'+srcPrefix+'"]').first();
 const src=await image.getAttribute('src');
 assert.equal(await image.evaluate(el=>el.naturalWidth),1600);
 const payload=uploads().at(-1).body;
 assert.deepEqual(Object.keys(payload).sort(),['dataBase64','mimeType']);
 assert.equal(payload.mimeType,'image/webp');assert.ok(Buffer.from(payload.dataBase64,'base64').length<=524288);
 assert.ok(Buffer.from(payload.dataBase64,'base64').length<source.length);
 assert.equal(JSON.stringify(payload).includes('source.png'),false,'No filename, local path or original copy may be persisted');
 if(!JSON.stringify(store.notes.find(n=>n.id===noteId)?.contentRich).includes(src))
  await page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/'+noteId)&&
   JSON.stringify(r.request().postDataJSON()?.contentRich).includes(src));
 // Selecting the SAME source again must reuse the canonical server blob.
  panel=await open();
  await panel.getByLabel('File immagine per la nota').setInputFiles({name:'renamed-source.png',mimeType:'image/png',buffer:source});
 await page.waitForFunction(prefix=>document.querySelectorAll('.tiptap-content img[src^="'+prefix+'"]').length===2,srcPrefix);
 assert.equal(store.noteImages.size,1,'Repeated source must not store another canonical blob');
 // Browser/source files are no longer needed: reopen only from server bytes.
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Network.clearBrowserCache');await cdp.detach();
 await page.getByRole('button',{name:'Note',exact:true}).click();
 await page.locator('[data-note-split-panel]').waitFor({state:'detached'});
 await page.getByRole('button',{name:'Note',exact:true}).click();
 await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
 await page.waitForFunction(prefix=>[...document.querySelectorAll('.tiptap-content img[src^="'+prefix+'"]')].every(img=>img.naturalWidth>0)&&
  document.querySelectorAll('.tiptap-content img[src^="'+prefix+'"]').length===2,srcPrefix);
 const otherSource=Buffer.from(await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=40;c.height=40;
  const ctx=c.getContext('2d');ctx.fillStyle='#b10a50';ctx.fillRect(0,0,40,40);
  return c.toDataURL('image/png').split(',')[1];
 }),'base64');
  panel=await open();
  store.imageUploadBarrier=new Promise(resolve=>{store.finishImageUpload=resolve;});
  const uploadStarted=page.waitForRequest(r=>r.method()==='POST'&&new URL(r.url()).pathname===uploadPath);
  await panel.getByLabel('File immagine per la nota').setInputFiles({name:'cancel-after-upload.png',mimeType:'image/png',buffer:otherSource});
  await uploadStarted;
 await panel.getByRole('status').waitFor();
 await page.locator('[data-note-contextual-picker]').getByRole('tab',{name:'Da URL',exact:true}).click();
 await panel.waitFor({state:'detached'});
 const released=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().startsWith(new URL(uploadPath,page.url()).href+'/'));
 store.finishImageUpload();
 await released;
  assert.equal(store.noteImages.size,1,'Closing an upload must release its unreferenced blob, not the shared image');
  await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
   await exerciseImageActions(page,{editor,store,srcPrefix,parentId});
  console.log('NOTE_IMAGE_BROWSER_OK: direct optimized insertion, quota refusal/retry, optimized-only upload, dedup, cache clear/reopen, late cancellation, download/copy/delete/Undo.');
 }
async function exerciseImageActions(page,{editor,store,srcPrefix,parentId}){
 const typography=await page.evaluate(()=>{
  const host=document.createElement('div');
  host.className='aruba-character-sheet';
  host.innerHTML='<button class="text-xs">Note</button><button class="text-sm">Campagna</button>';
  document.body.appendChild(host);
  try{return [...host.children].map(el=>getComputedStyle(el).fontSize);}
  finally{host.remove();}
 });
 assert.deepEqual(typography,['12px','14px'],'Original utility sizes must beat legacy font:inherit resets');
 const images=editor.locator('img[src^="'+srcPrefix+'"]');
 const menu=page.getByRole('menu',{name:'Menu immagine',exact:true});
 // Right-click must expose deletion even before the Note enters typing mode.
 await page.getByRole('button',{name:'Note',exact:true}).click();
 await page.locator('[data-note-split-panel]').waitFor({state:'detached'});
 await page.getByRole('button',{name:'Note',exact:true}).click();
 await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
 await images.first().waitFor();
 await images.first().click({button:'right'});
 await menu.getByRole('menuitem',{name:'Elimina immagine',exact:true}).waitFor({state:'visible'});
 await menu.getByRole('menuitem',{name:'Elimina immagine',exact:true}).click();
 await page.locator('[data-note-image-confirm]').getByRole('button',{name:'Annulla',exact:true}).click();
 await menu.getByRole('menuitem',{name:'Elimina immagine',exact:true}).waitFor({state:'visible'});
 await page.keyboard.press('Escape');
 await images.first().click();
 assert.equal(await menu.count(),0,'Left-click only selects the image');
 await images.first().click({button:'right'});
 await menu.waitFor();
 store.rejectImageReads=true;
 await menu.getByRole('menuitem',{name:'Scarica immagine',exact:true}).click();
 await menu.getByRole('alert').waitFor();
 assert.match(await menu.getByRole('alert').innerText(),/non più autorizzato/);
 store.rejectImageReads=false;
 const downloadEvent=page.waitForEvent('download');
 await menu.getByRole('menuitem',{name:'Scarica immagine',exact:true}).click();
 const download=await downloadEvent;
 assert.equal(download.suggestedFilename(),'immagine-nota.png');
 const downloaded=await readFile(await download.path());
 assert.ok(downloaded.subarray(0,4).equals(Buffer.from([0x89,0x50,0x4e,0x47])),'classic PNG download, not .webp');
 await menu.waitFor({state:'detached'});
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await images.first().click({button:'right'});
 await menu.getByRole('menuitem',{name:'Copia immagine',exact:true}).click();
 await menu.waitFor({state:'detached'});
 const copied=await page.evaluate(async()=>{
  const items=await navigator.clipboard.read();const item=items.find(i=>i.types.includes('image/png'));
  if(!item)return null;const blob=await item.getType('image/png');
  const image=await createImageBitmap(blob);const dimensions=[image.width,image.height];image.close();return dimensions;
 });
 assert.deepEqual(copied,[1600,1200],'Copy must put real image pixels in the clipboard, not the image URL');
 await images.last().click({button:'right'});
 const removeItem=menu.getByRole('menuitem',{name:'Elimina immagine',exact:true});
 assert.equal(await removeItem.evaluate(el=>getComputedStyle(el).color),'rgb(252, 165, 165)');
 await removeItem.click();
 await page.locator('[data-note-image-confirm]').getByRole('button',{name:'Annulla',exact:true}).click();
 await removeItem.waitFor({state:'visible'});
 assert.equal(await images.count(),2,'Cancel must preserve both images');
 await removeItem.click();
 await page.locator('[data-note-image-confirm]').getByRole('button',{name:'Annulla',exact:true}).click();
 await removeItem.waitFor({state:'visible'});
 await removeItem.click();
 await page.getByRole('button',{name:'Elimina immagine',exact:true}).click();
 await page.waitForFunction(prefix=>document.querySelectorAll('.tiptap-content img[src^="'+prefix+'"]').length===1,srcPrefix);
 assert.equal(store.noteImages.size,1,'Deleting one document image must keep the shared server blob');
 await editor.press('Control+z');
 await page.waitForFunction(prefix=>document.querySelectorAll('.tiptap-content img[src^="'+prefix+'"]').length===2,srcPrefix);
 await images.last().click();
 await editor.press('Delete');
 const confirmation=page.locator('[data-note-image-confirm]');
 await confirmation.getByRole('button',{name:'Annulla',exact:true}).click();
 await menu.getByRole('menuitem',{name:'Elimina immagine',exact:true}).waitFor({state:'visible'});
 assert.equal(await images.count(),2,'Cancel after Delete must keep the selected image and the menu action');
}
