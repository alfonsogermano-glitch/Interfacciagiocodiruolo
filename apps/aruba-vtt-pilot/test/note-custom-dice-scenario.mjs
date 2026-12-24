import assert from 'node:assert/strict';
import {documentFor} from '../../../scripts/note-regression-fixtures.mjs';

// Owner UI acceptance only. Fixture bytes do not prove shared-Note permissions.
export async function exerciseNoteCustomDice(page,{store,noteId,parentId}){
 const dom=page.locator('.tiptap-content').first();
 const json=()=>dom.evaluate(el=>el.editor.getJSON());
 const saved=async()=>{
  const expected=JSON.stringify(await json());
  if(JSON.stringify(store.notes.find(n=>n.id===noteId)?.contentRich)!==expected)
   await page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/'+noteId)&&
    JSON.stringify(r.request().postDataJSON()?.contentRich)===expected);
  assert.equal(JSON.stringify(store.notes.find(n=>n.id===noteId)?.contentRich),expected);
 };
 const seed=async doc=>{
  await dom.evaluate((el,doc)=>{el.editor.commands.setContent(doc);el.editor.commands.focus('end');},doc);
  await saved();
 };
 await seed(documentFor(['dice']));
 const widget=dom.locator('.tiptap-inline-dice-widget').first();
 await widget.hover();
 await widget.locator('.tiptap-inline-dice-menu-trigger').click();
 await page.getByRole('menu',{name:'Menu Dado',exact:true}).getByRole('menuitem',{name:'Modifica',exact:true}).click();
 let edit=page.locator('[data-note-dice-menu]');
 await edit.getByRole('radio',{name:'Custom',exact:true}).check();
 await edit.locator('[data-note-custom-die-picker]').getByRole('button',{name:/Custom Note QA/}).click();
 await edit.getByRole('button',{name:'Salva',exact:true}).click();
 let doc=await json();
 const inline=doc.content.flatMap(n=>n.content??[]).flatMap(n=>n.marks??[]).find(n=>n.type==='inlineDice');
 assert.equal(inline.attrs.mode,'custom');
 assert.equal(inline.attrs.customDie.id,store.customDice[0].id);
 assert.equal(inline.attrs.customDie.faces[0].visual.kind,'image');
 await saved();
 await page.locator('[data-dice-history-toggle]').click();
 const history=page.locator('[data-dice-history-drawer]');
 if(await history.locator('[data-dice-3d-toggle]').getAttribute('aria-pressed')==='true')
  await history.locator('[data-dice-3d-toggle]').click();
 if(await history.locator('[data-dice-history-clear]').isEnabled())
  await history.locator('[data-dice-history-clear]').click();
 await page.locator('[data-dice-history-toggle]').click();
 await widget.click();
 await page.locator('[data-dice-history-toggle]').click();
 await history.locator('[data-custom-die-face-result] img').first().waitFor();
 assert.equal(await history.locator('[data-dice-reroll]').count(),0,'Note widgets must keep no-reroll semantics');
 await page.locator('[data-dice-history-toggle]').click();
 // Save/remount the real note, rather than asserting only editor state.
 const before=JSON.stringify(await json());
 const rail=page.getByRole('button',{name:'Note',exact:true});
 await rail.click();await page.locator('[data-note-split-panel]').waitFor({state:'detached'});
 await rail.click();
 await page.locator('[data-note-sidebar] [data-tab-id="'+parentId+'"]').getByRole('button').first().click();
 await dom.waitFor();
 assert.equal(JSON.stringify(await json()),before,'Custom Note snapshot must survive save/reopen');
 await seed(documentFor(['archive']));
 const cell=dom.locator('.tiptap-archivio tbody tr td').nth(2);
 await cell.hover();await cell.locator('[data-archivio-trigger]').click();
 await page.locator('[data-archivio-menu]').getByRole('button',{name:'Modifica',exact:true}).click();
 edit=page.locator('[data-note-dice-menu]');
 await edit.getByRole('radio',{name:'Custom',exact:true}).check();
 await edit.locator('[data-note-custom-die-picker]').getByRole('button',{name:/Custom Note QA/}).click();
 await edit.getByRole('button',{name:'Salva',exact:true}).click();
 doc=await json();
 const archive=doc.content.find(n=>n.type==='archivio');
 assert.equal(archive.attrs.rows[0].cells[2].customDie.id,store.customDice[0].id);
 await saved();
 await cell.locator('[data-archivio-dice]').click();
 await page.locator('[data-dice-history-toggle]').click();
 assert.equal(await history.locator('[data-dice-roll-history-card]').count(),2);
 assert.equal(await history.locator('[data-dice-reroll]').count(),0);
 await page.locator('[data-dice-history-toggle]').click();
 await seed({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test TipTap Aruba'}]}]});
 console.log('NOTE_CUSTOM_DICE_BROWSER_OK: owner Note picker/snapshot/save/reopen/roll and Archivio cell picker/save/roll; isolated API fixtures, no shared-Note authorization acceptance.');
}
