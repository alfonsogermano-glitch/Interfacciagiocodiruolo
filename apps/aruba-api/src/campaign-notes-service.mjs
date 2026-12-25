import {CampaignRejected} from './campaign-service.mjs';
const MAX_RICH_CONTENT_BYTES=1024*1024;
export class CampaignNoteRevisionConflict extends CampaignRejected{
 constructor(){super('La nota è stata modificata da un altro utente. Il testo locale non è stato salvato.',409);}
}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=(value,label)=>{
 if(typeof value!=='string'||!UUID.test(value))throw new CampaignRejected(label+' non valido',400);
 return value;
};
const name=value=>{
 if(typeof value!=='string'||value.trim().length<1||value.trim().length>120)
  throw new CampaignRejected('Titolo nota non valido',400);
 return value.trim();
};
const exact=(value,fields)=>{
 if(!value||typeof value!=='object'||Array.isArray(value)||
   Object.keys(value).sort().join(',')!==fields.slice().sort().join(','))
  throw new CampaignRejected('Dati nota non validi',400);
};
const map=row=>({
 id:row.id,title:row.title,contentRich:row.content_rich,
 parentId:row.parent_note_id,position:row.tab_position,visibility:row.visibility,
 scope:row.scope??'shared',folderId:row.folder_id??null,
 creatorId:row.creator_id??null,editorOwnerId:row.editor_owner_id??row.creator_id??null,
  updatedAt:row.updated_at??null,
  ...(row.edit_revision!=null?{revision:String(row.edit_revision)}:{}),
 titleIcon:row.title_icon??null,tabOrder:row.tab_order??null,
});
export function createCampaignNotesService({pool,trashEmptyEnabled=false,trashRestoreAllEnabled=false,revisionGuardEnabled=false}){
  if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
  if(typeof trashEmptyEnabled!=='boolean')throw new TypeError('Invalid trash empty flag');
   if(typeof trashRestoreAllEnabled!=='boolean')throw new TypeError('Invalid trash restore-all flag');
   if(typeof revisionGuardEnabled!=='boolean')throw new TypeError('Invalid Note revision flag');
   const mapRows=rows=>rows.map(row=>{
    if(revisionGuardEnabled&&(row.edit_revision==null||
      !/^(0|[1-9]\d*)$/.test(String(row.edit_revision))))
     throw new Error('Authorized Note revision missing');
    return map(row);
   });
 async function list(ownerId,campaignId,parentId=null){
  id(ownerId,'Utente');id(campaignId,'Campagna');
  if(parentId!==null)id(parentId,'Nota padre');
  const {rows}=await pool.query(
    revisionGuardEnabled?
     'SELECT n.*, hollowgate_vtt.member_campaign_note_revision($1,$2,n.id) AS edit_revision FROM hollowgate_vtt.list_owned_campaign_notes($1,$2,$3) n':
     'SELECT * FROM hollowgate_vtt.list_owned_campaign_notes($1,$2,$3)',
   [ownerId,campaignId,parentId]);
   return {notes:mapRows(rows)};
 }
 // Member reads must NEVER use the owner-only list routine: the DB filters
 // private documents and revoked memberships using the authenticated user ID.
 async function listForMember(userId,campaignId,parentId=null){
  id(userId,'Utente');id(campaignId,'Campagna');
  if(parentId!==null)id(parentId,'Nota padre');
  const {rows}=await pool.query(
    revisionGuardEnabled?
     'SELECT n.*, hollowgate_vtt.member_campaign_note_revision($1,$2,n.id) AS edit_revision FROM hollowgate_vtt.list_member_campaign_notes_ui($1,$2,$3) n':
     'SELECT * FROM hollowgate_vtt.list_member_campaign_notes_ui($1,$2,$3)',
   [userId,campaignId,parentId]);
   return {notes:mapRows(rows)};
 }
 async function create(ownerId,campaignId,data){
  id(ownerId,'Utente');id(campaignId,'Campagna');
  exact(data,data.scope===undefined?['title','parentId']:['title','parentId','scope']);
  const title=name(data.title);
  const parent=data.parentId===null?null:id(data.parentId,'Nota padre');
  if(data.scope!==undefined &&
   (!['gm','shared'].includes(data.scope)||parent!==null))
   throw new CampaignRejected('Sezione Nota non valida',400);
  const rootScope=data.scope??'shared';
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.create_member_campaign_note($1,$2,$3,$4,$5) AS id',
   [ownerId,campaignId,title,parent,parent===null?rootScope:null]);
  const noteId=rows[0]?.id;
  if(!noteId)throw new CampaignRejected('Nota non trovata o non autorizzata',404);
  const notes=await listForMember(ownerId,campaignId,parent);
  const note=notes.notes.find(item=>item.id===noteId);
  if(!note)throw new Error('Created note missing from authorized list');
  return {note};
 }
 async function save(ownerId,campaignId,noteId,data){
  [ownerId,campaignId,noteId].forEach((v,i)=>id(v,['Utente','Campagna','Nota'][i]));
   exact(data,revisionGuardEnabled?
    ['title','contentRich','position','visibility','revision']:
    ['title','contentRich','position','visibility']);
   if(revisionGuardEnabled&&(!/^(0|[1-9]\d*)$/.test(data.revision??'')||
    BigInt(data.revision)>9223372036854775807n))
    throw new CampaignRejected('Revisione Nota non valida',400);
  const title=name(data.title);
  if(data.contentRich!==null&&
    (!data.contentRich||typeof data.contentRich!=='object'||Array.isArray(data.contentRich)||
    Buffer.byteLength(JSON.stringify(data.contentRich),'utf8')>MAX_RICH_CONTENT_BYTES))
   throw new CampaignRejected('Documento nota non valido',400);
  if(!Number.isInteger(data.position)||data.position<0||data.position>10000||
    !['private','all'].includes(data.visibility))
   throw new CampaignRejected('Proprietà nota non valide',400);
   let savedRows;
   try{({rows:savedRows}=await pool.query(
     revisionGuardEnabled?
      'SELECT hollowgate_vtt.save_member_campaign_note_if_revision($1,$2,$3,$4::bigint,$5,$6::jsonb,$7,$8) AS revision':
      'SELECT hollowgate_vtt.save_member_campaign_note($1,$2,$3,$4,$5::jsonb,$6,$7) AS id',
     revisionGuardEnabled?
      [ownerId,campaignId,noteId,data.revision,title,data.contentRich===null?null:JSON.stringify(data.contentRich),data.position,data.visibility]:
      [ownerId,campaignId,noteId,title,data.contentRich===null?null:JSON.stringify(data.contentRich),data.position,data.visibility]));}
    catch(error){
      if(revisionGuardEnabled&&error.code==='HG001')
       throw new CampaignNoteRevisionConflict();
    if(error.code==='42501'&&error.message.includes('Note image not authorized'))
     throw new CampaignRejected('Un’immagine della nota non è disponibile o non è autorizzata',403);
    if(error.code==='P0001'&&error.message.includes('Note image storage quota reached'))
     throw new CampaignRejected('Quota immagini raggiunta: massimo 100 immagini distinte per tab e spazio limitato per campagna.',409);
    throw error;
   }
   const rows=savedRows;
   if(revisionGuardEnabled?rows[0]?.revision==null:rows[0]?.id!==noteId)
   throw new CampaignRejected('Nota non trovata o non autorizzata',404);
  // The SQL routine has already confirmed the exact per-campaign author/GM write.
  // Never reread only the root list: that would drop saved child tabs.
   return {savedId:noteId,...(revisionGuardEnabled?{revision:String(rows[0].revision)}:{})};
 }
 async function moveToFolder(ownerId,campaignId,noteId,folderId){
  [ownerId,campaignId,noteId].forEach((value,i)=>id(value,['Utente','Campagna','Nota'][i]));
  if(folderId!==null)id(folderId,'Cartella');
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.assign_member_campaign_note_folder($1,$2,$3,$4) AS id',
   [ownerId,campaignId,noteId,folderId]);
  if(rows[0]?.id!==noteId)
   throw new CampaignRejected('Nota o cartella non trovata o non autorizzata',404);
  return {noteId,folderId};
 }
 async function setTitleIcon(actorId,campaignId,noteId,icon){
  [actorId,campaignId,noteId].forEach((v,i)=>id(v,['Utente','Campagna','Nota'][i]));
  if(icon!==null&&(typeof icon!=='string'||icon.length<1||icon.length>80))
    throw new CampaignRejected('Icona Nota non valida',400);
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.set_member_campaign_note_title_icon($1,$2,$3,$4) AS id',
   [actorId,campaignId,noteId,icon]);
  if(rows[0]?.id!==noteId)
   throw new CampaignRejected('Nota non trovata o non autorizzata',404);
  return {noteId,titleIcon:icon};
 }
 async function setSubtabOrder(actorId,campaignId,noteId,order){
  [actorId,campaignId,noteId].forEach((v,i)=>id(v,['Utente','Campagna','Nota'][i]));
  if(!Array.isArray(order)||order.length>100||
   order.some(v=>typeof v!=='string'||!UUID.test(v))||
   new Set(order).size!==order.length)
    throw new CampaignRejected('Ordine sottoschede non valido',400);
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.set_member_campaign_subtab_order($1,$2,$3,$4::jsonb) AS id',
   [actorId,campaignId,noteId,JSON.stringify(order)]);
  if(rows[0]?.id!==noteId)
   throw new CampaignRejected('Nota non trovata o non autorizzata',404);
  return {noteId,tabOrder:order};
 }
 async function archive(ownerId,campaignId,noteId){
  [ownerId,campaignId,noteId].forEach((v,i)=>id(v,['Utente','Campagna','Nota'][i]));
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.archive_member_campaign_note($1,$2,$3) AS id',
   [ownerId,campaignId,noteId]);
  if(rows[0]?.id!==noteId)
   throw new CampaignRejected('Nota non trovata o non autorizzata',404);
  return {archivedId:noteId};
 }
 async function changeScope(actorId,campaignId,noteId,scope){
  [actorId,campaignId,noteId].forEach((v,i)=>id(v,['Utente','Campagna','Nota'][i]));
  if(!['gm','shared'].includes(scope))throw new CampaignRejected('Sezione Nota non valida',400);
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.move_gm_campaign_note_scope($1,$2,$3,$4) AS id',
   [actorId,campaignId,noteId,scope]);
  if(rows[0]?.id!==noteId)
    throw new CampaignRejected('Nota non trovata o non autorizzata',404);
  return {noteId,scope};
 }
 async function listTrash(userId,campaignId){
  id(userId,'Utente');id(campaignId,'Campagna');
  const {rows}=await pool.query(
   'SELECT * FROM hollowgate_vtt.list_owned_campaign_trash($1,$2)',
   [userId,campaignId]);
  return {
   notes:rows.filter(row=>row.item_type==='note').map(row=>({
    id:row.id,tab_name:row.name,content:'',entity_type:row.parent_id?'note':'campaign',
    hidden:row.scope==='gm',deleted_at:row.archived_at,
   })),
   folders:rows.filter(row=>row.item_type==='folder').map(row=>({
    id:row.id,name:row.name,entity_type:row.scope==='gm'?'gmnotes':'campaignnotes',
    deleted_at:row.archived_at,
   })),
  };
 }
 async function restoreTrash(userId,campaignId,kind,itemId){
  id(userId,'Utente');id(campaignId,'Campagna');id(itemId,'Cestino');
  if(!['note','folder'].includes(kind))
   throw new CampaignRejected('Tipo elemento Cestino non valido',400);
  const proc=kind==='note'?'restore_owned_campaign_note':'restore_owned_note_folder';
  const {rows}=await pool.query(
   'SELECT hollowgate_vtt.'+proc+'($1,$2,$3) AS id',
   [userId,campaignId,itemId]);
  if(rows[0]?.id!==itemId)
   throw new CampaignRejected('Elemento Cestino non trovato o non autorizzato',404);
  return {restoredId:itemId,kind};
 }
  async function emptyTrash(actorId,campaignId){
   id(actorId,'Utente');id(campaignId,'Campagna');
   const {rows}=await pool.query(
    'SELECT * FROM hollowgate_vtt.empty_owned_campaign_trash($1,$2)',[actorId,campaignId]);
   const row=rows[0];
   if(!row)throw new CampaignRejected('Cestino non autorizzato o con riferimenti ancora attivi',409);
   if(!Number.isInteger(row.notes_deleted)||row.notes_deleted<0||
      !Number.isInteger(row.folders_deleted)||row.folders_deleted<0)
    throw Error('Svuotamento Cestino non confermato');
   return {emptied:true,campaignId,notesDeleted:row.notes_deleted,foldersDeleted:row.folders_deleted};
  }
  async function restoreAllTrash(actorId,campaignId){
   id(actorId,'Utente');id(campaignId,'Campagna');
   const {rows}=await pool.query(
    'SELECT * FROM hollowgate_vtt.restore_all_owned_campaign_trash($1,$2)',[actorId,campaignId]);
   const row=rows[0];
   if(!row)throw new CampaignRejected('Cestino non autorizzato o con riferimenti non validi',409);
   if(!Number.isInteger(row.notes_restored)||row.notes_restored<0||
      !Number.isInteger(row.folders_restored)||row.folders_restored<0)
    throw Error('Ripristino completo non confermato');
   return {restored:true,campaignId,notesRestored:row.notes_restored,foldersRestored:row.folders_restored};
  }
  async function purgeTrash(actorId,campaignId,kind,itemId){
   id(actorId,'Utente');id(campaignId,'Campagna');id(itemId,'Cestino');
   if(!['note','folder'].includes(kind))
    throw new CampaignRejected('Tipo elemento Cestino non valido',400);
   const proc=kind==='note'?'purge_owned_campaign_trash_note':'purge_owned_campaign_trash_folder';
   const {rows}=await pool.query(
    'SELECT hollowgate_vtt.'+proc+'($1,$2,$3) AS id',[actorId,campaignId,itemId]);
   if(rows[0]?.id!==itemId)
    throw new CampaignRejected('Elemento Cestino non eliminabile o con riferimenti attivi',409);
   return {purgedId:itemId,kind};
  }
   return {revisionGuardEnabled,list,listForMember,create,save,archive,moveToFolder,setTitleIcon,setSubtabOrder,changeScope,listTrash,restoreTrash,purgeTrash,
   ...(trashEmptyEnabled?{emptyTrash}:{}),...(trashRestoreAllEnabled?{restoreAllTrash}:{})};
}
