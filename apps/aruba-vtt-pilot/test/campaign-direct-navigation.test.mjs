import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('campaign cards and sidebar enter directly without the redundant selection panel',()=>{
 const main=read('main.tsx');
 const open=main.slice(main.indexOf('function openCampaign(id:string)'),main.indexOf('function applyCampaignBranding'));
 assert.match(open,/setSection\('session'\)/);
 assert.doesNotMatch(main,/className="selected-campaign"|Campagna selezionata|Chiudi selezione/);
 assert.match(main,/onSelectCampaign=\{campaign=>openCampaign\(campaign\.id\)\}/);
});
test('campaign card menu keeps owner-only authorized edit and invite actions',()=>{
 const cards=read('ArubaCampaignsPage.tsx');
 assert.match(cards,/campaign\.ownerId===ownerId&&<ArubaCampaignMenu/);
 assert.match(cards,/onEditCampaign\(campaign\.id\)/);
 assert.match(cards,/onInviteCampaign\(campaign\.id\)/);
 assert.match(cards,/event\.target===event\.currentTarget/);
 const main=read('main.tsx');
 assert.match(main,/function editOwnedCampaignFromList/);
 assert.match(main,/function inviteToOwnedCampaignFromList/);
});
