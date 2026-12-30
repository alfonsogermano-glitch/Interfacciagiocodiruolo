import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Token lock and pin are mutually exclusive in the menu',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Pinning a token clears its locked state (and unpinning keeps it unlocked).
 assert.match(viewport,/applyTokenUpdate\(\{ pinned: !token\.pinned, locked: false \}\)/);
 // Locking a batch clears pinned; unlocking does not touch pinned.
 assert.match(viewport,/onTokensChange\?\.\(targetIds, \{\s*locked: !token\.locked,\s*\.\.\.\(!token\.locked \? \{ pinned: false \} : \{\}\),\s*\}\)/);
 // Single-token lock callback swaps pinned off in the workspace mutation.
 assert.match(viewport,/onTokenLockChange\?\.\(token\.id, !token\.locked\)/);
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 assert.match(workspace,/locked, \.\.\.\(locked \? \{ pinned: false \} : \{\}\), updatedAt: now/);
});

test('Pin tooltip is Fissa l\'elemento (Rimuovi fissaggio when pinned)',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/token\.pinned \? 'Rimuovi fissaggio' : "Fissa l'elemento"/);
 assert.doesNotMatch(viewport,/Fissa token/);
 assert.doesNotMatch(viewport,/Blocca per i Giocatori/);
});
