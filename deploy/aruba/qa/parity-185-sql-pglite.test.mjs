import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const id=n=>'c1000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),other=id(3),campaign=id(4),foreign=id(5);
const readSql=name=>readFileSync(new URL('../sql/'+name,import.meta.url),'utf8');

async function base(){
 const db=new PGlite();
 await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE ROLE hollowgate_auth_app;GRANT hollowgate_api_runtime TO hollowgate_auth_app;CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;');
 await db.exec(`CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,email text,display_name text,avatar_url text,status text,email_verified_at timestamptz);
  CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id));
  CREATE FUNCTION hollowgate_vtt.campaign_member_role(p_actor uuid,p_campaign uuid)
   RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    SELECT CASE WHEN p_actor='${gm}'::uuid AND p_campaign='${campaign}'::uuid THEN 'gm'
     WHEN p_actor='${player}'::uuid AND p_campaign='${campaign}'::uuid THEN 'player' END $$;`);
 for(const [actor,name,avatar] of [[gm,'GM',true],[player,'Player',false],[other,'Other',true]])
  await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,avatar_url,status,email_verified_at) VALUES($1,$2,$3,$4,'active',now())",
   [actor,name+'@example.invalid',name,avatar?'/vtt/user-avatar/'+actor+'/content':null]);
 await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,gm]);
 await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[foreign,other]);
 return db;
}

test('084 private chat exposes only participant avatar flags',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('chat/001_campaign_chat.sql'));
  await db.exec(readSql('084_vtt_private_chat_avatars.sql'));
  const msg=id(10);
  await db.query("INSERT INTO hollowgate_vtt.private_chat_messages(id,campaign_id,sender_id,recipient_id,kind,content) VALUES($1,$2,$3,$4,'message','ciao')",
   [msg,campaign,player,gm]);
  const rows=(await db.query('SELECT * FROM hollowgate_vtt.list_private_chat($1,$2,NULL)',[gm,campaign])).rows;
  assert.equal(rows.length,1);
  assert.equal(rows[0].sender_has_avatar,false);
  assert.equal(rows[0].recipient_has_avatar,true);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_private_chat($1,$2,NULL)',[other,campaign])).rows.length,0);
  assert.equal((await db.query("SELECT has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.private_chat_messages','SELECT') AS allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});

test('085 purge note/folder only archived content without active dependents',async()=>{
 const db=await base();
 try{
  await db.exec(`CREATE TABLE hollowgate_vtt.campaign_notes(
    id uuid PRIMARY KEY,campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
    creator_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
    parent_note_id uuid REFERENCES hollowgate_vtt.campaign_notes(id) ON DELETE RESTRICT,
    folder_id uuid,
    title text,scope text DEFAULT 'shared',status text DEFAULT 'active');
   CREATE TABLE hollowgate_vtt.campaign_note_folders(
    id uuid PRIMARY KEY,campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
    parent_folder_id uuid REFERENCES hollowgate_vtt.campaign_note_folders(id) ON DELETE RESTRICT,
    name text,scope text DEFAULT 'shared',status text DEFAULT 'active');
   ALTER TABLE hollowgate_vtt.campaign_notes ADD CONSTRAINT note_folder_fk
    FOREIGN KEY(folder_id) REFERENCES hollowgate_vtt.campaign_note_folders(id) ON DELETE RESTRICT;
   CREATE FUNCTION hollowgate_vtt.collect_note_images(uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$;`);
  await db.exec(readSql('085_vtt_campaign_trash_purge_item.sql'));
  const root=id(20),child=id(21),activeChild=id(22),folder=id(30),sub=id(31),fnote=id(32),fchild=id(33),activeNote=id(34);
  await db.query("INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,title,status) VALUES($1,$2,$3,'root','archived')",[root,campaign,gm]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,parent_note_id,title,status) VALUES($1,$2,$3,$4,'child','archived')",[child,campaign,gm,root]);
  // Active child protects root purge.
  await db.query("INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,parent_note_id,title,status) VALUES($1,$2,$3,$4,'active','active')",[activeChild,campaign,gm,root]);
  assert.equal((await db.query('SELECT hollowgate_vtt.purge_owned_campaign_trash_note($1,$2,$3) AS id',[gm,campaign,root])).rows[0].id,null);
  await db.query("DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1",[activeChild]);
  assert.equal((await db.query('SELECT hollowgate_vtt.purge_owned_campaign_trash_note($1,$2,$3) AS id',[player,campaign,root])).rows[0].id,null);
  assert.equal((await db.query('SELECT hollowgate_vtt.purge_owned_campaign_trash_note($1,$2,$3) AS id',[gm,campaign,root])).rows[0].id,root);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_notes WHERE id=ANY($1::uuid[])',[[root,child]])).rows[0].n,0);
  await db.query("INSERT INTO hollowgate_vtt.campaign_note_folders(id,campaign_id,name,status) VALUES($1,$2,'root','archived')",[folder,campaign]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_note_folders(id,campaign_id,parent_folder_id,name,status) VALUES($1,$2,$3,'sub','archived')",[sub,campaign,folder]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,folder_id,title,status) VALUES($1,$2,$3,$4,'foldernote','archived')",[fnote,campaign,gm,sub]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,parent_note_id,title,status) VALUES($1,$2,$3,$4,'foldersub','archived')",[fchild,campaign,gm,fnote]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,folder_id,title,status) VALUES($1,$2,$3,$4,'active-note','active')",[activeNote,campaign,gm,sub]);
  assert.equal((await db.query('SELECT hollowgate_vtt.purge_owned_campaign_trash_folder($1,$2,$3) AS id',[gm,campaign,folder])).rows[0].id,null);
  await db.query("DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1",[activeNote]);
  assert.equal((await db.query('SELECT hollowgate_vtt.purge_owned_campaign_trash_folder($1,$2,$3) AS id',[gm,campaign,folder])).rows[0].id,folder);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_note_folders WHERE campaign_id=$1',[campaign])).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_notes WHERE campaign_id=$1',[campaign])).rows[0].n,0);
  assert.equal((await db.query("SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.purge_owned_campaign_trash_note(uuid,uuid,uuid)','EXECUTE') AS allowed")).rows[0].allowed,true);
 }finally{await db.close();}
});

test('086 dice standard styles are member-scoped and validated',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('086_vtt_dice_standard_styles.sql'));
  const styles=[4,6,8,10,12,20,100].map(sides=>({sides,bodyColor:'#111111',symbolColor:'#ffcc00',
   skinId:'obsidian',effectsEnabled:true,textureScale:130}));
  const saved=(await db.query('SELECT * FROM hollowgate_vtt.save_member_dice_standard_styles($1,$2,$3::jsonb)',
   [player,campaign,JSON.stringify(styles)])).rows;
  assert.equal(saved.length,7);
  assert.equal(saved[0].body_color,'#111111');
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_member_dice_standard_styles($1,$2)',[player,campaign])).rows.length,7);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_member_dice_standard_styles($1,$2)',[gm,campaign])).rows.length,0);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_member_dice_standard_styles($1,$2)',[other,campaign])).rows.length,0);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.save_member_dice_standard_styles($1,$2,$3::jsonb)',
   [other,campaign,JSON.stringify(styles)]));
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.save_member_dice_standard_styles($1,$2,$3::jsonb)',
   [player,campaign,JSON.stringify(styles.slice(0,6))]));
  const next=styles.map(s=>s.sides===20?{...s,bodyColor:'#222222'}:s);
  await db.query('SELECT * FROM hollowgate_vtt.save_member_dice_standard_styles($1,$2,$3::jsonb)',
   [player,campaign,JSON.stringify(next)]);
  const updated=(await db.query('SELECT * FROM hollowgate_vtt.list_member_dice_standard_styles($1,$2)',[player,campaign])).rows;
  assert.equal(updated.find(row=>row.sides===20).body_color,'#222222');
  assert.equal((await db.query("SELECT has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.dice_standard_styles','SELECT') AS allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});
