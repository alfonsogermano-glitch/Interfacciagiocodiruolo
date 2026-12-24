import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('campaign session entry requires exact bootstrap membership and role',()=>{
 const main=read('../src/main.tsx');
 assert.match(main,/user\.campaignMemberships\.find\(member=>member\.userId===user\.id&&member\.campaignId===activeCampaign\.id\)/);
 assert.match(main,/activeSessionRole=activeCampaignOwned\?'gm':'player'/);
 assert.match(main,/user\?\.gameSessionEnabled&&activeSessionMembership\?\.role===activeSessionRole/);
 assert.match(main,/onToggleSession=\{\(\)=>\{if\(!activeSessionEnabled\)return;const active=liveCampaignId===activeCampaign\.id;setLiveChannelReady\(false\);setLiveCampaignId\(current=>current===activeCampaign\.id\?null:activeCampaign\.id\);if\(!active&&activeCampaignOwned\)\{[\s\S]*?setSection\('map'\);/);
});

test('GM Avvia sessione enters the original map workspace directly like Vercel',()=>{
 const home=read('../src/ArubaCampaignHome.tsx');
 assert.match(home,/sessionActive\?'Termina':'Avvia sessione'/);
 assert.doesNotMatch(home,/Entra nella sessione|Esci dalla sessione|Apri mappa/);
});

test('player waits on CampaignHome and auto-enters the workspace once the verified GM room exists',()=>{
 const home=read('../src/ArubaCampaignHome.tsx');
 const live=read('../src/ArubaGmLiveScene.jsx');
 const main=read('../src/main.tsx');
 assert.match(home,/In attesa che il Game Master avvii la sessione di gioco\.\.\./);
 assert.match(main,/import \{probeArubaHostRoom,ARUBA_PLAYER_ROOM_POLL_MS\} from '\.\/ArubaPlayerRoomProbe\.mjs'/);
 assert.match(main,/if\(status\.state!=='ready'\|\|section!=='session'\|\|!activeCampaign\|\|activeCampaignOwned\|\|!activeSessionEnabled\)return;/);
 assert.match(main,/const available=await probeArubaHostRoom\(campaignId\);/);
 assert.match(main,/if\(available\)\{setLiveChannelReady\(false\);setLiveCampaignId\(current=>current===campaignId\?current:campaignId\);\}/);
 assert.match(main,/if\(liveCampaignId!==activeCampaign\.id\|\|!liveChannelReady\)return;\s*setSessionPanel\(null\);closeSessionCharacter\(\);setEntityDetail\(null\);setSection\('map'\);/);
 assert.match(main,/visible=\{false\}/);
 assert.match(main,/onConnectFailed=\{\(\)=>\{if\(activeCampaign\.ownerId===user\.id\)return;\s*setLiveChannelReady\(false\);setLiveCampaignId\(current=>current===activeCampaign\.id\?null:current\);\}\}/);
 assert.match(live,/if\(expectedRole==='player'\)onConnectFailed\(\);/);
 assert.match(live,/if\(active===true\)start\(\)/);
 assert.match(live,/if\(active===false\)stop\(\)/);
 assert.match(live,/if\(!authorized\)\{setError\('Connessione multiplayer non autorizzata'\)/);
});
