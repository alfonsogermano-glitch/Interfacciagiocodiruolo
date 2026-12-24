import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
test('catalog triggers cover native entities and both sides of logical ownership changes after commit',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_vtt.character_drafts(id uuid PRIMARY KEY,owner_id uuid,logical_owner_id uuid);
   CREATE TABLE hollowgate_vtt.catalog_entities(id uuid PRIMARY KEY,owner_id uuid,kind text);`);
  await db.exec(readFileSync(new URL('../sql/058_vtt_catalog_change_events.sql',import.meta.url),'utf8'));
  const gm='a8500000-0000-4000-8000-000000000001',player='a8500000-0000-4000-8000-000000000002';
  const id='a8500000-0000-4000-8000-000000000003',events=[];
  await db.listen('hollowgate_catalog_changed',value=>events.push(value));
  await db.query('INSERT INTO hollowgate_vtt.character_drafts VALUES($1,$2,$2)',[id,gm]);
  assert.deepEqual(events,[gm]);events.length=0;
  await db.query('UPDATE hollowgate_vtt.character_drafts SET logical_owner_id=$1 WHERE id=$2',[player,id]);
  assert.deepEqual(new Set(events),new Set([gm,player]));events.length=0;
  await db.exec('BEGIN');
  await db.query('DELETE FROM hollowgate_vtt.character_drafts WHERE id=$1',[id]);
  await db.exec('ROLLBACK');
  assert.deepEqual(events,[]);
  for(const kind of ['npcs','monsters']){
   await db.query('INSERT INTO hollowgate_vtt.catalog_entities VALUES($1,$2,$3)',[id,gm,kind]);
   assert.deepEqual(events,[gm]);events.length=0;
   await db.query('DELETE FROM hollowgate_vtt.catalog_entities WHERE id=$1',[id]);
   assert.deepEqual(events,[gm]);events.length=0;
  }
 }finally{await db.close();}
});
