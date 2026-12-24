import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');

test('claimed characters expose release, not detach, in the original catalog',()=>{
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 const adapter=read('../src/ArubaCatalogService.ts');
 assert.match(page,/!\(char\.claimableOrigin && char\.originalOwnerProfileId != null &&\s*char\.ownerProfileId !== char\.originalOwnerProfileId\) \? \[\{/);
 assert.match(page,/label: 'Rilascia al GM'/);
 assert.match(adapter,/source\.originalOwnerId&&source\.originalOwnerId!==actor\(\)&&source\.claimableOrigin/);
 assert.match(page,/key: 'release'[\s\S]*?\]\s*:\s*\[\]\),\s*\.\.\.\(!\(char\.claimableOrigin[\s\S]*?key: 'delete'/);
 assert.match(adapter,/Un personaggio richiesto va restituito con «Rilascia al GM», non eliminato/);
});

test('characters page opens the authenticated Aruba invite flow instead of the unmigrated hook',()=>{
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 const catalog=read('../src/ArubaOriginalCatalog.tsx');
 const main=read('../src/main.tsx');
 assert.match(page,/onClick=\{onJoinInvite \?\? openJoinFlow\}/);
 assert.match(catalog,/<MyCharactersPage detailContext=\{detail\} onJoinInvite=\{onJoinInvite\}/);
 assert.match(main,/onJoinInvite=\{\(\)=>setShowJoinInvite\(true\)\}/);
 assert.match(main,/<ArubaJoinInviteDialog userId=\{user\.id\}/);
});
