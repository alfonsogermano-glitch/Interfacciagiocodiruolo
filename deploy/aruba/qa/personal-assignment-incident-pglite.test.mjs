import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createLogicalCharacterService} from '../../../apps/aruba-api/src/logical-character-service.mjs';

test('reproduce personal player assignment 409 without mutating ownership or membership',async()=>{
 const db=new PGlite(),dir=new URL('../sql/',import.meta.url);
 const load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '039_vtt_logical_character_catalog.sql','047_vtt_player_sheet_reads.sql'])await load(name);
  const gm='e6000000-0000-4000-8000-000000000001',player='e6000000-0000-4000-8000-000000000002';
  for(const [actor,name] of [[gm,'GM'],[player,'Player']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,$3,'active',now(),'local')",
    [actor,name.toLowerCase()+'@assignment.invalid',name]);
  const campaign=(await db.query("SELECT hollowgate_vtt.create_owned_campaign($1,'Assignment QA','','hsc') AS id",[gm])).rows[0].id;
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const sheet={style:'Jock',viaggio:'Campione',ambiti:{},abilita:{},tratti:[],equipment:[]};
  const created=(await db.query("SELECT hollowgate_vtt.create_logical_character_catalog_entry($1,'Personal QA','hsc',$2::jsonb) AS doc",
   [player,JSON.stringify(sheet)])).rows[0].doc;
  const id=created.id;
  assert(id);
  const before=(await db.query('SELECT * FROM hollowgate_vtt.character_drafts WHERE id=$1',[id])).rows[0];
  await db.exec('SET ROLE hollowgate_api_runtime');
  const result=(await db.query('SELECT * FROM hollowgate_vtt.assign_logical_character_to_campaign($1,$2,$3)',[player,id,campaign])).rows[0];
  assert.equal(result.outcome,'projection_required');
  await assert.rejects(()=>createLogicalCharacterService({pool:db}).assign(player,id,campaign),{status:409});
  await db.exec('RESET ROLE');
  const after=(await db.query('SELECT * FROM hollowgate_vtt.character_drafts WHERE id=$1',[id])).rows[0];
  assert.deepEqual(after,before,'Rejected assignment must leave personal PG intact');
  assert.equal((await db.query("SELECT status FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2",[campaign,player])).rows[0].status,'active');
 }finally{await db.close();}
});
