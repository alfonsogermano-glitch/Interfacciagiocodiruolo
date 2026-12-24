import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/ArubaGmLiveScene.jsx',import.meta.url),'utf8');
test('GM component closes transport and invalidates callbacks on campaign change or unmount',()=>{
 assert.match(source,/useEffect\(\(\)=>\(\)=>\{[\s\S]*?generation\.current\+\+;[\s\S]*?session\.current\?\.close\(\);[\s\S]*?\},\[campaign\.id\]\)/);
 assert.match(source,/session\.current\?\.close\(\);session\.current=null;onChannelReady\(false\)/);
});
test('live component accepts only the exact server-verified GM or player role',()=>{
 assert.match(source,/const expectedRole=campaign\.ownerId===bootstrap\.id\?'gm':'player'/);
 assert.match(source,/const authorized=membership\?\.role===expectedRole/);
 assert.match(source,/if\(!authorized\)\{setError\('Connessione multiplayer non autorizzata'\)/);
 assert.doesNotMatch(source,/campaign\.ownerId!==bootstrap\.id/);
});
test('shipping live component mounts verified WSS callbacks and TURN before channel readiness',()=>{
 assert.match(source,/createArubaWebRtcSignalingClient/);
 assert.match(source,/client\.connectWithTurn\(window\.fetch\.bind\(window\)\)/);
 assert.match(source,/onVerifiedPeer:proof=>binding\?\.onVerifiedPeer\(proof\)/);
 assert.match(source,/onPeerRevoked:proof=>\{binding\?\.onPeerRevoked\(proof\);onChannelReady\(expectedRole==='gm'&&binding\?\.attachedCount>0\);\}/);
 assert.match(source,/onClosed:\(\)=>onChannelReady\(false\)/);
 assert.match(source,/expectedRole==='player'&&\['peer-left','peer-failed'\]\.includes\(event\.state\)/);
 assert.match(source,/binding\?\.attachChannel\(peerId,channel\)/);
 assert.doesNotMatch(source,/createAuthorizedSceneSession/);
});
test('verified transport remains mounted while its status panel is limited to an active campaign session',async()=>{
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(source,/if\(!visible\)return null/);
 assert.match(main,/visible=\{false\}/);
 assert.match(main,/onConnectFailed=\{\(\)=>\{if\(activeCampaign\.ownerId===user\.id\)return;/);
 assert.match(main,/key=\{`\$\{activeCampaign\.id\}:live`\}/);
});
test('shipping live component retries early player joins until the verified host room exists',()=>{
 assert.match(source,/createArubaLiveRetry/);
 assert.match(source,/connect:\(\)=>connectOnce\(\)/);
 assert.match(source,/retryPolicy\.schedule\(\)/);
 assert.match(source,/retryPolicy\.cancel\(\)/);
 assert.match(source,/signalingReady=true;retryPolicy\.reset\(\)/);
});
test('a connected player leaves the live shell when the GM transport disappears',async()=>{
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(source,/event\.state==='peer-connected'\)playerWasConnected\.current=true/);
 assert.match(source,/\['peer-left','peer-failed','disconnected'\]\.includes\(event\.state\)/);
 assert.match(source,/playerWasConnected\.current=false;\s*onHostDisconnected\(\)/);
 assert.match(main,/onHostDisconnected=\{\(\)=>\{if\(activeCampaign\.ownerId===user\.id\)return;/);
 assert.match(main,/setLiveCampaignId\(current=>current===activeCampaign\.id\?null:current\)/);
 assert.match(main,/const \[topbarNotice,setTopbarNotice\]=useState<string\|null>\(null\)/);
 assert.match(main,/\{topbarNotice&&<div className="aruba-topbar-notice" role="status">/);
 assert.match(main,/<button type="button" aria-label="Chiudi avviso" onClick=\{\(\)=>setTopbarNotice\(null\)\}>Chiudi<\/button>/);
});
test('exhausted live retry explains that the player joined a campaign without a GM room',()=>{
 assert.match(source,/Nessuna sessione del GM nella campagna «\$\{campaign\.name\}»/);
 assert.match(source,/Campagna «\{campaign\.name\}» · Canale multiplayer autorizzato/);
});
test('GM Termina sessione from the map workspace clears the live session instead of leaving a host room',async()=>{
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/<ArubaOriginalSessionWorkspace campaign=\{\{\.\.\.activeCampaign,ruleset:activeCampaign\.ruleset as OriginalCampaign\['ruleset'\],updatedAt:activeCampaign\.createdAt\}\}\s*userId=\{user\.id\} onClose=\{\(\)=>\{setLiveChannelReady\(false\);setLiveCampaignId\(current=>current===activeCampaign\.id\?null:current\);setSessionPanel\(null\);closeSessionCharacter\(\);setEntityDetail\(null\);setSection\('session'\);\}\}\/>/);
});
