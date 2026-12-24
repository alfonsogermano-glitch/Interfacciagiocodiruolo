// Isolated browser QA: fake users and network interception, never real accounts.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {preview} from 'vite';
import {chromium} from 'playwright-core';
import {PALETTES} from '../src/account-settings.mjs';
const root=resolve(import.meta.dirname,'..');
const vite=await preview({configFile:resolve(root,'vite.config.mjs'),
 preview:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 const address=vite.httpServer.address();
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],
  executablePath:process.env.CHROME_PATH??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'});
 for(const role of ['standard','admin']){
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const user={id:'11111111-1111-4111-8111-111111111111',email:'qa@example.invalid',
   displayName:'Utente QA',role};
  let uploadedAvatar=false;
  await page.route('**/vtt/bootstrap',route=>route.fulfill({json:{
   backend:'aruba-staging',user,capabilities:{
    campaigns:{read:false,write:false},characters:{read:false,write:false},gameSession:false,
    accountAdmin:{read:true,write:true},accountProfile:{read:true,write:true},
   },
  }}));
  await page.route('**/vtt/admin/users',route=>route.fulfill({json:{users:[
   {...user,registeredAt:'2026-01-01T00:00:00Z',campaigns:2,joinedCampaigns:1,
    characters:3,npcs:4,monsters:2,storageBytes:1572864},
   {id:'22222222-2222-4222-8222-222222222222',email:'other@example.invalid',
     displayName:'Altro utente',role:'standard',blocked:false,registeredAt:'2026-01-02T00:00:00Z',
    campaigns:0,joinedCampaigns:0,characters:0,npcs:0,monsters:0,storageBytes:0},
  ]}}));
  await page.route('**/vtt/account/profile',route=>{
   const body=JSON.parse(route.request().postData());
   uploadedAvatar=typeof body.avatarBase64==='string'&&body.avatarBase64.length>100;
   return route.fulfill({json:{user:{...user,displayName:body.displayName}}});
  });
  await page.route('**/vtt/account/password',route=>route.fulfill({json:{updated:true}}));
  await page.route('**/vtt/admin/users/*',route=>{
   if(route.request().method()==='DELETE')return route.fulfill({json:{deleted:{campaignsDeleted:0,rowsDeleted:1}}});
   return route.fallback();
  });
  await page.route('**/vtt/admin/users/*/impact',route=>route.fulfill({json:{impact:{
   campaigns:0,characters:0,notes:1,chatMessages:0,memberships:0,bugReports:0}}}));
   await page.route('**/vtt/admin/users/*/role',route=>route.fulfill({
    json:{role:JSON.parse(route.request().postData()).role}}));
   await page.route('**/vtt/admin/users/*/block',route=>route.fulfill({
    json:{blocked:JSON.parse(route.request().postData()).blocked}}));
   await page.goto(`http://127.0.0.1:${address.port}/vtt/`,{waitUntil:'domcontentloaded'});
   await page.getByText('Utente QA').first().waitFor();
   const cardPalettes=await page.locator('.workspace').evaluate((workspace,ids)=>{
    const cards=[...workspace.querySelectorAll('.home-content .quick-card')];
    if(cards.length!==3)throw Error('Three quick-action cards expected');
    cards.forEach(card=>{card.style.transition='none';});
    const styles={};
    for(const id of ids){
     workspace.setAttribute('data-dashboard-palette',id);
     styles[id]=cards.map(card=>{
      const style=getComputedStyle(card);
      return {background:style.backgroundImage,border:style.borderTopColor,
       title:getComputedStyle(card.querySelector('h3')).color,
       body:getComputedStyle(card.querySelector('p')).color};
     });
    }
    workspace.setAttribute('data-dashboard-palette','noir');
    cards.forEach(card=>{card.style.removeProperty('transition');});
    return styles;
   },PALETTES.map(([id])=>id));
   for(const [id] of PALETTES){
    assert.ok(cardPalettes[id].every(style=>JSON.stringify(style)===JSON.stringify(cardPalettes[id][0])),`${id} must style all three cards alike`);
    if(id!=='noir')assert.notEqual(cardPalettes[id][0].background,cardPalettes.noir[0].background,
     `${id} must replace the fixed card background`);
   }
   assert.equal(new Set(PALETTES.map(([id])=>cardPalettes[id][0].border)).size,PALETTES.length,
    `every palette must have its own quick-action border: ${JSON.stringify(Object.fromEntries(PALETTES.map(([id])=>[id,cardPalettes[id][0]])))}`);
   if(role==='admin'){
    await page.locator('.workspace').evaluate(element=>element.setAttribute('data-dashboard-palette','violet'));
    await page.screenshot({path:resolve(root,'../../.local/qa-home-quick-cards-violet.png')});
    await page.locator('.workspace').evaluate(element=>element.setAttribute('data-dashboard-palette','noir'));
   }
  await page.locator('[data-account-menu-dots]').click();
  await page.getByRole('button',{name:'Impostazioni',exact:true}).click();
   const dialog=page.getByRole('dialog',{name:'Impostazioni'});
   await dialog.waitFor();
   const panel=dialog.locator('[data-settings-panel]');
   const dimensions=async()=>{
    const box=await panel.boundingBox();
    return {x:box.x,y:box.y,width:box.width,height:box.height};
   };
   const fixedSize=await dimensions();
   assert.ok(fixedSize.height>500&&fixedSize.height<=868);
   assert.equal(await dialog.getByText('Modalità salvataggio').count(),0);
   assert.equal(await dialog.getByRole('button',{name:'Amministrazione'}).count(),role==='admin'?1:0);
   const scrollable=await dialog.locator('[data-settings-content]').evaluate(element=>{
    const filler=document.createElement('div');
    filler.style.height='1200px';element.append(filler);
    element.scrollTop=element.scrollHeight;
    const result=element.scrollTop>0&&getComputedStyle(element).overflowY==='auto';
    filler.remove();element.scrollTop=0;
    return result;
   });
   assert.equal(scrollable,true,'long content must scroll inside the fixed panel');
    assert.deepEqual(await dimensions(),fixedSize);
    await page.mouse.click(10,Math.round(fixedSize.y+fixedSize.height/2));
    assert.equal(await dialog.isVisible(),true,'clicking outside must not close Settings');
    await page.keyboard.press('Escape');
    assert.equal(await dialog.isVisible(),true,'Escape must not close Settings');
    await dialog.getByRole('button',{name:'Chiudi Impostazioni'}).click();
    await dialog.waitFor({state:'hidden'});
   await page.locator('[data-account-menu-dots]').click();
   await page.getByRole('button',{name:'Impostazioni',exact:true}).click();
   await dialog.waitFor();
   await dialog.getByRole('button',{name:'Profilo',exact:true}).click();
   assert.deepEqual(await dimensions(),fixedSize,'switching to Profile must not resize Settings');
   assert.equal(await dialog.locator('[data-settings-content]').evaluate(element=>getComputedStyle(element).overflowY),'auto');
  assert.equal(await dialog.getByRole('button',{name:'Salva profilo'}).count(),1);
  assert.equal(await dialog.getByRole('button',{name:'Aggiorna password'}).count(),1);
  if(role==='admin'){
   await dialog.locator('input[type=file]').setInputFiles(resolve(root,'../aruba-auth-web/assets/paper-139/vintage-interior.jpg'));
   const crop=page.getByRole('dialog',{name:'Ritaglia immagine'});
   await crop.waitFor();
   await crop.getByRole('button',{name:'Conferma ritaglio'}).click();
   await crop.waitFor({state:'hidden'});
  }
  await dialog.getByLabel('Password attuale').fill('existing-password-123');
  await dialog.getByLabel('Nuova password',{exact:true}).fill('new-password-123');
  await dialog.getByLabel('Conferma nuova password').fill('new-password-123');
  await dialog.getByRole('button',{name:'Aggiorna password'}).click();
  await dialog.getByText('La password è stata aggiornata correttamente.').waitFor();
  await dialog.screenshot({path:resolve(root,`../../.local/qa-settings-${role}-general.png`)});
  if(role==='admin'){
    await dialog.getByRole('button',{name:'Amministrazione'}).click();
    assert.deepEqual(await dimensions(),fixedSize,'switching to Administration must not resize Settings');
   await dialog.getByRole('region',{name:'Gestione Utenti'}).getByText('Utente QA').waitFor();
   assert.equal(await dialog.getByText('Database Supabase').count(),0);
   const activity=dialog.getByLabel('Attività di Utente QA');
   for(const label of ['2 campagne','1 da giocatore','3 PG','4 PNG','2 mostri','Spazio 1,5 MB'])
    assert.equal(await activity.getByText(label,{exact:true}).count(),1,label);
   for(const [name,email] of [['Utente QA','qa@example.invalid'],['Altro utente','other@example.invalid']]){
    const activityBox=await dialog.getByLabel(`Attività di ${name}`).boundingBox();
    const box=await dialog.getByLabel(`Tipologia utente ${email}`).boundingBox();
    assert.ok(box.y>=activityBox.y+activityBox.height,`controls belong under the ${name} overview line`);
   }
   const names=async()=>dialog.locator('[data-admin-user] strong').allTextContents();
   assert.deepEqual(await names(),['Altro utente','Utente QA (tu)']);
   await dialog.getByLabel('Ordina utenti').selectOption('name-desc');
   assert.deepEqual(await names(),['Utente QA (tu)','Altro utente']);
   await dialog.getByLabel('Ordina utenti').selectOption('registered-desc');
   assert.deepEqual(await names(),['Altro utente','Utente QA (tu)']);
   await dialog.getByLabel('Ordina utenti').selectOption('registered-asc');
   assert.deepEqual(await names(),['Utente QA (tu)','Altro utente']);
   await dialog.getByLabel('Tipologia utente other@example.invalid').selectOption('admin');
   await dialog.getByText('Tipologia di Altro utente aggiornata.').waitFor();
    const other=dialog.locator('[data-admin-user="22222222-2222-4222-8222-222222222222"]');
    assert.equal(await dialog.locator(`[data-admin-user="${user.id}"]`).getByRole('button',{name:'Blocca'}).count(),0);
    await other.getByRole('button',{name:'Blocca'}).click();
    const blockDialog=page.getByRole('dialog',{name:'Blocca utente'});
    await blockDialog.waitFor();
    assert.match(await blockDialog.textContent(),/temporaneamente/);
    await blockDialog.screenshot({path:resolve(root,'../../.local/qa-settings-block-user.png')});
    await blockDialog.getByRole('button',{name:'Annulla'}).click();
    assert.equal(await other.getByRole('button',{name:'Blocca'}).count(),1);
    await other.getByRole('button',{name:'Blocca'}).click();
    await blockDialog.getByRole('button',{name:'Blocca utente'}).click();
    await other.getByText('Bloccato',{exact:true}).waitFor();
    await other.getByRole('button',{name:'Sblocca'}).click();
    const unblockDialog=page.getByRole('dialog',{name:'Sblocca utente'});
    await unblockDialog.getByRole('button',{name:'Sblocca utente'}).click();
    await other.getByRole('button',{name:'Blocca'}).waitFor();
   assert.equal(await other.getByRole('button',{name:'Elimina'}).count(),1);
   assert.equal(await dialog.locator(`[data-admin-user="${user.id}"]`).getByRole('button',{name:'Elimina'}).count(),0);
   await other.getByRole('button',{name:'Elimina'}).click();
   const confirm=page.getByRole('dialog',{name:'Elimina utente'});
   await confirm.getByText('Campagne possedute',{exact:true}).waitFor();
   const final=confirm.getByRole('button',{name:'Elimina definitivamente'});
   assert.equal(await final.isDisabled(),true);
   await confirm.locator('input').fill('Altro utente');
   assert.equal(await final.isEnabled(),true);
   await confirm.screenshot({path:resolve(root,'../../.local/qa-settings-delete-user.png')});
   await final.click();
   await dialog.getByText('Utente Altro utente eliminato definitivamente.').waitFor();
   assert.equal(await dialog.locator('[data-admin-user]').count(),1);
   await dialog.screenshot({path:resolve(root,'../../.local/qa-settings-admin-users.png')});
  }
   await dialog.getByRole('button',{name:'Profilo',exact:true}).click();
   assert.deepEqual(await dimensions(),fixedSize,'returning to Profile must not resize Settings');
   await dialog.screenshot({path:resolve(root,`../../.local/qa-settings-${role}-profile.png`)});
   await dialog.getByRole('button',{name:'Generale'}).click();
   assert.deepEqual(await dimensions(),fixedSize,'returning to General must not resize Settings');
   await dialog.getByRole('button',{name:'Profilo',exact:true}).click();
   assert.equal(await dialog.isVisible(),true,'clicking inside must not close Settings');
   await dialog.getByLabel('Nome visualizzato').fill('Nuovo nome QA');
   await dialog.getByRole('button',{name:'Salva profilo'}).click();
   await page.getByText('Nuovo nome QA').first().waitFor();
   assert.equal(uploadedAvatar,role==='admin');
   assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('ACCOUNT_SETTINGS_BROWSER_QA_OK');
}finally{
 await browser?.close();
 await new Promise(resolve=>vite.httpServer.close(resolve));
}
