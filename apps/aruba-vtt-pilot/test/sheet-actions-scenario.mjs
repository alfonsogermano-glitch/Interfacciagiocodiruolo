import assert from 'node:assert/strict';

// Exercises original EntityTabBar + TipTap, not a surrogate form.
export async function exerciseSheetActions(page,store,{campaign,characterId}){
 const split=page.locator('[data-session-sheets-split]');
 for(const [kind,label] of [
  ['pg','Apri scheda di Mara di prova'],
  ['npcs','Apri scheda PNG di Custode prova'],
  ['monsters','Apri scheda Mostro di Bestia prova'],
 ]){
  await split.getByRole('button',{name:label,exact:true}).click();
  const detail=split.locator('[data-session-sheet-detail="'+kind+'"]');
  if(kind==='pg'){
   await split.getByLabel('Azioni di Mara di prova').locator('[data-menu-dots]').click();
   await page.getByRole('button',{name:'Rinomina',exact:true}).click();
   const name=detail.getByRole('textbox',{name:'Nome personaggio',exact:true});
   await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Nome personaggio');
   await Promise.all([
    page.waitForResponse(r=>r.request().method()==='PUT'&&r.request().postDataJSON()?.name==='Mara aggiornata'),
    name.fill('Mara aggiornata'),
   ]);
   await Promise.all([
    page.waitForResponse(r=>r.request().method()==='PUT'&&r.request().postDataJSON()?.name==='Mara di prova'),
    name.fill('Mara di prova'),
   ]);
  }
  if(kind!=='pg'){
   const entity=store.narrative[kind][0],originalVisible=entity.visibleToPlayers===true;
   const name=kind==='npcs'?'Custode prova':'Bestia prova';
   const menu=split.getByLabel('Azioni di '+name);
   await menu.locator('[data-menu-dots]').click();
   await page.getByRole('button',{name:'Rinomina',exact:true}).click();
   const nameInput=detail.getByPlaceholder(kind==='npcs'?'Nome del PNG':'Nome del Mostro');
   await page.waitForFunction(()=>document.activeElement?.getAttribute('placeholder')?.startsWith('Nome del '));
   await Promise.all([
    page.waitForResponse(r=>r.request().method()==='PUT'&&r.request().postDataJSON()?.name===name+' aggiornato'),
    nameInput.fill(name+' aggiornato'),
   ]);
   await Promise.all([
    page.waitForResponse(r=>r.request().method()==='PUT'&&r.request().postDataJSON()?.name===name),
    nameInput.fill(name),
   ]);
   await split.getByRole('button',{name:label,exact:true}).waitFor();
   for(const expected of [!originalVisible,originalVisible]){
    await menu.locator('[data-menu-dots]').click();
    await Promise.all([
     page.waitForResponse(r=>r.request().method()==='PUT'&&r.request().postDataJSON()?.visibleToPlayers===expected),
     page.getByRole('button',{name:expected?'Rendi visibile ai giocatori':'Rendi invisibile ai giocatori',exact:true}).click(),
    ]);
    assert.equal(store.narrative[kind][0].visibleToPlayers,expected);
   }
   const description=detail.getByPlaceholder(kind==='npcs'?'Descrivi questo PNG...':'Descrivi questo mostro...');
   store.rejectNextNarrativeSave=true;
   await description.fill('Descrizione verificata '+kind);
   await detail.getByRole('button',{name:'Riprova salvataggio scheda',exact:true}).waitFor();
   await split.getByRole('button',{name:'Apri scheda di Mara di prova',exact:true}).click();
   await split.getByText(/la scheda resta aperta/).waitFor();
   await detail.getByRole('button',{name:'Riprova salvataggio scheda',exact:true}).click();
   await detail.getByRole('button',{name:'Riprova salvataggio scheda',exact:true}).waitFor({state:'detached'});
   assert.equal(store.narrative[kind][0].description,'Descrizione verificata '+kind);
  }
  await detail.getByRole('button',{name:'Aggiungi tab',exact:true}).click();
  const rename=detail.locator('[data-tab-unit] input[type="text"]');
  await rename.fill('Tab '+kind+' QA');
  await rename.press('Enter');
  await detail.getByRole('button',{name:'Tab '+kind+' QA',exact:true}).waitFor();
  await detail.getByRole('button',{name:'Tab '+kind+' QA',exact:true}).click();
  const note=store.entityTabs.find(n=>n.tab_name==='Tab '+kind+' QA');
  assert.ok(note,'Creation and rename must be persisted');
  const row=detail.locator('[data-tab-id="'+note.id+'"]');
  const editor=detail.locator('[contenteditable="true"]');
  await editor.waitFor();
  store.rejectNoteSaves=true;
  await editor.fill('Contenuto da preservare '+kind);
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).waitFor();
  const otherLabel=kind==='pg'?'Apri scheda PNG di Custode prova':'Apri scheda di Mara di prova';
  await split.getByRole('button',{name:otherLabel,exact:true}).click();
  await split.getByText(/la scheda resta aperta/).waitFor();
  store.rejectNoteSaves=false;
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).click();
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).waitFor({state:'detached'});
  assert.ok(JSON.stringify(note.content_rich).includes('Contenuto da preservare '+kind));

  // The menu selects the correct tab even when a base tab was active.
  await detail.locator('[data-tab-unit] button:not([data-menu-dots])').first().click();
  await row.locator('[data-menu-dots]').click();
  assert.ok((await row.getByRole('button',{name:'Tab '+kind+' QA',exact:true}).getAttribute('class')).includes('bg-[var(--dash-accent)]'));
  await Promise.all([
   page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/'+note.id)),
   page.getByRole('button',{name:'Nascondi',exact:true}).click(),
  ]);
  assert.equal(note.hidden,true);
  assert.equal(await row.isVisible(),true,'GM must retain hidden custom tabs');
  await row.locator('[data-menu-dots]').click();
  await Promise.all([
   page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/'+note.id)),
   page.getByRole('button',{name:'Mostra',exact:true}).click(),
  ]);
  assert.equal(note.hidden,false);
  await row.locator('[data-menu-dots]').click();
  await page.getByRole('button',{name:'Rinomina',exact:true}).click();
  await rename.fill('Titolo aggiornato '+kind);
  await rename.press('Enter');
  await row.getByRole('button',{name:'Titolo aggiornato '+kind,exact:true}).waitFor();
  await row.locator('[data-menu-dots]').click();
  await page.getByRole('button',{name:'Rinomina',exact:true}).click();
  await rename.fill('Tab '+kind+' QA');await rename.press('Enter');
  await row.getByRole('button',{name:'Tab '+kind+' QA',exact:true}).waitFor();
  const createsBefore=store.requests.filter(r=>r.method==='POST'&&r.path.endsWith('entity-notes')).length;
  store.rejectNoteSaves=true;
  await row.locator('[data-menu-dots]').click();
  await page.getByRole('button',{name:'Duplica',exact:true}).click();
  const cloneButton=detail.getByRole('button',{name:'Tab '+kind+' QA (copia)',exact:true});
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).waitFor();
  store.rejectNoteSaves=false;
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).click();
  await cloneButton.waitFor();
  assert.equal(store.requests.filter(r=>r.method==='POST'&&r.path.endsWith('entity-notes')).length,createsBefore+1,
   'Retry after confirmed creation must not create another duplicate');
  const clone=store.entityTabs.find(n=>n.tab_name==='Tab '+kind+' QA (copia)');
  assert.deepEqual(clone.content_rich,note.content_rich,'Duplicate retains TipTap content');
  await detail.locator('[data-tab-id="'+clone.id+'"] [data-menu-dots]').click();
  await page.getByRole('button',{name:'Elimina',exact:true}).click();
  store.rejectNextNoteDelete=true;
  await page.getByRole('button',{name:'Elimina',exact:true}).click();
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).waitFor();
  assert.equal(await cloneButton.isVisible(),true,'A rejected delete must retain its tab');
  await detail.getByRole('button',{name:'Riprova operazione tab',exact:true}).click();
  await cloneButton.waitFor({state:'detached'});
  assert.equal(store.entityTabs.some(n=>n.id===clone.id),false);
  assert.equal(await detail.locator('[contenteditable="true"]').count(),0,
   'Deleting the active tab returns to a valid base tab');
  const from=await row.getByRole('button',{name:'Tab '+kind+' QA',exact:true}).boundingBox();
  const first=await detail.locator('[data-tab-id]').first().boundingBox();
  const reordered=page.waitForResponse(r=>{
   if(r.request().method()!=='PUT')return false;
   const body=r.request().postDataJSON();
   return (kind==='pg'?body.sheetData?.tabOrder:body.tabOrder)?.[0]===note.id;
  });
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
  await page.mouse.down();
  await page.mouse.move(from.x+from.width/2-10,from.y+from.height/2,{steps:2});
  await page.mouse.move(first.x+2,first.y+first.height/2,{steps:4});
  await page.mouse.up();
  await reordered;
  await split.getByRole('button',{name:otherLabel,exact:true}).click();
  await split.getByRole('button',{name:label,exact:true}).click();
  await page.waitForFunction(({kind,id})=>
   document.querySelector('[data-session-sheet-detail="'+kind+'"] [data-tab-id]')?.getAttribute('data-tab-id')===id,
   {kind,id:note.id});
  await detail.getByRole('button',{name:'Tab '+kind+' QA',exact:true}).click();
  await detail.locator('[contenteditable="true"]').waitFor();
  assert.ok((await detail.locator('[contenteditable="true"]').innerText()).includes('Contenuto da preservare '+kind));
  assert.equal(await detail.getByRole('button',{name:'Immagine',exact:true}).count(),0);
  assert.equal(await detail.getByRole('button',{name:'Token',exact:true}).count(),0);
 }
 // The row menu must target its own PG, even with a Monster selected.
 store.copyTargetsVisible=true;
 store.rejectNextCampaignList=true;
 const actions=split.getByLabel('Azioni di Mara di prova');
 await actions.locator('[data-menu-dots]').click();
 await page.getByRole('button',{name:"Copia in un'altra campagna",exact:true}).last().click();
 const dialog=page.getByRole('dialog',{name:"Copia in un'altra campagna",exact:true});
 await dialog.waitFor();
 await dialog.getByRole('button',{name:'Riprova caricamento campagne'}).click();
 await dialog.getByRole('button',{name:'Destinazione compatibile',exact:true}).click();
 assert.equal(await dialog.getByRole('button',{name:'Regolamento incompatibile'}).count(),0);
 assert.equal(await dialog.getByRole('button',{name:'Campagna prova Note',exact:true}).count(),0);
 store.rejectNextCopy=true;
 await dialog.getByRole('button',{name:'Conferma',exact:true}).click();
 await dialog.getByRole('alert').waitFor();
 assert.equal(store.copies.length,0);
 const before=structuredClone(store.characters[0]);
 await dialog.getByRole('button',{name:'Conferma',exact:true}).evaluate(button=>{
  button.click();button.click();
 });
 await dialog.waitFor({state:'detached'});
 assert.equal(store.copies.length,1,'Only one copy on repeated confirmation');
 assert.equal(store.copies[0].campaignId,'90000000-0000-4000-8000-000000000001');
 assert.deepEqual(store.characters[0],before,'Copy never mutates the source');
 assert.equal(store.copies[0].ownerId,before.ownerId);
 assert.equal(before.id,characterId);assert.equal(before.campaignId,campaign);
 // A failed custom-tab write also blocks copying the otherwise valid PG.
 const pg=split.locator('[data-session-sheet-detail="pg"]');
 await pg.getByRole('button',{name:'Tab pg QA',exact:true}).click();
 let release;
 store.holdNoteSave=new Promise(resolve=>{release=resolve;});
 await Promise.all([
  page.waitForRequest(r=>r.method()==='PATCH'&&JSON.stringify(r.postDataJSON()?.contentRich).includes('Salvataggio lento')),
  pg.locator('[contenteditable="true"]').fill('Salvataggio lento'),
 ]);
 await actions.locator('[data-menu-dots]').click();
 await page.waitForFunction(()=>document.querySelector('[aria-label="Azioni di Mara di prova"] [data-menu-dots]')?.disabled===true);
 assert.equal(await page.getByRole('button',{name:"Copia in un'altra campagna",exact:true}).last().isVisible(),true,
  'The open menu must stay mounted while selection waits for a pending save');
 store.holdNoteSave=null;release();
 await page.getByRole('button',{name:"Copia in un'altra campagna",exact:true}).last().click();
 await dialog.waitFor();
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'detached'});
 await pg.getByRole('button',{name:'Tab pg QA',exact:true}).click();
 store.rejectNoteSaves=true;
 await pg.locator('[contenteditable="true"]').fill('Non copiare prima del salvataggio');
 await pg.getByRole('button',{name:'Riprova operazione tab',exact:true}).waitFor();
 await split.getByRole('button',{name:"Copia in un'altra campagna",exact:true}).click();
 await dialog.getByRole('button',{name:'Destinazione compatibile',exact:true}).click();
 await dialog.getByRole('button',{name:'Conferma',exact:true}).click();
 await dialog.getByRole('alert').waitFor();
 assert.equal(store.copies.length,1,'Failed tab save must prevent an additional copy request');
 await dialog.getByRole('button',{name:'Annulla',exact:true}).click();
 store.rejectNoteSaves=false;
 await pg.getByRole('button',{name:'Riprova operazione tab',exact:true}).click();
 await pg.getByRole('button',{name:'Riprova operazione tab',exact:true}).waitFor({state:'detached'});
 await split.getByRole('button',{name:"Copia in un'altra campagna",exact:true}).click();
 await dialog.waitFor();
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'detached'});
 await split.waitFor({state:'visible'});
 console.log('SHEETS_ACTIONS_OK: PG/PNG/Monster custom tabs create, rename, save failure/retry, leave guard, hide/show, duplicate, delete and reload; PG row copy, errors, duplicate-click guard and dialog Escape.');
}
