import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPilotSession,logoutPilot,validateBootstrap,validateCampaign,listOwnedCampaigns,createOwnedCampaign,updateOwnedCampaign,setCampaignBranding,listCharacterDrafts,createCharacterDraft,validateCharacterDraft,saveFullCharacterSheet,archiveOwnedCharacter,copyCharacterToCampaign} from '../src/client.mjs';
const user={id:'971e26ae-eecb-4f37-ad03-56b0c3000789',email:'tester@example.org',displayName:'Tester',role:'standard'};
const caps=enabled=>({campaigns:{read:enabled,write:enabled},characters:{read:false,write:false},gameSession:false});
const sample={id:'be2f1a87-b8ee-4b34-9da0-07efda11379a',ownerId:user.id,name:'Storia',description:'',ruleset:'hsc',createdAt:'2026-11-11'};
test('cookie-based login preserves explicit campaign feature gate',async()=>{
 let request;
 const x=await loadPilotSession(async(path,options)=>{
  request={path,options};return {status:200,ok:true,json:async()=>({user,backend:'aruba-staging',capabilities:caps(true)})};
 });
 assert.equal(x.campaignsEnabled,true);
 assert.equal(request.path,'/vtt/bootstrap');
 assert.equal(request.options.credentials,'same-origin');
 assert.equal(request.options.cache,'no-store');
 assert.equal(Object.isFrozen(x),true);
 assert.equal(validateBootstrap({user,backend:'aruba-staging',capabilities:caps(false)}).campaignsEnabled,false);
});
test('unverified session cannot enter the UI',async()=>{
 assert.equal(await loadPilotSession(async()=>({status:401,ok:false})),null);
 await assert.rejects(()=>loadPilotSession(async()=>({status:503,ok:false})),/non disponibile/);
});
test('campaigns and games remain fail-closed on malformed capabilities',()=>{
 for(const data of [
  {user,backend:'supabase',capabilities:caps(false)},
  {user:{...user,id:'spoofed'},backend:'aruba-staging',capabilities:caps(false)},
  {user,backend:'aruba-staging',capabilities:{...caps(false),gameSession:true}},
  {user,backend:'aruba-staging',capabilities:{...caps(false),campaigns:{read:true,write:false}}},
 ])assert.throws(()=>validateBootstrap(data));
});
test('campaign list is scoped to logged-in identity and rejects malformed records',async()=>{
 const list=await listOwnedCampaigns(async()=>({ok:true,json:async()=>({campaigns:[
  sample,{...sample,id:'be2f1a87-b8ee-4b34-9da0-07efda11379b',ownerId:'22345678-1234-4123-8123-123456789abc'}]})}),user.id);
 assert.equal(list.length,1);
 assert.equal(list[0].ownerId,user.id);
 assert.throws(()=>validateCampaign({...sample,name:null}));
});
test('campaign creation passes only whitelisted fields with same-origin cookies',async()=>{
 let sent;
 const created=await createOwnedCampaign(async(path,options)=>{
  sent={path,options};return {ok:true,json:async()=>({campaign:sample})};
 },{name:'Storia',description:'',ruleset:'hsc'},user.id);
 assert.equal(created.id,sample.id);
 assert.equal(sent.path,'/vtt/campaigns');
 assert.equal(sent.options.credentials,'same-origin');
 assert.deepEqual(Object.keys(JSON.parse(sent.options.body)).sort(),['description','name','ruleset']);
 await assert.rejects(()=>createOwnedCampaign(async()=>{}, {name:'Storia',description:'',ruleset:'invalid'},user.id));
 await assert.rejects(()=>createOwnedCampaign(async()=>({ok:true,json:async()=>({campaign:{...sample,ownerId:'22345678-1234-4123-8123-123456789abc'}})}),
  {name:'Storia',description:'',ruleset:'hsc'},user.id),/Proprietario/);
});
test('logout uses server revocation without local storage',async()=>{
 let req;
 await logoutPilot(async(path,options)=>{req={path,options};return {ok:true};});
 assert.equal(req.path,'/auth/logout');
 assert.equal(req.options.method,'POST');
 const text=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(text,/supabase|localStorage|sessionStorage|Bearer/);
});

test('visual-only icon test keeps original left and right purposes distinct',()=>{
 const code=readFileSync(new URL('../src/icon-study.tsx',import.meta.url),'utf8');
 const left=readFileSync(new URL('../../../src/app/layout/LeftSidebar.tsx',import.meta.url),'utf8');
 const right=readFileSync(new URL('../../../src/app/layout/GmSectionSidebar.tsx',import.meta.url),'utf8');
 assert.match(left,/w-\[100px\]/);
 assert.match(left,/label="Panoramica"/);
 assert.match(left,/label="Personaggi"/);
 assert.match(left,/label="Campagne"/);
 assert.match(right,/w-20/);
 assert.match(right,/id: 'chapters'/);
 assert.match(right,/id: 'npcs'/);
 assert.match(code,/SINISTRA · NAVIGAZIONE UTENTE/);
 assert.match(code,/DESTRA · STRUMENTI GM/);
 assert.doesNotMatch(code,/fetch\(/);
});

test('Aruba pilot preserves the original Hollowgate left/right rail positions',()=>{
 const code=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 const left=code.slice(code.indexOf('const leftMenu='),code.indexOf('const gmMenu='));
 const right=code.slice(code.indexOf('const gmMenu='),code.indexOf('const menu='));
 for(const text of ['Panoramica','Personaggi','Campagne'])assert.ok(left.includes("label:'"+text+"'"));
 for(const text of ['Capitoli e Scene','Preparazione','Schede','PNG','Mostri','Indizi','Archivio Oggetti'])assert.ok(right.includes("label:'"+text+"'"));
 assert.match(code,/id:'npcs',label:'PNG',Icon:IdentificationBadgeIcon/);
 assert.match(code,/id:'monsters',label:'Mostri',Icon:GhostIcon/);
 assert.match(code,/<LeftSidebar/);
 assert.match(code,/<ArubaGmSectionSidebar/);
 assert.match(code,/<AppShell className="workspace"/);
 assert.match(code,/mainAreaClassName="main-area" workspaceRowClassName="main-workspace-row"/);
 assert.ok(code.indexOf('<LeftSidebar')<code.indexOf('<ArubaGmSectionSidebar'));
 assert.match(css,/\.primary-sidebar\{width:100px/);
 assert.match(css,/\.gm-sidebar\{width:80px/);
 assert.doesNotMatch(code,/from ['"](?:@supabase\/supabase-js|lucide-react)['"]/);
});

test('campaign selection is only offered for Aruba-authorized owned or joined campaigns',()=>{
 const code=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(code,/availableCampaigns\.some\(c=>c\.id===id\)/);
  assert.match(code,/loadCampaignCollections\(fetcher,user\)/);
  const collections=readFileSync(new URL('../src/campaign-collections.mjs',import.meta.url),'utf8');
  assert.match(collections,/user\.playerCharactersEnabled\?listJoinedPlayerCampaigns\(fetchImpl\)/);
 assert.match(code,/availableCampaigns\.find\(c=>c\.id===activeCampaignId\)/);
 assert.match(code,/setActiveCampaignId\(id=>\[\.\.\.owned,\.\.\.joined\]\.some\(c=>c\.id===id\)\?id:null\)/);
 assert.match(code,/activeCampaignOwned=!!\(user&&activeCampaign&&activeCampaign\.ownerId===user\.id/);
 assert.match(code,/onSelectCampaign=\{campaign=>openCampaign\(campaign\.id\)\}/);
 assert.match(code,/onSelectCampaign=\{campaign=>openCampaign\(campaign\.id\)\}/);
 assert.doesNotMatch(code,/localStorage|sessionStorage/);
});

test('campaign edit calls PATCH with only editable fields and rejects forged response ownership',async()=>{
 let sent;
 const updated=await updateOwnedCampaign(async(path,options)=>{
  sent={path,options};return {ok:true,json:async()=>({campaign:{...sample,name:'Aggiornata'}})};
 },sample.id,{name:' Aggiornata ',description:''},user.id);
 assert.equal(updated.name,'Aggiornata');
 assert.equal(sent.path,'/vtt/campaigns/'+sample.id);
 assert.equal(sent.options.method,'PATCH');
 assert.equal(sent.options.credentials,'same-origin');
 assert.deepEqual(JSON.parse(sent.options.body),{name:'Aggiornata',description:''});
 await assert.rejects(()=>updateOwnedCampaign(async()=>{},sample.id,{name:'X',description:'',ruleset:'custom'},user.id));
 await assert.rejects(()=>updateOwnedCampaign(async()=>({ok:true,json:async()=>({campaign:{...sample,ownerId:'22345678-1234-4123-8123-123456789abc'}})}),
  sample.id,{name:'X',description:''},user.id),/autorizzata/);
});

test('home overview follows the original HomeScreen geometry without an empty right rail',()=>{
 const code=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(code,/contentClassName=\{`content\$\{section==='home'\?' home-content':''\}`\}/);
 assert.match(vite,/src="\/vtt\/assets\/hollowgate-logo\.png"/);
 assert.match(vite,/src="\/vtt\/assets\/icon-source-1024\.png"/);
 assert.match(code,/className="home-hero"/);
 assert.match(code,/className="home-section-heading"/);
 assert.match(code,/import \{CampaignBannerDisplay\} from '\.\.\/\.\.\/\.\.\/src\/app\/components\/shared\/CampaignBannerDisplay'/);
 assert.match(code,/<CampaignBannerDisplay campaign=\{recent\} size="compact"\/>/);
 assert.match(code,/campaign=\{recentCampaign\}/);
 assert.match(code,/const recentCampaign=selectRecentCampaign\(availableCampaigns,campaignRecency\)/);
 assert.match(css,/\.home-content>\.home-section\{margin-top:56px\}/);
 assert.match(css,/\.home-content \.quick-card h3\{[^}]*font-size:18px/);
 assert.match(css,/\.home-content \.quick-card-icon\{[^}]*width:36px;height:36px;margin-bottom:16px/);
 assert.match(css,/@media\(max-width:639px\)\{[\s\S]*\.home-content \.quick-grid\{grid-template-columns:1fr\}/);
 assert.match(code,/activeCampaignOwned&&\(gmMenu\.some\(item=>item\.id===section\)\|\|section==='campaigns'\)/);
 assert.doesNotMatch(code,/section!=='characters'&&<ArubaGmSectionSidebar/);
});

test('right GM sidebar starts beneath the full-width top bar, as in original AppShell',()=>{
 const code=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 const shell=readFileSync(new URL('../../../src/app/layout/AppShell.tsx',import.meta.url),'utf8');
  assert.match(shell,/\{topbar\}[\s\S]*workspaceRowClassName[\s\S]*\{rightSidebar\}/);
  assert.match(code,/mainAreaClassName="main-area" workspaceRowClassName="main-workspace-row"/);
  assert.match(code,/contentClassName=\{`content\$\{section==='home'\?' home-content':''\}`\}/);
  assert.ok(code.indexOf('topbar={<')<code.indexOf('rightSidebar={'));
 assert.match(css,/\.main-area\{[^}]*display:flex;flex-direction:column/);
 assert.match(css,/\.main-workspace-row\{[^}]*display:flex;flex:1/);
 assert.match(css,/\.main-workspace-row>\.gm-sidebar\{height:100%/);
 assert.match(css,/\.topbar\{flex-shrink:0\}/);
 assert.doesNotMatch(css,/\.gm-sidebar\{[^}]*margin-top:/);
});

test('Aruba session reuses the ORIGINAL dice game engine and quick-roll state without Supabase',()=>{
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
  const src=readFileSync(new URL('../src/ArubaDiceTools.tsx',import.meta.url),'utf8');
  const quick=readFileSync(new URL('../../../src/app/components/session/dice/DiceQuickRollFloating.tsx',import.meta.url),'utf8');
 const engine=readFileSync(new URL('../../../src/app/components/session/dice/diceEngine.ts',import.meta.url),'utf8');
   assert.match(main,/<ArubaSessionDiceBoundary enabled=\{section==='session'\|\|section==='map'\}/);
   assert.match(src,/<ArubaDiceToolsProvider key=\{campaign\.id\+':'\+user\.id\}/);
   assert.match(src,/import \{cryptoDiceRng,rollDiceFormula\} from '\.\.\/\.\.\/\.\.\/src\/app\/components\/session\/dice\/diceEngine'/);
  assert.match(quick,/addStandardQuickDie, buildQuickRollItems, clearQuickRoll/);
   assert.match(src,/identity=\{campaignId:campaign.id,rollerId:user.id,rollerName:user.displayName\}/);
   assert.match(src,/rollDiceFormula\(\{identity,request\}\)/);
  assert.match(src,/result.visibility==='public'/);
  assert.match(src,/result\.visibility==='secret'&&campaign\.ownerId!==user\.id/);
  assert.match(src,/isSecretDiceRollPayload\(result,campaign\.id,result\?\.rollerId\)/);
 assert.doesNotMatch(src,/supabase|sessionStorage|localStorage|Math\.random/);
 assert.match(engine,/cryptoDiceRng/);
 assert.match(engine,/validateDiceFormula/);
});

test('Aruba campaign modal is above the local dice toolbar',()=>{
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.aruba-dice-floating\{[^}]*z-index:20/);
 assert.match(css,/\.modal-backdrop\{z-index:50\}/);
});

test('character draft client enforces campaign/owner isolation',async()=>{
 const id='ee2f1a87-b8ee-4b34-9da0-07efda11379a';
 const value={id,campaignId:sample.id,ownerId:user.id,name:'PG',status:'draft',sheetData:{}};
 let sent;
 const list=await listCharacterDrafts(async(path,options)=>{sent={path,options};return {ok:true,json:async()=>({characters:[value]})};},sample.id,user.id);
 assert.equal(list.length,1);assert.equal(sent.options.credentials,'same-origin');
 const draft=await createCharacterDraft(async(path,options)=>{sent={path,options};return {ok:true,json:async()=>({character:value})};},sample.id,' PG ',user.id);
 assert.equal(draft.id,id);assert.deepEqual(JSON.parse(sent.options.body),{campaignId:sample.id,name:'PG'});
 await assert.rejects(()=>listCharacterDrafts(async()=>({ok:true,json:async()=>({characters:[{...value,ownerId:'forged'}]})}),sample.id,user.id));
 assert.throws(()=>validateCharacterDraft({...value,sheetData:null}));
});
test('characters section links real Aruba draft storage without replacing original wizard',()=>{
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const draft=readFileSync(new URL('../src/ArubaCharacterDrafts.tsx',import.meta.url),'utf8');
 assert.match(main,/section==='characters'/);
 assert.match(main,/user.charactersEnabled\?/);
 assert.match(draft,/CharacterCreationWizard/);
 assert.doesNotMatch(draft,/supabase|localStorage|sessionStorage/);
});

test('original HSC wizard mounts unmodified, with Aruba-only image dependency and original rules',()=>{
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 const page=readFileSync(new URL('../src/ArubaCharacterDrafts.tsx',import.meta.url),'utf8');
 const original=readFileSync(new URL('../../../src/app/components/gm/CharacterCreationWizard.tsx',import.meta.url),'utf8');
 const shim=readFileSync(new URL('../src/ArubaImagePending.tsx',import.meta.url),'utf8');
 assert.match(page,/from '\.\.\/\.\.\/\.\.\/src\/app\/components\/gm\/CharacterCreationWizard'/);
 assert.match(page,/rulesetFor\(editing.campaignId\)==='hsc'/);
 assert.match(page,/onAdd=\{character=>\{void save\(character\);\}\}/);
 assert.match(vite,/aruba-legacy-image-safety/);
 assert.match(vite,/ImageCropUploadModal/);
 assert.match(shim,/Supabase Storage/);
 assert.doesNotMatch(shim,/import .*supabase/);
 for(const label of ['Informazioni Base','Stile e Viaggio','Equipaggiamento','Tratti'])
  assert.ok(original.includes(label));
});
test('Aruba full-sheet client preserves original mechanics but does not trust wizard ID',async()=>{
 const character={id:'untrusted-id',name:'Ken',player:'hacker',notes:'Storia',style:'Jock',
  viaggio:'Campione',ambiti:{Fisico:2},abilita:{Muscoli:2},tratti:[],equipment:[]};
 const id='ee2f1a87-b8ee-4b34-9da0-07efda11379a';
 let sent;
 const response={id,ownerId:user.id,campaignId:sample.id,name:'Ken',sheetData:character,status:'active'};
 const value=await saveFullCharacterSheet(async(path,request)=>{
  sent={path,request};return {ok:true,json:async()=>({character:response})};
 },sample.id,id,character,user.id);
 assert.equal(value.status,'active');
 assert.equal(sent.path,'/vtt/characters/'+id);
 assert.equal(sent.request.credentials,'same-origin');
 const payload=JSON.parse(sent.request.body);
 assert.equal(payload.name,'Ken');
 assert.equal(payload.sheetData.id,undefined);
 assert.equal(payload.sheetData.player,undefined);
 assert.equal(payload.sheetData.style,'Jock');
 await assert.rejects(()=>saveFullCharacterSheet(async()=>({ok:true,json:async()=>({character:{...response,ownerId:'forged'}})}),sample.id,id,character,user.id));
 await assert.rejects(()=>saveFullCharacterSheet(async()=>{},sample.id,id,{...character,coverImageUrl:'https://bad.supabase.co/abc'},user.id));
});

test('original complete character sheet uses real Aruba save and owner-only soft archive',async()=>{
 const source=readFileSync(new URL('../src/ArubaCharacterDetailPanel.tsx',import.meta.url),'utf8');
 const original=readFileSync(new URL('../../../src/app/components/session/shared/EntityDetailView.tsx',import.meta.url),'utf8');
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(source,/import \{EntityDetailView\} from/);
  assert.match(source,/onUpdate=\{update\} canEdit=\{!draft\.personalOwnerId\}/);
  assert.match(source,/if\(draft\.personalOwnerId\|\|archiving\|\|busy\.current\)return/);
  assert.match(source,/if\(draft\.personalOwnerId\|\|busy\.current\)return/);
assert.match(source,/async function archive\(\)/);
 assert.match(source,/queue\.current=queue\.current\.catch/);
 for(const part of ['FrischezzaTracker','FoliaSpiral','ConditionsPanel','TurbePanel','EquipmentPanel'])
  assert.match(original,new RegExp(part));
 assert.match(vite,/ArubaTooltip/);
});
test('archive client uses same origin cookies and trusts no browser owner',async()=>{
 const uuid='ee2f1a87-b8ee-4b34-9da0-07efda11379a';let sent;
 const id=await archiveOwnedCharacter(async(url,request)=>{
  sent={url,request};return {ok:true,json:async()=>({archivedId:uuid})};
 },sample.id,uuid,user.id);
 assert.equal(id,uuid);assert.equal(sent.request.method,'DELETE');
 assert.equal(sent.request.credentials,'same-origin');
 assert.deepEqual(JSON.parse(sent.request.body),{campaignId:sample.id});
 await assert.rejects(()=>archiveOwnedCharacter(async()=>({ok:true,json:async()=>({archivedId:'other'})}),sample.id,uuid,user.id));
});
test('character copy client posts the atomic copy contract with validated target',async()=>{
 const source=sample.id;
 const characterId='ee2f1a87-b8ee-4b34-9da0-07efda11379a';
 const target='be2f1a87-b8ee-4b34-9da0-07efda11379b';
 let sent;
 const value={id:target,ownerId:user.id,campaignId:target,name:'Ken',status:'draft',sheetData:{}};
 const copied=await copyCharacterToCampaign(async(url,request)=>{sent={url,request};return {ok:true,json:async()=>({character:value})};},characterId,target,user.id);
 assert.equal(copied.id,target);
 assert.equal(sent.url,'/vtt/characters/'+characterId+'/copy-to-campaign');
 assert.equal(sent.request.method,'POST');
 assert.equal(sent.request.credentials,'same-origin');
 assert.deepEqual(JSON.parse(sent.request.body),{campaignId:target});
 await assert.rejects(()=>copyCharacterToCampaign(async()=>({ok:true,json:async()=>({character:{...value,ownerId:'22345678-1234-4123-8123-123456789abc'}})}),characterId,target,user.id));
});

test('character endpoints reject HTML SPA fallback with actionable error instead of Unexpected token',async()=>{
 const htmlResponse={ok:true,headers:{get:()=> 'text/html; charset=utf-8'},
  json:async()=>{throw SyntaxError("Unexpected token '<'")}};
 await assert.rejects(()=>listCharacterDrafts(async()=>htmlResponse,sample.id,user.id),
  /configurazione Caddy/);
 await assert.rejects(()=>createCharacterDraft(async()=>htmlResponse,sample.id,'Ken',user.id),
  /configurazione Caddy/);
});

test('global character entry respects original three tabs and invokes wizard without a redundant name input',()=>{
 const character=readFileSync(new URL('../src/ArubaCharacterDrafts.tsx',import.meta.url),'utf8');
 const layout=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(character,/EntityFilterToolbar/);
 assert.match(character,/EntityPagination/);
 assert.match(character,/id:'characters',label:'Personaggi'/);
 assert.match(character,/id:'npcs',label:'PNG'/);
 assert.match(character,/id:'monsters',label:'Mostri'/);
 assert.match(character,/onClick=\{\(\)=>\{setError\(null\);setEditingId\(null\);setCreating\(true\);\}\}/);
 assert.doesNotMatch(character,/name="name" required maxLength=\{120\}/);
 assert.match(character,/createCharacterDraft\(fetch,campaignId,character\.name,ownerId\)/);
  assert.match(layout,/activeCampaignOwned&&\(gmMenu\.some\(item=>item\.id===section\)\|\|section==='campaigns'\)\?<ArubaGmSectionSidebar/);
  assert.match(styles,/main-workspace-row>\.content:has\(input\[placeholder="Cerca personaggi\.\.\."\]\)/);
});

test('Aruba imports original EntityCard and FilterToolbar visual components, with safe image adapter',()=>{
 const page=readFileSync(new URL('../src/ArubaCharacterDrafts.tsx',import.meta.url),'utf8');
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/legacy-wizard.css',import.meta.url),'utf8');
 const original=readFileSync(new URL('../../../src/app/components/session/shared/EntityCard.tsx',import.meta.url),'utf8');
 const adapter=readFileSync(new URL('../src/ArubaPortraitEntityCard.tsx',import.meta.url),'utf8');
 assert.match(page,/import \{ArubaPortraitEntityCard\} from/);
 assert.match(page,/pageItems.map\(d=><ArubaPortraitEntityCard/);
 assert.match(adapter,/import \{EntityCard\} from/);
 assert.match(adapter,/return <EntityCard/);
 assert.doesNotMatch(vite,/'.\/DraggablePortrait':'ArubaPortraitPending\.tsx'/,
  'native portrait reads must reach the original renderer, not a permanent placeholder');
 assert.doesNotMatch(vite,/id==='\.\/DraggablePortrait' && importer\?\.endsWith\('\/src\/app\/components\/session\/shared\/EntityCard\.tsx'\)/);
 assert.match(css,/EntityCard\.tsx/);
 assert.match(original,/DraggablePortrait/);
});

test('global personaggi catalog loads all owned Aruba campaigns without requiring one selected',()=>{
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const page=readFileSync(new URL('../src/ArubaCharacterDrafts.tsx',import.meta.url),'utf8');
 assert.match(main,/<ArubaCharacterDrafts campaigns=\{campaigns\} activeCampaignId=\{activeCampaignId\} ownerId=\{user.id\}/);
 assert.match(page,/Promise\.all\(campaigns.map\(c=>listCharacterDrafts\(fetch,c.id,ownerId\)\)\)/);
 assert.match(page,/campaignNameFor\(d.campaignId\)/);
 assert.match(page,/onOpenDetail\(d.id,d.campaignId\)/);
 assert.match(page,/Seleziona una campagna High School Cthulhu/);
 assert.doesNotMatch(page,/localStorage|sessionStorage|supabase\.from/);
});

test('catalog opens original context rail and side panel via shared App state, never inline below archive',()=>{
 const app=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const archive=readFileSync(new URL('../src/ArubaCharacterDrafts.tsx',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../src/ArubaCharacterDetailPanel.tsx',import.meta.url),'utf8');
 const originalRail=readFileSync(new URL('../../../src/app/components/session/shared/EntityDetailRail.tsx',import.meta.url),'utf8');
 const originalPanel=readFileSync(new URL('../../../src/app/components/session/SlideOverPanel.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(app,/\[entityDetail,setEntityDetail\]=useState/);
 assert.match(app,/onOpenDetail=\{\(id,campaignId\)=>setEntityDetail/);
 assert.match(app,/<ArubaCharacterDetailPanel key=/);
 assert.doesNotMatch(archive,/CompleteCharacterSheet|ArubaCharacterSheetView|viewingId/);
 assert.match(archive,/onOpenDetail\(d.id,d.campaignId\)/);
 assert.match(bridge,/import \{EntityDetailRail,type EntityDetailRailSection\} from/);
 assert.match(bridge,/import \{SlideOverPanel\} from/);
 assert.match(bridge,/<SlideOverPanel isOpen onClose=\{\(\)=>void requestClose\(\)\} rightOffset="80px"/);
 assert.match(originalRail,/Scheda/);assert.match(originalRail,/Immagine/);assert.match(originalRail,/Token/);
 assert.match(originalPanel,/data-session-slide-over/);
 assert.match(css,/\.aruba-entity-rail\{position:fixed;top:76px;right:0;bottom:0/);
 assert.match(css,/\.aruba-entity-overlay \[data-session-slide-over="true"\]/);
 assert.match(bridge,/salvataggio|Salvataggio/);
});

test('context detail overlay cannot silently close on an in-flight failed save',()=>{
 const src=readFileSync(new URL('../src/ArubaCharacterDetailPanel.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(src,/async function requestClose\(\)/);
 assert.match(src,/await closeGuard\.current\(\)/);
 assert.match(src,/setCloseError\('Il salvataggio non è confermato/);
 assert.match(src,/registerCloseGuard\(\(\)=>queue\.current\)/);
 assert.match(src,/onClose=\{\(\)=>void requestClose\(\)\}/);
 assert.match(src,/className="aruba-entity-backdrop"/);
 assert.match(css,/\.aruba-entity-backdrop\{position:fixed;inset:0;z-index:895/);
});

test('real detail component owns Scheda, Immagine and Token with one shared Aruba save queue',()=>{
 const bridge=readFileSync(new URL('../src/ArubaCharacterDetailPanel.tsx',import.meta.url),'utf8');
 const original=readFileSync(new URL('../../../src/app/components/session/shared/EntityDetailView.tsx',import.meta.url),'utf8');
 const config=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(bridge,/draft\?<ArubaPersistedSheet draft=/);
 assert.match(bridge,/section=\{section\}/);
 assert.match(bridge,/<EntityDetailView/);
 assert.match(bridge,/activeSection=\{section\}/);
 assert.doesNotMatch(bridge,/section==='token'|section==='immagine'|CompleteCharacterSheet/);
 assert.match(bridge,/queue\.current=queue\.current\.catch/);
 for(const section of ['scheda','immagine','token'])assert.ok(original.includes("activeSection === '"+section+"'"));
 assert.match(original,/TokenStyleEditor/);
 assert.match(config,/ArubaEntityDependencies/);
 assert.doesNotMatch(bridge,/supabase\.from|localStorage/);
});

test('real EntityDetailView HSC is compiled with isolated data adapters and original base tabs',()=>{
 const panel=readFileSync(new URL('../src/ArubaCharacterDetailPanel.tsx',import.meta.url),'utf8');
 const original=readFileSync(new URL('../../../src/app/components/session/shared/EntityDetailView.tsx',import.meta.url),'utf8');
 const config=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 const adapter=readFileSync(new URL('../src/ArubaBaseEntityTabs.ts',import.meta.url),'utf8');
 assert.match(panel,/import \{EntityDetailView\}/);
 assert.match(panel,/<EntityDetailView/);
 assert.doesNotMatch(panel,/CompleteCharacterSheet/);
 for(const name of ['Riepilogo','Condizioni & Follia','Equipaggiamento','Origini','Storia'])assert.ok(original.includes(name));
 for(const source of ['useEntityTabs','RulesetContext','entitiesService','charactersService','entityReferenceService','EntityImageTab'])
  assert.ok(config.includes(source));
 assert.match(config,/aruba-disable-unmigrated-entity-custom-tab-actions/);
 assert.match(adapter,/handleAddCustomTab/);
 assert.match(adapter,/createArubaEntityNote/);
 assert.match(adapter,/saveArubaEntityNote/);
});

test('the actual original rich note editor remains the UI source, not a simplified Aruba replacement',()=>{
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 const rich=readFileSync(new URL('../../../src/app/components/session/shared/RichTextEditor.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(vite,/'\.\/RichTextEditor':'ArubaEntityDependencies\.tsx'/);
 assert.match(rich,/useEditor/);
 assert.match(rich,/TIPTAP_BLOCK_EXTENSIONS/);
 assert.match(rich,/InlineCheckbox/);
 assert.match(rich,/NOTE_TABLE_EXTENSIONS/);
});

test('note tabs are enabled only after authenticated server capability and never by a browser ownerId',()=>{
 const auth=readFileSync(new URL('../../aruba-api/src/auth-http.mjs',import.meta.url),'utf8');
 const client=readFileSync(new URL('../src/client.mjs',import.meta.url),'utf8');
 const app=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const tabs=readFileSync(new URL('../src/ArubaBaseEntityTabs.ts',import.meta.url),'utf8');
 const provider=readFileSync(new URL('../src/ArubaNotesCapability.tsx',import.meta.url),'utf8');
 const build=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(auth,/entityNotes:\{read:!!entityNotes,write:!!entityNotes\}/);
 assert.match(client,/entityNotesEnabled:c\.entityNotes\?\.read===true/);
 assert.match(app,/notesEnabled=\{user.entityNotesEnabled\}/);
 assert.match(tabs,/const supported=notesContext.enabled&&enabled/);
 assert.match(provider,/canEdit=\{enabled&&props.canEdit\}/);
 assert.match(build,/ArubaEntityTabBar/);
});

test('notes feature stays off until the Aruba API advertises capability in a verified bootstrap',()=>{
 const common={user,backend:'aruba-staging',capabilities:{
  campaigns:{read:true,write:true},characters:{read:true,write:true},
  entityNotes:{read:false,write:false},gameSession:false,
 }};
 assert.equal(validateBootstrap(common).entityNotesEnabled,false);
 assert.equal(validateBootstrap({...common,capabilities:{...common.capabilities,
  entityNotes:{read:true,write:true}}}).entityNotesEnabled,true);
 assert.throws(()=>validateBootstrap({...common,capabilities:{...common.capabilities,
  entityNotes:{read:true,write:false}}}));
 assert.throws(()=>validateBootstrap({...common,capabilities:{...common.capabilities,
  characters:{read:false,write:false},entityNotes:{read:true,write:true}}}));
});

test('the original character detail keeps direct RichTextEditor tabs, not Campaign NoteSubTabs',()=>{
 const detail=readFileSync(new URL('../../../src/app/components/session/shared/EntityDetailView.tsx',import.meta.url),'utf8');
 const campaignNotes=readFileSync(new URL('../../../src/app/components/session/shared/NoteSubTabs.tsx',import.meta.url),'utf8');
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(detail,/tabs.customTabs.map\(tab =>/);
 assert.match(detail,/onChangeRich=\{\(json\) => tabs.handleCustomTabRichContentChange\(tab.id, json\)\}/);
 assert.match(campaignNotes,/entityType: 'note'/);
 assert.doesNotMatch(vite,/code\.replace\(fromRich,replacement\)/);
 assert.doesNotMatch(vite,/import \{NoteSubTabs\} from '\.\/NoteSubTabs'/);
});

test('equipment catalog item images use the Aruba visual-asset store and stay capability gated',()=>{
 const page=readFileSync(new URL('../src/ArubaEquipmentCatalog.tsx',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/<ArubaEquipmentCatalog key=\{activeCampaign\.id\} campaignId=\{activeCampaign\.id\} enabled=\{user\.equipmentCatalogEnabled\} assetsEnabled=\{user\.visualAssetsEnabled\}\/>/);
 assert.match(page,/loadVisualAssetPreviews\(campaignId\)/);
 assert.match(page,/asset\.type==='item-image'/);
 assert.match(page,/visualAssetsStorage\.upsert\(asset\)/);
 assert.match(page,/update\('imageAssetId',asset\.id\)/);
 assert.doesNotMatch(page,/supabase|indexedDB|localStorage/i);
});

test('character image tab reuses original frames/cover UI with Aruba-only cover storage',()=>{
 const page=readFileSync(new URL('../src/ArubaCharacterImageEditor.tsx',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../src/ArubaCharacterDetailPanel.tsx',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 const runtime=readFileSync(new URL('../src/ArubaImageRuntime.ts',import.meta.url),'utf8');
 assert.match(page,/import \{EntityImageExtras\} from '\.\.\/\.\.\/\.\.\/src\/app\/components\/session\/shared\/EntityImageExtras'/);
 assert.match(page,/<EntityImageExtras entity=\{visible\} campaignId=\{campaignId\} entityType="character"/);
 assert.match(page,/DATA_IMAGE/);
 assert.match(page,/type:'other'/);
 assert.match(page,/visualAssetsStorage\.upsert\(asset\)/);
 assert.match(page,/coverImageUrl:saved\.imageDataUrl/);
 assert.doesNotMatch(page,/createClient|supabase\.from|indexedDB|localStorage/i);
 assert.match(vite,/'\.\.\/\.\.\/\.\.\/auth\/AuthContext':entityImageRuntime/);
 assert.match(vite,/'\.\.\/\.\.\/\.\.\/\.\.\/services\/storage\/visualAssetsStorage':'ArubaVisualAssetsStorage\.ts'/);
 assert.match(vite,/'\.\.\/\.\.\/\.\.\/\.\.\/services\/storage\/contentAssets':entityImageRuntime/);
 assert.match(bridge,/visualAssetsEnabled:boolean/);
 assert.match(bridge,/<ArubaCharacterImageEditor entity=/);
 assert.equal((main.match(/visualAssetsEnabled=\{user\.visualAssetsEnabled\}/g)??[]).length>=2,true);
 assert.match(runtime,/export const isSupabaseConfigured = false/);
 assert.match(runtime,/export const supabase = null/);
 assert.match(runtime,/Archivio immagini legacy disabilitato su Aruba/);
});

test('campaigns page mirrors the original layout with Aruba data and disabled logo upload',()=>{
 const page=readFileSync(new URL('../src/ArubaCampaignsPage.tsx',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(main,/<ArubaCampaignsPage campaigns=\{availableCampaigns\} loading=\{campaignLoading\}/);
 assert.doesNotMatch(main,/function CampaignList/);
 assert.doesNotMatch(main,/Le tue campagne/);
  assert.match(page,/h-\[156px\]/);
  assert.match(page,/w-\[154px\]/);
 assert.match(page,/className="aruba-campaign-cards"/);
  assert.match(page,/className="aruba-campaign-card flex h-\[156px\]/);
 assert.match(css,/\.aruba-campaign-cards\{display:flex;flex-direction:column/);
 assert.match(css,/\.aruba-character-portrait\{[^}]*width:140px/);
 assert.match(css,/\.aruba-character-card\{[^}]*min-height:150px/);
 assert.match(page,/function CampaignPortrait/);
  assert.match(page,/h-full w-\[154px\]/);
 assert.match(page,/className="relative z-10 h-full w-full object-cover"/);
 assert.doesNotMatch(page,/linear-gradient/);
 assert.doesNotMatch(page,/items-center justify-center p-5/);
 assert.match(page,/isOwner=\{campaign\.ownerId===ownerId\}/);
 assert.match(page,/import \{RulesetTag\} from '\.\.\/\.\.\/\.\.\/src\/app\/components\/shared\/RulesetTag'/);
 assert.match(page,/VISIBLE_RULESETS/);
 assert.match(page,/listOwnedCampaignRoster/);
 assert.match(page,/listCharacterDrafts/);
 assert.match(page,/listAssignedPlayerCharacters/);
 assert.doesNotMatch(page,/onLogoUnavailable/);
 assert.match(page,/disabled=\{!brandingEnabled\}/);
 assert.doesNotMatch(page,/supabase|indexedDB|localStorage/i);
 assert.match(css,/:has\(\.aruba-campaigns-page\)\{padding:24px\}/);
});

test('campaign branding validation accepts only same-campaign authenticated content URLs',async()=>{
 const asset='12345678-1234-4123-8123-123456789abd';
 const branded={id:'12345678-1234-4123-8123-123456789abc',ownerId:'12345678-1234-4123-8123-123456789abc',name:'Campaign',description:'',ruleset:'hsc',createdAt:'2026-11-14',logoUrl:'/vtt/campaigns/12345678-1234-4123-8123-123456789abc/visual-assets/'+asset+'/content',coverImageUrl:null};
 assert.equal(validateCampaign(branded).logoUrl,'/vtt/campaigns/12345678-1234-4123-8123-123456789abc/visual-assets/'+asset+'/content');
 assert.equal(validateCampaign(branded).coverImageUrl,null);
 assert.equal(validateCampaign({...branded,lastOpenedAt:'2026-12-02T10:00:00.000Z',updatedAt:'2026-12-02T09:00:00.000Z'}).lastOpenedAt,'2026-12-02T10:00:00.000Z');
 assert.equal(validateCampaign({...branded,updatedAt:'2026-12-02T09:00:00.000Z'}).updatedAt,'2026-12-02T09:00:00.000Z');
 assert.throws(()=>validateCampaign({...branded,lastOpenedAt:'not-a-date'}),/apertura campagna/i);
 assert.throws(()=>validateCampaign({...branded,updatedAt:'not-a-date'}),/modifica campagna/i);
 assert.throws(()=>validateCampaign({...branded,logoUrl:'https://evil.supabase.co/vtt/campaigns/x/visual-assets/y/content'}),/copertina/i);
 assert.throws(()=>validateCampaign({...branded,coverImageUrl:'/vtt/campaigns/98765432-9876-4987-8987-987654321abc/visual-assets/'+asset+'/content'}),/copertina/i);
});

test('campaign branding update targets the owner-only Aruba branding endpoint',async()=>{
 const id='12345678-1234-4123-8123-123456789abc';
 const asset='12345678-1234-4123-8123-123456789abd';
 const branded={id,ownerId:id,name:'Campaign',description:'',ruleset:'hsc',createdAt:'2026-11-14',logoUrl:'/vtt/campaigns/'+id+'/visual-assets/'+asset+'/content',coverImageUrl:null};
 let sent;
 const result=await setCampaignBranding(async(path,options)=>{sent={path,options};return {ok:true,json:async()=>({campaign:branded})};},id,{logoAssetId:asset,coverAssetId:null},id);
 assert.equal(sent.path,'/vtt/campaigns/'+id+'/branding');
 assert.equal(sent.options.method,'PUT');
 assert.deepEqual(JSON.parse(sent.options.body),{logoAssetId:asset,coverAssetId:null});
 assert.equal(result.id,id);
});
