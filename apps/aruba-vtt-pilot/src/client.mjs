// Aruba-native VTT frontend. No Supabase, no browser-stored bearer tokens.
import {normalizeChapterReadModel} from './chapter-read-model.mjs';
import {normalizeSceneReadModel} from './scene-read-model.mjs';
export const RULESETS=Object.freeze({
  hsc:'High School Cthulhu',coc7e:'Il Richiamo di Cthulhu 7ª ed.',
  cocclassic:'Il Richiamo di Cthulhu Classic',custom:'Regolamento personalizzato',
  dnd5e:'D&D 5e',pathfinder:'Pathfinder 2e',
});
export function validateBootstrap(data){
  if(!data||data.backend!=='aruba-staging'||!data.user||
    typeof data.user.id!=='string'||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.user.id)||
    typeof data.user.email!=='string'||typeof data.user.displayName!=='string'||
    !['standard','admin'].includes(data.user.role))
    throw new Error('Identità Aruba non valida');
  const c=data.capabilities;
  if(!c||typeof c.campaigns?.read!=='boolean'||c.campaigns.read!==c.campaigns.write||
    typeof c.characters?.read!=='boolean'||c.characters.read!==c.characters.write||
    (c.characters.read&&!c.campaigns.read)||
    (c.campaignInvites!==undefined&&(typeof c.campaignInvites.read!=='boolean'||
      c.campaignInvites.read!==c.campaignInvites.write||
      (c.campaignInvites.read&&!c.campaigns.read)))||
    (c.campaignInviteNotifications!==undefined&&(typeof c.campaignInviteNotifications.read!=='boolean'||
      c.campaignInviteNotifications.read!==c.campaignInviteNotifications.write||
      (c.campaignInviteNotifications.read&&(
        c.campaigns?.read!==true||c.campaignInvites?.read!==true))))||
    (c.chapters!==undefined&&(typeof c.chapters.read!=='boolean'||
      c.chapters.read!==c.chapters.write||
      (c.chapters.read&&!c.campaigns.read)))||
    (c.scenes!==undefined&&(typeof c.scenes.read!=='boolean'||
      c.scenes.read!==c.scenes.write||
      (c.scenes.read&&c.chapters?.read!==true)))||
    (c.narrativeContent!==undefined&&(typeof c.narrativeContent.read!=='boolean'||
      c.narrativeContent.read!==c.narrativeContent.write||
      (c.narrativeContent.read&&c.scenes?.read!==true)))||
    (c.diceLibraryCore!==undefined&&(typeof c.diceLibraryCore.read!=='boolean'||
      c.diceLibraryCore.read!==c.diceLibraryCore.write||
      (c.diceLibraryCore.read&&c.diceFormulas?.read!==true)))||
    (c.diceFaceImages!==undefined&&(typeof c.diceFaceImages.read!=='boolean'||
      c.diceFaceImages.read!==c.diceFaceImages.write||
      (c.diceFaceImages.read&&c.diceLibraryCore?.read!==true)))||
    (c.equipmentCatalog!==undefined&&(typeof c.equipmentCatalog.read!=='boolean'||
      c.equipmentCatalog.read!==c.equipmentCatalog.write||
      (c.equipmentCatalog.read&&!c.campaigns.read)))||
    (c.campaignDocuments!==undefined&&(typeof c.campaignDocuments.read!=='boolean'||
      c.campaignDocuments.read!==c.campaignDocuments.write||
      (c.campaignDocuments.read&&!c.campaigns.read)))||
    (c.campaignChat!==undefined&&(typeof c.campaignChat.read!=='boolean'||
      c.campaignChat.read!==c.campaignChat.write||
      (c.campaignChat.read&&!c.campaigns.read)))||
    (c.diceFormulas!==undefined&&(typeof c.diceFormulas.read!=='boolean'||
      c.diceFormulas.read!==c.diceFormulas.write||
      (c.diceFormulas.read&&!c.campaigns.read)))||
    (c.diceStandardStyles!==undefined&&(typeof c.diceStandardStyles.read!=='boolean'||
      c.diceStandardStyles.read!==c.diceStandardStyles.write||
      (c.diceStandardStyles.read&&!c.campaigns.read)))||
    (c.visualAssets!==undefined&&(typeof c.visualAssets.read!=='boolean'||c.visualAssets.read!==c.visualAssets.write||(c.visualAssets.read&&!c.campaigns.read)))||
    (c.characterAvailability!==undefined&&(
     typeof c.characterAvailability.read!=='boolean'||
     c.characterAvailability.read!==c.characterAvailability.write||
     (c.characterAvailability.read&&!c.characters.read)))||
    (c.characterAssignments!==undefined&&(
      typeof c.characterAssignments.read!=='boolean'||
      c.characterAssignments.read!==c.characterAssignments.write||
      (c.characterAssignments.read&&(
       c.characters?.read!==true||c.characterAvailability?.read!==true||
       c.campaignRoster?.read!==true))))||
    (c.characterPortraits!==undefined&&(
      typeof c.characterPortraits.read!=='boolean'||
      c.characterPortraits.read!==c.characterPortraits.write||
      (c.characterPortraits.read&&c.characterAssignments?.read!==true)))||
    (c.playerCharacters!==undefined&&(
      typeof c.playerCharacters.read!=='boolean'||c.playerCharacters.write!==false||
      (c.playerCharacters.read&&c.characterAssignments?.read!==true)))||
    (c.characterClaims!==undefined&&(typeof c.characterClaims.read!=='boolean'||
      c.characterClaims.read!==c.characterClaims.write||
      (c.characterClaims.read&&(c.playerCharacters?.read!==true||c.characterAssignments?.read!==true))))||
    (c.logicalCharacters!==undefined&&(
      typeof c.logicalCharacters.read!=='boolean'||
      c.logicalCharacters.read!==c.logicalCharacters.write||
       (c.logicalCharacters.read&&c.characters?.read!==true)))||
    (c.logicalCharacterCatalog!==undefined&&(
      typeof c.logicalCharacterCatalog.read!=='boolean'||c.logicalCharacterCatalog.read!==c.logicalCharacterCatalog.write||
      (c.logicalCharacterCatalog.read&&c.logicalCharacters?.read!==true)))||
    (c.nativeCatalog!==undefined&&(
      typeof c.nativeCatalog.read!=='boolean'||c.nativeCatalog.read!==c.nativeCatalog.write||
      (c.nativeCatalog.read&&c.campaigns?.read!==true)))||
    (c.campaignRoster!==undefined&&(
      typeof c.campaignRoster.read!=='boolean'||c.campaignRoster.write!==false||
      (c.campaignRoster.read&&!c.campaigns.read)))||
    (c.entityNotes!==undefined&&(typeof c.entityNotes.read!=='boolean'||
      c.entityNotes.read!==c.entityNotes.write||
      (c.entityNotes.read&&!c.characters.read)))||
    (c.narrativeEntityNotes!==undefined&&(typeof c.narrativeEntityNotes.read!=='boolean'||
      c.narrativeEntityNotes.read!==c.narrativeEntityNotes.write||
      (c.narrativeEntityNotes.read&&c.narrativeContent?.read!==true)))||
    (c.campaignNotes!==undefined&&(typeof c.campaignNotes.read!=='boolean'||
      c.campaignNotes.read!==c.campaignNotes.write||
      (c.campaignNotes.read&&!c.campaigns.read)))||
    (c.originalNotesPanel!==undefined&&(
      typeof c.originalNotesPanel.read!=='boolean'||
      c.originalNotesPanel.read!==c.originalNotesPanel.write||
      (c.originalNotesPanel.read&&(
         c.campaignNotes?.read!==true||c.campaignNoteFolders?.read!==true))))||
    (c.campaignTrashEmpty!==undefined&&(
      typeof c.campaignTrashEmpty.read!=='boolean'||c.campaignTrashEmpty.read!==c.campaignTrashEmpty.write||
      (c.campaignTrashEmpty.read&&(c.campaignNotes?.read!==true||c.originalNotesPanel?.read!==true))))||
    (c.characterCopy!==undefined&&(
      typeof c.characterCopy.read!=='boolean'||c.characterCopy.read!==c.characterCopy.write||
      (c.characterCopy.read&&(c.characters?.read!==true||c.campaigns?.read!==true))))||
    (c.campaignTrashRestoreAll!==undefined&&(
      typeof c.campaignTrashRestoreAll.read!=='boolean'||c.campaignTrashRestoreAll.read!==c.campaignTrashRestoreAll.write||
      (c.campaignTrashRestoreAll.read&&(c.campaignNotes?.read!==true||c.originalNotesPanel?.read!==true))))||
    (c.campaignTrashPurge!==undefined&&(
      typeof c.campaignTrashPurge.read!=='boolean'||c.campaignTrashPurge.read!==c.campaignTrashPurge.write||
      (c.campaignTrashPurge.read&&(c.campaignNotes?.read!==true||c.originalNotesPanel?.read!==true))))||
    (c.noteImages!==undefined&&(!c.noteImages||
      typeof c.noteImages.read!=='boolean'||c.noteImages.read!==c.noteImages.write||
       (c.noteImages.read&&(c.campaignNotes?.read!==true||c.originalNotesPanel?.read!==true))))||
    (c.noteImageMap!==undefined&&(!c.noteImageMap||
      typeof c.noteImageMap.read!=='boolean'||c.noteImageMap.read!==c.noteImageMap.write||
      (c.noteImageMap.read&&(c.noteImages?.read!==true||c.campaignDocuments?.write!==true))))||
    (c.campaignNoteFolders!==undefined&&(
      typeof c.campaignNoteFolders.read!=='boolean'||
      c.campaignNoteFolders.read!==c.campaignNoteFolders.write||
      (c.campaignNoteFolders.read&&c.campaignNotes?.read!==true)))||
    (c.campaignEntityFolders!==undefined&&(
      typeof c.campaignEntityFolders.read!=='boolean'||
      c.campaignEntityFolders.read!==c.campaignEntityFolders.write||
      (c.campaignEntityFolders.read&&c.narrativeContent?.read!==true)))||
    typeof c.gameSession!=='boolean'||
    (c.gameSession&&(!c.campaigns.read||!Array.isArray(data.campaignMemberships)||
      data.campaignMemberships.length>100))||
    (!c.gameSession&&data.campaignMemberships!==undefined))
    throw new Error('Funzionalità non autorizzate');
  const memberships=c.gameSession?data.campaignMemberships.map(m=>{
    if(!m||m.userId!==data.user.id||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(m.campaignId??'')||
      !['gm','player'].includes(m.role))throw new Error('Appartenenza campagna non valida');
    return Object.freeze({userId:m.userId,campaignId:m.campaignId,role:m.role});
  }):[];
  if(new Set(memberships.map(m=>m.campaignId)).size!==memberships.length)
    throw new Error('Appartenenze duplicate');
  return Object.freeze({
    gameSessionEnabled:c.gameSession,campaignMemberships:Object.freeze(memberships),
    id:data.user.id,email:data.user.email,displayName:data.user.displayName,role:data.user.role,
     avatarUrl:typeof data.user.avatarUrl==='string'&&data.user.avatarUrl?data.user.avatarUrl:undefined,
     accountAdminEnabled:c.accountAdmin?.read===true&&c.accountAdmin?.write===true,
     accountProfileEnabled:c.accountProfile?.read===true&&c.accountProfile?.write===true,
    campaignsEnabled:c.campaigns.read,campaignInvitesEnabled:c.campaignInvites?.read===true,
    campaignInviteNotificationsEnabled:c.campaignInviteNotifications?.read===true,
    campaignDeleteEnabled:c.campaignDelete?.write===true,
    charactersEnabled:c.characters.read,
    chaptersEnabled:c.chapters?.read===true,scenesEnabled:c.scenes?.read===true,
    narrativeContentEnabled:c.narrativeContent?.read===true,
    equipmentCatalogEnabled:c.equipmentCatalog?.read===true,
    campaignDocumentsEnabled:c.campaignDocuments?.read===true,
    campaignChatEnabled:c.campaignChat?.read===true,
    diceFormulasEnabled:c.diceFormulas?.read===true,
    diceStandardStylesEnabled:c.diceStandardStyles?.read===true&&c.diceStandardStyles.write===true,
    diceLibraryCoreEnabled:c.diceLibraryCore?.read===true&&c.diceLibraryCore.write===true,
    diceFaceImagesEnabled:c.diceFaceImages?.read===true&&c.diceFaceImages.write===true,
    visualAssetsEnabled:c.visualAssets?.read===true,
    characterAvailabilityEnabled:c.characterAvailability?.read===true,
    characterAssignmentsEnabled:c.characterAssignments?.read===true,
    playerCharactersEnabled:c.playerCharacters?.read===true,
    characterClaimsEnabled:c.characterClaims?.read===true,
    logicalCharactersEnabled:c.logicalCharacters?.read===true,
    logicalCharacterCatalogEnabled:c.logicalCharacterCatalog?.read===true,
    nativeCatalogEnabled:c.nativeCatalog?.read===true,
    characterPortraitsEnabled:c.characterPortraits?.read===true,
    campaignRosterEnabled:c.campaignRoster?.read===true,
    entityNotesEnabled:c.entityNotes?.read===true,
    narrativeEntityNotesEnabled:c.narrativeEntityNotes?.read===true,
    campaignNotesEnabled:c.campaignNotes?.read===true,
    campaignNoteFoldersEnabled:c.campaignNoteFolders?.read===true,
     campaignEntityFoldersEnabled:c.campaignEntityFolders?.read===true,
     originalNotesPanelEnabled:c.originalNotesPanel?.read===true,
     campaignTrashEmptyEnabled:c.campaignTrashEmpty?.write===true,
     characterCopyEnabled:c.characterCopy?.write===true,
     campaignTrashRestoreAllEnabled:c.campaignTrashRestoreAll?.write===true,
     campaignTrashPurgeEnabled:c.campaignTrashPurge?.write===true,
     noteImagesEnabled:c.noteImages?.write===true&&c.noteImages?.read===true&&c.originalNotesPanel?.read===true,
     noteImageMapEnabled:c.noteImageMap?.write===true&&c.noteImageMap?.read===true&&c.noteImages?.read===true,
  });
}
export async function loadPilotSession(fetchImpl){
  const response=await fetchImpl('/vtt/bootstrap',{
    method:'GET',credentials:'same-origin',cache:'no-store',
    redirect:'error',headers:{Accept:'application/json'},
  });
  if(response.status===401)return null;
  if(!response.ok)throw new Error('Servizio Aruba non disponibile');
  return validateBootstrap(await response.json());
}
export function validateCampaign(data){
  if(!data||typeof data!=='object'||Array.isArray(data)||
    typeof data.id!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id))||
    typeof data.ownerId!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.ownerId))||
    typeof data.name!=='string'||data.name.length<1||
    typeof data.description!=='string'||!Object.hasOwn(RULESETS,data.ruleset))
    throw new Error('Campagna non valida');
  const brandingUrl=(value)=>{
    if(value===undefined||value===null)return null;
    if(typeof value!=='string')throw new Error('Copertina campagna non valida');
    const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/visual-assets\/([0-9a-f-]{36})\/content$/i.exec(value);
    if(!match||match[1].toLowerCase()!==data.id.toLowerCase())
      throw new Error('URL copertina campagna fuori campagna o non autorizzato');
    return value;
  };
  const optionalTimestamp=(value,message)=>{
    if(value===undefined||value===null)return undefined;
    if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))throw new Error(message);
    return value;
  };
  return Object.freeze({
    id:data.id,ownerId:data.ownerId,name:data.name,description:data.description,ruleset:data.ruleset,
    createdAt:data.createdAt,updatedAt:optionalTimestamp(data.updatedAt,'Data modifica campagna non valida'),
    lastOpenedAt:optionalTimestamp(data.lastOpenedAt,'Data apertura campagna non valida'),
    logoUrl:brandingUrl(data.logoUrl),coverImageUrl:brandingUrl(data.coverImageUrl),
  });
}
export class CampaignSessionExpiredError extends Error {
  constructor(){super('Sessione scaduta: effettua nuovamente il login.');this.name='CampaignSessionExpiredError';}
}
async function campaignApiJson(response){
  const mime=response.headers?.get?.('content-type')??'';
  if(mime&&!/^application\/json(?:\s*;|$)/i.test(mime))
    throw new Error('Il server ha restituito una pagina invece dei dati campagna: controllare il routing API.');
  try{return await response.json();}
  catch{throw new Error('Risposta API campagne non valida.');}
}
export async function listOwnedCampaigns(fetchImpl,ownerId){
  const r=await fetchImpl('/vtt/campaigns',{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(r.status===401)throw new CampaignSessionExpiredError();
  if(!r.ok)throw new Error('Impossibile caricare le campagne');
  const result=await campaignApiJson(r);
  if(!Array.isArray(result.campaigns)||result.campaigns.length>100)throw new Error('Elenco campagne non valido');
  return result.campaigns.map(validateCampaign).filter(c=>c.ownerId===ownerId);
}
export async function createOwnedCampaign(fetchImpl,data,ownerId){
  if(typeof data?.name!=='string'||data.name.trim().length<1||data.name.trim().length>100||
    typeof data.description!=='string'||data.description.length>4000||
    !Object.hasOwn(RULESETS,data.ruleset))throw new Error('Dati della campagna non validi');
  const r=await fetchImpl('/vtt/campaigns',{
    method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:data.name.trim(),description:data.description,ruleset:data.ruleset}),
  });
  if(r.status===401)throw new Error('Sessione scaduta: effettua nuovamente il login.');
  if(!r.ok)throw new Error('Impossibile creare la campagna');
  const result=await r.json();
  const campaign=validateCampaign(result.campaign);
  if(campaign.ownerId!==ownerId)throw new Error('Proprietario non corrispondente');
  return campaign;
}
export async function logoutPilot(fetchImpl){
  const response=await fetchImpl('/auth/logout',{
    method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  });
  if(!response.ok)throw new Error('Impossibile terminare la sessione');
}

export async function updateOwnedCampaign(fetchImpl,campaignId,data,ownerId){
 if(typeof campaignId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaignId)||
  typeof data?.name!=='string'||data.name.trim().length<1||data.name.trim().length>100||
  typeof data.description!=='string'||data.description.length>4000||
  Object.keys(data).sort().join(',')!=='description,name')
  throw new Error('Dati campagna non validi');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId,{
  method:'PATCH',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({name:data.name.trim(),description:data.description}),
 });
 if(response.status===401)throw new Error('Sessione scaduta: effettua nuovamente il login.');
 if(response.status===404)throw new Error('Campagna non trovata o non autorizzata');
 if(!response.ok)throw new Error('Impossibile modificare la campagna');
 const campaign=validateCampaign((await response.json()).campaign);
 if(campaign.ownerId!==ownerId||campaign.id!==campaignId)throw new Error('Campagna non autorizzata');
 return campaign;
}

export async function setCampaignBranding(fetchImpl,campaignId,body,ownerId){
 if(typeof campaignId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaignId))
  throw new Error('Campagna non valida');
 if(!body||typeof body!=='object'||Array.isArray(body)||
  Object.keys(body).length!==2||
  Object.keys(body).some(k=>!['logoAssetId','coverAssetId'].includes(k))||
  [body.logoAssetId,body.coverAssetId].some(v=>v!==null&&(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))))
  throw new Error('Dati immagine campagna non validi');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId+'/branding',{
  method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({logoAssetId:body.logoAssetId,coverAssetId:body.coverAssetId}),
 });
 if(response.status===401)throw new Error('Sessione scaduta: effettua nuovamente il login.');
 if(response.status===404)throw new Error('Campagna non trovata o non autorizzata');
 if(!response.ok)throw new Error(`Impossibile aggiornare l'immagine della campagna (HTTP ${response.status})`);
 const campaign=validateCampaign((await response.json()).campaign);
 if(campaign.ownerId!==ownerId||campaign.id!==campaignId)throw new Error('Campagna non autorizzata');
 return campaign;
}

const INVITE_CODE=/^HG-[A-F0-9]{20}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalizeInviteCode=value=>{
 if(typeof value!=='string')throw new Error('Codice invito non valido');
 const code=value.trim().toUpperCase();
 if(!INVITE_CODE.test(code))throw new Error('Codice invito non valido');
 return code;
};
const inviteError=async(response,fallback)=>{
 if(response.status===401)return new Error('Sessione scaduta: effettua nuovamente il login.');
 if(response.status===403)return new Error('Operazione invito non autorizzata');
 if(response.status===404){
   // A static Caddy 404 or an absent API is not evidence of an expired code.
   const mime=response.headers?.get?.('content-type')??'';
   if(/^application\/json(?:\s*;|$)/i.test(mime)){
     try{
       const data=await response.json();
       if(data?.error==='Codice invito non valido o scaduto')return new Error(data.error);
       if(data?.error==='Campagna non trovata')return new Error('Campagna non trovata o non autorizzata');
     }catch{ /* Never echo an untrusted response body or the invitation code. */ }
   }
   return new Error('Servizio inviti non disponibile: controllare il routing API.');
 }
 return new Error(fallback);
};

export async function rotateCampaignInvite(fetchImpl,campaignId,ownerId){
 if(typeof campaignId!=='string'||!UUID.test(campaignId)||typeof ownerId!=='string'||!UUID.test(ownerId))
  throw new Error('Campagna o proprietario non valido');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId+'/invite-code',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(!response.ok)throw await inviteError(response,'Impossibile generare il codice invito');
 const data=await campaignApiJson(response);
 if(!data?.invite||Object.keys(data).join(',')!=='invite'||
  Object.keys(data.invite).sort().join(',')!=='campaignId,code,expiresAt'||
  data.invite.campaignId!==campaignId||!INVITE_CODE.test(data.invite.code)||
  typeof data.invite.expiresAt!=='string'||Number.isNaN(Date.parse(data.invite.expiresAt))||
  new Date(data.invite.expiresAt).toISOString()!==data.invite.expiresAt)
  throw new Error('Risposta invito non valida');
 return Object.freeze({campaignId,code:data.invite.code,expiresAt:data.invite.expiresAt});
}

export async function previewCampaignInvite(fetchImpl,codeValue,userId){
 const code=normalizeInviteCode(codeValue);
 if(typeof userId!=='string'||!UUID.test(userId))throw new Error('Utente non valido');
 const response=await fetchImpl('/vtt/campaign-invites/preview?code='+encodeURIComponent(code),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(!response.ok)throw await inviteError(response,'Impossibile verificare il codice invito');
 const data=await campaignApiJson(response);
 if(!data||Object.keys(data).join(',')!=='campaign')throw new Error('Anteprima invito non valida');
 const campaign=validateCampaign(data.campaign);
 if(campaign.ownerId===userId)throw new Error('Invito non valido per il proprietario');
 return campaign;
}

export async function joinCampaignInvite(fetchImpl,codeValue,userId){
 const code=normalizeInviteCode(codeValue);
 if(typeof userId!=='string'||!UUID.test(userId))throw new Error('Utente non valido');
 const response=await fetchImpl('/vtt/campaign-invites/join',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({code}),
 });
 if(!response.ok)throw await inviteError(response,'Impossibile unirsi alla campagna');
 const data=await campaignApiJson(response);
 if(!data||Object.keys(data).join(',')!=='campaign')throw new Error('Adesione invito non valida');
 const campaign=validateCampaign(data.campaign);
 if(campaign.ownerId===userId)throw new Error('Adesione proprietario non valida');
 return campaign;
}

export async function listCampaignInvitees(fetchImpl,ownerId,campaignId,query){
 if(typeof ownerId!=='string'||!UUID.test(ownerId)||!UUID.test(campaignId))
  throw new Error('Campagna non valida');
 if(typeof query!=='string'||query.length>100)throw new Error('Ricerca non valida');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId+'/invitees?q='+encodeURIComponent(query),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(!response.ok)throw await inviteError(response,'Impossibile cercare gli account');
 const data=await campaignApiJson(response);
 if(!Array.isArray(data?.users)||data.users.length>20)throw new Error('Ricerca account non valida');
 return data.users.map(user=>{
   if(!UUID.test(user?.id)||typeof user.displayName!=='string'||
    !['available','member','pending'].includes(user.eligibility))throw new Error('Account non valido');
   return Object.freeze({id:user.id,displayName:user.displayName,eligibility:user.eligibility});
 });
}
export async function sendCampaignAccountInvite(fetchImpl,ownerId,campaignId,inviteeId){
 if(typeof ownerId!=='string'||!UUID.test(ownerId)||typeof campaignId!=='string'||!UUID.test(campaignId)||
  typeof inviteeId!=='string'||!UUID.test(inviteeId))throw new Error('Invito non valido');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId+'/invite-account',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({inviteeId}),
 });
 if(!response.ok)throw await inviteError(response,'Impossibile inviare l’invito');
 const data=await campaignApiJson(response);
 if(data?.invite?.campaignId!==campaignId||data.invite.inviteeId!==inviteeId||
  !UUID.test(data.invite.id)||!['pending','accepted','declined'].includes(data.invite.status))
  throw new Error('Risposta invito non valida');
 return Object.freeze({id:data.invite.id,campaignId,inviteeId,status:data.invite.status});
}
export async function listCampaignAccountInvites(fetchImpl){
 const response=await fetchImpl('/vtt/campaign-invites',{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(!response.ok)throw await inviteError(response,'Impossibile leggere gli inviti');
 const data=await campaignApiJson(response);
 if(!Array.isArray(data?.invites))throw new Error('Elenco inviti non valido');
 return data.invites.map(invite=>{
  if(!UUID.test(invite?.id)||!UUID.test(invite.campaignId)||typeof invite.campaignName!=='string'||
   !UUID.test(invite.ownerId)||typeof invite.ownerDisplayName!=='string'||
   !['pending','accepted','declined'].includes(invite.status)||
   typeof invite.read!=='boolean'||typeof invite.createdAt!=='string'||Number.isNaN(Date.parse(invite.createdAt)))
   throw new Error('Invito non valido');
  return Object.freeze({id:invite.id,campaignId:invite.campaignId,campaignName:invite.campaignName,
   ownerId:invite.ownerId,ownerDisplayName:invite.ownerDisplayName,
   status:invite.status,createdAt:invite.createdAt,read:invite.read});
 });
}
export async function respondCampaignAccountInvite(fetchImpl,inviteId,action){
 if(!UUID.test(inviteId)||!['accept','decline'].includes(action))throw new Error('Risposta non valida');
 const response=await fetchImpl('/vtt/campaign-invites/respond',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({id:inviteId,action}),
 });
 if(!response.ok)throw await inviteError(response,'Impossibile rispondere all’invito');
 const data=await campaignApiJson(response);
 if(data?.invite?.id!==inviteId||!['accepted','declined'].includes(data.invite.status))
  throw new Error('Risposta invito non valida');
 return Object.freeze({id:inviteId,campaignId:data.invite.campaignId,status:data.invite.status});
}
export async function markCampaignAccountInviteRead(fetchImpl,inviteId){
 if(!UUID.test(inviteId))throw new Error('Notifica non valida');
 const response=await fetchImpl('/vtt/campaign-invites/read',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({id:inviteId}),
 });
 if(!response.ok)throw await inviteError(response,'Impossibile segnare la notifica come letta');
 const data=await campaignApiJson(response);
 if(data?.read!==true)throw new Error('Risposta notifica non valida');
}
export async function leaveJoinedCampaign(fetchImpl,campaignId){
 if(!UUID.test(campaignId))throw new Error('Campagna non valida');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId+'/leave',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:'{}',
 });
 if(!response.ok)throw await inviteError(response,'Impossibile lasciare la campagna');
 const data=await campaignApiJson(response);
 if(data?.leftCampaignId!==campaignId)throw new Error('Risposta campagna non valida');
}
export function validateCharacterDraft(data){
 if(!data||typeof data!=='object'||Array.isArray(data)||
  !/^[0-9a-f-]{36}$/i.test(data.id)||!/^[0-9a-f-]{36}$/i.test(data.campaignId)||
  !/^[0-9a-f-]{36}$/i.test(data.ownerId)||typeof data.name!=='string'||data.name.length<1||
  !['draft','active'].includes(data.status)||!data.sheetData||Array.isArray(data.sheetData)||typeof data.sheetData!=='object')
  throw new Error('Scheda personaggio non valida');
 const timestamps={};
 for(const field of ['createdAt','updatedAt']){
  if(data[field]===undefined)continue;
  if(typeof data[field]!=='string'||data[field].length>64||!Number.isFinite(Date.parse(data[field])))
   throw new Error('Data personaggio non valida');
  timestamps[field]=data[field];
 }
 const personal={};
 if(data.personalOwnerId!==undefined){
  if(!UUID.test(data.personalOwnerId)||data.personalOwnerId===data.ownerId||
   typeof data.canEditPersonal!=='boolean'||!Number.isInteger(data.personalRevision)||data.personalRevision<1||
   typeof data.personalOwnerDisplayName!=='string'||data.personalOwnerDisplayName.length>500)
   throw Error('Appartenenza personale non valida');
  Object.assign(personal,{personalOwnerId:data.personalOwnerId,canEditPersonal:data.canEditPersonal,
   personalRevision:data.personalRevision,personalOwnerDisplayName:data.personalOwnerDisplayName});
  if(data.personalCoverUrl!=null){
   if(data.personalCoverUrl!==`/vtt/campaigns/${data.campaignId}/personal-character-media/${data.id}/cover`)
    throw Error('Copertina personale non autorizzata');
   personal.personalCoverUrl=data.personalCoverUrl;
  }
 }
 return Object.freeze({id:data.id,campaignId:data.campaignId,ownerId:data.ownerId,name:data.name,
   status:data.status,sheetData:data.sheetData,...timestamps,...personal});
}
async function characterApiJson(response){
 const mime=response.headers?.get?.('content-type')??'';
 if(mime&&!mime.toLowerCase().includes('application/json'))
  throw Error('Il server ha restituito una pagina invece dei dati personaggio: controllare la configurazione Caddy.');
 try{return await response.json();}
 catch{throw Error('Risposta API personaggi non valida.');}
}
export async function listCharacterDrafts(fetchImpl,campaignId,ownerId){
 const r=await fetchImpl('/vtt/characters?campaignId='+encodeURIComponent(campaignId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Impossibile caricare i personaggi');
 const data=await characterApiJson(r);
 if(!Array.isArray(data.characters)||data.characters.length>100)throw Error('Elenco personaggi non valido');
 const list=data.characters.map(validateCharacterDraft);
 if(list.some(x=>x.ownerId!==ownerId||x.campaignId!==campaignId))
  throw Error('Campagna o proprietario non corrispondente');
 return list;
}
export async function createCharacterDraft(fetchImpl,campaignId,name,ownerId){
 if(!/^[0-9a-f-]{36}$/i.test(campaignId)||typeof name!=='string'||name.trim().length<1||name.trim().length>120)
  throw Error('Dati personaggio non validi');
 const r=await fetchImpl('/vtt/characters',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({campaignId,name:name.trim()})});
 if(r.status===401)throw Error('Sessione scaduta');
 if(r.status===404)throw Error('Campagna non trovata');
 if(!r.ok)throw Error('Impossibile creare il personaggio');
 const value=validateCharacterDraft((await characterApiJson(r)).character);
 if(value.ownerId!==ownerId||value.campaignId!==campaignId)throw Error('Campagna o proprietario non corrispondente');
 return value;
}

/** The original wizard returns Character & {player,notes}; keep its structure
 * but never trust ID, owner, campaign, or legacy Supabase image references. */
export async function saveFullCharacterSheet(fetchImpl,campaignId,characterId,character,ownerId){
 if(typeof character?.name!=='string'||character.name.trim().length<1||
  typeof campaignId!=='string'||typeof characterId!=='string')
  throw Error('Scheda personaggio non valida');
 const {id,player,...sheetData}=character;
 // Wizard's random client ID does not override authoritative Aruba draft UUID.
 if(/supabase[.]co/i.test(JSON.stringify(sheetData))||JSON.stringify(sheetData).includes('data:image/'))
  throw Error('Rimuovi i riferimenti alle immagini Supabase prima di salvare su Aruba.');
 const r=await fetchImpl('/vtt/characters/'+characterId,{
  method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({campaignId,name:character.name.trim(),sheetData}),
 });
 if(r.status===401)throw Error('Sessione scaduta: effettua nuovamente il login.');
 if(r.status===404)throw Error('Personaggio non trovato o non autorizzato.');
 if(!r.ok)throw Error('Impossibile salvare la scheda completa.');
 const result=validateCharacterDraft((await characterApiJson(r)).character);
 if(result.ownerId!==ownerId||result.campaignId!==campaignId||result.id!==characterId||result.status!=='active')
  throw Error('Risposta della scheda non autorizzata.');
 return result;
}

export async function archiveOwnedCharacter(fetchImpl,campaignId,characterId,ownerId){
 if(!/^[0-9a-f-]{36}$/i.test(campaignId)||!/^[0-9a-f-]{36}$/i.test(characterId))
  throw Error('ID di campagna o personaggio non valido');
 const response=await fetchImpl('/vtt/characters/'+characterId,{
  method:'DELETE',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({campaignId}),
 });
 if(response.status===401)throw Error('Sessione scaduta');
 if(response.status===404)throw Error('Personaggio non trovato o non autorizzato');
 if(!response.ok)throw Error('Impossibile archiviare il personaggio');
 const data=await characterApiJson(response);
 if(data.archivedId!==characterId)throw Error('Archiviazione non confermata');
 return data.archivedId;
}
export async function detachCharacterFromCampaign(fetchImpl,campaignId,characterId){
 if(!/^[0-9a-f-]{36}$/i.test(campaignId)||!/^[0-9a-f-]{36}$/i.test(characterId))
  throw Error('ID di campagna o personaggio non valido');
 const response=await fetchImpl('/vtt/characters/'+characterId+'/campaign',{
  method:'PATCH',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({campaignId:null}),
 });
 if(response.status===401)throw Error('Sessione scaduta');
 if(response.status===403)throw Error('Operazione non autorizzata');
 if(!response.ok)throw Error('Impossibile rimuovere il personaggio dalla campagna');
 const data=await campaignApiJson(response);
 if(data.characterId!==characterId||data.assignment?.outcome!=='detached')
  throw Error('Rimozione personaggio non confermata');
 return data;
}
export async function removePlayerFromCampaign(fetchImpl,campaignId,playerId){
 if(!/^[0-9a-f-]{36}$/i.test(campaignId)||!/^[0-9a-f-]{36}$/i.test(playerId))
  throw Error('Giocatore o campagna non validi');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId+'/remove-player',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({playerId}),
 });
 if(response.status===401)throw Error('Sessione scaduta');
 if(response.status===403)throw Error('Operazione non autorizzata');
 if(response.status===404)throw Error('Giocatore non disponibile nella campagna');
 if(!response.ok)throw Error('Impossibile rimuovere il giocatore dalla campagna');
 const data=await campaignApiJson(response);
 if(data.removedPlayerId!==playerId||data.campaignId!==campaignId)
  throw Error('Rimozione giocatore non confermata');
 return data;
}
export async function copyCharacterToCampaign(fetchImpl,characterId,targetCampaignId,ownerId){
 if(!/^[0-9a-f-]{36}$/i.test(characterId)||!/^[0-9a-f-]{36}$/i.test(targetCampaignId))
  throw new Error('ID di campagna, personaggio o destinazione non validi');
 const response=await fetchImpl('/vtt/characters/'+characterId+'/copy-to-campaign',{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({campaignId:targetCampaignId}),
 });
 if(response.status===401)throw new Error('Sessione scaduta: effettua nuovamente il login.');
 if(response.status===403)throw new Error('Operazione non autorizzata: il GM deve avere la delega sulla campagna di origine.');
 if(!response.ok)throw new Error('Impossibile copiare il personaggio nella campagna di destinazione');
 const data=await campaignApiJson(response);
 const character=validateCharacterDraft(data.character);
 if(character.ownerId!==ownerId||character.campaignId!==targetCampaignId)
  throw new Error('Campagna o proprietario non corrispondente');
 return character;
}

export async function listOwnedCampaignRoster(fetchImpl,campaignId){
 if(typeof campaignId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaignId))
  throw new Error('Campagna non valida');
 const res=await fetchImpl('/vtt/campaigns/'+campaignId+'/roster',{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(res.status===401)throw new Error('Sessione scaduta');
 if(res.status===403||res.status===404)throw new Error('Elenco partecipanti non autorizzato');
 if(!res.ok)throw new Error('Impossibile caricare i partecipanti');
 const data=await res.json();
 if(!Array.isArray(data.members)||data.members.length>101)
  throw new Error('Elenco partecipanti non valido');
 return data.members.map(m=>{
  if(!m||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(m.userId)||typeof m.displayName!=='string'||
   !m.displayName.trim()||!['gm','player'].includes(m.role))
   throw new Error('Partecipante non valido');
  if(m.avatarUrl!==undefined&&(typeof m.avatarUrl!=='string'||
   !/^(\/vtt\/user-avatar\/[0-9a-f-]{36}\/content|data:image\/|https:\/\/)/.test(m.avatarUrl)))throw new Error('Ritratto partecipante non valido');
  return Object.freeze({userId:m.userId,displayName:m.displayName,role:m.role,
   joinedAt:m.joinedAt,avatarUrl:m.avatarUrl});
 });
}

export async function listCharacterAvailability(fetchImpl,campaignId){
 if(!/^[0-9a-f-]{36}$/i.test(campaignId))throw Error('Campagna non valida');
 const r=await fetchImpl('/vtt/character-availability?campaignId='+encodeURIComponent(campaignId),
 {method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Disponibilità personaggi non disponibile');
 const data=await characterApiJson(r);
 if(!Array.isArray(data.characters)||data.characters.length>100)throw Error('Elenco disponibilità non valido');
 const map=new Map();
 for(const item of data.characters){
  if(!item||!/^[0-9a-f-]{36}$/i.test(item.id)||
   typeof item.availableForPlayers!=='boolean'||map.has(item.id))
   throw Error('Dato disponibilità non valido');
  map.set(item.id,item.availableForPlayers);
 }
 return map;
}
export async function setCharacterAvailability(fetchImpl,campaignId,characterId,value){
 if(!/^[0-9a-f-]{36}$/i.test(campaignId)||!/^[0-9a-f-]{36}$/i.test(characterId)||
  typeof value!=='boolean')throw Error('Dati disponibilità non validi');
 const r=await fetchImpl('/vtt/character-availability/'+characterId,{
  method:'PATCH',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({campaignId,availableForPlayers:value}),
 });
 if(r.status===401)throw Error('Sessione scaduta');
 if(r.status===404)throw Error('Personaggio non autorizzato');
 if(!r.ok)throw Error('Impossibile cambiare disponibilità');
 const data=await characterApiJson(r);
 if(data.id!==characterId||data.availableForPlayers!==value)
  throw Error('Risposta disponibilità non valida');
 return data;
}

const assignmentUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Owner-only, explicitly gated API; never infer player ownership from a display name. */
export async function listCharacterAssignments(fetchImpl,campaignId){
 if(!assignmentUuid.test(campaignId))throw Error('Campagna non valida');
 const res=await fetchImpl('/vtt/character-assignments?campaignId='+encodeURIComponent(campaignId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(res.status===401)throw Error('Sessione scaduta');
 if(!res.ok)throw Error('Assegnazioni non disponibili');
 const data=await characterApiJson(res);
 if(!Array.isArray(data.assignments)||data.assignments.length>100)throw Error('Elenco assegnazioni non valido');
 const result=new Map();
 for(const row of data.assignments){
  if(!row||!assignmentUuid.test(row.characterId)||!assignmentUuid.test(row.playerId)||
     result.has(row.characterId))throw Error('Assegnazione non valida');
  result.set(row.characterId,row.playerId);
 }
 return result;
}
export async function setCharacterAssignment(fetchImpl,campaignId,characterId,playerId){
 if(!assignmentUuid.test(campaignId)||!assignmentUuid.test(characterId)||
    (playerId!==null&&!assignmentUuid.test(playerId)))
  throw Error('Dati assegnazione non validi');
 const res=await fetchImpl('/vtt/character-assignments/'+characterId,{
  method:'PATCH',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({campaignId,playerId}),
 });
 if(res.status===401)throw Error('Sessione scaduta');
 if(res.status===404)throw Error('Personaggio o giocatore non autorizzato');
 if(!res.ok)throw Error('Impossibile aggiornare l’assegnazione');
 const data=await characterApiJson(res);
 if(data.characterId!==characterId||data.playerId!==playerId)
  throw Error('Conferma assegnazione non valida');
 return data;
}

export async function listClaimableCharacters(fetchImpl,campaignId){
 if(!assignmentUuid.test(campaignId))throw Error('Campagna non valida');
 const res=await fetchImpl('/vtt/player-character-claims?campaignId='+encodeURIComponent(campaignId),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(res.status===401)throw Error('Sessione scaduta');
 if(!res.ok)throw Error('Personaggi disponibili non accessibili');
 const data=await characterApiJson(res);
 if(!Array.isArray(data.characters)||data.characters.length>100)throw Error('Elenco personaggi disponibili non valido');
 const ids=new Set();return data.characters.map(character=>{
  if(!character||!assignmentUuid.test(character.id)||character.campaignId!==campaignId||!assignmentUuid.test(character.ownerId)||typeof character.name!=='string'||character.status!=='active'||!character.sheetData||typeof character.sheetData!=='object'||Array.isArray(character.sheetData)||ids.has(character.id))throw Error('Personaggio disponibile non valido');
  ids.add(character.id);return Object.freeze(character);
 });
}
export async function claimAvailableCharacter(fetchImpl,characterId,action='claim'){
 if(!assignmentUuid.test(characterId)||!['claim','release'].includes(action))throw Error('Richiesta personaggio non valida');
 const res=await fetchImpl(`/vtt/player-characters/${characterId}/${action}`,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
 if(res.status===401)throw Error('Sessione scaduta');if(res.status===409)throw Error(action==='claim'?'Personaggio non disponibile o già richiesto da un altro giocatore':'Personaggio non posseduto');
 if(!res.ok)throw Error('Richiesta personaggio non riuscita');const data=await characterApiJson(res);
  // The release endpoint returns only the released character ID; claiming
  // also returns its campaign ID. Both confirmations are server-authoritative.
  if(data.characterId!==characterId||
   (action==='claim'&&!assignmentUuid.test(data.campaignId))||
   (action==='release'&&data.campaignId!==undefined&&!assignmentUuid.test(data.campaignId)))
   throw Error('Conferma richiesta personaggio non valida');
  return data;
}
export async function getCurrentCharacterClaim(fetchImpl,campaignId){
 if(!assignmentUuid.test(campaignId))throw Error('Campagna non valida');
 const res=await fetchImpl('/vtt/player-character-claim?campaignId='+encodeURIComponent(campaignId),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(res.status===401)throw Error('Sessione scaduta');
 if(!res.ok)throw Error('Proprietà del personaggio non verificabile');
 const data=await characterApiJson(res);
 if(data.claim===null)return null;
 if(!data.claim||!assignmentUuid.test(data.claim.characterId)||typeof data.claim.claimedAt!=='string'||!Number.isFinite(Date.parse(data.claim.claimedAt)))throw Error('Claim personaggio non valido');
 return Object.freeze({characterId:data.claim.characterId,claimedAt:data.claim.claimedAt});
}
export async function listPlayerCharacterClaims(fetchImpl,campaignId){
 if(!assignmentUuid.test(campaignId))throw Error('Campagna non valida');
 const res=await fetchImpl('/vtt/my-character-claims?campaignId='+encodeURIComponent(campaignId),
  {method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(res.status===401)throw Error('Sessione scaduta');
 if(!res.ok)throw Error('Proprietà dei personaggi non verificabile');
 const data=await characterApiJson(res);
 if(!Array.isArray(data.claims)||data.claims.length>100)throw Error('Elenco personaggi non valido');
 const ids=new Set();
 for(const claim of data.claims){
  if(!claim||!assignmentUuid.test(claim.characterId)||typeof claim.claimedAt!=='string'||
   !Number.isFinite(Date.parse(claim.claimedAt))||ids.has(claim.characterId))
   throw Error('Proprietà personaggio non valida');
  ids.add(claim.characterId);
 }
 return ids;
}
export async function listOwnedCharacterClaims(fetchImpl,campaignId){
 if(!assignmentUuid.test(campaignId))throw Error('Campagna non valida');
 const res=await fetchImpl('/vtt/owned-character-claims?campaignId='+encodeURIComponent(campaignId),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(res.status===401)throw Error('Sessione scaduta');
 if(!res.ok)throw Error('Claim della campagna non accessibili');
 const data=await characterApiJson(res);
 if(!Array.isArray(data.claims)||data.claims.length>100)throw Error('Elenco claim non valido');
 const claims=new Map();
 for(const claim of data.claims){
  if(!claim||!assignmentUuid.test(claim.characterId)||!assignmentUuid.test(claim.playerId)||typeof claim.claimedAt!=='string'||!Number.isFinite(Date.parse(claim.claimedAt))||claims.has(claim.characterId))throw Error('Claim campagna non valido');
  claims.set(claim.characterId,claim.playerId);
 }
 return claims;
}
export async function saveClaimedCharacterSheet(fetchImpl,campaignId,characterId,character,ownerId){
 if(!assignmentUuid.test(campaignId)||!assignmentUuid.test(characterId)||!assignmentUuid.test(ownerId)||typeof character?.name!=='string'||character.name.trim().length<1)throw Error('Scheda personaggio non valida');
 const {id,player,portraitImageUrl:managedPortrait,portraitSourceImageUrl:managedPortraitSource,...sheetData}=character;
 const encoded=JSON.stringify(sheetData);
 if(/supabase[.]co/i.test(encoded)||encoded.includes('data:image/'))throw Error('Rimuovi i riferimenti alle immagini non migrate prima di salvare.');
 const res=await fetchImpl('/vtt/player-characters/'+characterId,{method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({campaignId,name:character.name.trim(),sheetData})});
 if(res.status===401)throw Error('Sessione scaduta');
 if(res.status===404)throw Error('Claim non più valido o personaggio non autorizzato');
 if(!res.ok)throw Error('Impossibile salvare la scheda reclamata');
 const result=validateCharacterDraft((await characterApiJson(res)).character);
 if(result.id!==characterId||result.campaignId!==campaignId||result.ownerId!==ownerId||result.status!=='active')throw Error('Risposta della scheda non autorizzata');
 return result;
}

export async function personalCampaignSheet(fetchImpl,campaignId,characterId,body){
 if(!UUID.test(campaignId)||!UUID.test(characterId))throw Error('Scheda personale non valida');
 const response=await fetchImpl(`/vtt/campaigns/${campaignId}/personal-character-sheets/${characterId}`,{
  method:body===undefined?'GET':'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
 });
 if(response.status===409)throw Error('Scheda cambiata: ricarica prima di salvare.');
 if(!response.ok)throw Error('Scheda personale non autorizzata o salvataggio non riuscito.');
 const row=validateCharacterDraft((await characterApiJson(response)).character);
 if(row.id!==characterId||row.campaignId!==campaignId||row.canEditPersonal!==true)throw Error('Permessi della scheda non confermati');
 return row;
}
/** Assigned-player-only API; no writable character endpoint is used. */
export async function listJoinedPlayerCampaigns(fetchImpl){
 const r=await fetchImpl('/vtt/player-campaigns',{method:'GET',credentials:'same-origin',
  cache:'no-store',redirect:'error'});
 if(r.status===401)throw new CampaignSessionExpiredError();
 if(!r.ok)throw Error('Impossibile caricare le campagne a cui partecipi');
 const data=await campaignApiJson(r);
 if(!Array.isArray(data.campaigns)||data.campaigns.length>100)
  throw Error('Elenco campagne non valido');
 const seen=new Set();
 return data.campaigns.map(c=>{
  const row=validateCampaign(c);
  if(seen.has(row.id))throw Error('Campagna duplicata');
  seen.add(row.id);return row;
 });
}
export async function listAssignedPlayerCharacters(fetchImpl,campaignId){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaignId))
  throw Error('Campagna non valida');
 const r=await fetchImpl('/vtt/player-characters?campaignId='+encodeURIComponent(campaignId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Impossibile caricare le schede assegnate');
 const data=await characterApiJson(r);
 if(!Array.isArray(data.characters)||data.characters.length>100)
  throw Error('Elenco schede non valido');
 const ids=new Set();
 return data.characters.map(c=>{
  const row=validateCharacterDraft(c);
  if(row.campaignId!==campaignId||row.status!=='active'||ids.has(row.id))
   throw Error('Scheda non autorizzata o duplicata');
  ids.add(row.id);return row;
 });
}

/** Member-facing, server-projected sheets; never reuse the GM narrative API. */
export async function listMemberPlayerSheets(fetchImpl,campaignId){
 if(!MEDIA_ID.test(campaignId??''))throw Error('Campagna non valida');
 const r=await fetchImpl('/vtt/player-sheets?campaignId='+encodeURIComponent(campaignId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Schede della campagna non disponibili');
 const data=await characterApiJson(r);
 if(!Array.isArray(data.characters)||data.characters.length>1000||
  !Array.isArray(data.npcs)||data.npcs.length>1000||
  !Array.isArray(data.monsters)||data.monsters.length>1000)
  throw Error('Elenco schede non valido');
 const ids=new Set();
 const characters=data.characters.map(item=>{
  const row=validateCharacterDraft(item);
  if(row.campaignId!==campaignId||row.status!=='active'||ids.has(row.id))
   throw Error('Scheda non autorizzata o duplicata');
  ids.add(row.id);return row;
 });
 const narrative=(items)=>{
  const seen=new Set();
  return items.map(item=>{
   if(!item||!MEDIA_ID.test(item.id??'')||item.campaignId!==campaignId||
    typeof item.name!=='string'||!item.name.trim()||seen.has(item.id)||
    Object.keys(item).some(key=>['notes','secrets','tabOrder'].includes(key)))
    throw Error('Scheda narrativa non valida');
   seen.add(item.id);return Object.freeze(item);
  });
 };
 return {characters,npcs:narrative(data.npcs),monsters:narrative(data.monsters)};
}

export async function readClaimedPlayerSheet(fetchImpl,campaignId,characterId){
 if(!MEDIA_ID.test(campaignId??'')||!MEDIA_ID.test(characterId??''))
  throw Error('Identificatore non valido');
 const r=await fetchImpl('/vtt/player-claimed-sheet/'+characterId+'?campaignId='+campaignId,{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)throw Error('Sessione scaduta');
 if(r.status===404)return null;
 if(!r.ok)throw Error('Scheda reclamata non disponibile');
 const data=await characterApiJson(r);
 const row=validateCharacterDraft(data.character);
 if(row.id!==characterId||row.campaignId!==campaignId||row.status!=='active')
  throw Error('Scheda reclamata non valida');
 return row;
}

const PLAYER_VISUAL_TYPES=new Set(['portrait-frame-default','frame-default','portrait-frame','frame','ui-decoration','item-image','other']);
const PLAYER_VISUAL_DATA=/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i;
function validatePlayerVisualAsset(item,campaignId){
 if(!item||typeof item!=='object'||Array.isArray(item)||
  !MEDIA_ID.test(item.id??'')||item.campaignId!==campaignId||
  typeof item.name!=='string'||item.name.length<1||item.name.length>200||
  !PLAYER_VISUAL_TYPES.has(item.type)||
  typeof item.thumbnailDataUrl!=='string'||item.thumbnailDataUrl.length>1500000||
  !PLAYER_VISUAL_DATA.test(item.thumbnailDataUrl))
  throw Error('Asset grafico non valido');
 return Object.freeze({id:item.id,campaignId,name:item.name,type:item.type,
  imageDataUrl:'/vtt/campaigns/'+campaignId+'/visual-assets/'+item.id+'/content',
  thumbnailDataUrl:item.thumbnailDataUrl,
  createdAt:typeof item.createdAt==='string'?item.createdAt:''});
}
/** Player-scoped metadata for ONLY the assets referenced by currently assigned
 * sheets. The content URL is later authorized per request by PostgreSQL. */
export async function listPlayerVisualAssets(fetchImpl,campaignId){
 if(!MEDIA_ID.test(campaignId??''))throw Error('Campagna non valida');
 const r=await fetchImpl('/vtt/player-campaigns/'+campaignId+'/visual-assets',{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Asset grafici non disponibili');
 const data=await characterApiJson(r);
 if(!Array.isArray(data.items)||data.items.length>1000)
  throw Error('Elenco asset grafici non valido');
 const ids=new Set();
 return data.items.map(item=>{
  const row=validatePlayerVisualAsset(item,campaignId);
  if(ids.has(row.id))throw Error('Asset grafico duplicato');
  ids.add(row.id);return row;
 });
}

/** Binary portraits are kept separate from character.sheetData. Never save
 * data: URLs into the character JSON, never trust an owner ID from the UI. */
const MEDIA_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function portraitEndpoint(campaignId,characterId){
 if(!MEDIA_ID.test(campaignId)||!MEDIA_ID.test(characterId))
  throw Error('Identificativo del ritratto non valido');
 return '/vtt/character-portrait/'+characterId+'?campaignId='+campaignId;
}
export async function readCharacterPortrait(fetchImpl,campaignId,characterId){
 const endpoint=portraitEndpoint(campaignId,characterId);
 const r=await fetchImpl(endpoint,{method:'GET',credentials:'same-origin',
  cache:'no-store',redirect:'error'});
 if(r.status===404)return null;
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Ritratto Aruba non disponibile');
 const value=await characterApiJson(r);
 if(!value||value.characterId!==characterId||
  !['image/png','image/jpeg','image/webp'].includes(value.mimeType)||
  typeof value.dataBase64!=='string'||value.dataBase64.length>699052||
  value.dataBase64.length<16||!(/^[A-Za-z0-9+/]+={0,2}$/).test(value.dataBase64))
  throw Error('Formato immagine Aruba non valido');
 return 'data:'+value.mimeType+';base64,'+value.dataBase64;
}
export async function saveCharacterPortrait(fetchImpl,campaignId,characterId,blob){
 const endpoint=portraitEndpoint(campaignId,characterId);
 if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<12||
  blob.size>524288)throw Error('Ritratto troppo grande: massimo 512 KB JPEG');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 // Small bounded payload; avoid locale-dependent string conversion.
 let raw='';
 for(let offset=0;offset<bytes.length;offset+=8192)
  raw+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
 const dataBase64=btoa(raw);
 const r=await fetchImpl(endpoint,{method:'PUT',credentials:'same-origin',
  cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({campaignId,mimeType:'image/jpeg',dataBase64})});
 if(r.status===401)throw Error('Sessione scaduta');
 if(r.status===404)throw Error('Ritratto non autorizzato');
 if(!r.ok)throw Error('Salvataggio ritratto non riuscito');
 const answer=await characterApiJson(r);
 if(answer?.stored!==true||answer?.characterId!==characterId)
  throw Error('Conferma del ritratto non valida');
 // This URL lives in-memory only; never passed to saveFullCharacterSheet.
 return {publicUrl:'data:image/jpeg;base64,'+dataBase64};
}

/** Owner-only original JPEG. Unlike cropped portraits, a player can NEVER
 * access this endpoint; SQL rechecks active GM ownership on every request. */
function portraitSourceEndpoint(campaignId,characterId){
 portraitEndpoint(campaignId,characterId);
 return '/vtt/character-portrait-source/'+characterId+'?campaignId='+campaignId;
}
export async function readCharacterPortraitSource(fetchImpl,campaignId,characterId){
 const r=await fetchImpl(portraitSourceEndpoint(campaignId,characterId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===404)return null;
 if(r.status===401)throw Error('Sessione scaduta');
 if(!r.ok)throw Error('Sorgente ritratto non disponibile');
 const data=await characterApiJson(r);
 if(data?.characterId!==characterId||data.mimeType!=='image/jpeg'||
   typeof data.dataBase64!=='string'||data.dataBase64.length<16||
   data.dataBase64.length>2796208||
   !/^[A-Za-z0-9+/]+={0,2}$/.test(data.dataBase64))
  throw Error('Risposta sorgente non valida');
 return 'data:image/jpeg;base64,'+data.dataBase64;
}
export async function saveCharacterPortraitSource(fetchImpl,campaignId,characterId,blob){
 const endpoint=portraitSourceEndpoint(campaignId,characterId);
 if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||
    blob.size<12||blob.size>2097152)
  throw Error('Sorgente JPEG troppo grande: massimo 2 MB');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 let raw='';
 for(let i=0;i<bytes.length;i+=8192)
  raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const dataBase64=btoa(raw);
 const r=await fetchImpl(endpoint,{method:'PUT',credentials:'same-origin',
  cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({campaignId,mimeType:'image/jpeg',dataBase64})});
 if(r.status===401)throw Error('Sessione scaduta');
 if(r.status===404)throw Error('Sorgente non autorizzata');
 if(!r.ok)throw Error('Salvataggio sorgente non riuscito');
 const data=await characterApiJson(r);
 if(data?.characterId!==characterId||data.stored!==true)
  throw Error('Conferma sorgente non valida');
 return {publicUrl:'data:image/jpeg;base64,'+dataBase64};
}

const CHAPTER_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function chapterUrl(campaignId,chapterId=null){
 if(typeof campaignId!=='string'||!CHAPTER_UUID.test(campaignId)||
  (chapterId!==null&&(typeof chapterId!=='string'||!CHAPTER_UUID.test(chapterId))))
  throw Error('Identificativo capitolo o campagna non valido');
 return '/vtt/campaigns/'+campaignId+'/chapters'+(chapterId?'/'+chapterId:'');
}
async function chapterResponse(response){
 if(response.status===401)throw Error('Sessione scaduta: effettua nuovamente il login.');
 if(response.status===404)throw Error('Campagna o capitolo non autorizzato');
 if(!response.ok){
  let message='Operazione capitoli non riuscita';
  try{const body=await response.json(); if(typeof body?.error==='string'&&body.error.trim()) message=body.error;}catch{/* keep generic */}
  throw Error(message);
 }
 return response.json();
}
/** Staging-only adapter. Do not mount original ChapterManager until its full
 * data dependencies are migrated; the UI must not fall back to Supabase. */
const UUID_CHAPTER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validArubaChapter(chapter,campaignId){
 return chapter!==null&&typeof chapter==='object'&&!Array.isArray(chapter)&&
  UUID_CHAPTER.test(chapter.id??'')&&chapter.campaignId===campaignId&&
  typeof chapter.title==='string'&&chapter.title.trim().length>0&&chapter.title.trim().length<=200&&
  typeof chapter.description==='string'&&chapter.description.length<=10000&&
  typeof chapter.notes==='string'&&chapter.notes.length<=50000&&
  ['intro','standard','final'].includes(chapter.kind)&&typeof chapter.isActive==='boolean'&&
  Array.isArray(chapter.nextChapterIds)&&chapter.nextChapterIds.length<=100&&
  chapter.nextChapterIds.every(id=>typeof id==='string'&&UUID_CHAPTER.test(id)&&id!==chapter.id)&&
  new Set(chapter.nextChapterIds).size===chapter.nextChapterIds.length&&
  (chapter.mapUrl===null||(typeof chapter.mapUrl==='string'&&chapter.mapUrl.length<=2048&&
   !/supabase(?:\.co|\.in)/i.test(chapter.mapUrl)))&&
  chapter.mapMetadata!==null&&typeof chapter.mapMetadata==='object'&&!Array.isArray(chapter.mapMetadata)&&
  chapter.locationMetadata!==null&&typeof chapter.locationMetadata==='object'&&!Array.isArray(chapter.locationMetadata)&&
  (chapter.sourceEnvironment===undefined||chapter.sourceEnvironment===null||
   (typeof chapter.sourceEnvironment==='object'&&!Array.isArray(chapter.sourceEnvironment)))&&
  validSceneTimestamp(chapter.createdAt)&&validSceneTimestamp(chapter.updatedAt);
}
export async function listArubaChapters(fetchImpl,campaignId){
 const r=await fetchImpl(chapterUrl(campaignId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await chapterResponse(r);
 if(!Array.isArray(data?.chapters)||data.chapters.length>1000)
  throw Error('Risposta capitoli non valida');
  // Normalize only the packaged, known legacy media origin to same-origin
  // Aruba URLs before validation. Other legacy origins still fail closed.
  const chapters=data.chapters.map(raw=>{
   const chapter=normalizeChapterReadModel(raw);
   return chapter&&typeof chapter==='object'&&!Array.isArray(chapter)
    ?{...chapter,mapUrl:rewriteArubaLegacyMedia(chapter.mapUrl)}:chapter;
  });
  const ids=new Set();
  for(const chapter of chapters){
  if(!chapter||typeof chapter!=='object'||Array.isArray(chapter)||
   !validArubaChapter(chapter,campaignId)||ids.has(chapter.id))
   throw Error('Risposta capitoli non valida');
  ids.add(chapter.id);
 }
  return chapters;
}
export async function saveArubaChapter(fetchImpl,campaignId,draft){
 if(!draft||typeof draft!=='object'||Array.isArray(draft)||
   (draft.campaignId!==undefined&&draft.campaignId!==campaignId)||
   (draft.createdAt!==undefined&&!validSceneTimestamp(draft.createdAt))||
   (draft.updatedAt!==undefined&&!validSceneTimestamp(draft.updatedAt))||
   !validArubaChapter({...draft,campaignId,
    createdAt:draft.createdAt??new Date().toISOString(),
    updatedAt:draft.updatedAt??new Date().toISOString()},campaignId))
  throw Error('Capitolo non valido');
  // Migrated read models may still carry legacy SQL columns (campaign_id,
  // created_at, map_url, ...). The server accepts only the canonical Chapter
  // contract keys, so send a strict projection of the draft.
  const chapterBody={};
  for(const key of ['id','title','description','notes','kind','isActive','nextChapterIds','mapUrl','mapMetadata','locationMetadata','sourceEnvironment','createdAt','updatedAt'])
   if(draft[key]!==undefined) chapterBody[key]=draft[key];
  const r=await fetchImpl(chapterUrl(campaignId),{
   method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(chapterBody)});
 const data=await chapterResponse(r);
 if(!validArubaChapter(data?.chapter,campaignId)||data.chapter.id!==draft.id)
  throw Error('Conferma capitolo non valida');
 return data.chapter;
}
export async function uploadArubaChapterMap(fetchImpl,campaignId,chapterId,blob,fileName){
 chapterUrl(campaignId,chapterId);
 if(blob?.type!=='image/webp'||!Number.isInteger(blob.size)||blob.size<12||
  blob.size>4194304||typeof fileName!=='string'||!fileName.trim()||
  fileName.length>160||/[\x00-\x1f\x7f]/.test(fileName))
  throw Error('Mappa ottimizzata non valida');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 let binary='';
 for(let i=0;i<bytes.length;i+=32768)
  binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
 const r=await fetchImpl(`/vtt/campaigns/${campaignId}/chapter-maps/${chapterId}`,{
  method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({mimeType:'image/webp',dataBase64:btoa(binary),fileName:fileName.trim()}),
 });
 const data=await chapterResponse(r);
 // The upload routine returns the stored chapter payload, which preserves
 // migrated legacy timestamp aliases. Apply the same read-model normalization
 // used by listArubaChapters before validating the acknowledgement.
 const chapter=normalizeChapterReadModel(data?.chapter);
 if(!validArubaChapter(chapter,campaignId)||chapter.id!==chapterId||
  chapter.mapUrl!==`/vtt/campaigns/${campaignId}/chapter-maps/${chapterId}/content`)
  throw Error('Conferma mappa non valida');
 return chapter;
}
export async function deleteArubaChapter(fetchImpl,campaignId,chapterId){
 const r=await fetchImpl(chapterUrl(campaignId,chapterId),{
  method:'DELETE',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await chapterResponse(r);
 if(data?.deleted!==true)throw Error('Conferma eliminazione non valida');
 return true;
}

/** Original GM Scene API adapter. Mount only after ChapterManager dependencies
 * are migrated; never fall back to the retired Supabase client. */
function sceneUrl(campaignId,sceneId=null){
 if(typeof campaignId!=='string'||!CHAPTER_UUID.test(campaignId)||
   (sceneId!==null&&(typeof sceneId!=='string'||!CHAPTER_UUID.test(sceneId))))
   throw Error('Identificativo scena o campagna non valido');
 return '/vtt/campaigns/'+campaignId+'/scenes'+(sceneId?'/'+sceneId:'');
}
async function sceneResponse(r){
 if(r.status===401)throw Error('Sessione scaduta: effettua nuovamente il login.');
 if(r.status===404)throw Error('Campagna o scena non autorizzata');
 if(!r.ok){
  let message='Operazione scene non riuscita';
  try{const body=await r.json(); if(typeof body?.error==='string'&&body.error.trim()) message=body.error;}catch{/* keep generic */}
  throw Error(message);
 }
 return r.json();
}
function validSceneTimestamp(value){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&
  !Number.isNaN(Date.parse(value))&&new Date(value).toISOString()===value;
}
function validArubaScene(scene,campaignId){
 return scene!==null&&typeof scene==='object'&&!Array.isArray(scene)&&
  CHAPTER_UUID.test(scene.id??'')&&scene.campaignId===campaignId&&
  CHAPTER_UUID.test(scene.chapterId??'')&&
  typeof scene.title==='string'&&scene.title.trim().length>0&&scene.title.trim().length<=200&&
  typeof scene.description==='string'&&scene.description.length<=10000&&
  typeof scene.notes==='string'&&scene.notes.length<=50000&&
  ['draft','ready','completed'].includes(scene.status)&&
  (scene.environmentId===undefined||scene.environmentId===null||CHAPTER_UUID.test(scene.environmentId))&&
  (scene.imageUrl===null||(typeof scene.imageUrl==='string'&&scene.imageUrl.length<=2048&&
   !/supabase(?:\.co|\.in)/i.test(scene.imageUrl)))&&
  (scene.sourceEnvironment===undefined||scene.sourceEnvironment===null||
   (typeof scene.sourceEnvironment==='object'&&!Array.isArray(scene.sourceEnvironment)))&&
  Number.isSafeInteger(scene.sortOrder)&&scene.sortOrder>=0&&
  Array.isArray(scene.nextSceneIds)&&scene.nextSceneIds.length<=100&&
  scene.nextSceneIds.every(id=>typeof id==='string'&&CHAPTER_UUID.test(id)&&id!==scene.id)&&
  new Set(scene.nextSceneIds).size===scene.nextSceneIds.length&&
  Array.isArray(scene.mapRegions)&&scene.mapRegions.length<=1000&&scene.contextMetadata!==null&&
  typeof scene.contextMetadata==='object'&&!Array.isArray(scene.contextMetadata)&&
  validSceneTimestamp(scene.createdAt)&&validSceneTimestamp(scene.updatedAt);
}
export async function listArubaScenes(fetchImpl,campaignId){
 const r=await fetchImpl(sceneUrl(campaignId),{
  method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await sceneResponse(r);
 if(!Array.isArray(data?.scenes)||data.scenes.length>1000)
  throw Error('Risposta scene non valida');
 const ids=new Set();
 const scenes=data.scenes.map(raw=>{
  const scene=normalizeSceneReadModel(raw);
  return scene&&typeof scene==='object'&&!Array.isArray(scene)
   ?{...scene,imageUrl:rewriteArubaLegacyMedia(scene.imageUrl)}:scene;
 });
 for(const scene of scenes){
  if(!validArubaScene(scene,campaignId)||ids.has(scene.id))
   throw Error('Risposta scene non valida');
  ids.add(scene.id);
 }
 return scenes;
}
export async function saveArubaScene(fetchImpl,campaignId,draft){
 if(!draft||typeof draft!=='object'||Array.isArray(draft)||
   !CHAPTER_UUID.test(draft.id??'')||!CHAPTER_UUID.test(draft.chapterId??'')||
   (draft.campaignId!==undefined&&draft.campaignId!==campaignId)||
   (draft.createdAt!==undefined&&!validSceneTimestamp(draft.createdAt))||
   (draft.updatedAt!==undefined&&!validSceneTimestamp(draft.updatedAt))||
   !validArubaScene({...draft,campaignId,
     createdAt:draft.createdAt??new Date().toISOString(),
     updatedAt:draft.updatedAt??new Date().toISOString()},campaignId))
  throw Error('Scena non valida');
 // Strip legacy SQL columns from migrated read models before the server's
 // strict Scene contract validates the PUT body.
 const sceneBody={};
 for(const key of ['id','campaignId','chapterId','title','description','notes','status','environmentId','imageUrl','sortOrder','nextSceneIds','mapRegions','contextMetadata','sourceEnvironment','createdAt','updatedAt'])
  if(draft[key]!==undefined) sceneBody[key]=draft[key];
 const r=await fetchImpl(sceneUrl(campaignId),{
  method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(sceneBody)});
 const data=await sceneResponse(r);
 const scene=normalizeSceneReadModel(data?.scene);
 if(!validArubaScene(scene,campaignId)||scene.id!==draft.id||
   scene.chapterId!==draft.chapterId)
  throw Error('Conferma scena non valida');
 return scene;
}
export async function deleteArubaScene(fetchImpl,campaignId,sceneId){
 const r=await fetchImpl(sceneUrl(campaignId,sceneId),{
  method:'DELETE',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await sceneResponse(r);
 if(data?.deleted!==true)throw Error('Conferma eliminazione scena non valida');
 return true;
}

const NARRATIVE_KINDS=new Set(['npcs','monsters','clues','events']);
function narrativeUrl(campaignId,kind,itemId=null){
 if(!CHAPTER_UUID.test(campaignId??'')||!NARRATIVE_KINDS.has(kind)||
  (itemId!==null&&!CHAPTER_UUID.test(itemId??'')))throw Error('Contenuto narrativo non valido');
 return `/vtt/campaigns/${campaignId}/narrative/${kind}${itemId?'/'+itemId:''}`;
}
function validNarrativeItem(item,campaignId,kind){
 if(!item||typeof item!=='object'||Array.isArray(item)||!CHAPTER_UUID.test(item.id??'')||item.campaignId!==campaignId)return false;
 // Deterministic ETL placeholders preserve orphan references and intentionally
 // carry a title instead of inventing an entity name.
 const label=item.recoveredPlaceholder===true?item.title:
  (kind==='clues'||kind==='events'?item.title:item.name);
 if(typeof label!=='string'||!label.trim()||label.length>200)return false;
 for(const key of ['chapterId','sceneId','environmentId','folderId'])if(item[key]!==undefined&&item[key]!==null&&!CHAPTER_UUID.test(item[key]))return false;
 if(item.folderId!=null&&kind!=='npcs'&&kind!=='monsters')return false;
 return !item.sceneId||!!item.chapterId;
}
async function narrativeResponse(response){
 if(response.status===401)throw Error('Sessione scaduta: effettua nuovamente il login.');
 if(response.status===404)throw Error('Campagna o contenuto non autorizzato');
 if(!response.ok)throw Error('Operazione contenuti non riuscita');
 return response.json();
}
export async function listArubaNarrativeContent(fetchImpl,campaignId,kind){
 const response=await fetchImpl(narrativeUrl(campaignId,kind),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await narrativeResponse(response);
 if(!Array.isArray(data?.items)||data.items.length>1000||data.items.some(item=>!validNarrativeItem(item,campaignId,kind))||
  new Set(data.items.map(item=>item.id)).size!==data.items.length)throw Error('Risposta contenuti non valida');
  return rewriteArubaLegacyMedia(data.items);
}
export async function saveArubaNarrativeContent(fetchImpl,campaignId,kind,draft){
 const candidate={...draft,campaignId};
 if(!validNarrativeItem(candidate,campaignId,kind))throw Error('Contenuto narrativo non valido');
 const response=await fetchImpl(narrativeUrl(campaignId,kind),{method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
 const data=await narrativeResponse(response);
 if(!validNarrativeItem(data?.item,campaignId,kind)||data.item.id!==draft.id)throw Error('Conferma contenuto non valida');
 return data.item;
}
export async function setArubaNarrativeVisibility(fetchImpl,campaignId,kind,itemId,visibleToPlayers){
 if(!['npcs','monsters'].includes(kind)||typeof visibleToPlayers!=='boolean')
  throw Error('Visibilità non valida');
 const url=narrativeUrl(campaignId,kind,itemId)+'/visibility';
 const response=await fetchImpl(url,{method:'PATCH',credentials:'same-origin',cache:'no-store',
  redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({visibleToPlayers})});
 const data=await narrativeResponse(response);
 if(data?.id!==itemId||data.visibleToPlayers!==visibleToPlayers)
  throw Error('Conferma visibilità non valida');
 return data;
}
export async function deleteArubaNarrativeContent(fetchImpl,campaignId,kind,itemId){
 const response=await fetchImpl(narrativeUrl(campaignId,kind,itemId),{method:'DELETE',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await narrativeResponse(response);
 if(data?.deleted!==true)throw Error('Conferma eliminazione contenuto non valida');
 return true;
}
function validNarrativeLocation(item,campaignId){
 if(!item||typeof item!=='object'||Array.isArray(item)||!CHAPTER_UUID.test(item.id??'')||
  item.campaignId!==campaignId||typeof item.name!=='string'||!item.name.trim()||item.name.length>500)
  return false;
 for(const key of ['chapterId','parentLocationId'])if(item[key]!==undefined&&item[key]!==null&&!CHAPTER_UUID.test(item[key]))return false;
 return true;
}
export async function listArubaNarrativeLocations(fetchImpl,campaignId){
 if(!CHAPTER_UUID.test(campaignId??''))throw Error('Campagna non valida');
 const response=await fetchImpl(`/vtt/campaigns/${campaignId}/locations`,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
 const data=await narrativeResponse(response);
 if(!Array.isArray(data?.locations)||data.locations.length>1000||
  data.locations.some(item=>!validNarrativeLocation(item,campaignId))||
  new Set(data.locations.map(item=>item.id)).size!==data.locations.length)
  throw Error('Risposta luoghi narrativi non valida');
 return Object.freeze(data.locations.map(item=>Object.freeze({...item})));
}

function normalizeEquipmentCatalogItem(data,campaignId){
 if(!data||typeof data!=='object'||Array.isArray(data)||!CHAPTER_UUID.test(data.id)||data.campaignId!==campaignId||
  typeof data.name!=='string'||typeof data.description!=='string'||
  !['tascabile','trasportabile','risorsa','arma'].includes(data.type)||
  !['common','rare','unique','story'].includes(data.rarity)||data.source!=='gm_custom'||
  !['isVehicle','isClue','isStoryItem','isActive','isPublic'].every(key=>typeof data[key]==='boolean')||
  !['tags','linkedEnvironmentIds','linkedNpcIds','linkedMonsterIds'].every(key=>Array.isArray(data[key])&&data[key].every(value=>typeof value==='string')))
  throw new Error('Oggetto catalogo non valido');
 return Object.freeze(structuredClone(data));
}
export async function listArubaEquipmentCatalog(fetchImpl,campaignId){
 const response=await fetchImpl(`/vtt/campaigns/${campaignId}/equipment`,{method:'GET',credentials:'include',headers:{accept:'application/json'}});
 const data=await characterApiJson(response);if(!response.ok)throw new Error(data.error||'Archivio oggetti non disponibile');
 if(!Array.isArray(data.items))throw new Error('Archivio oggetti non valido');
 return Object.freeze(data.items.map(item=>normalizeEquipmentCatalogItem(item,campaignId)));
}
export async function saveArubaEquipmentCatalogItem(fetchImpl,campaignId,item){
 const response=await fetchImpl(`/vtt/campaigns/${campaignId}/equipment`,{method:'PUT',credentials:'include',headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify(item)});
 const data=await characterApiJson(response);if(!response.ok)throw new Error(data.error||'Salvataggio oggetto non riuscito');
 return normalizeEquipmentCatalogItem(data.item,campaignId);
}
export async function deleteArubaEquipmentCatalogItem(fetchImpl,campaignId,itemId){
 const response=await fetchImpl(`/vtt/campaigns/${campaignId}/equipment/${itemId}`,{method:'DELETE',credentials:'include',headers:{accept:'application/json'}});
 const data=await characterApiJson(response);if(!response.ok||data.deleted!==true)throw new Error(data.error||'Eliminazione oggetto non riuscita');
}
import {rewriteArubaLegacyMedia} from './ArubaLegacyMedia.mjs';
