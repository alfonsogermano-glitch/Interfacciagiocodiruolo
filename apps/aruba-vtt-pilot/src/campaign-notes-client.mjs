// Native campaign Notes transport. NEVER mix with entity/character tabs.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeId=(value,label)=>{if(typeof value!=='string'||!UUID.test(value))throw Error(label+' non valido');return value;};
const REVISION=/^(0|[1-9]\d*)$/;
const validRevision=value=>typeof value==='string'&&REVISION.test(value)&&
 BigInt(value)<=9223372036854775807n;
export class CampaignNoteConflict extends Error{
 constructor(){super('La nota è stata modificata altrove. La bozza resta in questo tab ma non verrà salvata automaticamente. Scaricala prima di ricaricare la pagina.');this.name='CampaignNoteConflict';}
}
const opts=(method,body)=>({method,credentials:'same-origin',cache:'no-store',redirect:'error',
 headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
 ...(body?{body:JSON.stringify(body)}:{})});
async function json(response,{noteSave=false}={}){
 if(response.status===401)throw Error('Sessione scaduta');
  if(response.status===404)throw Error('Nota non disponibile o non autorizzata');
  if(noteSave&&response.status===409){
   let body;
   try{body=await response.json();}catch{}
   if(body?.code==='NOTE_REVISION_CONFLICT')throw new CampaignNoteConflict();
   throw Error('Salvataggio Nota rifiutato: '+(typeof body?.error==='string'?body.error:'errore HTTP 409'));
  }
 if(!response.ok)throw Error('Operazione Note non riuscita');
 if(!(response.headers?.get?.('content-type')??'').toLowerCase().includes('application/json'))
  throw Error('Il server Note non ha restituito JSON');
 try{return await response.json();}catch{throw Error('Risposta Note non valida');}
}
const rich=x=>x===null||(x&&typeof x==='object'&&!Array.isArray(x));
function normalize(note,campaignId,parentId){
 if(!note||typeof note!=='object'||Array.isArray(note)||!UUID.test(note.id)||
  typeof note.title!=='string'||!note.title.trim()||note.title.length>120||
  !rich(note.contentRich)||!Number.isInteger(note.position)||note.position<0||
  note.position>10000||!['all','private'].includes(note.visibility)||
  (note.parentId!==null&&!UUID.test(note.parentId)))
  throw Error('Documento Note non valido');
  if(note.parentId!==parentId)throw Error('Sottoscheda di una nota differente');
  if(note.revision!==undefined&&!validRevision(note.revision))throw Error('Revisione Nota non valida');
 if(note.scope!==undefined&&!['shared','gm'].includes(note.scope))throw Error('Sezione Nota non valida');
 if(note.folderId!==undefined&&note.folderId!==null&&!UUID.test(note.folderId))
  throw Error('Cartella Nota non valida');
 if(note.creatorId!==undefined&&note.creatorId!==null&&
  (typeof note.creatorId!=='string'||!UUID.test(note.creatorId)))
  throw Error('Creatore Nota non valido');
 if(note.editorOwnerId!==undefined&&note.editorOwnerId!==null&&
  (typeof note.editorOwnerId!=='string'||!UUID.test(note.editorOwnerId)))
  throw Error('Proprietario editor Nota non valido');
 if(note.updatedAt!==undefined&&note.updatedAt!==null&&
  (typeof note.updatedAt!=='string'||!Number.isFinite(Date.parse(note.updatedAt))))
  throw Error('Data aggiornamento Nota non valida');
 if(note.titleIcon!==undefined&&note.titleIcon!==null&&
   (typeof note.titleIcon!=='string'||note.titleIcon.length<1||note.titleIcon.length>80))
  throw Error('Icona titolo Nota non valida');
 if(note.tabOrder!==undefined&&note.tabOrder!==null&&
  (!Array.isArray(note.tabOrder)||note.tabOrder.length>100||
   note.tabOrder.some(x=>typeof x!=='string'||!UUID.test(x))||
   new Set(note.tabOrder).size!==note.tabOrder.length))
  throw Error('Ordine sottoschede non valido');
 return Object.freeze({...note,scope:note.scope??'shared',
  folderId:note.folderId??null,creatorId:note.creatorId??null,
  editorOwnerId:note.editorOwnerId??note.creatorId??null,
  titleIcon:note.titleIcon??null,tabOrder:note.tabOrder??null,
  updatedAt:note.updatedAt??null,campaignId});
}
export async function listArubaCampaignNotes(fetcher,campaignId,parentId=null){
 safeId(campaignId,'Campagna');if(parentId!==null)safeId(parentId,'Nota padre');
 const query=new URLSearchParams({campaignId,...(parentId?{parentId}:{})});
 const data=await json(await fetcher('/vtt/campaign-notes?'+query,opts('GET')));
 if(!Array.isArray(data.notes)||data.notes.length>100)throw Error('Elenco Note non valido');
 const notes=data.notes.map(note=>normalize(note,campaignId,parentId));
 if(new Set(notes.map(n=>n.id)).size!==notes.length)throw Error('Note duplicate');
 return notes;
}
export async function createArubaCampaignNote(fetcher,campaignId,title,parentId=null,scope=undefined){
 safeId(campaignId,'Campagna');if(parentId!==null)safeId(parentId,'Nota padre');
 if(typeof title!=='string'||!title.trim()||title.trim().length>120)throw Error('Titolo Nota non valido');
 if(scope!==undefined && (!['gm','shared'].includes(scope)||parentId!==null))
  throw Error('Sezione Nota non valida');
 const data=await json(await fetcher('/vtt/campaign-notes',opts('POST',
  {campaignId,title:title.trim(),parentId,...(scope===undefined?{}:{scope})})));
 return normalize(data.note,campaignId,parentId);
}
export async function saveArubaCampaignNote(fetcher,campaignId,note){
 safeId(campaignId,'Campagna');safeId(note?.id,'Nota');
 if(note.campaignId!==campaignId)throw Error('Nota di una campagna differente');
 if(typeof note.title!=='string'||!note.title.trim()||note.title.trim().length>120||
  !rich(note.contentRich)||!Number.isInteger(note.position)||note.position<0||
  note.position>10000||!['all','private'].includes(note.visibility)||
   (note.contentRich!==null&&new TextEncoder().encode(JSON.stringify(note.contentRich)).length>1024*1024))
  throw Error('Dati Nota non validi');
  if(note.revision!==undefined&&!validRevision(note.revision))throw Error('Revisione Nota non valida');
  const data=await json(await fetcher('/vtt/campaign-notes/'+note.id,opts('PATCH',
   {campaignId,title:note.title.trim(),contentRich:note.contentRich,position:note.position,visibility:note.visibility,
    ...(note.revision===undefined?{}:{revision:note.revision})})),{noteSave:note.revision!==undefined});
  if(data.savedId!==note.id)throw Error('Salvataggio Nota non confermato');
  if(note.revision!==undefined&&!validRevision(data.revision))throw Error('Revisione salvata non confermata');
  return note.revision===undefined?note.id:data.revision;
}
export async function archiveArubaCampaignNote(fetcher,campaignId,noteId){
 safeId(campaignId,'Campagna');safeId(noteId,'Nota');
 const data=await json(await fetcher('/vtt/campaign-notes/'+noteId,opts('DELETE',{campaignId})));
 if(data.archivedId!==noteId)throw Error('Archiviazione Nota non confermata');
 return noteId;
}

export async function moveArubaCampaignNoteToFolder(fetcher,campaignId,noteId,folderId){
 safeId(campaignId,'Campagna');safeId(noteId,'Nota');
 if(folderId!==null)safeId(folderId,'Cartella');
 const data=await json(await fetcher('/vtt/campaign-notes/folder/'+noteId,
  opts('PATCH',{campaignId,folderId})));
 if(data.noteId!==noteId||data.folderId!==folderId)
  throw Error('Spostamento Nota non confermato');
 return folderId;
}
/**
 * Convert only an authenticated, server-filtered Aruba Note to the exact
 * original EntityCustomTab UI field names; never infer ownership from a
 * guessed author or from campaignId. The note icon and tab order need
 * separate persisted migrations, and remain unavailable (null) for now.
 */
export function toOriginalCampaignNoteTab(note){
 if(!note||typeof note!=='object'||Array.isArray(note))throw Error('Nota mancante');
 safeId(note.id,'Nota');safeId(note.campaignId,'Campagna');
 if(note.parentId!==null&&note.parentId!==undefined)safeId(note.parentId,'Nota padre');
 if(!['gm','shared'].includes(note.scope)||
   (note.folderId!==null&&note.folderId!==undefined&&
    (typeof note.folderId!=='string'||!UUID.test(note.folderId)))||
   typeof note.title!=='string'||!note.title.trim()||
   !['private','all'].includes(note.visibility)||
   !Number.isInteger(note.position)||
   (note.creatorId!==null&&note.creatorId!==undefined&&
    (typeof note.creatorId!=='string'||!UUID.test(note.creatorId)))||
   (note.editorOwnerId!==null&&note.editorOwnerId!==undefined&&
    (typeof note.editorOwnerId!=='string'||!UUID.test(note.editorOwnerId))))
  throw Error('Nota Aruba non valida per UI originale');
 return Object.freeze({
  id:note.id,tab_name:note.title,content:'',content_rich:note.contentRich??null,
  position:note.position,hidden:note.scope==='gm',
  folder_id:note.folderId??null,tab_order:note.tabOrder??null,
  title_icon:note.titleIcon??null,
   owner_profile_id:note.editorOwnerId??note.creatorId??null,visibility:note.visibility,
    creator_profile_id:note.creatorId??null,
    updated_at:note.updatedAt??'',
    ...(note.revision===undefined?{}:{revision:note.revision}),
 });
}

export async function setArubaCampaignNoteTitleIcon(fetcher,campaignId,noteId,titleIcon){
 safeId(campaignId,'Campagna');safeId(noteId,'Nota');
 if(titleIcon!==null&&(typeof titleIcon!=='string'||titleIcon.length<1||titleIcon.length>80))
  throw Error('Icona titolo Nota non valida');
 const data=await json(await fetcher('/vtt/campaign-notes/icon/'+noteId,
  opts('PATCH',{campaignId,titleIcon})));
 if(data.noteId!==noteId||data.titleIcon!==titleIcon)
  throw Error('Icona titolo Nota non confermata');
 return titleIcon;
}
export async function setArubaCampaignSubtabOrder(fetcher,campaignId,noteId,tabOrder){
 safeId(campaignId,'Campagna');safeId(noteId,'Nota');
 if(!Array.isArray(tabOrder)||tabOrder.length>100||
  tabOrder.some(v=>typeof v!=='string'||!UUID.test(v))||
  new Set(tabOrder).size!==tabOrder.length)
  throw Error('Ordine sottoschede non valido');
 const data=await json(await fetcher('/vtt/campaign-notes/order/'+noteId,
  opts('PATCH',{campaignId,tabOrder})));
 if(data.noteId!==noteId||!Array.isArray(data.tabOrder)||
  JSON.stringify(data.tabOrder)!==JSON.stringify(tabOrder))
  throw Error('Riordino sottoschede non confermato');
 return tabOrder;
}

export async function changeArubaCampaignNoteScope(fetcher,campaignId,noteId,scope){
 safeId(campaignId,'Campagna');safeId(noteId,'Nota');
 if(!['gm','shared'].includes(scope))throw Error('Sezione Nota non valida');
 const data=await json(await fetcher('/vtt/campaign-notes/scope/'+noteId,
  opts('PATCH',{campaignId,scope})));
 if(data.noteId!==noteId||data.scope!==scope)
  throw Error('Cambio sezione Nota non confermato');
 return scope;
}

const mapTrashItem=(item,kind)=>{
 if(!item||typeof item!=='object'||Array.isArray(item)||!UUID.test(item.id)||
   typeof item.deleted_at!=='string'||!Number.isFinite(Date.parse(item.deleted_at)))
  throw Error('Elemento Cestino non valido');
 if(kind==='note'){
  if(typeof item.tab_name!=='string'||!item.tab_name.trim()||
    !['campaign','note'].includes(item.entity_type)||typeof item.hidden!=='boolean')
   throw Error('Nota Cestino non valida');
  return Object.freeze({
   id:item.id,tab_name:item.tab_name,content:typeof item.content==='string'?item.content:'',
   entity_type:item.entity_type,hidden:item.hidden,deleted_at:item.deleted_at,
  });
 }
 if(typeof item.name!=='string'||!item.name.trim()||
  !['gmnotes','campaignnotes'].includes(item.entity_type))
  throw Error('Cartella Cestino non valida');
 return Object.freeze({id:item.id,name:item.name,entity_type:item.entity_type,
  deleted_at:item.deleted_at});
};
export async function listArubaCampaignTrash(fetcher,campaignId){
 safeId(campaignId,'Campagna');
 const data=await json(await fetcher('/vtt/campaign-notes/trash?'+
  new URLSearchParams({campaignId}),opts('GET')));
 if(!Array.isArray(data.notes)||!Array.isArray(data.folders)||
  data.notes.length+data.folders.length>1000)
  throw Error('Elenco Cestino non valido');
 const notes=data.notes.map(item=>mapTrashItem(item,'note'));
 const folders=data.folders.map(item=>mapTrashItem(item,'folder'));
 if(new Set([...notes,...folders].map(item=>item.id)).size!==notes.length+folders.length)
  throw Error('Elementi Cestino duplicati');
 return {notes,folders};
}
export async function restoreArubaCampaignTrashItem(fetcher,campaignId,kind,itemId){
 safeId(campaignId,'Campagna');safeId(itemId,'Cestino');
 if(!['note','folder'].includes(kind))throw Error('Tipo Cestino non valido');
 const data=await json(await fetcher('/vtt/campaign-notes/trash/restore',
  opts('POST',{campaignId,kind,itemId})));
 if(data.restoredId!==itemId||data.kind!==kind)
  throw Error('Ripristino Cestino non confermato');
 return itemId;
}
export async function purgeArubaCampaignTrashItem(fetcher,campaignId,kind,itemId){
 safeId(campaignId,'Campagna');safeId(itemId,'Cestino');
 if(!['note','folder'].includes(kind))throw Error('Tipo Cestino non valido');
 const data=await json(await fetcher('/vtt/campaign-notes/trash/purge',
  opts('POST',{campaignId,kind,itemId})));
 if(data.purgedId!==itemId||data.kind!==kind)
  throw Error('Eliminazione definitiva non confermata');
 return itemId;
}
export async function emptyArubaCampaignTrash(fetcher,campaignId){
 safeId(campaignId,'Campagna');
 const data=await json(await fetcher('/vtt/campaign-notes/trash/empty',
  opts('POST',{campaignId,confirmation:'EMPTY_TRASH'})));
 if(data.emptied!==true||data.campaignId!==campaignId||
  !Number.isInteger(data.notesDeleted)||data.notesDeleted<0||
  !Number.isInteger(data.foldersDeleted)||data.foldersDeleted<0)
  throw Error('Svuotamento Cestino non confermato');
 return {notesDeleted:data.notesDeleted,foldersDeleted:data.foldersDeleted};
}
export async function restoreAllArubaCampaignTrash(fetcher,campaignId){
 safeId(campaignId,'Campagna');
 const data=await json(await fetcher('/vtt/campaign-notes/trash/restore-all',
  opts('POST',{campaignId,confirmation:'RESTORE_ALL_TRASH'})));
 if(data.restored!==true||data.campaignId!==campaignId||
  !Number.isInteger(data.notesRestored)||data.notesRestored<0||
  !Number.isInteger(data.foldersRestored)||data.foldersRestored<0)
  throw Error('Ripristino completo non confermato');
 return {notesRestored:data.notesRestored,foldersRestored:data.foldersRestored};
}
