import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Pinned token keeps the full GM menu and toggles the pin in place',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.doesNotMatch(viewport,/if \(token\.pinned\)\s*return/);
 assert.doesNotMatch(viewport,/Token fissato/);
 assert.doesNotMatch(viewport,/Rimuovi fissaggio token/);
 assert.doesNotMatch(viewport,/Fissa token/);
 assert.match(viewport,/token\.pinned \? 'Sblocca per i Giocatori' : 'Blocca per i Giocatori'/);
 assert.match(viewport,/aria-label=\{token\.pinned \? 'Sblocca per i Giocatori' : 'Blocca per i Giocatori'\}/);
 assert.match(viewport,/onClick=\{\(\) => applyTokenUpdate\(\{ pinned: !token\.pinned \}\)\}/);
 // The pin toggle no longer closes the menu; other icons (visibility, lock, etc.) stay available.
 assert.doesNotMatch(viewport,/applyTokenUpdate\(\{ pinned: true \}\);\s*setTokenMenu\(null\);/);
 assert.match(viewport,/const canControlToken = \(token: SessionMapToken\) => isOwner \|\| \(token\.pinned !== true && token\.locked !== true/);
});

test('Pinned tokens stay fixed for dragging/players but remain editable by the GM',()=>{
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 // Dragging still ignores pinned tokens.
 assert.match(workspace,/positions\[token\.id\] && !token\.pinned/);
 // GM updates/transforms/delete are not blocked by pinned.
 assert.doesNotMatch(workspace,/!token\.pinned \|\|\s*\(Object\.keys\(update\)\.length === 1 && update\.pinned === false\)/);
 assert.doesNotMatch(workspace,/ids\.has\(token\.id\) && !token\.pinned/);
 assert.doesNotMatch(workspace,/updates\[token\.id\] && !token\.pinned/);
 assert.doesNotMatch(workspace,/token\.id === tokenId && !token\.pinned/);
 assert.doesNotMatch(workspace,/token\.id !== tokenId \|\| token\.pinned/);
 // Player requests still cannot control/update/move/delete pinned tokens.
 assert.match(workspace,/\.filter\(\(token\) => !token\.locked && !token\.pinned\)/);
 assert.match(workspace,/!token\.locked &&\s*!token\.pinned &&\s*token\.createdByProfileId === payload\.actorProfileId/);
});
