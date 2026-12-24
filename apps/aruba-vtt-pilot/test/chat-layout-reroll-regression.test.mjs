import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=(relative)=>readFileSync(new URL(relative,import.meta.url),'utf8');

test('private chat does not reload its conversation on inbox revisions',()=>{
 const parent=source('../../../src/app/components/session/CampaignChatPanel.tsx');
 const privatePanel=source('../../../src/app/components/session/PrivateChatPanel.tsx');
 assert.doesNotMatch(parent,/refreshToken=\{revision\}/);
 assert.match(privatePanel,/\}, \[campaignId, peer\.id\]\)/);
 assert.match(privatePanel,/loading && feed\.length === 0/);
});

test('chat reroll delegates to the active dice session instead of publishing directly',()=>{
 const adapter=source('../src/ArubaChatDiceSession.ts');
 const session=source('../src/ArubaDiceTools.tsx');
 assert.match(adapter,/rerollResult:\(source:RollResult\)=>rerollInSession\?\.\(source\)/);
 assert.doesNotMatch(adapter,/rollDiceFormula/);
 assert.match(session,/registerArubaChatReroll\(rerollResult\)/);
});

test('single-die chat card uses compact total and consistent portraits',()=>{
 const card=source('../../../src/app/components/session/dice/DiceRollHistoryCard.tsx');
 const privatePanel=source('../../../src/app/components/session/PrivateChatPanel.tsx');
 assert.match(card,/compactSingleDie/);
 assert.match(card,/Totale \{primary\}/);
 assert.match(card,/variant === 'chat' \? 'h-10 w-10'/);
 assert.match(privatePanel,/h-10 w-10 shrink-0/);
});

test('quick-roll history reads public campaign rolls and local clear does not delete server rows',()=>{
 const quick=source('../src/ArubaQuickDice.tsx');
 assert.match(quick,/loadChatMessages\(campaignId\)/);
 assert.match(quick,/message\.kind==='roll'&&message\.roll\?\.visibility==='public'/);
 assert.match(quick,/setHiddenHistoryIds\(new Set\(visibleHistory\.map/);
  assert.match(quick,/subscribeChatRefresh\(campaignId,refresh\)/);
  assert.doesNotMatch(quick,/setInterval/);
 assert.match(quick,/\.sort\(\(left,right\)=>left\.createdAt-right\.createdAt/);
});

test('session rail shows authorized private unread messages and player sheets open visibly',()=>{
 const rail=source('../src/ArubaSessionRightRail.tsx');
 const app=source('../src/main.tsx');
 assert.match(rail,/loadPrivateChatInbox\(campaignId\)/);
 assert.match(rail,/isPrivateChatUnread\(message,userId\)/);
 assert.match(rail,/id==='chat'&&privateUnread/);
 assert.match(app,/user\.campaignNoteFoldersEnabled&&activeCampaign\)/);
  assert.match(app,/!activeCampaignOwned&&user\.playerCharactersEnabled&&\s*<ArubaPlayerSessionSheetsPanel/);
});

test('the mounted original dice history receives authorized public campaign rolls',()=>{
 const main=source('../src/main.tsx');
 const provider=source('../src/ArubaDiceTools.tsx');
 assert.match(main,/<ArubaOriginalDiceFloating\/>/);
 assert.match(provider,/loadChatMessages\(campaign\.id\)/);
 assert.match(provider,/message\.kind==='roll'&&message\.roll\?\.visibility==='public'/);
 assert.match(provider,/rolls:visibleRolls/);
 assert.match(provider,/\.sort\(\(left,right\)=>left\.createdAt-right\.createdAt/);
 assert.match(provider,/clearLocalHistory:\(\)=>\{setHiddenRollIds/);
});
