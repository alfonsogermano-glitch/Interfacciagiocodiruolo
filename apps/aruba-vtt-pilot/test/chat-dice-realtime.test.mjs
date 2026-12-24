import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('remote history refresh reads authoritative rolls and never submits locally',()=>{
 for(const [file,start,end] of [
  ['../src/ArubaDiceTools.tsx','const starts=await loadDiceStarts','},[campaign.id,chatEnabled]'],
  ['../src/ArubaQuickDice.tsx','const messages=await loadChatMessages','},[campaignId,chatEnabled]'],
 ]){
  const source=read(file);
  const refresh=source.slice(source.indexOf(start),source.indexOf(end));
  assert.ok(refresh.length>0);
  // Remote results may animate (presentation), but must never re-roll,
  // publish locally or write a second server row.
  assert.doesNotMatch(refresh,/rollDiceFormula\(|setAnimatedRoll\(|publishArubaRoll\(|saveRollEntry\(/);
  assert.match(source,/subscribeChatRefresh/);
  assert.doesNotMatch(source,/setInterval/);
 }
});
test('private unread and subscriptions are event-driven, with authoritative inbox replacement',()=>{
 const service=read('../src/ArubaPrivateChatService.ts');
 const rail=read('../src/ArubaSessionRightRail.tsx');
 assert.match(service,/subscribeChatRefresh/);assert.doesNotMatch(service,/setInterval/);
 assert.match(rail,/subscribeChatRefresh\(campaignId,refresh,\{privateChat:true\}\)/);
 assert.doesNotMatch(rail,/setInterval/);
 assert.match(service,/refreshPrivateInbox[\s\S]*mergePrivateMessages\(\[\],inbox\)/);
});
test('public chat dot is seeded once, cleared on read, and set only for later arrivals',()=>{
 const rail=read('../src/ArubaSessionRightRail.tsx');
 assert.match(rail,/chatUnread&&<span data-chat-unread/);
 assert.match(rail,/if\(!seen\)\{writeChatLastSeen\(campaignId,latest\);setChatUnread\(false\);return;\}/);
 assert.match(rail,/latest>seen\)setChatUnread\(true\)/);
 assert.match(rail,/panelRef\.current==='chat'&&!privateRef\.current/);
 assert.match(rail,/activePanel!=='chat'\|\|privateUnread\)return/);
 assert.match(rail,/loadLatestChatAt\(campaignId\)[\s\S]*writeChatLastSeen\(campaignId,latest\)[\s\S]*setChatUnread\(false\)/);
 assert.doesNotMatch(rail,/initialChat/);
});
test('quick dice dot is driven by previously unseen server rolls',()=>{
 const tools=read('../src/ArubaDiceTools.tsx');
 // The mounted original DiceQuickRollFloating consumes historyUnread here.
 assert.match(tools,/knownSharedRollIds\.current\.has\(roll\.id\)/);
 assert.match(tools,/if\(!historyOpenRef\.current\)setUnread\(true\)/);
 assert.match(tools,/historyOpen,setHistoryOpen]=useState\(false\),\[historyUnread,setUnread\]=useState\(false\)/);
 const quick=read('../src/ArubaQuickDice.tsx');
 assert.match(quick,/knownRollIds\.current\.has\(roll\.id\)/);
 assert.match(quick,/aria-label="Nuovi tiri"/);
});
test('only fresh authorized starts animate; initial hydration and reconnect never replay',()=>{
 const tools=read('../src/ArubaDiceTools.tsx');
 assert.match(tools,/const incoming=shared\.filter\(roll=>!knownSharedRollIds\.current\.has\(roll\.id\)\)/);
 assert.match(tools,/selectFreshDiceStarts\(starts,knownStartIds\.current,user\.id,\{initial:initialShared\.current\}\)/);
 assert.ok(tools.indexOf('const starts=await loadDiceStarts')<tools.indexOf('const messages=await loadChatMessages'));
 assert.match(tools,/holdDiceRoll\(campaign\.id,next\.id\)/);
 assert.match(tools,/setAnimation\(next\.roll\)/);
 assert.match(tools,/releaseDiceRoll\(campaign\.id,animation\.id\)/);
 assert.match(tools,/announceDiceStart\(result\)/);
 assert.match(tools,/knownSharedRollIds\.current\.add\(result\.id\)/);
 const animation=read('../src/ArubaDice3D.tsx');
 assert.match(animation,/let stage:'import'\|'init'\|'play'='import'/);
 assert.match(animation,/console\.error\(`\[Dice3D\] \$\{stage\} non riuscito:`,error\)/);
 assert.match(animation,/non si è fermato entro/);
 assert.match(animation,/document\.visibilityState==='visible'/);
 const renderer=read('../../../src/app/components/session/dice/dice3dRenderer.ts');
 assert.match(renderer,/renderer\?\.dispose\?\.\(\)/);
 assert.match(renderer,/renderer\?\.forceContextLoss\?\.\(\)/);
 assert.match(renderer,/document\.visibilityState === 'hidden'/);
 assert.match(renderer,/document\.addEventListener\('visibilitychange', visibilityChanged\)/);
});
test('hiding the roller ends only its own WebGL presentation; viewers keep their result held',()=>{
 const tools=read('../src/ArubaDiceTools.tsx');
 assert.match(tools,/document\.visibilityState!=='hidden'\|\|!pendingRollPublish\.current\)return/);
 assert.match(tools,/animationComplete\(\);\s*setAnimation\(null\)/);
 assert.match(tools,/holdDiceRoll\(campaign\.id,next\.id\)/);
 assert.match(tools,/releaseDiceRoll\(campaign\.id,animation\.id\)/);
});
test('a public result reaches history/chat and the server only after 3D settles',()=>{
 for(const file of ['../src/ArubaDiceTools.tsx','../src/ArubaQuickDice.tsx']){
  const source=read(file);
  assert.match(source,/onComplete=\{(?:animationComplete|\(\)=>\{)/);
  assert.match(source,/pendingRollPublish\.current=(?:\(\)=>\{|\{id:result\.id,publish:\(\)=>\{)/);
  assert.match(source,/animationComplete\(\);[\s\S]{0,500}rollDiceFormula\(/);
  const roll=source.slice(source.indexOf('const roll=')>=0?source.indexOf('const roll='):source.indexOf('const submitLocalRoll='));
  const firstInstantiation=roll.indexOf('rollDiceFormula(');
  const firstPublish=Math.min(...['publishArubaRoll(result)','saveRollEntry(result)','setHistory(current=>','setRolls(current=>']
   .map(needle=>roll.indexOf(needle)).filter(index=>index>=0));
  assert.ok(firstPublish>firstInstantiation,'result must not be visible before the roll is computed');
  assert.match(roll,/reveal\(\)[\s\S]{0,500}saveRollEntry\(result\)|saveRollEntry\(result\)[\s\S]{0,500}reveal\(\)/);
  assert.match(source,/useEffect\(\(\)=>\(\)=>\{?\s*animationComplete\(\)/);
 }
});
