import assert from 'node:assert/strict';
import {documentFor,NOTE_CASES} from '../../../scripts/note-regression-fixtures.mjs';

// Actual production-built Aruba editor and cookie transports, with isolated
// API fixtures. The DOM's editor property is provided by TipTap itself.
export async function exerciseEditorParity(page,{store,noteId,parentId,campaignId,noteImagesEnabled=false}){
 const dom=page.locator('.tiptap-content').first();
 const json=()=>dom.evaluate(el=>el.editor.getJSON());
 const saved=async()=>{
  const expected=JSON.stringify(await json());
  if(JSON.stringify(store.notes.find(n=>n.id===noteId)?.contentRich)!==expected)
   await page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/'+noteId)&&
    JSON.stringify(r.request().postDataJSON()?.contentRich)===expected);
  assert.equal(JSON.stringify(store.notes.find(n=>n.id===noteId)?.contentRich),expected);
  return expected;
 };
 const seed=async doc=>{
  await dom.click();
  await dom.evaluate((el,doc)=>{el.editor.commands.setContent(doc);el.editor.commands.focus('end');},doc);
  await saved();
 };
 const reopen=async()=>{
  const rail=page.getByRole('button',{name:'Note',exact:true});
  await rail.click();await page.locator('[data-note-split-panel]').waitFor({state:'detached'});
  await rail.click();await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
  await dom.waitFor();await dom.click();
 };
 assert.equal(await dom.evaluate(el=>getComputedStyle(el).outlineStyle),'none','Editor must not have a native focus rectangle');
 assert.equal(await dom.evaluate(el=>getComputedStyle(el.closest('.tiptap-viewport-scroll')).borderTopWidth),'0px');
 const rootTemplate=store.notes.find(n=>n.id===parentId);
 const qaRoot='da000000-0000-4000-8000-000000000001';
 const qaFirst='da000000-0000-4000-8000-000000000002';
 const qaLast='da000000-0000-4000-8000-000000000003';
 const plain=text=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]});
 store.notes.push({...rootTemplate,id:qaRoot,title:'QA ordine tab',tabOrder:[qaLast,qaFirst]},
  {...rootTemplate,id:qaFirst,parentId:qaRoot,title:'Prima creata',tabOrder:null,contentRich:plain('QA primo documento')},
  {...rootTemplate,id:qaLast,parentId:qaRoot,title:'Prima nell’ordine salvato',tabOrder:null,contentRich:plain('QA ordine salvato')});
 const invalidate=()=>page.evaluate(campaignId=>window.dispatchEvent(new CustomEvent('hollowgate:campaign-notes-changed',
  {detail:{campaignId}})),campaignId);
 await invalidate();
 const qaRootRow=page.locator('[data-note-sidebar] [data-tab-id="'+qaRoot+'"]');
 await qaRootRow.getByRole('button').first().click();
 await page.waitForFunction(()=>document.querySelector('.tiptap-content')?.textContent?.includes('QA ordine salvato'));
 await page.locator('[data-entity-tab-bar] [data-tab-id="'+qaFirst+'"]').getByRole('button').first().click();
 await page.waitForFunction(()=>document.querySelector('.tiptap-content')?.textContent?.includes('QA primo documento'));
 await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
 await dom.waitFor();
 await qaRootRow.getByRole('button').first().click();
 await page.waitForFunction(()=>document.querySelector('.tiptap-content')?.textContent?.includes('QA ordine salvato'));
 await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
 await dom.waitFor();await dom.click();
 store.notes=store.notes.filter(n=>![qaRoot,qaFirst,qaLast].includes(n.id));await invalidate();
 console.log('ARUBA_NOTE_INITIAL_TAB_OK: selection follows saved order and is scoped to the selected Note.');

 // Every native schema type survives actual API save and editor remount.
 for(const type of NOTE_CASES){
  await seed(documentFor([type]));
  const expected=await saved();
  await reopen();
  assert.equal(JSON.stringify(await json()),expected,'Save/reopen changed '+type);
 }
 console.log('ARUBA_EDITOR_ROUNDTRIP_OK: 18 original element fixtures saved and reopened through API.');

 const formats=[
  ['Grassetto','bold'],['Corsivo','italic'],['Sottolineato','underline'],['Sbarrato','strike'],
  ['Elenco puntato','bulletList'],['Elenco numerato','orderedList'],['Citazione','blockquote'],
  ['Allinea a sinistra','left'],['Allinea al centro','center'],['Allinea a destra','right'],
 ];
 for(const [label,expected] of formats){
  await seed({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test formattazione'}]}]});
  await dom.evaluate(el=>el.editor.commands.setTextSelection({from:1,to:18}));
  await page.getByRole('toolbar',{name:'Formattazione testo selezionato'}).getByRole('button',{name:label,exact:true}).click();
  assert.ok(JSON.stringify(await json()).includes('"'+expected+'"'),label+' did not affect document');
  await saved();
 }
 for(const [label,choice,expected] of [['Dimensione testo','24','fontSize'],['Font','Arial','fontFamily']]){
  await seed({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test font'}]}]});
  await dom.evaluate(el=>el.editor.commands.setTextSelection({from:1,to:10}));
  await page.getByRole('toolbar',{name:'Formattazione testo selezionato'}).getByRole('button',{name:label,exact:true}).click();
  await page.locator('[data-note-contextual-picker]').getByRole('button',{name:choice,exact:true}).click();
  assert.ok(JSON.stringify(await json()).includes(expected));await saved();
 }
 console.log('ARUBA_EDITOR_FORMAT_OK: 12 text formatting actions through the selection toolbar.');

 const insertions=[
  ['Box di testo','textBox'],['Collapse (espandi/comprimi)','collapseBlock'],['Linea orizzontale','horizontalRule'],
  ['Tabella','table'],['Archivio','archivio'],['Attività','taskList'],['Checkbox','inlineCheckbox'],
  ['Radio button','inlineRadio'],['Modificatore','inlineModifier'],['Dado','inlineDice'],['Punti','inlinePoints'],
 ];
 for(const [label,expected] of insertions){
  await seed(documentFor(['empty']));
  await dom.pressSequentially('/');
  await page.getByRole('menu',{name:'Comandi Nota'}).getByRole('menuitem',{name:label,exact:true}).click();
  assert.ok(JSON.stringify(await json()).includes('"'+expected+'"'),'/ '+label+' did not insert');
  await saved();
 }
 console.log('ARUBA_EDITOR_SLASH_OK: 11 structural/inline elements inserted through the slash menu.');

 for(const kind of ['textBox','collapseOpen']){
  for(const side of ['left','right']){
   for(const [label,expected] of insertions.filter(x=>['textBox','collapseBlock','inlineModifier','inlineDice','inlinePoints','inlineCheckbox','inlineRadio'].includes(x[1]))){
    await seed(documentFor([kind]));
    const before=JSON.stringify(await json());
    const edge=page.locator('[data-note-row-gutter-side="'+side+'"]').first();
    const point=await edge.boundingBox();
    await page.mouse.move(point.x+point.width/2,point.y+point.height/2);
    await edge.click();
    await page.getByRole('menu',{name:'Aggiungi alla riga'}).getByRole('menuitem',{name:label,exact:true}).click();
    const after=JSON.stringify(await json());
    assert.notEqual(after,before,kind+' + '+side+' '+label+' must not silently do nothing');
    assert.ok(after.includes('"'+expected+'"'));
    assert.ok(after.includes('"blockRow"'),'Gutter insertion must stay in the same row');
    await saved();
   }
  }
 }
 console.log('ARUBA_EDITOR_GUTTER_OK: 28 left/right insertions beside TextBox/Collapse.');
 for(const side of ['left','right']){
  await seed(documentFor(['textBox']));
  const edge=page.locator('[data-note-row-gutter-side="'+side+'"]').first();
  const point=await edge.boundingBox();await page.mouse.move(point.x+8,point.y+8);await edge.click();
  assert.equal(await page.getByRole('menu',{name:'Aggiungi alla riga'}).getByRole('menuitem',{name:'Immagine',exact:true}).getAttribute('aria-disabled'),'true',
   'Unsupported image-as-row-child must be explicit, not a silent no-op');
  await page.getByRole('menu',{name:'Aggiungi alla riga'}).getByRole('menuitem',{name:'Icone',exact:true}).click();
  await page.locator('[data-note-contextual-picker]').getByRole('searchbox',{name:'Cerca icona'}).fill('spada');
  await page.locator('[data-note-contextual-picker] [data-note-icon-button]').first().click();
  const value=JSON.stringify(await json());
  assert.ok(value.includes('"inlineIcon"')&&value.includes('"blockRow"'),'Icon picker must insert beside a block');
  await saved();
 }
 await seed(documentFor(['empty']));
 await dom.pressSequentially('/');
 await page.getByRole('menu',{name:'Comandi Nota'}).getByRole('menuitem',{name:'Immagine',exact:true}).click();
 const picker=page.locator('[data-note-contextual-picker]');
 await picker.getByRole('tab',{name:'Da file',exact:true}).click();
  assert.equal(await picker.getByRole('button',{name:'Scegli file',exact:true}).isDisabled(),!noteImagesEnabled,
   'Native private-note image storage must follow the server capability');
 await picker.getByRole('tab',{name:'Da URL',exact:true}).click();
 const imageUrl='https://www.hollowgate.quest/qa-inline-editor.png';
 await page.route(imageUrl,route=>route.fulfill({status:200,contentType:'image/png',
  body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64')}));
 await picker.getByPlaceholder('https://…').fill(imageUrl);
 await picker.getByRole('button',{name:'Inserisci',exact:true}).click();
 await dom.locator('img').waitFor();
 assert.equal(await dom.locator('img').getAttribute('src'),imageUrl);await saved();
 await page.waitForFunction(()=>document.querySelector('.tiptap-content img')?.naturalWidth>0);
  console.log('ARUBA_EDITOR_PICKERS_OK: icons from both gutters and decoded URL image; file upload follows server capability.');
 for(const kind of ['checkbox','radio']){
  await seed(documentFor([kind]));
  const toggle=dom.getByRole(kind);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');await saved();
 }
 await seed(documentFor(['points']));
 const pointsBefore=JSON.stringify(await json());
 await dom.getByRole('button',{name:'Diminuisci Punti',exact:true}).click();
 assert.notEqual(JSON.stringify(await json()),pointsBefore);await saved();
 console.log('ARUBA_EDITOR_WIDGET_CONTROLS_OK: checkbox, radio and Points update through the real editor.');
 await seed(documentFor(['table']));
 await dom.locator('td').first().click();
 const tableTools=page.getByRole('toolbar',{name:'Strumenti tabella'});
 await tableTools.getByRole('button',{name:'Aggiungi riga dopo',exact:true}).click();
 assert.equal((await json()).content.find(n=>n.type==='table').content.length,2);
 await tableTools.getByRole('button',{name:'Aggiungi colonna dopo',exact:true}).click();
 assert.equal((await json()).content.find(n=>n.type==='table').content[0].content.length,3);
 await tableTools.getByRole('button',{name:'Nascondi griglia tabella',exact:true}).click();
 assert.equal(await dom.locator('table').getAttribute('data-grid-visible'),'false');await saved();
 await tableTools.getByRole('button',{name:'Mostra griglia tabella',exact:true}).click();
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await tableTools.getByRole('button',{name:'Copia tabella',exact:true}).click();
 await page.waitForFunction(async()=>String(await navigator.clipboard.readText()).includes('cella'));
 assert.ok((await page.evaluate(()=>navigator.clipboard.readText())).includes('cella'));await saved();
 console.log('ARUBA_EDITOR_TABLE_OK: row/column insertion, grid toggle and real clipboard copy.');
 for(const [kind,label] of [['dice','Dado'],['checkbox','Checkbox'],['points','Punti'],['modifier','Modificatore']]){
  await seed(documentFor(['archive']));
  const cell=dom.locator('.tiptap-archivio tbody tr td').nth(1);
  await cell.hover();
  const triggerState=await cell.locator('[data-archivio-trigger]').evaluate(el=>{
   const matched=[];
   const walk=rules=>{for(const rule of rules){
    if(rule.selectorText&&rule.style?.pointerEvents){try{if(el.matches(rule.selectorText))matched.push({
     css:rule.cssText,layer:rule.parentRule?.name,sheet:rule.parentStyleSheet?.href,
    });}catch{}}
    if(rule.cssRules)walk(rule.cssRules);
   }};
   for(const sheet of document.styleSheets){try{walk(sheet.cssRules);}catch{}}
   const r=el.getBoundingClientRect();return {pointer:getComputedStyle(el).pointerEvents,cls:el.className,matched,
    rect:r.toJSON(),cell:el.closest('td').getBoundingClientRect().toJSON(),
    hover:el.closest('td').matches(':hover'),hoverMedia:matchMedia('(hover: hover)').matches,
    hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,250)};
  });
  assert.equal(triggerState.pointer,'auto','Archive cell menu must be reachable: '+JSON.stringify(triggerState));
  await cell.locator('[data-archivio-trigger]').click();
  await page.locator('[data-archivio-menu]').getByRole('button',{name:'Trasforma in '+label,exact:true}).click();
  assert.equal((await json()).content.find(n=>n.type==='archivio').attrs.rows[0].cells[1].kind,kind);await saved();
 }
 console.log('ARUBA_EDITOR_ARCHIVE_OK: native cell menus transform to dice, checkbox, points and modifier and save.');
 await seed(documentFor(['modifier']));
 const modifier=dom.locator('.tiptap-inline-modifier-widget').first();
 await modifier.hover();await modifier.locator('.tiptap-inline-modifier-menu-trigger').click();
 await page.getByRole('menu',{name:'Menu Modificatore',exact:true}).getByRole('menuitem',{name:'Modifica',exact:true}).click();
 const modifierPanel=page.locator('[data-note-modifier-edit]');
 await modifierPanel.locator('textarea').fill('7');
 await modifierPanel.getByLabel('Formula',{exact:true}).fill('1d6+2');
 await modifierPanel.getByRole('button',{name:'Salva',exact:true}).click();
 let modifierDoc=JSON.stringify(await json());
 assert.ok(modifierDoc.includes('"value":"7"')&&modifierDoc.includes('"formula":"1d6+2"'));await saved();
 await modifier.hover();await modifier.locator('.tiptap-inline-modifier-menu-trigger').click();
 await page.getByRole('menu',{name:'Menu Modificatore',exact:true}).getByRole('menuitem',{name:'Duplica',exact:true}).click();
 assert.equal(await dom.locator('.tiptap-inline-modifier-widget').count(),2);await saved();
 console.log('ARUBA_EDITOR_MODIFIER_OK: native edit panel saves value/formula, and duplicate is persisted.');
 await dom.locator('.tiptap-inline-modifier-widget').first().click();
 await page.getByRole('button',{name:'Mostra storico tiri',exact:true}).click();
 const modifierHistory=page.locator('[data-dice-history-drawer]');
 await modifierHistory.waitFor();
 assert.ok((await modifierHistory.innerText()).replaceAll(' ','').includes('1d6+2'),
  'Modifier must roll its formula instead of ignoring the click or using numeric value 7');
 assert.equal(await modifierHistory.getByRole('button',{name:'Ritira',exact:true}).count(),0,
  'Note widget rolls must preserve the original no-reroll rule');
 await modifierHistory.getByRole('button',{name:'Pulisci',exact:true}).click();
 await modifierHistory.getByRole('button',{name:'Nascondi storico tiri',exact:true}).click();
 await seed(documentFor(['dice']));
 await dom.locator('.tiptap-inline-dice-widget').click();
 await page.getByRole('button',{name:'Mostra storico tiri',exact:true}).click();
 const history=page.locator('[data-dice-history-drawer]');
 await history.waitFor();
 const rollText=await history.innerText();
 assert.ok(rollText.replaceAll(' ','').includes('1d6+2'),'Note dice click must produce a real roll in the existing history: '+rollText);
 await history.getByRole('button',{name:'Nascondi storico tiri',exact:true}).click();
 console.log('ARUBA_EDITOR_ROLL_OK: native Note dice and modifier widgets submit real rolls to the Aruba session.');
 await seed({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test TipTap Aruba'}]}]});
}
