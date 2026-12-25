import {useEffect,useMemo,useRef,useState} from 'react';
import {KeyIcon as KeyRound,SquaresFourIcon as LayoutGrid,CircleNotchIcon as Loader2,PackageIcon as Package,PencilIcon as Pencil,PlayIcon as Play,SkullIcon as Skull,UsersIcon as Users,IdentificationBadgeIcon} from '@phosphor-icons/react';
import {CampaignBannerDisplay} from '../../../src/app/components/shared/CampaignBannerDisplay';
import {FolderSectionHeader} from '../../../src/app/components/shared/FolderSectionHeader';
import {FolderBreadcrumb} from '../../../src/app/components/shared/FolderBreadcrumb';
import {FolderIconPicker} from '../../../src/app/components/shared/FolderIconPicker';
import {ConfirmDialog} from '../../../src/app/components/shared/ConfirmDialog';
import {useArubaOriginalFolderSection} from './ArubaOriginalFolderBoundary';
import {assignArubaNarrativeFolder} from './campaign-entity-folders-client.mjs';
import {EntityCard} from '../../../src/app/components/session/shared/EntityCard';
import {RulesetTag} from '../../../src/app/components/shared/RulesetTag';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';
import type {RulesetId} from '../../../src/app/campaigns/campaignTypes';
import {ArubaPortraitEntityCard} from './ArubaPortraitEntityCard';
import polaroidFrame from './assets/polaroid-frame.png';
import polaroidTexture from './assets/polaroid-texture.png';
import polaroidNotepad from './assets/polaroid-notepad.jpg';
import pgMagnifier from './assets/pg-magnifier.png';
import pgCoffeeRing from './assets/pg-coffee-ring.png';
import pgNotepad from './assets/pg-notepad-soft-lines.png';
import npcKey from './assets/npc-vintage-key.png';
import npcInkStain from './assets/npc-ink-stain.png';
import monsterStamp from './assets/monster-classified-stamp.png';
import monsterBloodStain from './assets/monster-blood-stain.png';
import type {CropAreaPercent} from '../../../src/app/components/shared/SourceCroppedImage';
import {
 listArubaNarrativeContent,listCharacterAssignments,listCharacterAvailability,
 listAssignedPlayerCharacters,listCharacterDrafts,listOwnedCampaignRoster,
  listClaimableCharacters,claimAvailableCharacter,listOwnedCharacterClaims,
} from './client.mjs';
import {validateCampaignPresenceClaims,validateOwnedCampaignPlayerSnapshot} from './campaign-player-rows.mjs';
import {CampaignOnlineIndicator,useCampaignOnline} from './ArubaCampaignOnline';
import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';
import {ArubaCampaignMenu} from './ArubaCampaignMenu';

// Presentation aligned with the ORIGINAL CampaignHome: CampaignBannerDisplay
// full, session action row + quick filters overlaid on the banner, compact GM
// card and the original two-column card grid. Every value comes from Aruba;
// cover and logo images are stored as campaign visual assets and served by
// the authenticated content endpoint. Live multiplayer remains a separate
// GM-only section.
type QuickFilter='all'|'pg'|'premades'|'npc'|'monster';
type Campaign={id:string;ownerId:string;name:string;description:string;ruleset:string;createdAt:string;updatedAt?:string;logoUrl?:string|null;coverImageUrl?:string|null};
type Member={userId:string;displayName:string;role:'gm'|'player';avatarUrl?:string};
type Character={id:string;campaignId:string;ownerId:string;name:string;status:string;
  ruleset?:RulesetId|null;sheetData:Record<string,unknown>};
type NarrativeItem={id:string;name?:string;title?:string;description?:string;
  ruleset?:RulesetId|null;visibleToPlayers?:boolean;role?:string;folderId?:string|null;
 portraitImageUrl?:string|null;portraitSourceImageUrl?:string|null;portraitCropArea?:CropAreaPercent|null;
 environmentId?:string|null;chapterId?:string|null;sceneId?:string|null};
type Row=Member&{characters:Character[]};

function pillClass(active:boolean){
 return `inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
  active
   ? 'border-[var(--dash-accent)] bg-[var(--dash-accent)] text-[var(--dash-text-strong)]'
   : 'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-muted)] hover:text-[var(--dash-text)]'
 }`;
}
function campaignRulesetBadge(ruleset:RulesetId|null|undefined){
 return ruleset&&ruleset!=='custom'
  ? <RulesetTag rulesetId={ruleset} onPaper/>
  : <span className="inline-flex items-center rounded-full border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] px-2.5 py-1 text-xs font-medium text-[var(--dash-text-strong)]">Custom</span>;
}

export function ArubaCampaignHome({campaign,viewer,revision,onOpenCharacter,onOpenNarrative,onGoToManagement,onEditCampaign,brandingEnabled,onBrandingOpen,inviteEnabled,onInvite,sessionEnabled,sessionActive,onToggleSession}:{
 campaign:Campaign;
 viewer:{id:string;displayName:string;campaignRosterEnabled:boolean;charactersEnabled:boolean;
  characterAvailabilityEnabled:boolean;characterAssignmentsEnabled:boolean;
  narrativeContentEnabled:boolean;characterPortraitsEnabled:boolean;
  playerCharactersEnabled:boolean;characterClaimsEnabled:boolean;
   campaignChatEnabled:boolean;
  campaignEntityFoldersEnabled?:boolean;
  logicalCharactersEnabled:boolean;
  campaignMemberships:{userId:string;campaignId:string;role:'gm'|'player'}[]};
 revision:number;
 onOpenCharacter:(id:string)=>void;
 onOpenNarrative:(kind:'npcs'|'monsters',id:string)=>void;
 onGoToManagement:()=>void;
  onEditCampaign:()=>void;
  brandingEnabled:boolean;
 onBrandingOpen:(kind:'logo'|'cover')=>void;
 inviteEnabled:boolean;
 onInvite:()=>void;
 sessionEnabled:boolean;
 sessionActive:boolean;
 onToggleSession:()=>void;
}){
 const isOwner=campaign.ownerId===viewer.id;
 const isGm=isOwner||viewer.campaignMemberships.some(member=>
  member.userId===viewer.id&&member.campaignId===campaign.id&&member.role==='gm');
 const [activeQuickFilter,setActiveQuickFilter]=useState<QuickFilter>('all');
 const [rows,setRows]=useState<Row[]>([]);
  const [availability,setAvailability]=useState<Map<string,boolean>>(new Map());
  const [claims,setClaims]=useState<Map<string,string>>(new Map());
 const [npcs,setNpcs]=useState<NarrativeItem[]>([]);
 const [monsters,setMonsters]=useState<NarrativeItem[]>([]);
 const [claimable,setClaimable]=useState<Character[]>([]);
 const [claiming,setClaiming]=useState<string|null>(null);
  const [claimRevision,setClaimRevision]=useState(0);
  const [refreshRevision,setRefreshRevision]=useState(0);
  const loadedCampaign=useRef<string|null>(null);
  const [loading,setLoading]=useState(true);
 const [loaded,setLoaded]=useState(false);
  const [error,setError]=useState<string|null>(null);

  useEffect(()=>{
   const refresh=()=>{if(document.visibilityState==='visible')setRefreshRevision(value=>value+1);};
    const unsubscribe=viewer.campaignChatEnabled?
     subscribeCampaignPresence(campaign.id,()=>{}, {onChange:refresh}):()=>{};
   window.addEventListener('focus',refresh);
   document.addEventListener('visibilitychange',refresh);
   return()=>{
     unsubscribe();
    window.removeEventListener('focus',refresh);
    document.removeEventListener('visibilitychange',refresh);
   };
   },[campaign.id,viewer.campaignChatEnabled]);

  useEffect(()=>{
   let active=true;
   if(loadedCampaign.current!==campaign.id){
    loadedCampaign.current=campaign.id;
     setLoaded(false);setRows([]);setAvailability(new Map());setClaims(new Map());
    setNpcs([]);setMonsters([]);setClaimable([]);
   }
   setLoading(true);setError(null);
  void Promise.all([
   isOwner&&viewer.campaignRosterEnabled?listOwnedCampaignRoster(fetch,campaign.id):Promise.resolve([] as Member[]),
   isOwner&&viewer.charactersEnabled?listCharacterDrafts(fetch,campaign.id,campaign.ownerId):
    !isOwner&&viewer.playerCharactersEnabled?listAssignedPlayerCharacters(fetch,campaign.id):Promise.resolve([] as Character[]),
   isOwner&&viewer.characterAvailabilityEnabled?listCharacterAvailability(fetch,campaign.id):Promise.resolve(new Map<string,boolean>()),
    isOwner&&viewer.characterAvailabilityEnabled&&viewer.characterAssignmentsEnabled?listCharacterAssignments(fetch,campaign.id):Promise.resolve(new Map<string,string>()),
    isOwner&&viewer.characterClaimsEnabled?listOwnedCharacterClaims(fetch,campaign.id):Promise.resolve(new Map<string,string>()),
    viewer.narrativeContentEnabled&&isOwner?listArubaNarrativeContent(fetch,campaign.id,'npcs'):Promise.resolve([] as NarrativeItem[]),
     viewer.narrativeContentEnabled&&isOwner?listArubaNarrativeContent(fetch,campaign.id,'monsters'):Promise.resolve([] as NarrativeItem[]),
    !isOwner&&viewer.characterClaimsEnabled?listClaimableCharacters(fetch,campaign.id):Promise.resolve([] as Character[]),
   ]).then(([roster,characters,flags,links,verifiedClaims,npcItems,monsterItems,claimableItems])=>{
   if(!active)return;
   try{
    if(isOwner){
     const verified=validateOwnedCampaignPlayerSnapshot(roster,characters,campaign.ownerId,
      flags,links,viewer.characterAvailabilityEnabled,
      viewer.characterAvailabilityEnabled&&viewer.characterAssignmentsEnabled);
     setRows(verified);
    }else{
     setRows([{userId:viewer.id,displayName:viewer.displayName,role:'player',characters}]);
    }
     setAvailability(flags);
     setClaims(isOwner?validateCampaignPresenceClaims(roster,characters,verifiedClaims):new Map());
    }catch(reason){
     setRows([]);setClaims(new Map());
    setError(reason instanceof Error?reason.message:'Partecipanti non verificati');
   }
     setNpcs(npcItems);setMonsters(monsterItems);setClaimable(claimableItems);
  }).catch(reason=>{
    if(active){setClaims(new Map());setError(reason instanceof Error?reason.message:'Home campagna non disponibile');}
  }).finally(()=>{
   if(active){setLoading(false);setLoaded(true);}
  });
  return()=>{active=false;};
 },[campaign.id,campaign.ownerId,revision,viewer.campaignRosterEnabled,viewer.charactersEnabled,viewer.playerCharactersEnabled,
  viewer.characterAvailabilityEnabled,viewer.characterAssignmentsEnabled,
   viewer.narrativeContentEnabled,viewer.characterPortraitsEnabled,viewer.characterClaimsEnabled,isGm,claimRevision,refreshRevision]);

 const gmRow=useMemo(()=>rows.find(row=>row.userId===campaign.ownerId&&row.role==='gm')??null,[rows,campaign.ownerId]);
  const playerRows=useMemo(()=>rows.filter(row=>row.role==='player'),[rows]);
  const onlineIds=useCampaignOnline(campaign.id,viewer.campaignChatEnabled);
  const premades=useMemo(()=>gmRow?gmRow.characters.filter(character=>availability.get(character.id)===true):[],[gmRow,availability]);
  const gmCharacters=useMemo(()=>gmRow?gmRow.characters.filter(character=>availability.get(character.id)!==true):[],[gmRow,availability]);
 const gmDisplayName=gmRow?.displayName??(isOwner?viewer.displayName:'Game Master');
 const gmInitial=(gmDisplayName||'G').trim().charAt(0).toUpperCase()||'G';
  // Keep the category headings visible even when their lists are empty.
  const showPg=activeQuickFilter==='all'||activeQuickFilter==='pg';
  const showPremades=activeQuickFilter==='premades';
  const showNpcs=activeQuickFilter==='all'||activeQuickFilter==='npc';
  const showMonsters=activeQuickFilter==='all'||activeQuickFilter==='monster';
 const categoryDivider=<div data-campaign-category-divider aria-hidden="true" className="col-span-2 h-px bg-[var(--dash-border-soft)]"/>;

 const bannerCampaign=useMemo(()=>({
  ...campaign,ruleset:campaign.ruleset as RulesetId,
  updatedAt:campaign.updatedAt??campaign.createdAt,
  coverImageUrl:campaign.coverImageUrl??null,logoUrl:campaign.logoUrl??null,
 }),[campaign]);

  function characterCard(character:Character,playerId?:string){
   return <div key={character.id} data-campaign-character-id={character.id} className="min-w-0">
     <ArubaPortraitEntityCard campaignId={campaign.id} characterId={character.id}
      polaroidFrameUrl={polaroidFrame}
      polaroidTexturedFrameUrl={polaroidTexture}
        polaroidInfoBackgroundUrl={pgNotepad}
        paperDecorationUrl={pgMagnifier}
        pgCoffeeRingUrl={pgCoffeeRing}
       paperDecorationKind="magnifier"
      badge={campaignRulesetBadge(character.ruleset)}
     enabled={viewer.characterPortraitsEnabled} name={character.name}
      nameIndicator={playerId&&viewer.campaignChatEnabled?<CampaignOnlineIndicator online={onlineIds.has(claims.get(character.id)??playerId)}/>:undefined}
    subtitle={[character.sheetData.style,character.sheetData.viaggio].filter(Boolean).join(' · ')}
    secondaryText={typeof character.sheetData.description==='string'?character.sheetData.description:undefined}
    onClick={()=>onOpenCharacter(character.id)}/>
  </div>;
 }

 function narrativeCard(item:NarrativeItem,kind:'npc'|'monster'){
   return <div key={item.id} className="min-w-0"><EntityCard variant="grid" polaroidFrameUrl={polaroidFrame}
    polaroidTexturedFrameUrl={polaroidTexture}
            polaroidInfoBackgroundUrl={pgNotepad}
             paperDecorationUrl={kind==='npc'?npcKey:monsterStamp}
             paperDecorationKind={kind==='npc'?'key':'stamp'}
             paperStainUrl={kind==='npc'?npcInkStain:monsterBloodStain}
             hiddenBadge={item.visibleToPlayers===false}
   name={item.name??item.title??'Senza nome'}
   photoUrl={item.portraitImageUrl}
   photoSourceUrl={item.portraitSourceImageUrl}
   photoCropArea={item.portraitCropArea}
    subtitle={kind==='npc'?item.role||'PNG':'Mostro'}
    secondaryText={typeof item.description==='string'?item.description:undefined}
    badge={campaignRulesetBadge(item.ruleset)}
    onClick={()=>onOpenNarrative(kind==='npc'?'npcs':'monsters',item.id)}/></div>;
 }
 async function claim(characterId:string){
  if(!viewer.characterClaimsEnabled||claiming)return;setClaiming(characterId);setError(null);
  try{await claimAvailableCharacter(fetch,characterId);setClaimRevision(value=>value+1);}
  catch(reason){setError(reason instanceof Error?reason.message:'Richiesta personaggio non riuscita');}
  finally{setClaiming(null);}
 }
 const entityFoldersReady=isOwner&&viewer.narrativeContentEnabled&&viewer.campaignEntityFoldersEnabled===true;
 const foldersContainerRef=useRef<HTMLDivElement|null>(null);
 const applyNarrativeList=(kind:'npcs'|'monsters',updater:(rows:NarrativeItem[])=>NarrativeItem[])=>{
  if(kind==='npcs')setNpcs(updater);else setMonsters(updater);
 };
 function moveNarrativeFolder(kind:'npcs'|'monsters',itemId:string,folderId:string|null){
  const current=(kind==='npcs'?npcs:monsters).find(item=>item.id===itemId);
  if(!current)return;
  const section=kind==='npcs'?npcSection:monsterSection;
  let resolvedFolderId=folderId;
  if(resolvedFolderId!==null&&current.folderId===resolvedFolderId)
   resolvedFolderId=section.folders.find(folder=>folder.id===resolvedFolderId)?.parentFolderId??null;
  applyNarrativeList(kind,rows=>rows.map(row=>row.id===itemId?{...row,folderId:resolvedFolderId}:row));
  void assignArubaNarrativeFolder(fetch,campaign.id,kind,itemId,resolvedFolderId).catch(reason=>{
   applyNarrativeList(kind,rows=>rows.map(row=>row.id===itemId?current:row));
   setError(reason instanceof Error?reason.message:'Spostamento contenuto non riuscito');
  });
 }
 async function handleNarrativeFolderDeleted(kind:'npcs'|'monsters',deletedFolderId:string,cascade:boolean){
  if(cascade){
   try{
    const fresh=await listArubaNarrativeContent(fetch,campaign.id,kind);
    applyNarrativeList(kind,()=>fresh);
   }catch(reason){setError(reason instanceof Error?reason.message:'Impossibile ricaricare i contenuti');}
  }else{
   applyNarrativeList(kind,rows=>rows.map(row=>row.folderId===deletedFolderId?{...row,folderId:null}:row));
  }
 }
 const npcSection=useArubaOriginalFolderSection<NarrativeItem>({
  entityType:'npc',campaignId:campaign.id,sessionKey:viewer.id,sessionReady:true,
  canEdit:isOwner,enabled:entityFoldersReady,items:npcs,
  renderCard:item=>narrativeCard(item,'npc'),
  renderGhostCard:item=><div className="rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-3 py-2 text-sm">{item.name||item.title||'Senza nome'}</div>,
  itemLabel:'PNG',
  onMoveCard:(itemId,folderId)=>moveNarrativeFolder('npcs',itemId,folderId),
  onFolderDeleted:(deletedFolderId,cascade)=>handleNarrativeFolderDeleted('npcs',deletedFolderId,cascade),
  containerRef:foldersContainerRef,
  menuColors:{panel:'var(--dash-panel)',border:'var(--dash-border)',text:'var(--dash-text)'},
 });
 const monsterSection=useArubaOriginalFolderSection<NarrativeItem>({
  entityType:'monster',campaignId:campaign.id,sessionKey:viewer.id,sessionReady:true,
  canEdit:isOwner,enabled:entityFoldersReady,items:monsters,
  renderCard:item=>narrativeCard(item,'monster'),
  renderGhostCard:item=><div className="rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-3 py-2 text-sm">{item.name||item.title||'Senza nome'}</div>,
  itemLabel:'Mostri',
  onMoveCard:(itemId,folderId)=>moveNarrativeFolder('monsters',itemId,folderId),
  onFolderDeleted:(deletedFolderId,cascade)=>handleNarrativeFolderDeleted('monsters',deletedFolderId,cascade),
  containerRef:foldersContainerRef,
  menuColors:{panel:'var(--dash-panel)',border:'var(--dash-border)',text:'var(--dash-text)'},
 });

 return <div className="aruba-campaign-home flex h-full flex-col overflow-y-auto text-left select-none"
  data-aruba-campaign-home="true" aria-label="Home della campagna">
  <div className="aruba-campaign-banner-shell relative">
   <CampaignBannerDisplay campaign={bannerCampaign} size="full"/>
   {isOwner&&<Tooltip>
    <TooltipTrigger asChild>
     <button type="button" disabled={!brandingEnabled}
      aria-label="Modifica immagine di copertina"
      onClick={()=>onBrandingOpen('cover')}
      className="absolute right-3 top-3 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--dash-border-soft)] bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-55">
      <Pencil className="h-[18px] w-[18px]"/>
     </button>
    </TooltipTrigger>
    <TooltipContent>{brandingEnabled?(campaign.coverImageUrl?'Modifica immagine di copertina':'Aggiungi immagine di copertina'):'Branding campagna non disponibile'}</TooltipContent>
   </Tooltip>}
   {loaded&&<div className="aruba-campaign-session-controls group absolute inset-x-0 bottom-2 z-40 grid grid-cols-1 gap-6 px-8 md:grid-cols-[320px_1fr]">
     <div className="flex flex-col gap-3">
       {isOwner&&<div className="flex gap-2">
       <Tooltip>
        <TooltipTrigger asChild>
         <button type="button" disabled={!sessionEnabled} onClick={onToggleSession}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--dash-text-strong)]">
          <Play className="h-3.5 w-3.5"/> {sessionActive?'Termina':'Avvia sessione'}
         </button>
        </TooltipTrigger>
        <TooltipContent>{sessionEnabled?'Connessione sessione autorizzata':'Sessione multiplayer non autorizzata'}</TooltipContent>
       </Tooltip>
       <Tooltip>
        <TooltipTrigger asChild>
         <button type="button" disabled={!inviteEnabled} onClick={onInvite}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--dash-text-strong)]">
          <KeyRound className="h-3.5 w-3.5"/> Invita giocatori
         </button>
        </TooltipTrigger>
        <TooltipContent>{inviteEnabled?'Genera o ruota il codice invito':'Inviti campagna non disponibili'}</TooltipContent>
       </Tooltip>
       <ArubaCampaignMenu campaignId={campaign.id} name={campaign.name} createdAt={campaign.createdAt}
        onEdit={onEditCampaign} onManage={onGoToManagement}/>
     </div>}
    </div>
    <div className="aruba-campaign-quick-filters flex flex-wrap justify-end gap-2">
     <button type="button" onClick={()=>setActiveQuickFilter('all')} className={pillClass(activeQuickFilter==='all')}>
      <LayoutGrid className="h-3.5 w-3.5"/> Tutti
     </button>
     <button type="button" disabled={isOwner?(!viewer.charactersEnabled||!viewer.campaignRosterEnabled):!viewer.playerCharactersEnabled} onClick={()=>setActiveQuickFilter('pg')} className={pillClass(activeQuickFilter==='pg')}>
      <Users className="h-3.5 w-3.5"/> Personaggi
     </button>
     <button type="button" disabled={isOwner?(!viewer.charactersEnabled||!viewer.characterAvailabilityEnabled):!viewer.characterClaimsEnabled} onClick={()=>setActiveQuickFilter('premades')} className={pillClass(activeQuickFilter==='premades')}>
      <Package className="h-3.5 w-3.5"/> Precompilati
     </button>
     <button type="button" disabled={!viewer.narrativeContentEnabled||!isOwner} onClick={()=>setActiveQuickFilter('npc')} className={pillClass(activeQuickFilter==='npc')}>
      <IdentificationBadgeIcon className="h-3.5 w-3.5"/> PNG
     </button>
     <button type="button" disabled={!viewer.narrativeContentEnabled||!isOwner} onClick={()=>setActiveQuickFilter('monster')} className={pillClass(activeQuickFilter==='monster')}>
      <Skull className="h-3.5 w-3.5"/> Mostri
     </button>
    </div>
   </div>}
  </div>

   <div className="aruba-campaign-body flex flex-1 flex-col gap-6 p-8 pt-1 max-[600px]:px-2">
   {loading&&!loaded?<div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-[var(--dash-muted)]" aria-label="Caricamento home campagna"/></div>:
      <div className="aruba-campaign-body-grid grid w-full grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
     <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] p-3">
       {gmRow?.avatarUrl?<img src={gmRow.avatarUrl} alt="" data-campaign-gm-avatar
        className="h-9 w-9 shrink-0 rounded-full object-cover"/>:
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--dash-accent)] text-sm font-semibold text-[var(--dash-text-strong)]">
         {gmInitial}
        </span>}
       <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <span className="break-words text-sm font-medium text-[var(--dash-text-strong)]">{gmDisplayName}</span>
        <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--dash-accent)] bg-[var(--dash-accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--dash-accent-2)]">
         GM
        </span>
       </div>
      </div>
     </div>

     <div className="flex flex-col gap-3">
      {error&&<p role="alert" className="rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-4 py-3 text-xs text-[var(--dash-muted)]">
       {error}
      </p>}
       {!error&&<div ref={foldersContainerRef} className="aruba-campaign-entity-grid grid min-w-0 content-start gap-4">
       {(activeQuickFilter==='all'||activeQuickFilter==='pg')&&<>
         <FolderSectionHeader icon={Users} label="Personaggi" isOwner={isOwner}/>
         {gmCharacters.map(character=>characterCard(character,campaign.ownerId))}
         {playerRows.map(row=>row.characters.length>0?
          row.characters.map(character=>characterCard(character,row.userId)):
          <EntityCard key={row.userId} variant="grid" name={row.displayName}
           nameIndicator={viewer.campaignChatEnabled?<CampaignOnlineIndicator online={onlineIds.has(row.userId)}/>:undefined}
          badge={<span className="inline-flex items-center rounded-full border border-[var(--dash-border-soft)] bg-[var(--dash-surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--dash-muted)]">
           Nessun personaggio
          </span>}/>)}
       </>}

       {activeQuickFilter==='premades'&&<>
        <FolderSectionHeader icon={Package} label="Precompilati" isOwner={isOwner}/>
         {(isOwner?premades:claimable).map(character=>isOwner?characterCard(character):
           <div key={character.id} className="min-w-0"><EntityCard variant="grid" name={character.name}
           polaroidFrameUrl={polaroidFrame}
           polaroidTexturedFrameUrl={polaroidTexture}
           polaroidInfoBackgroundUrl={polaroidNotepad}
            paperDecorationUrl={pgMagnifier}
            pgCoffeeRingUrl={pgCoffeeRing}
            paperDecorationKind="magnifier"
           badge={campaignRulesetBadge(character.ruleset)}
          subtitle={typeof character.sheetData.style==='string'?character.sheetData.style:'Personaggio precompilato'}
          secondaryText={typeof character.sheetData.description==='string'?character.sheetData.description:undefined}
          cornerAction={<button type="button" disabled={claiming!==null} onClick={event=>{event.stopPropagation();void claim(character.id);}}
           className="rounded-lg border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-2 py-1 text-xs font-semibold text-[var(--dash-text-strong)]">
            {claiming===character.id?'Richiesta…':'Richiedi'}</button>}/></div>) }
        {(isOwner?premades:claimable).length===0&&<div className="col-span-2 rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-5 py-8 text-center">
         <Package className="mx-auto mb-3 h-10 w-10 text-[var(--dash-muted)]"/>
         <div className="text-xs uppercase tracking-[0.16em] text-[var(--dash-accent-2)]">Nessun personaggio precompilato disponibile</div>
         <p className="mt-2 text-xs text-[var(--dash-muted)]">
           {isOwner?'Pubblica un PG come precompilato per farlo comparire qui.':'Il Game Master non ha pubblicato altri precompilati richiedibili.'}
         </p>
        </div>}
       </>}

        {showPg&&showNpcs&&categoryDivider}
        {showNpcs&&<>
         {activeQuickFilter==='npc'
          ?<FolderSectionHeader icon={IdentificationBadgeIcon} label="PNG" isOwner={isOwner}
            onCreateFolder={entityFoldersReady?npcSection.handleCreateFolder:undefined}
            disabledReason={npcSection.createDisabledReason}/>
          :<FolderSectionHeader icon={IdentificationBadgeIcon} label="PNG" isOwner={isOwner}/>}
         {activeQuickFilter==='npc'&&entityFoldersReady&&npcSection.folderPath.length>0&&
          <FolderBreadcrumb sectionLabel="PNG" path={npcSection.folderPath} entityType="npc"
           dropTarget={npcSection.dnd.dropTarget} onNavigate={npcSection.setCurrentFolderId}/>}
         {activeQuickFilter==='npc'&&entityFoldersReady
          ?npcSection.renderRows()
          :npcs.map(item=>narrativeCard(item,'npc'))}
        </>}

        {showNpcs&&showMonsters&&categoryDivider}
        {showMonsters&&<>
         {activeQuickFilter==='monster'
          ?<FolderSectionHeader icon={Skull} label="Mostri" isOwner={isOwner}
            onCreateFolder={entityFoldersReady?monsterSection.handleCreateFolder:undefined}
            disabledReason={monsterSection.createDisabledReason}/>
          :<FolderSectionHeader icon={Skull} label="Mostri" isOwner={isOwner}/>}
         {activeQuickFilter==='monster'&&entityFoldersReady&&monsterSection.folderPath.length>0&&
          <FolderBreadcrumb sectionLabel="Mostri" path={monsterSection.folderPath} entityType="monster"
           dropTarget={monsterSection.dnd.dropTarget} onNavigate={monsterSection.setCurrentFolderId}/>}
         {activeQuickFilter==='monster'&&entityFoldersReady
          ?monsterSection.renderRows()
          :monsters.map(item=>narrativeCard(item,'monster'))}
       </>}
      </div>}
     </div>
    </div>}
  </div>
  {!isOwner&&!sessionActive&&<div className="flex flex-col items-center gap-3 px-6 pb-6 text-center"><p className="text-sm text-[var(--dash-muted)]">In attesa che il Game Master avvii la sessione di gioco...</p></div>}
  {([['npcs',npcSection],['monsters',monsterSection]] as const).map(([kind,section])=>
   <div key={kind}>
    {section.iconPickerFolder&&<FolderIconPicker
     selectedIconId={section.iconPickerFolder.icon}
     onSelect={section.selectFolderIcon}
     onClose={section.closeIconPicker}/>}
    {section.deleteFolderTarget&&<ConfirmDialog
     title="Eliminare questa cartella?"
     message={section.deleteFolderCascadeContent
      ?`"${section.deleteFolderTarget.name}" e tutto il suo contenuto verranno eliminati definitivamente. Questa azione non �� reversibile.`
      :`"${section.deleteFolderTarget.name}" verr�� eliminata. Le card al suo interno non vengono eliminate: torneranno semplicemente senza cartella.`}
     confirmLabel={section.deleteFolderCascadeContent?'Elimina tutto':'Elimina'}
     extraContent={section.deleteFolderContents&&(
      <label className="flex items-start gap-2 text-sm">
       <input type="checkbox" checked={section.deleteFolderCascadeContent}
        onChange={event=>section.setDeleteFolderCascadeContent(event.target.checked)}/>
       <span>Elimina anche il contenuto: {section.deleteFolderContents.itemCount} {section.itemLabel}
        {section.deleteFolderContents.folderCount>0&&` e ${section.deleteFolderContents.folderCount} sotto-cartell${section.deleteFolderContents.folderCount===1?'a':'e'}`}
       </span>
      </label>
     )}
     onConfirm={()=>void section.confirmDeleteFolder()}
     onCancel={section.cancelDeleteFolder}/>}
   </div>)}
  {npcSection.renderGhost()}
  {monsterSection.renderGhost()}
 </div>;
}
