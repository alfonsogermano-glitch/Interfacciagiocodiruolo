import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {composeOwnedCampaignPlayerRows,validateOwnedCampaignPlayerSnapshot,validateCampaignPresenceClaims} from '../src/campaign-player-rows.mjs';
const owner='4a3465ec-47d7-4021-9f0d-e70da8cbd001';
const player='4a3465ec-47d7-4021-9f0d-e70da8cbd002';
const members=[{userId:owner,displayName:'GM',role:'gm'},
 {userId:player,displayName:'Giocatore',role:'player'}];
const active={id:'c1',ownerId:owner,name:'Mara',status:'active',sheetData:{style:'Jock'}};
test('claimant presence follows verified claim, never GM physical ownership',()=>{
 const claims=new Map([[active.id,player]]);
 assert.equal(validateCampaignPresenceClaims(members,[active],claims).get(active.id),player);
 for(const bad of [
  new Map([[active.id,owner]]),new Map([[active.id,'unknown']]),new Map([['missing',player]]),
 ])assert.throws(()=>validateCampaignPresenceClaims(members,[active],bad));
 assert.throws(()=>validateCampaignPresenceClaims(members,[{...active,personalOwnerId:player}],claims));
});
test('GM-owned character is grouped under GM, player with no PG stays visible',()=>{
 const rows=composeOwnedCampaignPlayerRows(members,[active],owner);
 assert.equal(rows.length,2);
 assert.equal(rows[0].characters[0].id,'c1');
 assert.deepEqual(rows[1].characters,[]);
});
test('recovered member avatar survives grouping and invalid values fail closed',()=>{
 for(const good of ['data:image/jpeg;base64,AAAA',
  '/vtt/user-avatar/4a3465ec-47d7-4021-9f0d-e70da8cbd001/content',
  'https://lh3.googleusercontent.com/a/x']){
  const rows=composeOwnedCampaignPlayerRows([{...members[0],avatarUrl:good},members[1]],[active],owner);
  assert.equal(rows[0].avatarUrl,good);
  assert.equal('avatarUrl' in rows[1],false);
 }
 for(const bad of ['javascript:alert(1)','http://insecure.example/a.jpg','data:text/html,x',
  '/vtt/user-avatar/not-a-uuid/content'])
  assert.throws(()=>composeOwnedCampaignPlayerRows([{...members[0],avatarUrl:bad},members[1]],[active],owner));
});
test('only active characters appear, and no phantom player ownership is inferred',()=>{
 const rows=composeOwnedCampaignPlayerRows(members,[{...active,status:'draft'}],owner);
 assert.deepEqual(rows.map(r=>r.characters.length),[0,0]);
});
test('rejected identity mismatch, invalid status, duplicate roster or missing GM fail closed',()=>{
 for(const [m,c,o] of [
  [members,[{...active,ownerId:player}],owner],
  [members,[{...active,status:'mystery'}],owner],
  [[members[0],members[0]],[active],owner],
  [[members[1]],[active],owner],
  [members,[{...active,sheetData:null}],owner],
 ])assert.throws(()=>composeOwnedCampaignPlayerRows(m,c,o));
});

// Keep the character opener and the GM availability button as siblings:
// nested interactive controls intercept keyboard and screen-reader navigation.
test('campaign character opener does not wrap the availability button',()=>{
 const source=readFileSync(new URL('../src/ArubaCampaignPlayerRows.tsx',import.meta.url),'utf8');
 assert.match(source,/<div role="button" tabIndex=\{0\} className="aruba-campaign-character-open"/);
 assert.match(source,/aria-label=\{'Apri scheda campagna di '\+c\.name\}\s*onClick=\{\(\)=>onOpenCharacter\(c\.id\)\}/);
 assert.match(source,/onClick=\{undefined\}\/>\s*<\/div>\s*\{availabilityEnabled&&!c\.personalOwnerId&&\s*<button/);
});

test('confirmed server assignment groups a GM-owned card beneath its player exactly once',()=>{
 const links=new Map([[active.id,player]]);
 const rows=composeOwnedCampaignPlayerRows(members,[active],owner,links);
 assert.deepEqual(rows.map(r=>r.characters.map(c=>c.id)),[[],[active.id]]);
 assert.equal(rows[1].characters[0].ownerId,owner,'assignment never transfers ownership');
 const reset=composeOwnedCampaignPlayerRows(members,[active],owner,new Map());
 assert.deepEqual(reset.map(r=>r.characters.length),[1,0]);
});
test('authoritative claim preserves GM ownership and must match assignment exactly',()=>{
 const links=new Map([[active.id,player]]),claims=new Map([[active.id,player]]);
 const rows=composeOwnedCampaignPlayerRows(members,[active],owner,links,claims);
 assert.deepEqual(rows.map(r=>r.characters.map(c=>c.id)),[[],[active.id]]);
 assert.equal(rows[1].characters[0].ownerId,owner);
 assert.throws(()=>composeOwnedCampaignPlayerRows(members,[active],owner,links,new Map([[active.id,owner]])));
 assert.throws(()=>composeOwnedCampaignPlayerRows(members,[active],owner,new Map(),claims));
});
test('forged, unverified or stale player assignments fail closed',()=>{
 for(const links of [
  new Map([[active.id,owner]]),
  new Map([[active.id,'other']]),
  new Map([['unknown',player]]),
  new Map([[active.id,player],['unknown',player]]),
 ])
  assert.throws(()=>composeOwnedCampaignPlayerRows(members,[active],owner,links));
 assert.throws(()=>composeOwnedCampaignPlayerRows(members,[{...active,status:'draft'}],owner,
  new Map([[active.id,player]])));
});

test('atomic snapshot rejects assignments without verified availability',()=>{
 const assigned=new Map([[active.id,player]]);
 assert.throws(()=>validateOwnedCampaignPlayerSnapshot(members,[active],owner,new Map(),assigned,true,true));
 assert.throws(()=>validateOwnedCampaignPlayerSnapshot(members,[active],owner,new Map([[active.id,true]]),assigned,false,true));
 assert.deepEqual(validateOwnedCampaignPlayerSnapshot(members,[active],owner,new Map([[active.id,true]]),assigned,true,true).map(r=>r.characters.length),[0,1]);
});
test('atomic snapshot rejects unknown or malformed availability entries',()=>{
 for(const flags of [new Map([['unknown',true]]),new Map([[active.id,'yes']])])
  assert.throws(()=>validateOwnedCampaignPlayerSnapshot(members,[active],owner,flags,new Map(),true,false));
});
test('claim snapshot requires enabled assignment capability and locks GM reassignment UI',()=>{
 const links=new Map([[active.id,player]]),claims=new Map([[active.id,player]]),flags=new Map([[active.id,true]]);
 assert.deepEqual(validateOwnedCampaignPlayerSnapshot(members,[active],owner,flags,links,true,true,claims,true).map(r=>r.characters.length),[0,1]);
 assert.throws(()=>validateOwnedCampaignPlayerSnapshot(members,[active],owner,flags,links,true,false,claims,true));
 const source=readFileSync(new URL('../src/ArubaCampaignPlayerRows.tsx',import.meta.url),'utf8');
 assert.match(source,/claims\.has\(c\.id\)\?<p[^>]+>Reclamato dal giocatore/);
 assert.match(source,/\|\|claims\.has\(id\)\)return/);
});
