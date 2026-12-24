import assert from 'node:assert/strict';
if(!/^hg_realtime85_\d+$/.test(process.env.PGDATABASE??''))throw Error('Disposable clone required');
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const campaign='a8500000-0000-4000-8000-000000000003';
const playerCookie='__Host-hg_session='+ 'B'.repeat(43);
const path='/vtt/player-character-claims?campaignId='+campaign;
const read=async cookie=>{
 const response=await fetch(root+path,{headers:{cookie}});
 return {status:response.status,body:await response.json()};
};
const player=await read(playerCookie);
assert.equal(player.status,200);
const byId=new Map(player.body.characters.map(row=>[row.id,row]));
assert.equal(byId.get('a8500000-0000-4000-8000-000000000005')?.hasPortrait,true);
assert.equal(byId.get('a8500000-0000-4000-8000-000000000006')?.hasPortrait,false);
assert.equal(JSON.stringify(player.body).includes('bytes'),false);
const unauth=await fetch(root+path);
assert.equal(unauth.status,401);
console.log('CONSOLE102_CLONE_OK: authorized portrait presence, absent portrait, unauthenticated boundary');
