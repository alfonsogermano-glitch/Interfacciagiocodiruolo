import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('a claimed GM sheet cannot detach or revoke the player personal attachment',async()=>{
 const db=new PGlite(),dir=new URL('../sql/',import.meta.url);
 const load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 const gm='e9000000-0000-4000-8000-000000000001',player='e9000000-0000-4000-8000-000000000002';
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '039_vtt_logical_character_catalog.sql','047_vtt_player_sheet_reads.sql',
   '049_vtt_personal_character_media.sql','050_vtt_character_wizard_media.sql',
   '051_vtt_personal_campaign_attachments.sql','052_vtt_assigned_member_player_sheets.sql',
   '053_vtt_multiple_player_claims.sql'])await load(name);
  await load('055_vtt_claimed_detach_membership_guard.sql');
  await db.exec('UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=true WHERE singleton');
  for(const [id,name] of [[gm,'GM'],[player,'Player']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,$3,'active',now(),'local')",
    [id,name.toLowerCase()+'@fixture.invalid',name]);
  const campaign=(await db.query("SELECT hollowgate_vtt.create_owned_campaign($1,'Incident','','hsc') AS id",[gm])).rows[0].id;
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const sheet=JSON.stringify({style:'Jock',viaggio:'Campione',ambiti:{},abilita:{},tratti:[],equipment:[]});
  const personal=(await db.query("SELECT hollowgate_vtt.create_logical_character_catalog_entry($1,'Personal','hsc',$2::jsonb) AS doc",[player,sheet])).rows[0].doc.id;
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.assign_logical_character_to_campaign($1,$2,$3)',[player,personal,campaign])).rows[0].outcome,'assigned');
  const premade=(await db.query("SELECT hollowgate_vtt.create_logical_character_catalog_entry($1,'Premade','hsc',$2::jsonb) AS doc",[gm,sheet])).rows[0].doc.id;
  await db.query('SELECT * FROM hollowgate_vtt.assign_logical_character_to_campaign($1,$2,$3)',[gm,premade,campaign]);
  await db.query('UPDATE hollowgate_vtt.character_drafts SET available_for_players=true WHERE id=$1',[premade]);
  assert.equal((await db.query('SELECT hollowgate_vtt.claim_available_character($1,$2) AS campaign',[player,premade])).rows[0].campaign,campaign);
  const blocked=(await db.query('SELECT * FROM hollowgate_vtt.assign_logical_character_to_campaign($1,$2,NULL)',[player,premade])).rows[0];
  assert.equal(blocked.outcome,'projection_required');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.character_claims WHERE character_id=$1',[premade])).rows[0].n,1);
  assert.equal((await db.query('SELECT status FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2',[campaign,player])).rows[0].status,'active');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.personal_character_campaigns WHERE character_id=$1',[personal])).rows[0].n,1);
 }finally{await db.close();}
});
