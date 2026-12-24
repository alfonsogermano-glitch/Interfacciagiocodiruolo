import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const gm='3c298159-e7d1-4507-ad06-b44765968162';
const player='78e9543f-bb7c-440b-a8fb-bccb4f966295';
const campaign='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
const personal='1dee04ea-65e0-4a55-97e6-2649ca272c3e';
const liam='b18ef9c2-8d43-4e5c-bceb-aa3ca2c49b7f';

test('exact incident repair restores membership, personal attachment and Liam claim without changing notes',async()=>{
 const db=new PGlite(),dir=new URL('../sql/',import.meta.url),load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '039_vtt_logical_character_catalog.sql','047_vtt_player_sheet_reads.sql',
   '049_vtt_personal_character_media.sql','050_vtt_character_wizard_media.sql',
   '051_vtt_personal_campaign_attachments.sql','052_vtt_assigned_member_player_sheets.sql',
   '053_vtt_multiple_player_claims.sql'])await load(name);
  await db.exec('UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=true WHERE singleton');
  for(const [id,name] of [[gm,'GM'],[player,'Vincenzo']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,$3,'active',now(),'local')",
    [id,id+'@fixture.invalid',name]);
  await db.query("INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES($1,$2,'La scuola degli Orrori','hsc')",[campaign,gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const sheet={style:'Jock',viaggio:'Campione',ambiti:{},abilita:{},tratti:[],equipment:[]};
  await db.query("INSERT INTO hollowgate_vtt.character_drafts(id,owner_id,logical_owner_id,name,sheet_data,status,ruleset) VALUES($1,$2,$2,'Vincenzo test',$3::jsonb,'active','hsc')",
   [personal,player,JSON.stringify(sheet)]);
  await db.query("INSERT INTO hollowgate_vtt.character_drafts(id,owner_id,logical_owner_id,original_owner_id,name,sheet_data,status,claimable_origin,available_for_players) VALUES($1,$2,$2,$2,'Liam',$3::jsonb,'active',true,true)",
   [liam,gm,JSON.stringify(sheet)]);
  await db.query("INSERT INTO hollowgate_vtt.entity_notes(campaign_id,character_id,owner_id,tab_name,content) VALUES($1,$2,$3,'Note','preserve exact content')",
   [campaign,liam,gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,player]);
   await load('repair_vincenzo_20261204.sql');
   await load('056_vtt_claimed_archive_guard.sql');
   const revision=(await db.query('SELECT revision FROM hollowgate_vtt.character_drafts WHERE id=$1',[liam])).rows[0].revision;
   await assert.rejects(
    ()=>db.query('SELECT hollowgate_vtt.archive_logical_character_catalog_entry($1,$2,$3)',[player,liam,revision]),
    /Claimed character archive is not authorized/);
   assert.equal((await db.query('SELECT status FROM hollowgate_vtt.character_drafts WHERE id=$1',[liam])).rows[0].status,'active');
  assert.equal((await db.query('SELECT status FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2',[campaign,player])).rows[0].status,'active');
  assert.equal((await db.query('SELECT campaign_id FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=$1',[personal])).rows[0].campaign_id,campaign);
  assert.equal((await db.query('SELECT campaign_id,logical_owner_id FROM hollowgate_vtt.character_drafts WHERE id=$1',[liam])).rows[0].logical_owner_id,player);
  assert.equal((await db.query('SELECT player_id FROM hollowgate_vtt.character_claims WHERE character_id=$1',[liam])).rows[0].player_id,player);
  assert.equal((await db.query('SELECT player_id FROM hollowgate_vtt.character_player_assignments WHERE character_id=$1',[liam])).rows[0].player_id,player);
   assert.equal((await db.query('SELECT content FROM hollowgate_vtt.entity_notes WHERE character_id=$1',[liam])).rows[0].content,'preserve exact content');
   await load('059_vtt_claimed_character_personal_copy.sql');
   await load('060_vtt_gm_claim_custody.sql');
   const request='a8700000-0000-4000-8000-000000000001';
   const duplicate=async()=> (await db.query(
    'SELECT hollowgate_vtt.duplicate_logical_character_catalog_entry($1,$2,$3,$4) AS entry',
    [player,liam,revision,request])).rows[0].entry;
   const copy=await duplicate();
   assert.equal(copy.ownerId,player);
   assert.equal(copy.logicalOwnerId,player);
   assert.equal(copy.originalOwnerId,null);
   assert.equal(copy.campaignId,null);
   assert.equal(copy.claimableOrigin,false);
   assert.equal(copy.availableForPlayers,false);
   assert.equal(copy.ruleset,'hsc','historical null ruleset resolves from original campaign');
   assert.equal((await duplicate()).id,copy.id,'retry returns the same personal copy');
   assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.entity_notes WHERE character_id=$1',[copy.id])).rows[0].n,0,'GM notes are not transferred');
   const custody=(await db.query('SELECT hollowgate_vtt.list_owned_claimed_catalog_entries($1) AS entry',[gm])).rows;
   assert.equal(custody.find(row=>row.entry.id===liam)?.entry.requestedBy,player);
   assert.equal((await db.query('SELECT hollowgate_vtt.reclaim_owned_catalog_character($1,$2,$3) AS entry',[player,liam,revision])).rows[0].entry,null,'claimant cannot reclaim as GM');
   const recovered=(await db.query('SELECT hollowgate_vtt.reclaim_owned_catalog_character($1,$2,$3) AS entry',[gm,liam,revision])).rows[0].entry;
   assert.equal(recovered.logicalOwnerId,gm);
   assert.equal((await db.query('SELECT status FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2',[campaign,player])).rows[0].status,'active');
   assert.equal((await db.query('SELECT campaign_id FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=$1',[personal])).rows[0].campaign_id,campaign);
   assert.equal((await db.query('SELECT owner_id FROM hollowgate_vtt.character_drafts WHERE id=$1',[copy.id])).rows[0].owner_id,player);
   assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.character_claims WHERE character_id=$1',[liam])).rows[0].n,0);
  await assert.rejects(()=>load('repair_vincenzo_20261204.sql'),/Incident membership state changed/);
 }finally{await db.close();}
});
