import assert from 'node:assert/strict';
export async function exerciseNoteImageMap(page,{base,store,campaignId,userId,parentId,noteId}){
 const image=[...store.noteImages.values()][0];
 assert.ok(image,'Upload scenario must provide a real optimized raster');
 const src=`/vtt/campaigns/${campaignId}/note-images/${image.id}/content`;
 const common={scope:'gm',position:0,visibility:'private',folderId:null,creatorId:userId,editorOwnerId:userId,
  titleIcon:null,tabOrder:null,updatedAt:'2026-11-27T15:00:00.000Z'};
 store.notes.push({...common,id:parentId,title:'Nota privata per mappa',parentId:null,contentRich:{type:'doc',content:[]}},
  {...common,id:noteId,title:'Immagine da condividere',parentId,
   contentRich:{type:'doc',content:[{type:'image',attrs:{src}},{type:'paragraph'}]}});
 const chapter='60000000-0000-4000-8000-000000000001';
 store.documents.set('session-map-placements',{[chapter]:{x:0,y:0,width:1600,height:1000,locked:true}});
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna',exact:true}).click();
 await page.getByRole('button',{name:'Entra nella campagna',exact:true}).click();
 await page.getByRole('button',{name:'Menu campagna',exact:true}).click();
 await page.getByRole('menuitem',{name:'Gestione campagna',exact:true}).click();
 await page.getByRole('button',{name:'Mappa legacy',exact:true}).click();
 const viewport=page.locator('[data-map-viewport]');
 await viewport.waitFor().catch(async error=>{
  console.error('NOTE_IMAGE_MAP_STATE',JSON.stringify({body:(await page.locator('body').innerText()).slice(-6000),
   requests:store.requests.slice(-15),documents:[...store.documents]}));throw error;
 });
 await page.locator('[data-session-map-loading]').waitFor({state:'detached'});
 await page.getByRole('button',{name:'Note',exact:true}).click();
 await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
 const noteImage=page.locator('.tiptap-content img[src="'+src+'"]');
 await noteImage.waitFor();
 await noteImage.evaluate(el=>el.decode());
 const count=store.noteImages.size;
 const mapWrite=page.waitForRequest(r=>r.method()==='PUT'&&
  r.url().endsWith('/documents/session-map-drawings')&&r.postData()?.includes('"kind":"image"'));
 await noteImage.dragTo(viewport,{sourcePosition:{x:40,y:40},targetPosition:{x:120,y:350}});
 await mapWrite;
 const graphic=viewport.locator('[data-map-note-image] image');
 await graphic.waitFor();
 assert.equal(store.noteImages.size,count,'Map sharing must not upload/copy the binary again');
 const rows=store.documents.get('session-map-drawings')[chapter];
 assert.equal(rows.length,1);assert.equal(rows[0].kind,'image');assert.equal(rows[0].visible,true);
 assert.equal(rows[0].imageSrc,`/vtt/campaigns/${campaignId}/map-note-images/${image.id}/content`);
 assert.equal(store.notes.find(n=>n.id===parentId).visibility,'private');
 assert.equal(store.notes.find(n=>n.id===parentId).scope,'gm');
 await page.getByRole('button',{name:'Note',exact:true}).click();
 // Existing free-drawing transforms must operate on the image object itself.
 const before={...rows[0]};
 const box=await graphic.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x+box.width/2+60,box.y+box.height/2+40,{steps:8});await page.mouse.up();
 const getImage=()=>store.documents.get('session-map-drawings')?.[chapter]?.[0];
 if(getImage()?.x===before.x&&getImage()?.y===before.y)
  await page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/documents/session-map-drawings')&&
   (r.request().postDataJSON()?.value?.[chapter]?.[0]?.x!==before.x||r.request().postDataJSON()?.value?.[chapter]?.[0]?.y!==before.y));
 assert.ok(getImage().x!==before.x||getImage().y!==before.y,'Image must move as a free object, not pan the background');
 await graphic.click({button:'right'});
 await viewport.getByRole('button',{name:'Resize',exact:true}).click();
 const handle=viewport.locator('[data-map-drawing-resize="nw"]');
 await handle.waitFor();
 const beforeResize={...getImage()},corner=await handle.boundingBox();
 const resized=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/documents/session-map-drawings')&&
  r.request().postDataJSON()?.value?.[chapter]?.[0]?.width!==beforeResize.width);
 await page.mouse.move(corner.x+corner.width/2,corner.y+corner.height/2);
 await page.mouse.down();await page.mouse.move(corner.x+corner.width/2-50,corner.y+corner.height/2-30,{steps:8});await page.mouse.up();
 await resized.catch(async error=>{
  console.error('MAP_IMAGE_RESIZE_STATE',JSON.stringify({beforeResize,after:getImage(),corner,
   hit:await page.evaluate(p=>document.elementFromPoint(p.x+p.width/2,p.y+p.height/2)?.outerHTML.slice(0,500),corner),
   requests:store.requests.slice(-5)}));throw error;
 });
 assert.ok(getImage().width!==beforeResize.width,'Image must resize with persisted geometry');
 // Remount from persisted documents without the private source Note.
 store.notes=[];
 await page.reload({waitUntil:'domcontentloaded'});
 // Navigation is not persisted: enter the map via campaign management again.
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna',exact:true}).click();
 await page.getByRole('button',{name:'Entra nella campagna',exact:true}).click();
 await page.getByRole('button',{name:'Menu campagna',exact:true}).click();
 await page.getByRole('menuitem',{name:'Gestione campagna',exact:true}).click();
 await page.getByRole('button',{name:'Mappa legacy',exact:true}).click();
 await page.locator('[data-map-note-image] image').waitFor();
 assert.equal(store.noteImages.size,count);
 console.log('NOTE_IMAGE_MAP_BROWSER_OK: real native drag, free visible image, persisted movement/resize, remount without source Note and no binary duplication.');
}
