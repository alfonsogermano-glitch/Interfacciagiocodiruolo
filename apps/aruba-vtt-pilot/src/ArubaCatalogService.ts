// Isolated original-UI contract only; NOT enabled in the public build.
// Native catalog and logical characters have different identities/lifecycles.
// Missing migrations fail explicitly instead of issuing the wrong mutation.
import {createCatalogClient,catalogData,originalCatalogEntity,unavailableCatalogAction} from './catalog-client.mjs';
import {createLogicalCharacterCatalogClient} from './logical-character-catalog-client.mjs';
import {resetWizardImageScope,stageWizardImage,wizardMediaPayload} from './wizard-image-drafts.mjs';
import {readCharacterPortrait} from './client.mjs';
import type {NPC,Monster} from '../../../src/services/supabase/entitiesService';
export type {NPC,Monster};
const client=createCatalogClient((...args:Parameters<typeof fetch>)=>fetch(...args),{native:true});
const logicalClient=createLogicalCharacterCatalogClient((...args:Parameters<typeof fetch>)=>fetch(...args));
const entries=new Map<string,any>();
const duplicatedNotes=new Set<string>();
const mediaState=new Map<string,{mimeType:string;dataBase64:string;updatedAt:string;dataUrl:string}>();
const mediaRoleField:Record<string,string>={portrait:'portraitImageUrl',source:'portraitSourceImageUrl',cover:'coverImageUrl'};
const mediaRoles=Object.keys(mediaRoleField);
const DATA_IMAGE=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
let actorId:string|null=null;
function actor(){
 const user=(globalThis as any).__HG_ARUBA_TOPBAR_IDENTITY__;
 if(!user?.id)throw Error('Sessione catalogo Aruba mancante');
  if(actorId!==user.id){entries.clear();duplicatedNotes.clear();mediaState.clear();actorId=user.id;resetWizardImageScope(user.id);}
 return user.id as string;
}
async function json(url:string,method='GET',body?:unknown){
 const response=await fetch(url,{method,credentials:'same-origin',cache:'no-store',redirect:'error',
  ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 if(!response.ok)throw Error(`Operazione Aruba non riuscita (${response.status}).`);
 return response.json();
}
function attachCachedMedia(item:any,entity:any){
 for(const media of item.media??[]){
  const field=mediaRoleField[media.role];if(!field)continue;
  const cached=mediaState.get(item.id+':'+media.role);
  if(cached&&cached.updatedAt===media.updatedAt)entity[field]=cached.dataUrl;
 }
 return entity;
}
function remember(item:any){
 if(item.ownerId!==actor())throw Error('Sessione catalogo cambiata: ricarica la pagina.');
 entries.set(item.id,{...item,storage:'native'});
 return attachCachedMedia(item,originalCatalogEntity(item));
}
async function hydrateNativeItem(item:any){
 remember(item);
 for(const media of item.media??[]){
  if(!mediaRoleField[media.role])continue;
  const key=item.id+':'+media.role,cached=mediaState.get(key);
  if(cached&&cached.updatedAt===media.updatedAt)continue;
  try{
   const data=await client.readMedia(item.kind,item.id,media.role);
   mediaState.set(key,{mimeType:data.mimeType,dataBase64:data.dataBase64,
    updatedAt:media.updatedAt,dataUrl:`data:${data.mimeType};base64,${data.dataBase64}`});
  }catch(error){
   if((error as any)?.status===401)throw error;
  }
 }
 return attachCachedMedia(item,originalCatalogEntity(item));
}
function mediaPayload(dataUrl:string){
 const match=DATA_IMAGE.exec(dataUrl);
 if(!match)throw Error('Immagine catalogo non valida');
 return {mimeType:match[1],dataBase64:match[2]};
}
async function saveMediaRole(kind:string,ownerId:string,item:any,role:string,payload:{mimeType:string;dataBase64:string}){
 const result=await client.saveMedia(kind,item.id,ownerId,item.revision,role,payload);
 if(actor()!==ownerId)throw Error('Sessione catalogo cambiata');
 remember(result);
 const meta=(result.media??[]).find((entry:any)=>entry.role===role);
 if(meta)mediaState.set(result.id+':'+role,{...payload,updatedAt:meta.updatedAt,
  dataUrl:`data:${payload.mimeType};base64,${payload.dataBase64}`});
 else mediaState.delete(result.id+':'+role);
 return result;
}
async function deleteMediaRole(kind:string,ownerId:string,item:any,role:string){
 const result=await client.deleteMedia(kind,item.id,ownerId,item.revision,role);
 if(actor()!==ownerId)throw Error('Sessione catalogo cambiata');
 mediaState.delete(result.id+':'+role);
 remember(result);
 return result;
}
async function persistNativeMedia(kind:string,ownerId:string,item:any,incoming:any){
 let current=item;
 for(const role of mediaRoles){
  const field=mediaRoleField[role];
  if(!incoming||!Object.hasOwn(incoming,field))continue;
  const value=incoming[field],cached=mediaState.get(current.id+':'+role);
  const currentUrl=cached?.dataUrl??'';
  const hasMedia=(current.media??[]).some((entry:any)=>entry.role===role);
  if(typeof value==='string'&&value===currentUrl)continue;
  if(value===undefined||value===null||value===''){
   if(currentUrl||hasMedia)current=await deleteMediaRole(kind,ownerId,current,role);
   continue;
  }
  if(typeof value!=='string')throw Error('Immagine catalogo non valida');
  if(value.startsWith('data:image/')){
   current=await saveMediaRole(kind,ownerId,current,role,mediaPayload(value));
   continue;
  }
  throw Error('Per salvare una nuova foto su Aruba usa il selettore immagine.');
 }
 return current;
}
function blobBase64(blob:Blob){
 return new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>{
   const result=String(reader.result??''),comma=result.indexOf(',');
   if(comma<0)reject(Error('Immagine catalogo non valida'));else resolve(result.slice(comma+1));
  };
  reader.onerror=()=>reject(Error('Immagine catalogo non valida'));
  reader.readAsDataURL(blob);
 });
}
function observed(kind:string,id:string){
 const row=entries.get(id);
 if(!row||row.kind!==kind)throw Error('Ricarica il contenuto prima di modificarlo.');
 return row;
}
function rememberLogical(row:any){
  const custodian=row.catalogCustodian===true&&row.ownerId===actor()&&row.requestedBy===row.logicalOwnerId;
  if(row.logicalOwnerId!==actor()&&!custodian)throw Error('Sessione catalogo cambiata');
 entries.set(row.id,{...row,kind:'characters',storage:'logical'});
  const media=row.personalMedia;
  const mediaUrl=(role:string)=>`/vtt/catalog/logical-characters/${row.id}/media/${role}/content#${media?.[role]}`;
  return {...row.sheetData,...(media?{
   _arubaPersonalMediaEnabled:true,
   ...(media.portrait?{portraitImageUrl:mediaUrl('portrait')}:{}),
   ...(media.source?{portraitSourceImageUrl:mediaUrl('source')}:{}),
   ...(media.cover?{coverImageUrl:mediaUrl('cover')}:{}),
  }:{}),id:row.id,name:row.name,campaignId:row.campaignId,
    ownerProfileId:custodian?row.ownerId:row.logicalOwnerId,originalOwnerProfileId:row.originalOwnerId,
    _arubaCatalogCustodian:custodian,requestedBy:row.requestedBy,requestedByName:row.requestedByName,
   _arubaPersonalAttachment:row.personalAttachment===true,
  availableForPlayers:row.availableForPlayers,claimableOrigin:row.claimableOrigin,
  ruleset:row.ruleset,createdAt:row.createdAt,updatedAt:row.updatedAt,_arubaRevision:row.revision};
}
async function nativeList(kind:string,ownerId:string){
 if(ownerId!==actor())throw Error('Proprietario catalogo non coerente');
 const items=await client.list(kind,ownerId);
 return Promise.all(items.map(hydrateNativeItem));
}
async function saveNative(kind:string,entity:any,ruleset?:string){
 const ownerId=actor(),known=entries.get(entity.id);
 if(entity.ownerProfileId!==undefined&&entity.ownerProfileId!==ownerId)
  throw Error('Sessione catalogo cambiata: nessuna modifica eseguita.');
 if(known?.status==='archived')throw Error('Contenuto archiviato: nessuna modifica eseguita.');
 // Never flatten a historical/logical record into the native unassigned table.
 if(known&&known.storage!=='native')return unavailableCatalogAction();
 if(known?.kind&&known.kind!==kind)throw Error('Tipo contenuto non coerente');
 const body={name:entity.name,ruleset:ruleset??entity.ruleset,data:catalogData(entity)};
 let item=known?
  await client.save(kind,known.id,ownerId,{...body,revision:known.revision}):
  await client.create(kind,ownerId,body);
 if(actor()!==ownerId)throw Error('Sessione catalogo cambiata: nessuna modifica eseguita.');
 remember(item);
 item=await persistNativeMedia(kind,ownerId,item,entity);
 remember(item);
 return attachCachedMedia(item,originalCatalogEntity(item));
}
async function duplicate(kind:string,id:string){
 const ownerId=actor(),source=observed(kind,id);
 if(source.storage!=='native')return unavailableCatalogAction();
 const item=await client.duplicate(kind,id,ownerId,source.revision,crypto.randomUUID());
 duplicatedNotes.add(`${kind}:${id}:${item.id}`);
 return hydrateNativeItem(item);
}
async function copy(kind:string,id:string,targetCampaignId:string){
 const ownerId=actor(),source=observed(kind,id);
 if(source.storage!=='native')return unavailableCatalogAction();
 await client.copyToCampaign(kind,id,ownerId,source.revision,targetCampaignId);
}
export async function loadCharactersByOwner(ownerId:string){
 if(ownerId!==actor())throw Error('Proprietario catalogo non coerente');
 const native=await nativeList('characters',ownerId);
  const characters=(await logicalClient.list(ownerId)).map(rememberLogical);
  const custody=(await json('/vtt/catalog/claimed-custody')).characters;
  if(!Array.isArray(custody))throw Error('Elenco precompilati richiesti non valido');
  const retained=custody.map(rememberLogical);
  if(new Set([...characters,...native,...retained].map(row=>row.id)).size!==characters.length+native.length+retained.length)
  throw Error('Identità personaggio ambigua');
  return [...characters,...native,...retained];
}
export async function reclaimCharacter(id:string){
 const source=observed('characters',id);
 if(source.catalogCustodian!==true||source.ownerId!==actor())throw Error('Recupero non autorizzato');
 const result=await json(`/vtt/catalog/claimed-custody/${id}/reclaim`,'POST',{revision:source.revision});
 return rememberLogical(result.character);
}
export function isPersonalCharacterMediaEnabled(id:string){
 try{actor();}catch{return false;}
 const row=entries.get(id);
 return row?.storage==='logical'&&row?.logicalOwnerId===actorId&&
  row?.personalMedia!==undefined&&row?.status==='active';
}
export function isNativeCatalogMediaEnabled(id:string){
 try{actor();}catch{return false;}
 const row=entries.get(id);
 return row?.storage==='native'&&row?.status==='active';
}
export function nativeCatalogMediaUrl(id:string,role:string){
 if(!mediaRoles.includes(role))return null;
 try{actor();}catch{return null;}
 return mediaState.get(id+':'+role)?.dataUrl??null;
}
export async function uploadNativeCatalogMedia(id:string,role:string,blob:Blob){
 const ownerId=actor(),entry=observed(id);
 if(entry.storage!=='native'||entry.status!=='active')
  throw Error('Contenuto catalogo non modificabile');
 if(!mediaRoles.includes(role))throw Error('Tipo immagine catalogo non valido');
 if(!blob||!['image/png','image/jpeg','image/webp'].includes(blob.type))
  throw Error('Immagine catalogo non valida');
 if(blob.size<12||blob.size>(role==='portrait'?524288:2097152))
  throw Error('Dimensione immagine catalogo non valida');
 const dataBase64=await blobBase64(blob);
 const payload={mimeType:blob.type,dataBase64};
 await saveMediaRole(entry.kind,ownerId,entry,role,payload);
 return {dataUrl:`data:${blob.type};base64,${dataBase64}`};
}
export async function removeNativeCatalogMedia(id:string,role:string){
 const ownerId=actor(),entry=observed(id);
 if(entry.storage!=='native'||entry.status!=='active')
  throw Error('Contenuto catalogo non modificabile');
 if(!mediaRoles.includes(role))throw Error('Tipo immagine catalogo non valido');
 const hasMeta=(entry.media??[]).some((media:any)=>media.role===role);
 if(!mediaState.has(id+':'+role)&&!hasMeta)return;
 await deleteMediaRole(entry.kind,ownerId,entry,role);
}
export async function saveCharacter(_campaignId:string|null,character:any,ownerId:string,ruleset?:string){
 if(ownerId!==actor())throw Error('Proprietario catalogo non coerente');
 if(character.ownerProfileId!==undefined&&character.ownerProfileId!==ownerId)
  throw Error('Sessione catalogo cambiata: nessuna modifica eseguita.');
 const source=entries.get(character.id);
 if(source?.status==='archived')throw Error('Personaggio archiviato: nessuna modifica eseguita.');
 if(source?.storage==='native')return saveNative('characters',character,ruleset);
 const rawCover=typeof character.coverImageUrl==='string'&&DATA_IMAGE.test(character.coverImageUrl)?
  character.coverImageUrl:null;
 let normalized=character;
 if(rawCover){
  if(source?._lastLogicalCoverDataUrl===rawCover){
   const existing=source.personalMedia?.cover
    ?`/vtt/catalog/logical-characters/${source.id}/media/cover/content#${source.personalMedia.cover}`:undefined;
   normalized={...character,coverImageUrl:existing};
  }else normalized={...character,coverImageUrl:stageWizardImage(rawCover)};
 }
  const body={name:character.name,ruleset:source?source.ruleset:ruleset??character.ruleset,sheetData:catalogData(character)};
  const draftMedia=wizardMediaPayload(normalized,source?.personalMedia??{});
  const saved=draftMedia?
   await logicalClient.saveWizard(ownerId,source?.id??null,{...body,...draftMedia,...(source?{revision:source.revision}:{})}):
   source?await logicalClient.save(ownerId,source.id,{...body,revision:source.revision}):
    await logicalClient.create(ownerId,body);
 const remembered=rememberLogical(saved);
 if(rawCover&&draftMedia){
  const row=entries.get(saved.id);
  if(row)entries.set(saved.id,{...row,_lastLogicalCoverDataUrl:rawCover});
 }
 return remembered;
}
export async function deleteCharacter(id:string){
  const ownerId=actor(),source=observed('characters',id);
  if(source.originalOwnerId&&source.originalOwnerId!==ownerId&&source.claimableOrigin)
   throw Error('Un personaggio richiesto va restituito con «Rilascia al GM», non eliminato.');
  if(source.storage==='native')return archiveNative('characters',id);
 const archived=await logicalClient.archive(ownerId,id,source.revision);
 if(actor()!==ownerId)throw Error('Sessione catalogo cambiata');
 entries.set(id,{...archived,kind:'characters',storage:'logical'});
}
export const loadAvailableCharactersForInvite=unavailableCatalogAction;
export async function assignCharacterToCampaign(id:string,_base:string,_token:string,body:any){
 actor();const source=observed('characters',id);
 if(source.storage!=='logical'||!Object.hasOwn(body,'campaignId'))return unavailableCatalogAction();
 const result=await json(`/vtt/characters/${id}/campaign`,'PATCH',{campaignId:body.campaignId});
 rememberLogical(await logicalClient.read(actor(),id));
 return {campaignId:result.assignment.campaignId};
}
export async function unassignCharacterFromCampaign(id:string,base:string,token:string){
  const source=observed('characters',id);
  if(source.originalOwnerId&&source.originalOwnerId!==actor()&&source.claimableOrigin)
   throw Error('Un personaggio richiesto va restituito con «Rilascia al GM», non rimosso dalla campagna.');
  await assignCharacterToCampaign(id,base,token,{campaignId:null});
}
export async function duplicateCharacter(id:string,ownerId:string){
 if(ownerId!==actor())throw Error('Proprietario catalogo non coerente');
 const source=observed('characters',id);
 if(source.storage==='native')return duplicate('characters',id);
 const saved=await logicalClient.duplicate(ownerId,id,source.revision,crypto.randomUUID());
 duplicatedNotes.add(`characters:${id}:${saved.id}`);
 return rememberLogical(saved);
}
export async function setCharacterAvailableForPlayers(id:string,available:boolean){
 actor();const source=observed('characters',id);
 if(source.storage!=='logical'||!source.campaignId)return unavailableCatalogAction();
 await json(`/vtt/character-availability/${id}`,'PATCH',
  {campaignId:source.campaignId,availableForPlayers:available});
 const fresh=await logicalClient.read(actor(),id);
 if(fresh.availableForPlayers!==available)throw Error('Disponibilità personaggio non confermata');
 rememberLogical(fresh);
}
export async function loadAvailableCharactersInCampaigns(campaignIds:string[]){
 actor();const result:any[]=[];
 for(const id of new Set(campaignIds)){
  const page=await json('/vtt/player-character-claims?campaignId='+encodeURIComponent(id));
  if(!Array.isArray(page.characters))throw Error('Elenco personaggi richiedibili non valido');
   const cards=await Promise.all(page.characters.map(async(row:any)=>{
    // Claimable character sheets intentionally omit binary media. Read each
    // portrait through its authorized endpoint instead of relying on legacy
    // sheetData URLs (which are deliberately not persisted).
    const portrait=row.hasPortrait===true?await readCharacterPortrait(fetch,id,row.id):null;
    return {...row.sheetData,...row,ownerProfileId:row.ownerId,
     portraitImageUrl:portrait??undefined,portraitSourceImageUrl:undefined};
   }));
   result.push(...cards);
 }
 return result;
}
export async function claimCharacter(id:string){
 actor();const result=await json(`/vtt/player-characters/${id}/claim`,'POST');
 return {campaignId:result.campaignId??null};
}
export async function releaseCharacter(id:string){
 actor();await json(`/vtt/player-characters/${id}/release`,'POST');
}
export function isLastActiveCharacterForOwner<T extends {id:string;ownerProfileId?:string|null}>(
  campaignCharacters:T[],characterId:string,ownerId:string|null|undefined){
 if((campaignCharacters.find(row=>row.id===characterId) as (T&{_arubaPersonalAttachment?:boolean})|undefined)?._arubaPersonalAttachment)return false;
 return !!ownerId&&!campaignCharacters.some(row=>row.id!==characterId&&row.ownerProfileId===ownerId);
}
export const loadNPCsByOwner=(ownerId:string)=>nativeList('npcs',ownerId);
export const loadMonstersByOwner=(ownerId:string)=>nativeList('monsters',ownerId);
const GLOBAL_ENTRY_UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateGlobalEntry(item:any){
 if(!item||typeof item!=='object'||(item.kind!=='characters'&&item.kind!=='npcs'&&item.kind!=='monsters')||
    !GLOBAL_ENTRY_UUID_RE.test(item.id)||item.ownerId!==actor()||item.status!=='active'||
    typeof item.name!=='string'||typeof item.data!=='object'||item.data===null)
  throw Error('Elemento catalogo globale non valido');
 return item;
}
async function nativeGlobalList(kind:string,after?:string){
 const url='/vtt/catalog/native/global/'+kind+(after?'?after='+encodeURIComponent(after):'');
 const items=await json(url);
 if(!Array.isArray(items)||items.length>101)throw Error('Pagina catalogo globale non valida');
 return items.map(validateGlobalEntry);
}
export async function loadNativeGlobalEntries(kind:string){return nativeGlobalList(kind);}
export async function saveNativeGlobalMedia(kind:string,id:string,revision:number,role:string,mimeType:string,dataBase64:string){
 if(!GLOBAL_ENTRY_UUID_RE.test(id)||!['portrait','source','cover'].includes(role))throw Error('IDENTITA_MEDIA_INVALIDA');
 return validateGlobalEntry(await json('/vtt/catalog/native/global/'+kind+'/'+id+'/media/'+role,'PUT',{revision,mimeType,dataBase64}));
}
export async function readNativeGlobalMedia(kind:string,id:string,role:string){
 if(!GLOBAL_ENTRY_UUID_RE.test(id)||!['portrait','source','cover'].includes(role))throw Error('IDENTITA_MEDIA_INVALIDA');
 return json('/vtt/catalog/native/global/'+kind+'/'+id+'/media/'+role);
}
export async function listNativeGlobalNotes(kind:string,id:string){
 if(!GLOBAL_ENTRY_UUID_RE.test(id))throw Error('IDENTITA_NOTA_INVALIDA');
 return json('/vtt/catalog/native/global/'+kind+'/'+id+'/notes');
}
export async function createNativeGlobalNote(kind:string,id:string,revision:number,name:string){
 if(!GLOBAL_ENTRY_UUID_RE.test(id)||!name)throw Error('IDENTITA_NOTA_INVALIDA');
 return json('/vtt/catalog/native/global/'+kind+'/'+id+'/notes','POST',{revision,name});
}

const CAMPAIGN_UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateNativeCampaignItems(items:any){
 if(!Array.isArray(items)||items.length>101)throw Error('Pagina catalogo nativo di campagna non valida');
 return items.map((item:any)=>{
  if(!item||typeof item!=='object'||(item.kind!=='characters'&&item.kind!=='npcs'&&item.kind!=='monsters')||
     !CAMPAIGN_UUID_RE.test(item.id)||item.ownerId!==actor()||!CAMPAIGN_UUID_RE.test(item.campaignId)||
     typeof item.name!=='string'||item.status!=='active'||typeof item.data!=='object')
   throw Error('Elemento catalogo nativo di campagna non valido');
  return item;
 });
}
async function nativeCampaignList(kind:string,campaignId:string){
 if(!CAMPAIGN_UUID_RE.test(campaignId))throw Error('CAMPAIGN_ID_INVALID');
 const items=await json('/vtt/catalog/native/by-campaign/'+kind+'/'+campaignId);
 return validateNativeCampaignItems(items);
}
export async function loadNPCsByCampaign(campaignId:string){return nativeCampaignList('npcs',campaignId);}
export async function loadMonstersByCampaign(campaignId:string){return nativeCampaignList('monsters',campaignId);}

const STORICO_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateStoricoPage(page:any){
 if(!page||typeof page!=='object'||!Array.isArray(page.items)||page.items.length>100||
    (page.nextCursor!==null&&typeof page.nextCursor!=='string'))
  throw Error('Pagina storico PNG/Mostri non valida');
 for(const item of page.items){
  if(!item||typeof item!=='object'||!STORICO_ID.test(item.id)||
     (item.campaignId!==null&&!STORICO_ID.test(item.campaignId))||
     !['npcs','monsters'].includes(item.storicoType)||!item.name)
   throw Error('Elemento storico PNG/Mostri non valido');
 }
 return {items:page.items,nextCursor:page.nextCursor};
}
export async function loadStoricoPngMostri(){
 return validateStoricoPage(await json('/vtt/storico/png-mostri'));
}
export async function loadChapters(campaignId:string){
 actor();const page=await json(`/vtt/campaigns/${campaignId}/chapters`);
 if(!Array.isArray(page.chapters))throw Error('Elenco capitoli non valido');
 return page.chapters;
}
async function assignNative(kind:string,id:string,target:string|null){
 const ownerId=actor(),source=observed(kind,id);
 if(source.storage!=='native')return unavailableCatalogAction();
 return hydrateNativeItem(await client.assign(kind,id,ownerId,source.revision,target));
}
async function archiveNative(kind:string,id:string){
 const ownerId=actor(),source=observed(kind,id);
 if(source.storage!=='native')return unavailableCatalogAction();
 const result=await client.archive(kind,id,ownerId,source.revision);
 if(actor()!==ownerId)throw Error('Sessione catalogo cambiata');
 // Keep a tombstone: a delayed autosave must not recreate the deleted record.
 entries.set(id,{...result.item,storage:'native'});
}
export const assignNPCToCampaign=(id:string,_ruleset:unknown,campaign:{id:string})=>assignNative('npcs',id,campaign.id);
export const assignMonsterToCampaign=(id:string,_ruleset:unknown,campaign:{id:string})=>assignNative('monsters',id,campaign.id);
export const unassignNPCFromCampaign=(id:string)=>assignNative('npcs',id,null);
export const unassignMonsterFromCampaign=(id:string)=>assignNative('monsters',id,null);
export const deleteNPC=(id:string)=>archiveNative('npcs',id);
export const deleteMonster=(id:string)=>archiveNative('monsters',id);
export const copyNPCToCampaign=(id:string,target:string)=>copy('npcs',id,target);
export const copyMonsterToCampaign=(id:string,target:string)=>copy('monsters',id,target);
export const duplicateNPC=(id:string)=>duplicate('npcs',id);
export const duplicateMonster=(id:string)=>duplicate('monsters',id);
export const saveNPC=(_campaignId:string|null,npc:NPC)=>saveNative('npcs',npc);
export const saveMonster=(_campaignId:string|null,monster:Monster)=>saveNative('monsters',monster);
export async function duplicateEntityNotes(entityType:string,sourceId:string,newId:string){
 const kind={character:'characters',npc:'npcs',monster:'monsters'}[entityType];
 actor();
 if(!kind||!duplicatedNotes.has(`${kind}:${sourceId}:${newId}`))
  throw Error('La duplicazione atomica delle note non è stata confermata.');
 // Proven atomic duplication already included notes; do not copy them twice.
}
