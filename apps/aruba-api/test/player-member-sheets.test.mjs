import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayerCharacterService} from '../src/player-character-service.mjs';

const GM='11111111-1111-4111-8111-111111111111';
const PLAYER='22222222-2222-4222-8222-222222222222';
const CAMPAIGN='33333333-3333-4333-8333-333333333333';
const CHARACTER='44444444-4444-4444-8444-444444444444';

test('member sheets query only projected SQL functions with authenticated player',async()=>{
 const calls=[];
 const service=createPlayerCharacterService({pool:{async query(sql,args){
  calls.push({sql,args});
  if(sql.includes('list_assigned_member_player_character_sheets'))
   return {rows:[{id:CHARACTER,campaign_id:CAMPAIGN,owner_id:GM,
    name:'PG',sheet_data:{style:'Jock'},status:'active'}]};
  if(sql.includes('visible_narrative_sheets'))
   return {rows:args[2]==='npcs'?[{id:CHARACTER,kind:'npcs',
    campaign_id:CAMPAIGN,payload:{name:'PNG',description:'Pubblico'}}]:[]};
  throw Error('Unexpected raw table access');
 }}});
 const result=await service.listMemberSheets(PLAYER,CAMPAIGN);
 assert.equal(result.characters[0].sheetData.style,'Jock');
 assert.equal(result.npcs[0].name,'PNG');
 assert.deepEqual(result.monsters,[]);
 assert.equal(calls.length,3);
 assert(calls.every(({args})=>args[0]===PLAYER&&args[1]===CAMPAIGN));
 await assert.rejects(()=>service.listMemberSheets('not-a-user',CAMPAIGN),{status:400});
 assert.equal(calls.length,3);
});

test('full sheet is queried only for a specified claimant; missing is 404',async()=>{
 let query;
 const service=createPlayerCharacterService({pool:{async query(sql,args){
  query={sql,args};
  return {rows:[]};
 }}});
 await assert.rejects(()=>service.readClaimed(PLAYER,CAMPAIGN,CHARACTER),{status:404});
 assert.match(query.sql,/read_claimed_player_character_sheet/);
 assert.deepEqual(query.args,[PLAYER,CAMPAIGN,CHARACTER]);
 await assert.rejects(()=>service.readClaimed(PLAYER,CAMPAIGN,'nope'),{status:400});
});
