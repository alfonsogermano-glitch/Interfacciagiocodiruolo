import {randomUUID} from 'node:crypto';
import {validateNarrativeContentDraft,NARRATIVE_KINDS,NarrativeContentRejected} from './narrative-content-contract.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FOLDER_KINDS=new Set(['npcs','monsters']);
export function createNarrativeContentService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 const kind=value=>{if(!NARRATIVE_KINDS.includes(value))throw new NarrativeContentRejected('Tipo contenuto non valido');return value;};
 const folderKind=value=>{if(!FOLDER_KINDS.has(value))throw new NarrativeContentRejected('Tipo contenuto non valido');return value;};
 const id=(value,label)=>{if(typeof value!=='string'||!UUID.test(value))throw new NarrativeContentRejected(label+' non valido');return value;};
 async function assertOwner(ownerId,campaignId){
  id(ownerId,'Utente');id(campaignId,'Campagna');
  const result=await pool.query('SELECT hollowgate_vtt.narrative_content_owner_authorized($1,$2) AS allowed',[ownerId,campaignId]);
  if(result.rows[0]?.allowed!==true)throw new NarrativeContentRejected('Campagna non autorizzata',404);
 }
 async function folderLinks(ownerId,campaignId,contentKind){
  const result=await pool.query(
   'SELECT entity_id,folder_id FROM hollowgate_vtt.list_owned_narrative_folder_links($1,$2,$3)',
   [ownerId,campaignId,contentKind]);
  return new Map(result.rows.map(row=>[row.entity_id,row.folder_id]));
 }
 async function list(ownerId,campaignId,contentKind){
  contentKind=kind(contentKind);await assertOwner(ownerId,campaignId);
  const result=await pool.query('SELECT id,kind,campaign_id,payload FROM hollowgate_vtt.list_owned_narrative_content($1,$2,$3)',[ownerId,campaignId,contentKind]);
  const links=FOLDER_KINDS.has(contentKind)?await folderLinks(ownerId,campaignId,contentKind):null;
   return {items:result.rows.map(row=>({...row.payload,id:row.id,campaignId:row.campaign_id,
    ...(FOLDER_KINDS.has(contentKind)?{
     visibleToPlayers:Object.hasOwn(row.payload,'visibleToPlayers')?
      row.payload.visibleToPlayers===true:row.payload.visible_to_players===true,
     folderId:links.get(row.id)??null,
    }:{})}))};
  }
  async function setVisibility(ownerId,campaignId,contentKind,itemId,body){
   if(!FOLDER_KINDS.has(contentKind)||!body||
    typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).join(',')!=='visibleToPlayers'||
    typeof body.visibleToPlayers!=='boolean')
    throw new NarrativeContentRejected('Visibilit�� non valida');
   id(ownerId,'Utente');id(campaignId,'Campagna');id(itemId,'Contenuto');
   const result=await pool.query(
    'SELECT hollowgate_vtt.set_owned_narrative_visibility($1,$2,$3,$4,$5) AS id',
    [ownerId,campaignId,contentKind,itemId,body.visibleToPlayers]);
   if(result.rows[0]?.id!==itemId)throw new NarrativeContentRejected('Contenuto non autorizzato',404);
   return {id:itemId,visibleToPlayers:body.visibleToPlayers};
  }
 async function setFolder(ownerId,campaignId,contentKind,itemId,folderId){
  folderKind(contentKind);id(ownerId,'Utente');id(campaignId,'Campagna');id(itemId,'Contenuto');
  if(folderId!==null&&(typeof folderId!=='string'||!UUID.test(folderId)))
   throw new NarrativeContentRejected('Cartella contenuto non valida');
  const result=await pool.query(
   'SELECT hollowgate_vtt.assign_owned_narrative_folder($1,$2,$3,$4,$5) AS id',
   [ownerId,campaignId,contentKind,itemId,folderId]);
  if(result.rows[0]?.id!==itemId)throw new NarrativeContentRejected('Contenuto o cartella non autorizzati',404);
  return {id:itemId,folderId};
 }
 async function copy(ownerId,campaignId,contentKind,itemId,targetCampaignId){
  folderKind(contentKind);id(ownerId,'Utente');id(campaignId,'Campagna');id(itemId,'Contenuto');
  id(targetCampaignId,'Campagna di destinazione');
  if(targetCampaignId===campaignId)throw new NarrativeContentRejected('Campagna di destinazione non valida');
  const copiedId=randomUUID();
  const result=await pool.query(
   'SELECT hollowgate_vtt.copy_owned_narrative_content($1,$2,$3,$4,$5,$6) AS id',
   [ownerId,campaignId,contentKind,itemId,targetCampaignId,copiedId]);
  if(result.rows[0]?.id!==copiedId)
   throw new NarrativeContentRejected('Contenuto o campagna non autorizzati',404);
  return {copiedId,targetCampaignId};
 }
 async function unassign(ownerId,campaignId,contentKind,itemId){
  folderKind(contentKind);id(ownerId,'Utente');id(campaignId,'Campagna');id(itemId,'Contenuto');
  let result;
  try{
   result=await pool.query(
    'SELECT hollowgate_vtt.unassign_owned_narrative_content($1,$2,$3,$4) AS id',
    [ownerId,campaignId,contentKind,itemId]);
  }catch(error){
   if(error?.code==='22023')
    throw new NarrativeContentRejected('Contenuto troppo grande per il catalogo',409);
   throw error;
  }
  const unassignedId=result.rows[0]?.id;
  if(typeof unassignedId!=='string'||!UUID.test(unassignedId))
   throw new NarrativeContentRejected('Contenuto non trovato o non autorizzato',404);
  return {unassignedId};
 }
 async function save(ownerId,campaignId,contentKind,draft){
  contentKind=kind(contentKind);
  let payloadDraft=draft;
  if(draft&&typeof draft==='object'&&!Array.isArray(draft)&&Object.hasOwn(draft,'folderId')){
   const folderId=draft.folderId;
   if(folderId!==null&&folderId!==undefined&&
    (typeof folderId!=='string'||!UUID.test(folderId)))
    throw new NarrativeContentRejected('Cartella contenuto non valida');
   // Folder membership lives in a dedicated relation, never inside the JSON
   // document. Ignore the echoed value from a full detail save.
   payloadDraft=Object.fromEntries(Object.entries(draft).filter(([key])=>key!=='folderId'));
  }
  const item=validateNarrativeContentDraft(campaignId,contentKind,payloadDraft);await assertOwner(ownerId,campaignId);
  const result=await pool.query('SELECT hollowgate_vtt.save_owned_narrative_content($1,$2,$3,$4,$5::jsonb) AS id',
   [ownerId,campaignId,contentKind,item.id,JSON.stringify(item)]);
  if(result.rows[0]?.id!==item.id)
   throw new NarrativeContentRejected('Contenuto o collocazione non validi',400);
  if(!FOLDER_KINDS.has(contentKind))return {item};
  const links=await folderLinks(ownerId,campaignId,contentKind);
  return {item:{...item,folderId:links.get(item.id)??null}};
 }
 async function remove(ownerId,campaignId,contentKind,itemId){
  contentKind=kind(contentKind);id(itemId,'Contenuto');await assertOwner(ownerId,campaignId);
  const result=await pool.query('SELECT hollowgate_vtt.delete_owned_narrative_content($1,$2,$3,$4) AS id',[ownerId,campaignId,contentKind,itemId]);
  if(result.rows[0]?.id!==itemId)throw new NarrativeContentRejected('Contenuto non trovato',404);
  return {deleted:true};
 }
  return {list,save,remove,setVisibility,setFolder,copy,unassign};
}
