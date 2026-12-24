import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('campaign presence indicators use one authorized stream and clear stale state',()=>{
 const online=source('ArubaCampaignOnline.tsx');
  assert.match(online,/subscribeCampaignPresence\(campaignId,participants=>setSnapshot/);
  assert.match(online,/person\.isOnline===true/);
  assert.match(online,/setSnapshot\(\{campaignId,participants:\[\]\}\)/);
  assert.doesNotMatch(online,/setInterval/);
 const home=source('ArubaCampaignHome.tsx');
 assert.match(home,/useCampaignOnline\(campaign\.id,viewer\.campaignChatEnabled\)/);
 assert.match(home,/row\.characters\.map\(character=>characterCard\(character,row\.userId\)\)/);
 assert.match(home,/CampaignOnlineIndicator online=\{onlineIds\.has\(row\.userId\)\}/);
 assert.match(home,/viewer\.campaignChatEnabled\?<CampaignOnlineIndicator/);
 const rows=source('ArubaCampaignPlayerRows.tsx');
 assert.match(rows,/useCampaignOnline\(campaignId,presenceEnabled\)/);
 assert.match(rows,/CampaignOnlineIndicator online=\{onlineIds\.has\(row\.userId\)\}/);
 assert.match(rows,/presenceEnabled&&<CampaignOnlineIndicator/);
 const main=source('main.tsx');
 assert.match(main,/campaignChatEnabled:user\.campaignChatEnabled/);
 assert.match(main,/presenceEnabled=\{user\.campaignChatEnabled\}/);
  const cards=source('ArubaCampaignsPage.tsx');
  assert.match(cards,/subscribeCampaignPresence\(id,/);
  assert.doesNotMatch(cards,/setInterval/);
 assert.match(cards,/listCharacterAssignments\(fetch\.bind\(window\),campaign\.id\)/);
 assert.match(cards,/listOwnedCharacterClaims\(fetch\.bind\(window\),campaign\.id\)/);
 assert.match(cards,/playerId:draft\.personalOwnerId\?\?claims\.get\(draft\.id\)\?\?assignments\.get\(draft\.id\)/);
 assert.match(cards,/Promise\.allSettled/);
 assert.match(cards,/CampaignOnlineIndicator online=\{onlineByCampaign\[campaign\.id\]\?\.has\(character\.playerId\)===true\}/);
});

test('campaign portrait separator matches the card border',()=>{
 const cards=source('ArubaCampaignsPage.tsx');
  assert.match(cards,/h-full w-\[154px\]/);
  assert.match(cards,/aruba-campaign-card flex h-\[156px\][^"]*border-2 border-\[var\(--dash-border-soft\)\]/);
});
