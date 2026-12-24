// Isolated browser QA: fake users and intercepted API, no real invitations.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {preview} from 'vite';
import {chromium} from 'playwright-core';
const root=resolve(import.meta.dirname,'..');
const id=n=>'e9810000-0000-4000-8000-'+String(n).padStart(12,'0');
const [owner,campaign,invitee,notification]=[1,2,3,4].map(id);
const vite=await preview({configFile:resolve(root,'vite.config.mjs'),
 preview:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],
  executablePath:process.env.CHROME_PATH??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
  let sent=null,rotations=0,searches=0;
 await page.route('**/vtt/bootstrap',route=>route.fulfill({json:{
  backend:'aruba-staging',
  user:{id:owner,email:'owner@fixture.invalid',displayName:'Proprietario QA',role:'standard'},
    capabilities:{campaigns:{read:true,write:true},characters:{read:true,write:true},
    campaignRoster:{read:true,write:false},narrativeContent:{read:true,write:true},
    chapters:{read:true,write:true},scenes:{read:true,write:true},
   campaignInvites:{read:true,write:true},campaignInviteNotifications:{read:true,write:true},gameSession:false},
 }}));
 await page.route('**/vtt/campaigns',route=>route.fulfill({json:{campaigns:[{
  id:campaign,ownerId:owner,name:'La scuola degli Orrori',description:'Una scuola infestata',
  ruleset:'hsc',createdAt:'2026-06-24T10:00:00Z',
 }]}}));
 await page.route('**/vtt/campaign-invites',route=>route.fulfill({json:{invites:[]}}));
 await page.route(`**/vtt/campaigns/${campaign}/roster`,route=>route.fulfill({json:{
  members:[{userId:owner,displayName:'Proprietario QA',role:'gm'}],
 }}));
  await page.route('**/vtt/characters?*',route=>route.fulfill({json:{characters:[{
   id:id(7),campaignId:campaign,ownerId:owner,name:'Eroina senza ritratto',
   status:'active',sheetData:{description:'PG di prova'},
  }]}}));
 await page.route(`**/vtt/campaigns/${campaign}/narrative/npcs`,route=>route.fulfill({json:{items:[{
  id:id(8),campaignId:campaign,name:'Custode con ritratto',
  portraitImageUrl:`/vtt/campaigns/${campaign}/visual-assets/${id(10)}/content`,
 },{id:id(11),campaignId:campaign,name:'Bibliotecaria senza ritratto'}]}}));
 await page.route(`**/vtt/campaigns/${campaign}/narrative/monsters`,route=>route.fulfill({json:{items:[{
  id:id(9),campaignId:campaign,name:'Mostro senza ritratto',
 }]}}));
 await page.route(`**/vtt/campaigns/${campaign}/visual-assets/${id(10)}/content`,
  route=>route.fulfill({contentType:'image/png',body:Buffer.from(
   'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64')}));
 await page.route(`**/vtt/campaigns/${campaign}/invitees?*`,route=>{
  searches++;return route.fulfill({json:{users:[
   {id:invitee,displayName:'Giocatrice QA',eligibility:'available'},
   {id:id(5),displayName:'Giocatore iscritto',eligibility:'member'},
   {id:id(6),displayName:'Giocatore invitato',eligibility:'pending'},
  ]}});});
 await page.route(`**/vtt/campaigns/${campaign}/invite-account`,route=>{
  sent=route.request().postDataJSON();return route.fulfill({json:{invite:{
   id:notification,campaignId:campaign,inviteeId:invitee,status:'pending',
  }}});});
 await page.route(`**/vtt/campaigns/${campaign}/invite-code`,route=>{
  rotations++;return route.fulfill({json:{invite:{
   campaignId:campaign,code:'HG-0123456789ABCDEF0123',expiresAt:'2026-12-20T12:00:00Z',
  }}});});
 await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/vtt/`);
 await page.getByText('Proprietario QA').first().waitFor();
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Apri campagna'}).click();
 const entityGrid=page.locator('.aruba-campaign-entity-grid');
 await entityGrid.getByRole('heading',{name:'Personaggi'}).waitFor();
 assert.equal((await entityGrid.locator('h2 svg').first().getAttribute('class'))?.includes('lucide'),false,
  'campaign headings do not use Lucide icons');
 assert.deepEqual((await entityGrid.locator('h2').allTextContents()).map(text=>text.trim()),
  ['Personaggi','PNG','Mostri'],
  'empty campaign keeps all category headings');
 assert.equal(await entityGrid.locator('[data-polaroid-portrait]').count(),4,
  'only PG, PNG and monster cards use polaroids');
 assert.equal(await entityGrid.locator('[data-polaroid-info]').count(),4,
  'only entity cards have the notebook information background');
 assert.ok(await entityGrid.locator('[data-polaroid-info]').first().evaluate(panel=>{
  const style=getComputedStyle(panel);
   return style.backgroundSize==='cover'&&style.backgroundImage.includes('pg-notepad-soft-lines')&&
   getComputedStyle(panel.querySelector('h3')).color==='rgb(41, 28, 19)';
 }), 'notebook is cropped proportionally and lettering uses dark ink');
 assert.equal(await page.locator('[data-polaroid-portrait] [data-polaroid-frame]').count(),4);
 assert.equal(await page.locator('[data-polaroid-portrait] [data-polaroid-texture]').count(),3,
  'only portraits without photos retain the original dark texture');
 assert.equal(await entityGrid.locator('[data-campaign-character-id] [data-polaroid-portrait]')
  .first().evaluate(frame=>{
   const card=frame.closest('.group');
   const style=getComputedStyle(card);
   return style.borderTopLeftRadius==='0px'&&style.borderBottomLeftRadius==='0px'&&
    style.borderTopRightRadius==='0px'&&style.borderBottomRightRadius==='0px';
  }),true,'polaroid cards have square corners on both sides');
   assert.equal(await page.locator('[data-polaroid-portrait] img[src$="/icon-source-1024.png"]').count(),4,
    'the placeholder logo is also sampled inside the PG lens');
   assert.equal(await entityGrid.locator('[data-campaign-character-id] [data-polaroid-magnified]').count(),1,
    'only PGs have a magnifying lens');
   assert.deepEqual(await entityGrid.locator('[data-polaroid-magnified]').first().evaluate(element=>{
    const lens=element.getBoundingClientRect();
    const frame=element.closest('[data-polaroid-portrait]').getBoundingClientRect();
    return [lens.left-frame.left,lens.top-frame.top,lens.width,lens.height].map(Math.round);
   }),[10,89,54,54],'the lens backing extends beneath the lower metal rim');
   assert.equal(await entityGrid.locator('[data-polaroid-magnified] > div').first()
    .evaluate(element=>getComputedStyle(element).transform),'matrix(1.12, 0, 0, 1.12, 0, 0)',
   'the lens magnifies by exactly 12% without an additional offset');
   assert.equal(await entityGrid.locator('[data-polaroid-magnified]').first().evaluate(element=>
    getComputedStyle(element).backgroundColor),'rgb(0, 0, 0)',
   'transparent pixels in any portrait reveal a dark backing, never the white frame');
   assert.ok(await entityGrid.locator('[data-polaroid-magnified]').first().evaluate(element=>
    getComputedStyle(element).backgroundImage.includes('polaroid-texture')),
   'the transparent placeholder uses the dark photo texture rather than a black disc');
   assert.equal(await entityGrid.locator('[data-polaroid-magnified] img').count(),1,
    'the lens samples the placeholder image, not the polaroid border');
  assert.equal(await entityGrid.locator('[data-polaroid-decoration][src*="npc-vintage-key"]').count(),2,
   'only the two PNGs have the vintage key');
  assert.equal(await entityGrid.locator('[data-polaroid-decoration]').count(),3,
   'monster card remains undecorated');
 assert.equal(await page.locator('[data-polaroid-portrait] img[alt="Custode con ritratto"]').count(),1,
  'chosen NPC portrait remains inside the frame');
 await entityGrid.locator('[data-polaroid-frame]').first().evaluate(img=>
  img.decode());
 assert.ok(await entityGrid.locator('[data-polaroid-frame]').first().evaluate(img=>
  img instanceof HTMLImageElement&&img.complete&&img.naturalWidth===1149));
 assert.equal(await entityGrid.locator('[data-campaign-category-divider]').count(),2,
  'no unlabeled category dividers');
 assert.equal(await page.locator('svg[class*="lucide"]').count(),0,
  'campaign home does not mix Lucide icons');
 await page.screenshot({path:resolve(root,'../../.local/qa-polaroid-campaign.png')});
 await page.setViewportSize({width:2000,height:1000});
 const pair=await entityGrid.locator('[data-polaroid-info]').evaluateAll(panels=>
  panels.filter(panel=>panel.querySelector('h3')?.textContent?.includes('Custode')||
   panel.querySelector('h3')?.textContent?.includes('Bibliotecaria'))
   .map(panel=>panel.closest('.group').getBoundingClientRect().toJSON()));
 assert.equal(pair.length,2);
 assert.ok(Math.abs(pair[0].y-pair[1].y)<1&&pair[1].x>pair[0].right,
  'two PNG cards share a row on a wide viewport');
 assert.equal(await entityGrid.evaluate(grid=>
  getComputedStyle(grid).gridTemplateColumns.split(' ').length),2,'grid has at most two columns');
 await page.screenshot({path:resolve(root,'../../.local/qa-polaroid-pair.png')});
 for(const width of [768,390]){
  await page.setViewportSize({width,height:900});
  const bounds=await entityGrid.locator('[data-polaroid-info]').first().evaluate(panel=>{
   const card=panel.closest('.group');
   return {card:card.getBoundingClientRect().toJSON(),
    grid:panel.closest('.aruba-campaign-entity-grid').getBoundingClientRect().toJSON(),
    image:card.querySelector('[data-polaroid-portrait]').getBoundingClientRect().toJSON()};
  });
  assert.ok(bounds.card.width<=bounds.grid.width+1,
   `card fits ${width}px grid: ${JSON.stringify(bounds)}`);
  assert.ok(Math.abs(bounds.image.width-140)<1,'polaroid keeps its size');
  await page.screenshot({path:resolve(root,`../../.local/qa-polaroid-${width}.png`)});
 }
 await page.setViewportSize({width:1366,height:900});
 await page.getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Invita giocatori a La scuola degli Orrori'}).click();
 const ownerDialog=page.getByRole('dialog',{name:'Invita giocatori'});
 await ownerDialog.waitFor();
 const accountButton=ownerDialog.getByRole('button',{name:'Invita un account'});
 const layout=await accountButton.evaluate(button=>{
  const icon=button.querySelector('svg');
  const rect=button.getBoundingClientRect(),iconRect=icon.getBoundingClientRect();
  return {width:rect.width,height:rect.height,iconY:iconRect.top+iconRect.height/2,
   textY:rect.top+rect.height/2,display:getComputedStyle(button).display};
 });
 assert.ok(layout.height<52&&Math.abs(layout.iconY-layout.textY)<5,JSON.stringify(layout));
 assert.ok((await ownerDialog.boundingBox()).width<=500,'owner dialog is compact');
 await accountButton.click();
 const dialog=page.getByRole('dialog',{name:'Invita un account'});
 const input=dialog.getByRole('textbox',{name:'Account'});
  await input.fill('Gioc');
  await dialog.getByRole('button',{name:'Giocatrice QA'}).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'Giocatore iscritto (già in Campagna)'}).isDisabled(),true);
  assert.equal(await dialog.getByRole('button',{name:'Giocatore invitato (invito già inoltrato)'}).isDisabled(),true);
  const sendButton=dialog.getByRole('button',{name:'Invia invito'});
  const sendLayout=await sendButton.evaluate(button=>{
   const icon=button.querySelector('svg');
   const rect=button.getBoundingClientRect(),iconRect=icon.getBoundingClientRect();
   return {height:rect.height,iconY:iconRect.top+iconRect.height/2,
    textY:rect.top+rect.height/2};
  });
  assert.ok(sendLayout.height<52&&Math.abs(sendLayout.iconY-sendLayout.textY)<5,JSON.stringify(sendLayout));
  assert.ok((await dialog.boundingBox()).width<=500,'account dialog is compact');
 assert.equal(await dialog.getByText('private@fixture.invalid').count(),0,'email is not shown');
 await dialog.getByRole('button',{name:'Giocatrice QA'}).click();
 assert.equal(await input.inputValue(),'Giocatrice QA');
 assert.equal(await dialog.getByRole('button',{name:'Giocatrice QA'}).count(),0,'suggestions close');
 assert.ok(searches>0);
 await dialog.getByRole('button',{name:'Invia invito'}).click();
  assert.deepEqual(sent,{inviteeId:invitee},'send still uses the selected account ID');
  assert.equal(rotations,0,'account invite must not rotate code');
  assert.deepEqual(errors,[]);
 console.log('OWNER_ACCOUNT_INVITE_BROWSER_QA_OK');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>vite.httpServer.close(resolve));
}
