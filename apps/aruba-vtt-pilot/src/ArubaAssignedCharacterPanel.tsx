import {useEffect,useRef,useState,type ReactNode} from 'react';
import {SignOutIcon as LogOut} from '@phosphor-icons/react';
import {SectionHeader} from '../../../src/app/components/session/shared/SectionHeader';
import {ArubaSessionSheetRow} from './ArubaSessionSheetRow';
import {ArubaSessionSheetPortrait} from './ArubaSessionSheetPortrait';
import {EntityDetailView} from '../../../src/app/components/session/shared/EntityDetailView';
import type {EntityDetailRailSection} from '../../../src/app/components/session/shared/EntityDetailRail';
import {claimAvailableCharacter,listPlayerCharacterClaims,listClaimableCharacters,listJoinedPlayerCampaigns,listMemberPlayerSheets,readClaimedPlayerSheet,readCharacterPortrait,saveClaimedCharacterSheet} from './client.mjs';
import {loadAuthorizedPlayerVisualAssets} from './ArubaPlayerVisualAssets';
import {resolveAuthorizedPlayerMedia} from './player-visual-assets.mjs';
import type {VisualAsset} from './ArubaVisualAssetsStorage';
import type {Character} from '../../../src/types/character';
import {ArubaClaimedCharacterPortrait} from './ArubaClaimedCharacterPortrait';
import {personalCampaignSheet} from './client.mjs';
import {sheetGroupKey,readSheetGroups,writeSheetGroups} from './session-sheet-groups.mjs';
import {dropSessionMapToken} from '../../../src/app/components/session/sessionMapTokenDropStore';
import type {SessionMapTokenVisual} from '../../../src/types/sessionMapToken';
type Campaign={id:string;ownerId:string;name:string};
type Sheet={id:string;campaignId:string;ownerId:string;name:string;status:string;sheetData:Record<string,unknown>;personalOwnerId?:string;personalRevision?:number;canEditPersonal?:boolean;personalCoverUrl?:string};
/** Player session uses the original session rows and EntityDetailView.
 * Member reads are projected; writes require a verified claim or an explicit
 * personal-owner attachment recheck, never an inferred availability flag. */
export function ArubaAssignedCharacterPanel({portraitsEnabled=false,visualAssetsEnabled=false,claimsEnabled=false,fixedCampaignId=null,userId,sidebarWidth=256,sidebarResizeHandle}:{portraitsEnabled?:boolean;visualAssetsEnabled?:boolean;claimsEnabled?:boolean;fixedCampaignId?:string|null;userId:string;sidebarWidth?:number;sidebarResizeHandle?:ReactNode}){
 // Portrait binary is *never* stored in the character sheet JSON.
 // Load only after character authorization and when server advertises media access.
 const [campaigns,setCampaigns]=useState<Campaign[]>([]);
 const [campaignId,setCampaignId]=useState<string|null>(null);
  const [characters,setCharacters]=useState<Sheet[]>([]);
  const [available,setAvailable]=useState<Sheet[]>([]);
  const [availableError,setAvailableError]=useState<string|null>(null);
  const [claiming,setClaiming]=useState(false);
 const [npcs,setNpcs]=useState<Array<{id:string;name:string;description?:string;role?:string;portraitImageUrl?:string;coverImageUrl?:string}>>([]);
 const [monsters,setMonsters]=useState<Array<{id:string;name:string;description?:string;role?:string;portraitImageUrl?:string;coverImageUrl?:string}>>([]);
 const [narrativeOpen,setNarrativeOpen]=useState<{id:string;kind:'npcs'|'monsters'}|null>(null);
 const [editable,setEditable]=useState(false);
  const groupKey=campaignId||fixedCampaignId?sheetGroupKey(userId,campaignId??fixedCampaignId!,'player'):null;
  const [groups,setGroups]=useState(()=>readSheetGroups(window.localStorage,groupKey??''));
  useEffect(()=>{if(groupKey&&campaignId&&campaignId!==fixedCampaignId)setGroups(readSheetGroups(window.localStorage,groupKey));},[groupKey,campaignId,fixedCampaignId]);
  useEffect(()=>{if(groupKey)writeSheetGroups(window.localStorage,groupKey,groups);},[groupKey,groups]);
 const [openId,setOpenId]=useState<string|null>(null);
 const [section,setSection]=useState<EntityDetailRailSection>('scheda');
 const [busy,setBusy]=useState(true);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [verifying,setVerifying]=useState(false);
 const [portrait,setPortrait]=useState<string|null>(null);
 const [portraitLoading,setPortraitLoading]=useState(false);
 const [portraitError,setPortraitError]=useState<string|null>(null);
 const [visualAssets,setVisualAssets]=useState<VisualAsset[]>([]);
  const [claimedCharacterIds,setClaimedCharacterIds]=useState<Set<string>>(new Set());
 const [releasing,setReleasing]=useState(false);
 const [saving,setSaving]=useState(false);
 const saveQueue=useRef<Promise<void>>(Promise.resolve());
  const saveRevision=useRef(0);
  const personalRevisions=useRef(new Map<string,number>());
 const tokenDragCleanup=useRef<(()=>void)|null>(null);
 useEffect(()=>()=>tokenDragCleanup.current?.(),[]);
 // Drag a player-owned/claimed character onto the map, like the original
 // SessionCharactersPanel; the GM validates and creates the token.
 const beginTokenDrag=(visual:SessionMapTokenVisual)=>(event:React.PointerEvent<HTMLSpanElement>)=>{
  if(event.button!==0||verifying||saving||releasing||!campaignId)return;
  event.preventDefault();event.stopPropagation();
  const portrait=event.currentTarget.parentElement?.querySelector('img[src^="data:image/"]');
  const imageLoaded=portrait instanceof HTMLImageElement&&portrait.complete&&portrait.naturalWidth>0;
  const tokenVisual=visual.entityKind==='pg'&&portraitsEnabled&&imageLoaded
   ?{...visual,portraitImageUrl:`/vtt/character-portrait/${visual.entityId}/image?campaignId=${campaignId}`}
   :visual;
  tokenDragCleanup.current?.();
  const panel=event.currentTarget.closest<HTMLElement>('[data-session-slide-over]');
  if(!panel)return;
  const previousPointerEvents=panel.style.pointerEvents;
  const previousOpacity=panel.style.opacity;
  const ghost=document.createElement('div');
  ghost.setAttribute('data-aruba-token-drag-ghost','');
  ghost.textContent=visual.name;
  ghost.style.cssText='position:fixed;z-index:10020;pointer-events:none;padding:8px 12px;border:1px solid var(--dash-accent);border-radius:12px;background:var(--dash-panel);color:var(--dash-text-strong);font-size:12px;box-shadow:0 12px 30px #0008;';
  document.body.appendChild(ghost);
  const move=(point:PointerEvent)=>{ghost.style.left=`${point.clientX+12}px`;ghost.style.top=`${point.clientY+12}px`;};
  move(event.nativeEvent);
  panel.style.pointerEvents='none';panel.style.opacity='0.15';
  const controller=new AbortController();
  const cleanup=()=>{
   controller.abort();panel.style.pointerEvents=previousPointerEvents;
   panel.style.opacity=previousOpacity;ghost.remove();tokenDragCleanup.current=null;
  };
  tokenDragCleanup.current=cleanup;
  window.addEventListener('pointermove',move,{signal:controller.signal});
  window.addEventListener('pointerup',point=>{
   if(point.pointerId===event.pointerId){dropSessionMapToken(tokenVisual,point.clientX,point.clientY);cleanup();}
  },{signal:controller.signal});
  window.addEventListener('pointercancel',point=>{if(point.pointerId===event.pointerId)cleanup();},{signal:controller.signal});
 };
 // Invalidate any pending detail authorization when the campaign changes.
 const revision=useRef(0);
  async function openAssigned(id:string){
   if(!campaignId||verifying)return;
   await saveQueue.current;
   setNarrativeOpen(null);setEditable(false);
  const request=++revision.current;
  setVerifying(true);setError(null);
  try{
   // Reauthorize immediately BEFORE opening even if the list is stale.
     const [sheets,claims]=await Promise.all([listMemberPlayerSheets(fetch,campaignId),claimsEnabled?listPlayerCharacterClaims(fetch,campaignId):Promise.resolve(new Set<string>())]);
    if(request!==revision.current)return;
    const fresh=sheets.characters;
     setCharacters(fresh);setNpcs(sheets.npcs);setMonsters(sheets.monsters);setClaimedCharacterIds(claims);
    if(!fresh.some(c=>c.id===id)){
     setOpenId(null);
     setError('Il personaggio non è più accessibile.');
    }else{
     const personal=fresh.find(c=>c.id===id)?.canEditPersonal===true;
     const full=personal?await personalCampaignSheet(fetch,campaignId,id,undefined):
       claimsEnabled&&claims.has(id)?await readClaimedPlayerSheet(fetch,campaignId,id):null;
     if(request!==revision.current)return;
     setEditable(!!full);
     if(full?.canEditPersonal)personalRevisions.current.set(id,full.personalRevision);
     if(full)setCharacters(items=>items.map(item=>item.id===id?full:item));
     setSection('scheda');setOpenId(id);
    }
  }catch(e){
   if(request===revision.current){
     setCharacters([]);setNpcs([]);setMonsters([]);setOpenId(null);setEditable(false);setPortrait(null);setPortraitError(null);
    setError(e instanceof Error?e.message:'Autorizzazione personaggio non verificata');
   }
  }finally{if(request===revision.current)setVerifying(false);}
 }
 useEffect(()=>{
  let active=true;setBusy(true);
   void listJoinedPlayerCampaigns(fetch).then(rows=>{
    if(active){setCampaigns(rows);setCampaignId(fixedCampaignId&&rows.some(row=>row.id===fixedCampaignId)?fixedCampaignId:fixedCampaignId?null:rows[0]?.id??null);
     if(fixedCampaignId&&!rows.some(row=>row.id===fixedCampaignId))setError('Partecipazione alla campagna non più autorizzata.');}
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Campagne non disponibili');})
   .finally(()=>{if(active)setBusy(false);});
  return()=>{active=false;};
  },[fixedCampaignId]);
 useEffect(()=>{
  let active=true;revision.current++;setVerifying(false);
  setPortrait(null);setPortraitError(null);setPortraitLoading(false);
     setCharacters([]);setNpcs([]);setMonsters([]);setClaimedCharacterIds(new Set());setOpenId(null);setNarrativeOpen(null);setEditable(false);setSection('scheda');
  if(!campaignId)return;
  setLoading(true);setError(null);
     void Promise.all([listMemberPlayerSheets(fetch,campaignId),claimsEnabled?listPlayerCharacterClaims(fetch,campaignId):Promise.resolve(new Set<string>())]).then(([list,claims])=>{
      if(active){setCharacters(list.characters);setNpcs(list.npcs);setMonsters(list.monsters);setClaimedCharacterIds(claims);}
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Schede non disponibili');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
  },[campaignId,claimsEnabled]);
  useEffect(()=>{
   let active=true;
   setAvailable([]);setAvailableError(null);
   if(!campaignId||!claimsEnabled)return;
   const refresh=async()=>{
    try{
     const rows=await listClaimableCharacters(fetch,campaignId);
     if(active){setAvailable(rows);setAvailableError(null);}
    }catch(e){if(active){setAvailable([]);setAvailableError(e instanceof Error?e.message:'Personaggi disponibili non accessibili');}}
   };
   void refresh();
   const focus=()=>{void refresh();};
   window.addEventListener('focus',focus);
   return()=>{active=false;window.removeEventListener('focus',focus);};
  },[campaignId,claimsEnabled]);
  async function claimFromAvailable(id:string){
   if(!campaignId||!claimsEnabled||claiming||saving||verifying)return;
   const activeCampaign=campaignId,request=revision.current;
   setClaiming(true);setAvailableError(null);
   try{
    await saveQueue.current;
    if(request!==revision.current)return;
    const fresh=await listClaimableCharacters(fetch,activeCampaign);
    if(request!==revision.current)return;
    setAvailable(fresh);
    if(!fresh.some(row=>row.id===id))throw Error('Personaggio non più disponibile');
    await claimAvailableCharacter(fetch,id,'claim');
    const [sheets,claims,options]=await Promise.all([
     listMemberPlayerSheets(fetch,activeCampaign),listPlayerCharacterClaims(fetch,activeCampaign),
     listClaimableCharacters(fetch,activeCampaign),
    ]);
    if(request!==revision.current)return;
    setCharacters(sheets.characters);setNpcs(sheets.npcs);setMonsters(sheets.monsters);
    setClaimedCharacterIds(claims);setAvailable(options);
   }catch(e){if(request===revision.current){setAvailable([]);setAvailableError(e instanceof Error?e.message:'Impossibile reclamare il personaggio');}}
   finally{setClaiming(false);}
  }
 async function releaseClaim(characterId:string){
   if(!campaignId||!claimsEnabled||releasing||!claimedCharacterIds.has(characterId))return;
  setReleasing(true);setError(null);
  try{
   await saveQueue.current;
   await claimAvailableCharacter(fetch,characterId,'release');
      const [fresh,claims,options]=await Promise.all([listMemberPlayerSheets(fetch,campaignId),
       listPlayerCharacterClaims(fetch,campaignId),listClaimableCharacters(fetch,campaignId)]);
      setCharacters(fresh.characters);setNpcs(fresh.npcs);setMonsters(fresh.monsters);setClaimedCharacterIds(claims);setEditable(false);
     setAvailable(options);setAvailableError(null);
    if(openId===characterId)setOpenId(null);
  }catch(e){setError(e instanceof Error?e.message:'Rilascio personaggio non riuscito');}
  finally{setReleasing(false);}
 }
 // A tab returning to the foreground must not keep showing a revoked sheet.
 // Do not poll user data or silently grant rights based on stale browser state.
 useEffect(()=>{
  if(!campaignId)return;
  let active=true;
  async function verifyOnReturn(){
    const request=++revision.current;
    setEditable(false);
    setCharacters([]);setNpcs([]);setMonsters([]);
   try{
       const [fresh,claims]=await Promise.all([listMemberPlayerSheets(fetch,campaignId),claimsEnabled?listPlayerCharacterClaims(fetch,campaignId):Promise.resolve(new Set<string>())]);
      if(!active||request!==revision.current)return;
       setCharacters(fresh.characters);setNpcs(fresh.npcs);setMonsters(fresh.monsters);setClaimedCharacterIds(claims);
      if(narrativeOpen&&!fresh[narrativeOpen.kind].some(c=>c.id===narrativeOpen.id))setNarrativeOpen(null);
     if(openId&&!fresh.characters.some(c=>c.id===openId)){
     setPortrait(null);setPortraitError(null);
     setOpenId(null);
      setError('La scheda non è più accessibile.');
     }
     if(openId&&fresh.characters.some(c=>c.id===openId)){
      await saveQueue.current;
      const personal=fresh.characters.find(c=>c.id===openId)?.canEditPersonal===true;
      const full=personal?await personalCampaignSheet(fetch,campaignId,openId,undefined):
        claimsEnabled&&claims.has(openId)?await readClaimedPlayerSheet(fetch,campaignId,openId):null;
      if(!active||request!==revision.current)return;
      setEditable(!!full);
      if(full?.canEditPersonal)personalRevisions.current.set(openId,full.personalRevision);
      if(full)setCharacters(items=>items.map(item=>item.id===openId?full:item));
     }
   }catch(e){
    if(!active||request!==revision.current)return;
     setCharacters([]);setNpcs([]);setMonsters([]);setOpenId(null);setEditable(false);setNarrativeOpen(null);
    setError(e instanceof Error?e.message:'Autorizzazione personaggio non verificata');
   }
  }
  const focus=()=>{void verifyOnReturn();};
  const visible=()=>{if(document.visibilityState==='visible')focus();};
  window.addEventListener('focus',focus);
  document.addEventListener('visibilitychange',visible);
  return()=>{active=false;window.removeEventListener('focus',focus);
   document.removeEventListener('visibilitychange',visible);};
   },[campaignId,openId,narrativeOpen?.id,claimsEnabled]);
 const selected=characters.find(c=>c.id===openId)??null;
 // No player media GET before a confirmed active character assignment.
 // Abort stale responses on campaign switch, revocation, close or unmount.
 useEffect(()=>{
  let live=true;
  setPortrait(null);setPortraitError(null);setPortraitLoading(false);
  if(!selected||!campaignId||!portraitsEnabled)return;
  setPortraitLoading(true);
  void readCharacterPortrait(fetch,campaignId,selected.id)
   .then(img=>{if(live)setPortrait(img);})
   .catch(e=>{if(live){setPortrait(null);
    setPortraitError(e instanceof Error?e.message:'Immagine non disponibile');}})
   .finally(()=>{if(live)setPortraitLoading(false);});
  return()=>{live=false;};
 },[campaignId,selected?.id,portraitsEnabled]);
 // Metadata is fetched only AFTER the assignment recheck above. Fail-soft:
 // missing assets leave frames/cover empty, never fall back to legacy URLs.
 useEffect(()=>{
  let live=true;
  setVisualAssets([]);
  if(!selected||!campaignId||!visualAssetsEnabled)return;
  void loadAuthorizedPlayerVisualAssets(campaignId)
   .then(items=>{if(live)setVisualAssets(items);})
   .catch(()=>{if(live)setVisualAssets([]);});
  return()=>{live=false;};
 },[campaignId,selected?.id,visualAssetsEnabled]);
 const media=selected?resolveAuthorizedPlayerMedia(selected.sheetData,campaignId,visualAssets):null;
 const original=selected?({
  ...selected.sheetData,id:selected.id,name:selected.name,
  // Explicitly discard legacy Supabase URLs and source crop fields. Only
  // PostgreSQL-authorized portrait and referenced visual assets may reach
  // EntityDetailView/Token.
  portraitImageUrl:portrait??undefined,
  portraitSourceImageUrl:undefined,portraitCropArea:null,
   coverImageUrl:selected.personalCoverUrl??media?.coverImageUrl,
  portraitFrameAssetId:media?.portraitFrameAssetId??null,
  coverFrameAssetId:media?.coverFrameAssetId??null,
   player:'',notes:editable?String(selected.sheetData.notes??''):'',
  } as Character):null;
 function updateClaimed(next:Character){
    if(!selected||!editable||!selected.canEditPersonal&&!claimedCharacterIds.has(selected.id)||releasing)return;
  const characterId=selected.id,campaign=selected.campaignId,ownerId=selected.ownerId;
  const currentRevision=++saveRevision.current;
  setCharacters(items=>items.map(item=>item.id===characterId?{...item,name:next.name,sheetData:next as unknown as Record<string,unknown>}:item));
  setSaving(true);setError(null);
  saveQueue.current=saveQueue.current.catch(()=>{}).then(async()=>{
   let saved;
   if(selected.canEditPersonal){
    const {id,player,notes,portraitImageUrl,portraitSourceImageUrl,coverImageUrl,...sheetData}=next as Character&{player?:string;notes?:string};
    saved=await personalCampaignSheet(fetch,campaign,characterId,{
     revision:personalRevisions.current.get(characterId)??selected.personalRevision,name:next.name,sheetData,
    });
    personalRevisions.current.set(characterId,saved.personalRevision);
   }else saved=await saveClaimedCharacterSheet(fetch,campaign,characterId,next,ownerId);
   setCharacters(items=>items.map(item=>item.id===characterId?saved:item));
  }).catch(e=>{if(currentRevision===saveRevision.current)setError(e instanceof Error?e.message:'Salvataggio non riuscito');})
   .finally(()=>{if(currentRevision===saveRevision.current)setSaving(false);});
 }
   return <section className="aruba-session-sheets-split" data-session-sheets-split data-player-sheets
    style={{gridTemplateColumns:`${sidebarWidth}px minmax(0, 1fr)`}} aria-label="Schede della campagna">
    <aside className="aruba-session-character-list" aria-label="Lista schede della campagna">
  {saving&&<p role="status">Salvataggio scheda…</p>}
  {busy&&<p role="status">Caricamento campagne…</p>}
  {error&&<p role="alert">{error}</p>}
  {!busy&&!error&&campaigns.length===0&&<p className="muted">Non partecipi ancora a campagne abilitate.</p>}
   {!fixedCampaignId&&<div aria-label="Campagne a cui partecipo">
    {campaigns.map(c=><button key={c.id} type="button" className="aruba-player-campaign-button"
     aria-pressed={campaignId===c.id} onClick={()=>setCampaignId(c.id)}>{c.name}</button>)}
   </div>}
   {(loading||verifying)&&<p role="status">{verifying?'Verifica autorizzazione…':'Caricamento schede…'}</p>}
   {!loading&&!error&&campaignId&&characters.length+npcs.length+monsters.length===0&&<p className="muted">Nessuna scheda visibile in questa campagna.</p>}
   <SectionHeader title="Personaggi" count={characters.length} isOpen={groups.pg}
    onToggle={()=>setGroups(g=>({...g,pg:!g.pg}))}/>
    {groups.pg&&!loading&&!error&&<div className="space-y-1 px-2 pb-2">
    {characters.map(c=>{const canDrag=c.canEditPersonal===true||(claimsEnabled&&claimedCharacterIds.has(c.id));return <div key={c.id} data-player-character-id={c.id}>
       <ArubaSessionSheetRow name={c.name} disabled={verifying||saving} menuOpensRow={false}
       selected={!narrativeOpen&&openId===c.id} label={'Apri scheda di '+c.name}
       onTokenPointerDown={canDrag?beginTokenDrag({entityKind:'pg',entityId:c.id,name:c.name,ownerProfileId:userId}):undefined}
       onOpen={()=>void openAssigned(c.id)}
       subtitle={[c.sheetData.style,c.sheetData.viaggio].filter(Boolean).join(' · ')}
        menuItems={claimsEnabled&&claimedCharacterIds.has(c.id)?[{
        key:'release',icon:<LogOut className="h-4 w-4"/>,label:releasing?'Rilascio…':'Rilascia al GM',
        disabled:releasing||saving,onClick:()=>void releaseClaim(c.id),
       }]:undefined}
       portrait={campaignId?<ArubaSessionSheetPortrait campaignId={campaignId}
        characterId={c.id} name={c.name} enabled={portraitsEnabled}/>:undefined}/>
   </div>;})}
    </div>}
    {campaignId&&<div data-player-available-characters>
     <SectionHeader title="PRECOMPILATI" count={available.length} isOpen={groups.available}
      onToggle={()=>setGroups(g=>({...g,available:!g.available}))}/>
     {availableError&&<p role="alert">{availableError}</p>}
     {groups.available&&!loading&&!error&&!availableError&&<div className="space-y-1 px-2 pb-2">
       {available.map(c=><div key={c.id} className="flex min-w-0 items-center gap-3 rounded-xl px-3 py-2">
        <div className="relative h-9 w-9 shrink-0 overflow-visible rounded-md bg-[var(--dash-input)]">
         <ArubaSessionSheetPortrait campaignId={campaignId} characterId={c.id}
          name={c.name} enabled={portraitsEnabled}/>
        </div>
        <div className="min-w-0 flex-1">
         <div className="truncate text-sm font-medium text-[var(--dash-text-strong)]">{c.name}</div>
         <div className="truncate text-xs text-[var(--dash-muted)]">
          {[c.sheetData.style,c.sheetData.viaggio].filter(Boolean).join(' · ')}
         </div>
        </div>
        <button type="button" disabled={claiming||verifying||saving}
         aria-label={'Reclama '+c.name} onClick={()=>void claimFromAvailable(c.id)}
         className="shrink-0 rounded border border-[var(--dash-border)] px-2 py-1 text-xs disabled:opacity-50">
        Reclama
       </button>
      </div>)}
       {!available.length&&<p className="px-3 py-2 text-xs text-[var(--dash-muted)]">
        Nessun precompilato disponibile.
       </p>}
     </div>}
    </div>}
   {!loading&&!error&&(['npcs','monsters'] as const).map(kind=>
     <div key={kind}><SectionHeader title={kind==='npcs'?'PNG':'Mostri'}
      count={(kind==='npcs'?npcs:monsters).length} isOpen={groups[kind]}
      onToggle={()=>setGroups(g=>({...g,[kind]:!g[kind]}))}/>
      {groups[kind]&&<div className="space-y-1 px-2 pb-2">{(kind==='npcs'?npcs:monsters).map(item=><ArubaSessionSheetRow
       key={item.id} name={item.name} subtitle={kind==='npcs'?item.role||'PNG':'Mostro'}
       label={'Apri scheda di '+item.name} disabled={verifying||saving}
       selected={narrativeOpen?.kind===kind&&narrativeOpen.id===item.id}
       portrait={campaignId?<ArubaSessionSheetPortrait campaignId={campaignId}
        name={item.name} portraitImageUrl={item.portraitImageUrl}/>:undefined}
       onOpen={async()=>{
        if(!campaignId)return;
        await saveQueue.current;setOpenId(null);setEditable(false);
       const request=++revision.current;setVerifying(true);
       try{const fresh=await listMemberPlayerSheets(fetch,campaignId);
        if(request!==revision.current)return;
        setCharacters(fresh.characters);setNpcs(fresh.npcs);setMonsters(fresh.monsters);
        if(fresh[kind].some(row=>row.id===item.id))setNarrativeOpen({kind,id:item.id});
        else setError('La scheda non è più visibile.');
       }catch{if(request===revision.current){setNarrativeOpen(null);setError('Scheda non disponibile');}}
       finally{if(request===revision.current)setVerifying(false);}
       }}/>)}</div>}
     </div>)}
    </aside>
    {sidebarResizeHandle}
    <section className="aruba-session-sheet-content" aria-label="Dettaglio scheda della campagna">
    {!selected&&!narrativeOpen&&<p className="muted">Seleziona una scheda dall'elenco a sinistra.</p>}
   {narrativeOpen&&(()=>{
    const item=(narrativeOpen.kind==='npcs'?npcs:monsters).find(row=>row.id===narrativeOpen.id);
     return item?<div data-session-sheet-detail={narrativeOpen.kind} data-entity-context="player-narrative-detail">
       <EntityDetailView entityType={narrativeOpen.kind==='npcs'?'npc':'monster'}
        entity={{...item,visibleToPlayers:true}} canEdit={false} onUpdate={()=>{}} campaignId={campaignId}
        accessToken={null} isHSC showOwnerRow={false} showRail={false}
        activeSection="scheda" arubaReadOnlyMedia arubaIsolatedNarrative
        arubaNarrativePlacementUnavailable/>
      </div>:null;
    })()}
   {selected&&original&&<div data-session-sheet-detail="pg" data-entity-context="player-assigned-detail">
      <div>
      <div>
      <section aria-label={'Scheda di '+selected.name}>
       {portraitLoading&&<p role="status">Caricamento immagine…</p>}
       {portraitError&&<p role="alert">{portraitError}</p>}
        <EntityDetailView entityType="character" entity={original}
           onUpdate={updateClaimed} canEdit={editable&&(selected.canEditPersonal||claimsEnabled&&claimedCharacterIds.has(selected.id))&&!releasing} campaignId={selected.campaignId}
         accessToken={null} isHSC={true} isDraft={true} arubaReadOnlyMedia={true}
         arubaReadOnlyVisualAssets={visualAssetsEnabled?visualAssets:undefined}
          arubaPortraitEditor={claimsEnabled&&claimedCharacterIds.has(selected.id)&&portraitsEnabled?
          <ArubaClaimedCharacterPortrait campaignId={selected.campaignId} characterId={selected.id} name={selected.name} onSaved={setPortrait}/>:undefined}
        showOwnerRow={false} showRail={false} activeSection={section}/>
      </section>
     </div>
    </div>
   </div>}
    </section>
  </section>;
}
