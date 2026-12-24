import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const id=n=>'a1000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),other=id(3),campaign=id(10),secondCampaign=id(11);
const sql=name=>readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8');
test('native Note images: privacy, deduplication, atomic saves, trash, GC, quota and least privilege',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;');
  await db.exec(sql('001_auth_foundation'));
  await db.exec(`CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);`);
  for(const file of ['015_vtt_campaign_notes','016_vtt_campaign_members','017_vtt_campaign_note_folders',
   '018_vtt_campaign_note_folders_link','020_vtt_campaign_note_ui_read','021_vtt_campaign_note_member_writes',
   '022_vtt_campaign_note_subtab_permissions','023_vtt_campaign_note_title_order','024_vtt_campaign_note_scope_transitions',
   '041_vtt_campaign_trash_empty','043_vtt_note_author_visibility','044_vtt_gm_note_show_atomic'])await db.exec(sql(file));
  for(const [n,label] of [[gm,'gm'],[player,'player'],[other,'other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",[n,label+'@example.invalid',label]);
  for(const c of [campaign,secondCampaign])await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'QA','hsc')",[c,gm]);
  for(const actor of [player,other])await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,actor]);
  const create=async(actor,title,parent=null,scope='shared',c=campaign)=>(await db.query(
   'SELECT hollowgate_vtt.create_member_campaign_note($1,$2,$3,$4,$5) AS id',[actor,c,title,parent,parent?null:scope])).rows[0].id;
  const root=await create(gm,'GM private',null,'gm'),publicRoot=await create(gm,'Public copy');
  const privateRoot=await create(player,'Player private'),untrustedRoot=await create(other,'Other public');
  const child=await create(gm,'Child owned by Player parent',privateRoot);
  await db.exec(sql('045_vtt_note_images'));
  await db.exec('CREATE TABLE hollowgate_vtt.visual_assets(id uuid PRIMARY KEY,bytes bytea);');
  const smoke=readFileSync(new URL('./note-images-clone.sql',import.meta.url),'utf8').replace(/^\\set.*$/mg,'');
  const beforeSmoke=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows);
  const usersBefore=JSON.stringify((await db.query('SELECT * FROM hollowgate_auth.users ORDER BY id')).rows);
  await db.exec(smoke);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),beforeSmoke);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_auth.users ORDER BY id')).rows),usersBefore);
  const doc=(image,c=campaign)=>({type:'doc',content:[{type:'image',attrs:{src:`/vtt/campaigns/${c}/note-images/${image}/content`}}]});
  const empty={type:'doc',content:[{type:'paragraph'}]};
  const save=async(actor,note,content,visibility='private',title='QA')=>(await db.query(
   'SELECT hollowgate_vtt.save_member_campaign_note($1,$2,$3,$4,$5::jsonb,0,$6) AS id',
   [actor,campaign,note,title,JSON.stringify(content),visibility])).rows[0].id;
  const leases=new Map();
  const upload=async(actor,note,bytes=Buffer.from('0123456789abcdef'),c=campaign)=>{
   const row=(await db.query("SELECT * FROM hollowgate_vtt.upload_member_note_image($1,$2,$3,'image/webp',100,100,$4)",[actor,c,note,bytes])).rows[0];
   if(!row)return null;
   leases.set(note+':'+row.image_id,row.lease_id);
   return row.image_id;
  };
  const read=async(actor,image,c=campaign)=>(await db.query('SELECT * FROM hollowgate_vtt.read_member_note_image($1,$2,$3)',[actor,c,image])).rows;
  const count=async(table)=>(await db.query('SELECT count(*)::integer AS n FROM hollowgate_vtt.'+table)).rows[0].n;
  const leaseRoot=await create(gm,'Two windows pending upload');
  const pending=await upload(gm,leaseRoot,Buffer.from('two-window-same-bytes'));
  const firstLease=leases.get(leaseRoot+':'+pending);
  assert.equal(await upload(gm,leaseRoot,Buffer.from('two-window-same-bytes')),pending);
  const secondLease=leases.get(leaseRoot+':'+pending);
  assert.notEqual(firstLease,secondLease);
  const cancelLease=async(lease)=>
   db.query('SELECT hollowgate_vtt.cancel_member_note_image($1,$2,$3,$4,$5)',[gm,campaign,leaseRoot,pending,lease]);
  await cancelLease(firstLease);await cancelLease(firstLease);
  assert.equal((await read(gm,pending)).length,1,'Repeated cancellation cannot remove another window’s pending upload');
  await save(gm,leaseRoot,doc(pending));
  await cancelLease(secondLease);
  assert.equal((await read(gm,pending)).length,1,'Late cancellation cannot remove a committed image');
  await save(gm,leaseRoot,empty);
  await upload(gm,leaseRoot,Buffer.from('two-window-same-bytes'));
  await cancelLease(leases.get(leaseRoot+':'+pending));
  assert.equal((await read(gm,pending)).length,1,'Canceling a reupload must preserve the original Undo grace');
  await save(gm,leaseRoot,doc(pending));
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[leaseRoot]);
  const image=await upload(gm,root);
  assert.ok(image);assert.equal((await read(gm,image)).length,1);assert.equal((await read(player,image)).length,0);
  await save(gm,root,doc(image));
  assert.equal(await upload(gm,publicRoot),image,'Same campaign bytes must have one canonical blob');
  await save(gm,publicRoot,doc(image),'all');
  assert.equal(await count('note_image_blobs'),1);assert.equal((await read(player,image)).length,1);
  await db.query("SELECT hollowgate_vtt.move_gm_campaign_note_scope($1,$2,$3,'gm')",[gm,campaign,publicRoot]);
  assert.equal((await read(player,image)).length,0,'Privacy must be reevaluated after hiding');
  await db.query("SELECT hollowgate_vtt.move_gm_campaign_note_scope($1,$2,$3,'shared')",[gm,campaign,publicRoot]);
  assert.equal((await read(player,image)).length,1);

  await save(player,privateRoot,empty);
  const secret=await upload(player,privateRoot,Buffer.from('secret-image-012345'));
  await save(player,privateRoot,doc(secret));
  assert.equal((await read(gm,secret)).length,1);assert.equal((await read(other,secret)).length,0);
  await assert.rejects(()=>save(other,untrustedRoot,doc(secret),'all','Forbidden laundering'),/not authorized/);
  assert.equal((await db.query('SELECT title FROM hollowgate_vtt.campaign_notes WHERE id=$1',[untrustedRoot])).rows[0].title,'Other public',
   'Unauthorized asset reference must roll back the entire content save');
  assert.equal(await save(gm,privateRoot,doc(secret),'all'),null,'GM still cannot change Player privacy');
  assert.equal(await save(player,child,empty),child);
  const childImage=await upload(gm,child,Buffer.from('child-private-bytes'));
  assert.equal(await save(gm,child,doc(childImage)),child);
  assert.equal((await read(player,childImage)).length,1,'Parent author retains inherited subtab reads');
  assert.equal((await read(other,childImage)).length,0);
  assert.equal(await upload(other,child),null,'Other players cannot upload into someone else’s subtab');
  const foreignRoot=await create(gm,'Other campaign',null,'shared',secondCampaign);
  const foreignImage=await upload(gm,foreignRoot,Buffer.from('0123456789abcdef'),secondCampaign);
  assert.notEqual(foreignImage,image,'Dedup must not cross campaign permission boundaries');
  assert.equal((await read(player,foreignImage,secondCampaign)).length,0);

  await db.query("UPDATE hollowgate_vtt.campaign_notes SET status='archived' WHERE id=$1",[privateRoot]);
  assert.equal((await read(player,secret)).length,0);
  assert.ok((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[secret])).rows.length);
  await db.query("UPDATE hollowgate_vtt.campaign_notes SET status='active' WHERE id=$1",[privateRoot]);
  assert.equal((await read(player,secret)).length,1,'Trash restore must keep the exact image');
  await save(player,privateRoot,empty);
  await db.query("UPDATE hollowgate_vtt.note_image_links SET expires_at=now()-interval '1 day' WHERE note_id=$1",[privateRoot]);
  await upload(player,privateRoot,Buffer.from('new pending upload'));
  assert.equal((await read(player,secret)).length,0);
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[secret])).rows.length,0);
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[publicRoot]);
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[image])).rows.length,1);
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[root]);
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[image])).rows.length,0,
   'Last permanent Note removal must remove the last unreferenced blob');

  const quotaRoot=await create(gm,'Quota test',null,'shared',secondCampaign);
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[foreignRoot]);
  for(let i=0;i<39;i++){
   const bytes=Buffer.alloc(524288,i);
   assert.ok(await upload(gm,quotaRoot,bytes,secondCampaign));
  }
  await assert.rejects(()=>upload(gm,quotaRoot,Buffer.alloc(524288,41),secondCampaign),/quota reached/);
  assert.ok(await upload(gm,quotaRoot,Buffer.alloc(524288,0),secondCampaign),'A duplicate must remain reusable at quota');
  const tinyRoot=await create(gm,'Tiny-image metadata budget');
  const tiny=[];
  for(let i=0;i<100;i++)tiny.push(await upload(gm,tinyRoot,Buffer.alloc(16,i)));
  const beforeLimit=await count('note_image_blobs');
  await assert.rejects(()=>upload(gm,tinyRoot,Buffer.alloc(16,101)),/quota reached/);
  assert.equal(await count('note_image_blobs'),beforeLimit,'A rejected reference must roll back the new blob too');
  const usage=(await db.query('SELECT hollowgate_vtt.note_image_storage_used($1) AS n',[campaign])).rows[0].n;
  assert.ok(Number(usage)>=100*(4096+1024+512),'Tiny files must pay for rows and indexes, not just their byte payload');
  await db.query('SELECT hollowgate_vtt.cancel_member_note_image($1,$2,$3,$4,$5)',[gm,campaign,tinyRoot,tiny[0],leases.get(tinyRoot+':'+tiny[0])]);
  assert.ok(await upload(gm,tinyRoot,Buffer.alloc(16,101)),'Cancellation must free the pending reference budget');
  // Exercise the global branch without allocating 256 MiB of fixtures.
  const usageDefinition=(await db.query("SELECT pg_get_functiondef('hollowgate_vtt.note_image_storage_used(uuid)'::regprocedure) AS body")).rows[0].body;
  await db.exec(`CREATE OR REPLACE FUNCTION hollowgate_vtt.note_image_storage_used(p_campaign uuid)
   RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    SELECT CASE WHEN p_campaign IS NULL THEN 268435456::bigint ELSE 0::bigint END $$;`);
  await assert.rejects(()=>upload(gm,privateRoot,Buffer.from('global storage boundary')),/quota reached/);
  await db.exec(usageDefinition);
  const cleanupRoot=await create(gm,'Cleanup and trash safety');
  const retained=await upload(gm,cleanupRoot,Buffer.from('retained-image-in-trash'));
  await save(gm,cleanupRoot,doc(retained),'all');
  const orphan=await upload(gm,cleanupRoot,Buffer.from('orphan-pending-image'));
  await db.query("UPDATE hollowgate_vtt.campaign_notes SET status='archived' WHERE id=$1",[cleanupRoot]);
  await db.query("UPDATE hollowgate_vtt.note_image_links SET expires_at=now()-interval '1 day' WHERE note_id=$1",[cleanupRoot]);
  await db.query("UPDATE hollowgate_vtt.note_image_leases SET expires_at=now()-interval '1 day' WHERE note_id=$1",[cleanupRoot]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  await db.query('SELECT hollowgate_vtt.collect_expired_note_images()');
  assert.equal((await read(gm,childImage)).length,1,'Runtime may read via the authorized routine, not via tables');
  assert.equal(await save(player,child,doc(childImage)),child,'Runtime may still save through the protected 043 wrapper');
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.note_image_blobs'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.note_image_links'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.note_image_leases'),/permission denied/);
  await assert.rejects(()=>db.query("SELECT hollowgate_vtt.save_member_campaign_note_before_images_045($1,$2,$3,'X',NULL,0,'all')",[gm,campaign,privateRoot]),/permission denied/);
  await db.exec('RESET ROLE');
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[orphan])).rows.length,0,
   'Bounded maintenance must remove expired unused uploads even without new user uploads');
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[retained])).rows.length,1,
   'Housekeeping must not delete a referenced image in the trash');
  for(const file of ['campaign-documents/001_campaign_documents','campaign-documents/002_session_document_keys',
   '046_vtt_note_image_map_references'])await db.exec(sql(file));
  await db.exec(readFileSync(new URL('./note-image-map-clone.sql',import.meta.url),'utf8').replace(/^\\set.*$/mg,''));
  const mapRoot=await create(gm,'Private Note shared as map object',null,'gm');
  const mapImage=await upload(gm,mapRoot,Buffer.from('one-authoritative-note-map-blob'));
  await save(gm,mapRoot,doc(mapImage));
  const mapDrawing={id:id(70),kind:'image',visible:true,
   imageSrc:`/vtt/campaigns/${campaign}/map-note-images/${mapImage}/content`};
  const mapDoc={chapter:[mapDrawing]};
  const writeMap=async(actor,key,value)=>(await db.query(
   'SELECT hollowgate_vtt.save_owned_campaign_document($1,$2,$3,$4::jsonb) AS ok',
   [actor,campaign,key,JSON.stringify(value)])).rows[0].ok;
  const readMap=async(actor,image=mapImage)=>(await db.query(
   'SELECT * FROM hollowgate_vtt.read_member_map_note_image($1,$2,$3)',[actor,campaign,image])).rows;
  assert.equal(await writeMap(player,'session-map-drawings',mapDoc),false,'Players cannot impersonate GM publication');
  assert.equal(await writeMap(gm,'session-map-drawings',mapDoc),true);
  assert.equal((await readMap(player)).length,0,'Saved but unpublished chapter cannot expose a private image');
  assert.equal((await readMap(gm)).length,1);
  assert.equal(await writeMap(gm,'active-scene',{mapDrawings:[mapDrawing]}),true);
  assert.equal((await readMap(player)).length,1,'Published map object shares the same bytes explicitly');
  assert.equal((await read(player,mapImage)).length,0,'Sharing on map must not change private Note access');
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[mapRoot]);
  assert.equal((await readMap(player)).length,1,'Permanent Note deletion cannot delete bytes still used on the map');
  const hidden={...mapDrawing,visible:false};
  await writeMap(gm,'active-scene',{mapDrawings:[hidden]});
  assert.equal((await readMap(player)).length,0,'Hidden map object must revoke cached map access');
  await assert.rejects(()=>writeMap(gm,'session-map-drawings',{chapter:[{...mapDrawing,
   imageSrc:`/vtt/campaigns/${campaign}/map-note-images/${id(999)}/content`}]}),/not authorized/);
  const savedMap=(await db.query("SELECT payload FROM hollowgate_vtt.campaign_documents WHERE campaign_id=$1 AND document_key='session-map-drawings'",[campaign])).rows[0].payload;
  assert.deepEqual(savedMap,mapDoc,'Unauthorized map reference must roll back the document too');
  await writeMap(gm,'active-scene',{mapDrawings:[]});
  await writeMap(gm,'session-map-drawings',{chapter:[]});
  assert.equal((await readMap(gm)).length,0,'Removed map objects are not readable through Undo retention');
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[mapImage])).rows.length,1);
  await writeMap(gm,'session-map-drawings',mapDoc);
  assert.equal((await readMap(gm)).length,1,'Map Undo reuses retained bytes without a second upload');
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.note_image_map_links'),/permission denied/);
  await assert.rejects(()=>db.query("SELECT hollowgate_vtt.save_owned_campaign_document_before_images_046($1,$2,'active-scene','{}')",[gm,campaign]),/permission denied/);
  assert.equal((await readMap(gm)).length,1);
  await db.exec('RESET ROLE');
  await writeMap(gm,'session-map-drawings',{chapter:[]});
  await db.query("UPDATE hollowgate_vtt.note_image_map_links SET expires_at=now()-interval '1 day' WHERE image_id=$1",[mapImage]);
  await db.query('SELECT hollowgate_vtt.collect_expired_note_images()');
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.note_image_blobs WHERE id=$1',[mapImage])).rows.length,0,
   'Expired last map reference releases the canonical blob');
  await db.query("UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE user_id=$1",[player]);
  assert.equal((await read(player,childImage)).length,0,'Revocation also applies to previously cached image URLs');
 }finally{await db.close();}
});
