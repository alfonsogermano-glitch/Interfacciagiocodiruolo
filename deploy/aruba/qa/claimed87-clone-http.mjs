import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
if(!/^hg_realtime85_\d+$/.test(process.env.PGDATABASE??''))throw Error('Disposable clone required');
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const campaign='a8500000-0000-4000-8000-000000000003';
const original='a8500000-0000-4000-8000-000000000004';
const player='a8500000-0000-4000-8000-000000000002';
const gm='a8500000-0000-4000-8000-000000000001';
const origin=process.env.AUTH_ORIGIN;
async function call(actor,path,method='GET',body){
 const token=(actor==='gm'?'A':'B').repeat(43);
 const response=await fetch(root+path,{method,signal:AbortSignal.timeout(10000),
  headers:{cookie:'__Host-hg_session='+token,...(method==='GET'?{}:{origin,'content-type':'application/json'})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:response.status,data:await response.json()};
}
const source=await call('player','/vtt/catalog/logical-characters/'+original);
assert.equal(source.status,200);
const revision=source.data.character.revision;
const requestId=randomUUID();
const duplicate=()=>call('player',`/vtt/catalog/logical-characters/${original}/duplicate`,'POST',{revision,requestId});
const copied=await duplicate();
assert.equal(copied.status,200);
const copy=copied.data.character;
assert.equal(copy.ownerId,player);assert.equal(copy.logicalOwnerId,player);
assert.equal(copy.originalOwnerId,null);assert.equal(copy.campaignId,null);
assert.equal(copy.claimableOrigin,false);assert.equal(copy.availableForPlayers,false);
assert.equal(copy.sheetData.gmPrivateMarker,undefined);
assert.equal((await duplicate()).data.character.id,copy.id);
const custody=await call('gm','/vtt/catalog/claimed-custody');
assert.equal(custody.status,200);
assert.equal(custody.data.characters.find(row=>row.id===original)?.requestedBy,player);
assert.equal((await call('gm','/vtt/catalog/logical-characters/'+original)).status,200);
assert.equal((await call('player',`/vtt/catalog/claimed-custody/${original}/reclaim`,'POST',{revision})).status,404);
const recovered=await call('gm',`/vtt/catalog/claimed-custody/${original}/reclaim`,'POST',{revision});
assert.equal(recovered.status,200);assert.equal(recovered.data.character.logicalOwnerId,gm);
assert.equal((await call('player','/vtt/catalog/logical-characters/'+original)).status,404);
assert.equal((await call('player','/vtt/catalog/logical-characters/'+copy.id)).data.character.ownerId,player);
const roster=await call('gm',`/vtt/campaigns/${campaign}/roster`);
assert.equal(roster.status,200);assert.ok(roster.data.members.some(row=>row.userId===player));
console.log('CLAIMED87_CLONE_HTTP_OK: personal copy, idempotency, privacy, GM listing, reclaim, preserved membership/copy');
