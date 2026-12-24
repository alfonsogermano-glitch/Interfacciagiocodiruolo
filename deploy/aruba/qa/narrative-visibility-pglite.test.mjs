import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createNarrativeContentService} from '../../../apps/aruba-api/src/narrative-content-service.mjs';
const id=n=>'e5000000-0000-4000-8000-'+String(n).padStart(12,'0');

test('imported narrative visibility is atomic owner-only and never rewrites Notes/media',async()=>{
 const db=new PGlite();
 const dir=new URL('../sql/',import.meta.url);
 const load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '047_vtt_player_sheet_reads.sql','048_vtt_narrative_visibility.sql',
   'test_vtt_narrative_visibility.sql'])await load(name);
  const [gm,player,other,campaign,npc,monster]=[1,2,3,4,5,6].map(id);
  for(const [actor,name] of [[gm,'GM'],[player,'Player'],[other,'Other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,$3,'active',now(),'local')",
    [actor,name.toLowerCase()+'@example.invalid',name]);
  await db.query("INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES($1,$2,'QA','hsc')",[campaign,gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const legacy={name:'Imported',visible_to_players:true,notes:'Private',secrets:'Hidden',
   portrait_image_url:'https://old.supabase.co/portrait.png',
   portrait_crop:{center_x:0.5,center_y:0.5,zoom:1},max_freschezza:12,custom_traits:[],
   portraitImageUrl:`/vtt/campaigns/${campaign}/visual-assets/${id(7)}/content`};
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'npcs',$3::jsonb)",[npc,campaign,JSON.stringify(legacy)]);
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'monsters',$3::jsonb)",
   [monster,campaign,JSON.stringify({...legacy,visibleToPlayers:false})]);
  const visible=async(kind='npcs')=>(await db.query('SELECT * FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,$3)',[player,campaign,kind])).rows;
  assert.equal((await visible()).length,1);
  assert.equal((await visible('monsters')).length,0,'explicit camel false overrides legacy true');
  const projection=(await visible())[0].payload;
  assert.equal(projection.maxFreschezza,12);
  assert.equal(projection.notes,undefined);assert.equal(projection.secrets,undefined);
  assert(!JSON.stringify(projection).includes('supabase'));
  const service=createNarrativeContentService({pool:db});
  assert.equal((await service.list(gm,campaign,'npcs')).items[0].visibleToPlayers,true);
  for(const actor of [player,other])
   await assert.rejects(()=>service.setVisibility(actor,campaign,'npcs',npc,{visibleToPlayers:false}),{status:404});
  await assert.rejects(()=>service.setVisibility(gm,campaign,'npcs',npc,{visibleToPlayers:false,notes:'Injected'}),{status:400});
  await db.exec('SET ROLE hollowgate_api_runtime');
  await service.setVisibility(gm,campaign,'npcs',npc,{visibleToPlayers:false});
  assert.equal((await visible()).length,0);
  await service.setVisibility(gm,campaign,'npcs',npc,{visibleToPlayers:true});
  assert.equal((await visible()).length,1);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.narrative_content_documents'),/permission denied/);
  await db.exec('RESET ROLE');
  const stored=(await db.query("SELECT payload FROM hollowgate_vtt.narrative_content_documents WHERE id=$1",[npc])).rows[0].payload;
  assert.deepEqual(stored,{...legacy,visibleToPlayers:true});
  await db.query("UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE user_id=$1",[player]);
  assert.equal((await visible()).length,0);
 }finally{await db.close();}
});
