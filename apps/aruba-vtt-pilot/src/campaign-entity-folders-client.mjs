/**
 * Aruba cookie-native adapter for GM PNG/Monster campaign folders and
 * narrative folder/copy/unassign actions. Never sends owner/role/token.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=(value,label)=>{
 if(typeof value!=='string'||!UUID.test(value))throw Error(label+' non valido');
 return value;
};
const entityType=value=>{
 if(!['npc','monster'].includes(value))throw Error('Tipo cartella entit�� non disponibile');
 return value;
};
const narrativeKind=value=>{
 if(!['npcs','monsters'].includes(value))throw Error('Tipo contenuto narrativo non valido');
 return value;
};
const validName=value=>{
 if(typeof value!=='string'||!value.trim()||value.trim().length>120)throw Error('Nome cartella non valido');
 return value.trim();
};
const validIcon=value=>{
 if(value!==null&&(typeof value!=='string'||value.length>80))throw Error('Icona cartella non valida');
 return value;
};
const validPosition=value=>{
 if(!Number.isInteger(value)||value<0||value>10000)throw Error('Posizione cartella non valida');
 return value;
};
const options=(method,body)=>({
 method,credentials:'same-origin',cache:'no-store',redirect:'error',
 headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},
 ...(body===undefined?{}:{body:JSON.stringify(body)}),
});
async function read(response,label='Operazione cartella'){
 if(response.status===401)throw Error('Sessione Aruba scaduta');
 if(response.status===404)throw Error(label+' non disponibile o non autorizzata');
 if(!response.ok)throw Error(label+' non riuscita');
 if(!(response.headers?.get?.('content-type')??'').toLowerCase().includes('application/json'))
  throw Error('Il server non ha restituito JSON');
 try{return await response.json();}
 catch{throw Error('Risposta server non valida');}
}
const root='/vtt/campaign-entity-folders';
function normalize(folder,campaignId,type){
 if(!folder||typeof folder!=='object'||Array.isArray(folder)||!UUID.test(folder.id)||
  folder.entityType!==type||typeof folder.name!=='string'||!folder.name.trim()||
  folder.name.length>120||(folder.parentId!==null&&!UUID.test(folder.parentId))||
  (folder.icon!==null&&(typeof folder.icon!=='string'||folder.icon.length>80))||
  !Number.isInteger(folder.position)||folder.position<0||folder.position>10000)
  throw Error('Cartella entit�� Aruba non valida');
 return Object.freeze({id:folder.id,campaignId,entityType:type,name:folder.name,
  parentFolderId:folder.parentId,icon:folder.icon,position:folder.position});
}
export async function listArubaEntityFolders(fetcher,campaignId,type){
 uuid(campaignId,'Campagna');entityType(type);
 const query=new URLSearchParams({campaignId,entityType:type});
 const data=await read(await fetcher(root+'?'+query,options('GET')));
 if(!Array.isArray(data.folders)||data.folders.length>500)throw Error('Elenco cartelle non valido');
 const folders=data.folders.map(x=>normalize(x,campaignId,type));
 const unique=new Set(folders.map(f=>f.id));
 if(unique.size!==folders.length)throw Error('Cartelle duplicate');
 for(const folder of folders){
  if(folder.parentFolderId!==null&&!unique.has(folder.parentFolderId))
   throw Error('Gerarchia cartelle incompleta');
  let at=folder.parentFolderId,seen=new Set([folder.id]),depth=1;
  while(at!==null){
   if(seen.has(at)||++depth>5)throw Error('Gerarchia cartelle non valida');
   seen.add(at);
   at=folders.find(f=>f.id===at)?.parentFolderId??null;
  }
 }
 return folders;
}
export async function createArubaEntityFolder(fetcher,campaignId,type,name,parentId=null){
 uuid(campaignId,'Campagna');entityType(type);validName(name);
 if(parentId!==null)uuid(parentId,'Cartella padre');
 const data=await read(await fetcher(root,options('POST',{
  campaignId,entityType:type,name:name.trim(),parentId,
 })));
 uuid(data.folderId,'Cartella creata');
 return data.folderId;
}
export async function renameOrNestArubaEntityFolder(fetcher,campaignId,folderId,name,parentId){
 uuid(campaignId,'Campagna');uuid(folderId,'Cartella');validName(name);
 if(parentId!==null)uuid(parentId,'Cartella padre');
 const data=await read(await fetcher(root+'/'+folderId,options('PATCH',{
  campaignId,name:name.trim(),parentId,
 })));
 if(data.folderId!==folderId)throw Error('Modifica cartella non confermata');
 return folderId;
}
export async function setArubaEntityFolderPresentation(fetcher,campaignId,folderId,icon,position){
 uuid(campaignId,'Campagna');uuid(folderId,'Cartella');validIcon(icon);validPosition(position);
 const data=await read(await fetcher(root+'/presentation/'+folderId,options('PATCH',{
  campaignId,icon,position,
 })));
 if(data.folderId!==folderId||data.icon!==icon||data.position!==position)
  throw Error('Icona o posizione non confermata');
 return folderId;
}
export async function deleteArubaEntityFolder(fetcher,campaignId,folderId,cascade){
 uuid(campaignId,'Campagna');uuid(folderId,'Cartella');
 if(typeof cascade!=='boolean')throw Error('Modalit�� eliminazione non valida');
 const data=await read(await fetcher(root+'/'+folderId,options('DELETE',{
  campaignId,cascade,
 })));
 if(data.deletedId!==folderId||data.cascade!==cascade)
  throw Error('Eliminazione cartella non confermata');
 return folderId;
}
export async function changeArubaEntityFolder(fetcher,campaignId,type,folderId,change){
 uuid(folderId,'Cartella');uuid(campaignId,'Campagna');entityType(type);
 if(!change||typeof change!=='object'||Array.isArray(change)||
  Object.keys(change).length!==1)throw Error('Modifica cartella non valida');
 const folders=await listArubaEntityFolders(fetcher,campaignId,type);
 const old=folders.find(f=>f.id===folderId);
 if(!old)throw Error('Cartella non autorizzata');
 if(Object.hasOwn(change,'name'))
  return renameOrNestArubaEntityFolder(fetcher,campaignId,folderId,
   validName(change.name),old.parentFolderId);
 if(Object.hasOwn(change,'parentFolderId')){
  if(change.parentFolderId!==null)uuid(change.parentFolderId,'Cartella padre');
  return renameOrNestArubaEntityFolder(fetcher,campaignId,folderId,
   old.name,change.parentFolderId);
 }
 if(Object.hasOwn(change,'icon'))
  return setArubaEntityFolderPresentation(fetcher,campaignId,folderId,
   validIcon(change.icon),old.position);
 if(Object.hasOwn(change,'position'))
  return setArubaEntityFolderPresentation(fetcher,campaignId,folderId,
   old.icon,validPosition(change.position));
 throw Error('Campo cartella non consentito');
}
const narrativeUrl=(campaignId,kind,itemId,suffix)=>{
 uuid(campaignId,'Campagna');narrativeKind(kind);uuid(itemId,'Contenuto');
 return `/vtt/campaigns/${campaignId}/narrative/${kind}/${itemId}/${suffix}`;
};
export async function assignArubaNarrativeFolder(fetcher,campaignId,kind,itemId,folderId){
 if(folderId!==null)uuid(folderId,'Cartella');
 const data=await read(await fetcher(narrativeUrl(campaignId,kind,itemId,'folder'),
  options('PATCH',{folderId})),'Assegnazione cartella');
 if(data.id!==itemId||data.folderId!==folderId)
  throw Error('Assegnazione cartella non confermata');
 return {id:itemId,folderId};
}
export async function copyArubaNarrativeContent(fetcher,campaignId,kind,itemId,targetCampaignId){
 uuid(targetCampaignId,'Campagna di destinazione');
 if(targetCampaignId===campaignId)throw Error('Campagna di destinazione non valida');
 const data=await read(await fetcher(narrativeUrl(campaignId,kind,itemId,'copy'),
  options('POST',{targetCampaignId})),'Copia contenuto');
 uuid(data.copiedId,'Contenuto copiato');
 if(data.targetCampaignId!==targetCampaignId||data.copiedId===itemId)
  throw Error('Copia contenuto non confermata');
 return {copiedId:data.copiedId,targetCampaignId};
}
export async function unassignArubaNarrativeContent(fetcher,campaignId,kind,itemId){
 const data=await read(await fetcher(narrativeUrl(campaignId,kind,itemId,'unassign'),
  options('POST')),'Rimozione dalla campagna');
 uuid(data.unassignedId,'Contenuto spostato nel catalogo');
 return {unassignedId:data.unassignedId};
}
