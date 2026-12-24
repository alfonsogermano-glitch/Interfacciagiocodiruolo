import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {listPlayerCharacterClaims} from '../src/client.mjs';
const campaign='f24f6bdd-a5f7-4521-aa16-bc0854dc5841';
const one='d2344aae-20d0-4395-8039-49d0aa3657f9';
const two='d2344aae-20d0-4395-8039-49d0aa3657fa';
test('claim list verifies each server-owned character and rejects duplicates',async()=>{
 const fetchImpl=async()=>({ok:true,json:async()=>({claims:[one,two].map(characterId=>({
  characterId,claimedAt:'2026-12-02T10:00:00Z'}))})});
 assert.deepEqual([...await listPlayerCharacterClaims(fetchImpl,campaign)],[one,two]);
 await assert.rejects(()=>listPlayerCharacterClaims(async()=>({
  ok:true,json:async()=>({claims:[one,one].map(characterId=>({characterId,claimedAt:'2026-12-02T10:00:00Z'}))})
 }),campaign));
});
test('migration removes per-account uniqueness but retains per-character authority',()=>{
 const sql=readFileSync(new URL('../../../deploy/aruba/sql/053_vtt_multiple_player_claims.sql',import.meta.url),'utf8');
 assert.match(sql,/DROP CONSTRAINT IF EXISTS character_claims_campaign_id_player_id_key/);
 assert.match(sql,/NOT EXISTS\(SELECT 1 FROM hollowgate_vtt\.character_player_assignments/);
 assert.match(sql,/cl\.character_id=s\.id/);
 assert.doesNotMatch(sql,/cl\.player_id=p_player\)\s*ORDER BY s\.created_at/);
 assert.match(sql,/m\.user_id=cl\.player_id AND m\.status='active'/);
});
