import assert from 'node:assert/strict';
export async function exerciseMobileSheets(browser,{base,mockApi,characterId,playerId,errors}){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.on('pageerror',e=>errors.push('mobile-character '+e.message));
 const store=mockApi(page,{assignmentsEnabled:true});
 // Current home shows assigned player cards, not the retired GM roster.
 store.characterAssignments.set(characterId,playerId);
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna'}).click();
 await page.getByRole('button',{name:'Entra nella campagna'}).click();
 await page.locator('[data-aruba-session-rail="true"]').waitFor();
 await page.locator('[data-campaign-character-id="'+characterId+'"]').getByText('Mara di prova',{exact:true}).click();
 const list=page.locator('.aruba-session-characters-host');
 await list.getByRole('region',{name:'Scheda di Mara di prova'}).waitFor();
 const rail=page.locator('[data-aruba-session-rail="true"]');
 await rail.getByRole('button',{name:'Schede',exact:true}).click();
 await list.waitFor({state:'detached'});
 await rail.getByRole('button',{name:'Schede',exact:true}).click();
 // At 390px the row is 80px wide: the separate dots menu owns its right
 // half. Open using the actual unobstructed portrait area, without force.
 await list.getByRole('button',{name:'Apri scheda di Mara di prova',exact:true}).click({position:{x:10,y:10}});
 // Current Schede keeps the list and embeds detail, rather than opening the
 // retired separate overlay. Assert the real visible sheet and panel bounds.
 await list.getByRole('region',{name:'Scheda di Mara di prova'}).waitFor();
 const bounds=await list.locator('[data-session-slide-over="true"]').boundingBox();
 assert.ok(bounds.x>=99&&bounds.x+bounds.width<=311,'Schede overlaps fixed rails: '+JSON.stringify(bounds));
 await rail.getByRole('button',{name:'Schede',exact:true}).click();
 await list.waitFor({state:'detached'});
 await page.close();
 console.log('MOBILE_SHEETS_OK: current home card, embedded sheet, reopen and fixed-rail bounds.');
}
