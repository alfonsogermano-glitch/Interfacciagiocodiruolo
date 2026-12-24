/**
 * Aruba-native transport for the ORIGINAL custom entity tab model.
 * Used by the original TipTap tabs behind authenticated note capabilities.
 * Never carries identity or bearer data from the browser to the server.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeId=(value,name)=>{
 if(typeof value!=='string'||!UUID.test(value))throw Error(name+' non valido');
 return value;
};
function normalizeNote(x){
 if(!x||typeof x!=='object'||Array.isArray(x)||!UUID.test(x.id)||
  typeof x.tab_name!=='string'||!x.tab_name.trim()||x.tab_name.length>120||typeof x.content!=='string'||
 (x.content_rich!==null&&(typeof x.content_rich!=='object'||Array.isArray(x.content_rich)))||
  !Number.isInteger(x.position)||x.position<0||x.position>10000||typeof x.hidden!=='boolean'||
  !['all','private'].includes(x.visibility))throw Error('Risposta note Aruba non valida');
 if(x.parent_note_id!==undefined&&x.parent_note_id!==null)safeId(x.parent_note_id,'Nota padre');
 if(x.tab_order!==undefined&&x.tab_order!==null&&
  (!Array.isArray(x.tab_order)||x.tab_order.length>100||
   x.tab_order.some(id=>typeof id!=='string'||!UUID.test(id))||
   new Set(x.tab_order).size!==x.tab_order.length))throw Error('Ordine note Aruba non valido');
 return {
  ...x,folder_id:null,tab_order:Array.isArray(x.tab_order)?x.tab_order:null,
  parent_note_id:x.parent_note_id??null,owner_profile_id:null,
  // Structural fields required by the original EntityCustomTab model;
  // permission checks remain on the Aruba server.
 };
}
function normalizeList(notes,parentId){
 if(!Array.isArray(notes)||notes.length>100)throw Error('Elenco note non valido');
 const normalized=notes.map(normalizeNote);
 if(new Set(normalized.map(n=>n.id)).size!==normalized.length)throw Error('Note duplicate');
 if(normalized.some(n=>n.parent_note_id!==parentId))throw Error('Note di un contenitore differente');
 return normalized;
}
function validateWrite(note){
 normalizeNote(note);
 if(new TextEncoder().encode(note.content).length>32768||
  (note.content_rich!==null&&new TextEncoder().encode(JSON.stringify(note.content_rich)).length>1024*1024))
  throw Error('Contenuto nota troppo grande');
}
async function jsonResponse(response){
 if(response.status===401)throw Error('Sessione scaduta');
 if(response.status===404)throw Error('Note non disponibili o non autorizzate');
 if(!response.ok)throw Error('Operazione sulle note non riuscita');
 const type=(response.headers?.get?.('content-type')??'').toLowerCase();
 if(!type.includes('application/json'))throw Error('Il server note non ha restituito JSON');
 return response.json();
}
const options=(method,body)=>({
 method,credentials:'same-origin',cache:'no-store',redirect:'error',
 headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
 ...(body?{body:JSON.stringify(body)}:{}),
});
export async function listArubaEntityNotes(fetchImpl,campaignId,characterId,parentId=null){
 safeId(campaignId,'Campagna');safeId(characterId,'Personaggio');
 if(parentId!==null)safeId(parentId,'Nota padre');
 const query=new URLSearchParams({campaignId,characterId,...(parentId===null?{}:{parentId})});
 const data=await jsonResponse(await fetchImpl('/vtt/entity-notes?'+query,options('GET')));
  return normalizeList(data.notes,parentId);
}
export async function createArubaEntityNote(fetchImpl,campaignId,characterId,tabName,parentId=null){
 safeId(campaignId,'Campagna');safeId(characterId,'Personaggio');
 if(typeof tabName!=='string'||!tabName.trim()||tabName.trim().length>120)
  throw Error('Nome nota non valido');
 if(parentId!==null)safeId(parentId,'Nota padre');
 const data=await jsonResponse(await fetchImpl('/vtt/entity-notes',
  options('POST',{campaignId,characterId,tabName:tabName.trim(),...(parentId===null?{}:{parentId})})));
  const note=normalizeNote(data.note);
  if(note.parent_note_id!==parentId)throw Error('Nota creata in un contenitore differente');
  return note;
}
export async function saveArubaEntityNote(fetchImpl,campaignId,characterId,noteId,note){
 safeId(campaignId,'Campagna');safeId(characterId,'Personaggio');safeId(noteId,'Nota');
 const allowed=['tab_name','content','content_rich','position','hidden','visibility'];
  if(!note||typeof note!=='object'||allowed.some(k=>!Object.hasOwn(note,k)))
   throw Error('Nota incompleta');
  validateWrite(note);
 const body={
  campaignId,characterId,tabName:note.tab_name,
  content:note.content,contentRich:note.content_rich,
  position:note.position,hidden:note.hidden,visibility:note.visibility,
 };
 const data=await jsonResponse(await fetchImpl('/vtt/entity-notes/'+noteId,
  options('PATCH',body)));
 const value=normalizeNote(data.note);
 if(value.id!==noteId)throw Error('Nota non corrispondente');
 return value;
}
export async function archiveArubaEntityNote(fetchImpl,campaignId,characterId,noteId){
 safeId(campaignId,'Campagna');safeId(characterId,'Personaggio');safeId(noteId,'Nota');
 const data=await jsonResponse(await fetchImpl('/vtt/entity-notes/'+noteId,
  options('DELETE',{campaignId,characterId})));
 if(data.archivedId!==noteId)throw Error('Archiviazione nota non confermata');
 return noteId;
}

export async function setArubaSubtabOrder(fetchImpl,campaignId,characterId,parentId,order){
 safeId(campaignId,'Campagna');safeId(characterId,'Personaggio');safeId(parentId,'Nota padre');
 if(!Array.isArray(order)||order.length>100||order.some(id=>typeof id!=='string'||!UUID.test(id))||
   new Set(order).size!==order.length)throw Error('Ordine sottoschede non valido');
 const data=await jsonResponse(await fetchImpl('/vtt/entity-notes/order/'+parentId,
  options('PATCH',{campaignId,characterId,tabOrder:order})));
 if(data.parentId!==parentId||JSON.stringify(data.tabOrder)!==JSON.stringify(order))
  throw Error('Ordine sottoschede non confermato');
 return data.tabOrder;
}

const narrativeScope=(campaignId,kind,entityId)=>{
 safeId(campaignId,'Campagna');safeId(entityId,'Entità');
 if(!['npcs','monsters'].includes(kind))throw Error('Tipo narrativo non valido');
 return {campaignId,kind,entityId};
};
export async function listArubaNarrativeEntityNotes(fetchImpl,campaignId,kind,entityId,parentId=null){
 const scope=narrativeScope(campaignId,kind,entityId);if(parentId!==null)safeId(parentId,'Nota padre');
 const query=new URLSearchParams({...scope,...(parentId===null?{}:{parentId})});
 const data=await jsonResponse(await fetchImpl('/vtt/narrative-entity-notes?'+query,options('GET')));
  return normalizeList(data.notes,parentId);
}
export async function createArubaNarrativeEntityNote(fetchImpl,campaignId,kind,entityId,tabName,parentId=null){
 const scope=narrativeScope(campaignId,kind,entityId);
 if(typeof tabName!=='string'||!tabName.trim()||tabName.trim().length>120)throw Error('Nome nota non valido');
 if(parentId!==null)safeId(parentId,'Nota padre');
 const data=await jsonResponse(await fetchImpl('/vtt/narrative-entity-notes',options('POST',{...scope,tabName:tabName.trim(),...(parentId===null?{}:{parentId})})));
  const note=normalizeNote(data.note);
  if(note.parent_note_id!==parentId)throw Error('Nota creata in un contenitore differente');
  return note;
}
export async function saveArubaNarrativeEntityNote(fetchImpl,campaignId,kind,entityId,noteId,note){
 const scope=narrativeScope(campaignId,kind,entityId);safeId(noteId,'Nota');
 const allowed=['tab_name','content','content_rich','position','hidden','visibility'];
  if(!note||typeof note!=='object'||allowed.some(key=>!Object.hasOwn(note,key)))throw Error('Nota incompleta');
  validateWrite(note);
 const data=await jsonResponse(await fetchImpl('/vtt/narrative-entity-notes/'+noteId,options('PATCH',{...scope,
  tabName:note.tab_name,content:note.content,contentRich:note.content_rich,position:note.position,hidden:note.hidden,visibility:note.visibility})));
 const value=normalizeNote(data.note);if(value.id!==noteId)throw Error('Nota non corrispondente');return value;
}
export async function archiveArubaNarrativeEntityNote(fetchImpl,campaignId,kind,entityId,noteId){
 const scope=narrativeScope(campaignId,kind,entityId);safeId(noteId,'Nota');
 const data=await jsonResponse(await fetchImpl('/vtt/narrative-entity-notes/'+noteId,options('DELETE',scope)));
 if(data.archivedId!==noteId)throw Error('Archiviazione nota non confermata');return noteId;
}
export async function setArubaNarrativeSubtabOrder(fetchImpl,campaignId,kind,entityId,parentId,order){
 const scope=narrativeScope(campaignId,kind,entityId);safeId(parentId,'Nota padre');
 if(!Array.isArray(order)||order.length>100||order.some(id=>typeof id!=='string'||!UUID.test(id))||new Set(order).size!==order.length)
  throw Error('Ordine sottoschede non valido');
 const data=await jsonResponse(await fetchImpl('/vtt/narrative-entity-notes/order/'+parentId,options('PATCH',{...scope,tabOrder:order})));
 if(data.parentId!==parentId||JSON.stringify(data.tabOrder)!==JSON.stringify(order))throw Error('Ordine sottoschede non confermato');
 return data.tabOrder;
}
