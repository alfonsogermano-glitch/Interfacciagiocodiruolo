import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('chat does not alternate presence placeholders during directory polling',()=>{
 const source=readFileSync(new URL('../../../src/app/components/session/CampaignChatPanel.tsx',import.meta.url),'utf8');
 for(const text of ['Nessun partecipante online confermato','Caricamento partecipanti','Connessione…','setLoadingDirectory','setLiveReady']){
  assert.equal(source.includes(text),false,text);
 }
 assert.match(source,/online\.length > 0 && <div/);
 assert.match(source,/data-chat-online-count className="mb-1 h-4/);
 assert.match(source,/error \|\| !directoryReady \? '—' : online\.length/);
 assert.match(source,/onlineCampaignParticipants\(participants, presence\)/);
 assert.match(source,/aria-label=\{`Messaggio privato/);
 assert.match(source,/<SessionChatPanel incomingMessage=/);
});

test('presence heartbeat belongs to the session, survives panel switches and cleans up',()=>{
 const heartbeat=readFileSync(new URL('../src/ArubaChatHeartbeat.tsx',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 const aliases=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(heartbeat,/loadPrivateChatParticipants\(campaignId\)/);
 assert.match(heartbeat,/window\.setInterval\(\(\)=>void beat\(\),10000\)/);
 assert.match(heartbeat,/window\.clearInterval\(timer\)/);
 assert.match(main,/<ArubaChatHeartbeat/);
 assert.match(aliases,/campaignPresence'\)return resolve\(root,'src\/ArubaCampaignPresence\.ts'\)/);
});
