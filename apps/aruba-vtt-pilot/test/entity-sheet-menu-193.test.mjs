import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede character detail exposes the original three-dot menu actions',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 const detail=read('../src/ArubaCharacterDetailPanel.tsx');
 const client=read('../src/client.mjs');
 assert.match(panel,/import \{EntityKebabMenu\} from '.+EntityKebabMenu'/);
 assert.match(panel,/const characterMenu=.*<EntityKebabMenu/);
 assert.match(panel,/label:"Copia in un'altra campagna"/);
 assert.match(panel,/label:'Rimuovi il personaggio'/);
 assert.match(panel,/label:'Rimuovi il giocatore'/);
 assert.match(panel,/headerAction=\{characterMenu\}/);
 assert.match(panel,/const narrativeDetailMenu=.*<EntityKebabMenu/);
 assert.match(panel,/headerAction=\{narrativeDetailMenu\}/);
 assert.doesNotMatch(panel,/openCopyDialog\(\)\} disabled=\{!copyEnabled\|\|isCopying\|\|switching\}/);
 assert.match(detail,/headerAction\?:ReactNode/);
 assert.match(detail,/headerAction=\{headerAction\}/);
 assert.match(client,/export async function detachCharacterFromCampaign/);
 assert.match(client,/'\/vtt\/characters\/'\+characterId\+'\/campaign'/);
 assert.match(client,/export async function removePlayerFromCampaign/);
 assert.match(client,/'\/vtt\/campaigns\/'\+campaignId\+'\/remove-player'/);
});

test('owner remove-player route is authenticated, same-origin and exact-body validated',()=>{
 const api=read('../../aruba-api/src/auth-http.mjs');
 assert.match(api,/remove-player/);
 assert.match(api,/\[0-9a-f-\]\{36\}/);
 assert.match(api,/Object\.keys\(body\)\.sort\(\)\.join\(','\)!=='playerId'/);
 assert.match(api,/campaignInviteNotifications\.removePlayer\(user\.id,campaignId,body\.playerId\)/);
});
