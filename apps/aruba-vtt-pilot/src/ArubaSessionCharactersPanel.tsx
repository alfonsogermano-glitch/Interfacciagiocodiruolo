import {useCallback,useEffect,useRef,useState} from 'react';
import {CopyIcon as Copy,XIcon as X,FolderPlusIcon as FolderPlus,PencilIcon as Pencil,EyeIcon as Eye,EyeSlashIcon as EyeOff} from '@phosphor-icons/react';
import * as Dialog from '@radix-ui/react-dialog';
import {SlideOverPanel} from '../../../src/app/components/session/SlideOverPanel';
import {listCharacterDrafts,listCharacterAssignments,listArubaNarrativeContent,listOwnedCampaigns,copyCharacterToCampaign} from './client.mjs';
import {sheetGroupKey,readSheetGroups,writeSheetGroups,splitGmSheets} from './session-sheet-groups.mjs';
import {SectionHeader} from '../../../src/app/components/session/shared/SectionHeader';
import {ArubaCharacterDetailPanel} from './ArubaCharacterDetailPanel';
import {ArubaNarrativeDetailPanel} from './ArubaNarrativeDetailPanel';
import {ArubaSessionSheetPortrait,type SheetPortraitFields} from './ArubaSessionSheetPortrait';
import {ArubaSessionSheetRow} from './ArubaSessionSheetRow';
import {dropSessionMapToken} from '../../../src/app/components/session/sessionMapTokenDropStore';
import type {SessionMapTokenVisual} from '../../../src/types/sessionMapToken';
import {clampSheetsPanel,clampSheetsSidebar,readSheetsWidth,SHEETS_PANEL_KEY,SHEETS_SIDEBAR_KEY} from './session-sheets-layout.mjs';
type Selection={kind:'pg'|'npcs'|'monsters';id:string;requestId?:number};
type CharacterEntry={
 id:string;campaignId:string;ownerId:string;name:string;
 status:'draft'|'active';sheetData:Record<string,unknown>;personalOwnerId?:string;personalOwnerDisplayName?:string;
};
/** Session's Schede panel: Aruba-backed list, original SlideOverPanel and
 * original EntityDetailView via ArubaCharacterDetailPanel on selection.
 * Narrative entries come from the authorized campaign API, not the quarantined
 * global/historical catalog. Failed groups remain visibly distinct from empty. */
export function ArubaSessionCharactersPanel({campaignId,ownerId,ownerDisplayName,initialSelection,onClose,narrativeEnabled=false,
  ruleset='hsc',notesEnabled=false,narrativeNotesEnabled=false,portraitsEnabled=false,visualAssetsEnabled=false,onChanged=()=>{},registerPanelGuard,copyEnabled=false}:{
 campaignId:string;ownerId:string;ownerDisplayName?:string;initialSelection?:Selection|null;
 onClose:()=>void;
 narrativeEnabled?:boolean;ruleset?:string;notesEnabled?:boolean;narrativeNotesEnabled?:boolean;
 portraitsEnabled?:boolean;visualAssetsEnabled?:boolean;onChanged?:()=>void;
  registerPanelGuard?:(guard:(()=>Promise<void>)|null)=>void;
  copyEnabled?:boolean;
}){
  const [characters,setCharacters]=useState<CharacterEntry[]>([]);
  const [assignments,setAssignments]=useState<Map<string,string>|null>(null);
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState<string|null>(null);
 const [retry,setRetry]=useState(0);
  const [loadedKey,setLoadedKey]=useState('');
   const [npcs,setNpcs]=useState<({id:string;name?:string;title?:string;role?:string;visibleToPlayers?:boolean}&SheetPortraitFields)[]>([]);
   const [monsters,setMonsters]=useState<({id:string;name?:string;title?:string;role?:string;visibleToPlayers?:boolean}&SheetPortraitFields)[]>([]);
  const [narrativeError,setNarrativeError]=useState<string|null>(null);
  const [narrativeBusy,setNarrativeBusy]=useState(false);
    const groupKey=sheetGroupKey(ownerId,campaignId,'gm');
    const [groups,setGroups]=useState(()=>readSheetGroups(window.localStorage,groupKey));
    useEffect(()=>{setGroups(readSheetGroups(window.localStorage,groupKey));},[groupKey]);
    useEffect(()=>{writeSheetGroups(window.localStorage,groupKey,groups);},[groupKey,groups]);
    const split=assignments?splitGmSheets(characters,assignments):{active:[],available:[]};
   const [selected,setSelected]=useState<Selection|null>(null);
   const [transitionError,setTransitionError]=useState<string|null>(null);
   const [switching,setSwitching]=useState(false);
   const [copyDialogOpen,setCopyDialogOpen]=useState(false);
   const [copyTargetId,setCopyTargetId]=useState<string|null>(null);
   const [copyCampaigns,setCopyCampaigns]=useState<{id:string;name:string;ruleset:string}[]>([]);
   const [isCopying,setIsCopying]=useState(false);
    const [actionError,setActionError]=useState<string|null>(null);
    const [copySource,setCopySource]=useState<CharacterEntry|null>(null);
    const [copyLoading,setCopyLoading]=useState(false);
    const [copyLoadError,setCopyLoadError]=useState<string|null>(null);
    const [copyLoadRetry,setCopyLoadRetry]=useState(0);
    const copyBusy=useRef(false);
    const [narrativeAction,setNarrativeAction]=useState<{
     kind:'pg'|'npcs'|'monsters';entityId:string;action:'rename'|'visibility';requestId:number;
    }|null>(null);
    const narrativeActionId=useRef(0);
   const leaveGuard=useRef<(()=>Promise<void>)|null>(null);
     const switchingRef=useRef(false);
     const transitionFinished=useRef<Promise<void>>(Promise.resolve());
    const [panelWidth,setPanelWidth]=useState(()=>clampSheetsPanel(
     readSheetsWidth(()=>window.localStorage,SHEETS_PANEL_KEY,1024),window.innerWidth));
    const [sidebarWidth,setSidebarWidth]=useState(()=>clampSheetsSidebar(
     readSheetsWidth(()=>window.localStorage,SHEETS_SIDEBAR_KEY,256),panelWidth));
  const resize=useRef<{target:'panel'|'sidebar';x:number;width:number}|null>(null);
  const tokenDragCleanup=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>tokenDragCleanup.current?.(),[]);
  const beginTokenDrag=(visual:SessionMapTokenVisual)=>(event:React.PointerEvent<HTMLSpanElement>)=>{
   if(event.button!==0||switching)return;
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
   const move=(point:PointerEvent)=>{
    ghost.style.left=`${point.clientX+12}px`;ghost.style.top=`${point.clientY+12}px`;
   };
   move(event.nativeEvent);
   panel.style.pointerEvents='none';
   panel.style.opacity='0.15';
   const controller=new AbortController();
   const cleanup=()=>{
    controller.abort();panel.style.pointerEvents=previousPointerEvents;
    panel.style.opacity=previousOpacity;ghost.remove();
    tokenDragCleanup.current=null;
   };
   tokenDragCleanup.current=cleanup;
   window.addEventListener('pointermove',move,{signal:controller.signal});
   window.addEventListener('pointerup',point=>{
    if(point.pointerId===event.pointerId){
     dropSessionMapToken(tokenVisual,point.clientX,point.clientY);
     cleanup();
    }
   },{signal:controller.signal});
   window.addEventListener('pointercancel',point=>{
    if(point.pointerId===event.pointerId)cleanup();
   },{signal:controller.signal});
  };
    useEffect(()=>{
     const handle=()=>setPanelWidth(width=>clampSheetsPanel(width,window.innerWidth));
     window.addEventListener('resize',handle);return()=>window.removeEventListener('resize',handle);
    },[]);
    useEffect(()=>{
     setSidebarWidth(width=>clampSheetsSidebar(width,panelWidth));
     try{window.localStorage.setItem(SHEETS_PANEL_KEY,String(panelWidth));}catch{}
    },[panelWidth]);
    useEffect(()=>{try{window.localStorage.setItem(SHEETS_SIDEBAR_KEY,String(sidebarWidth));}catch{}},[sidebarWidth]);
    const resizeHandle=(target:'panel'|'sidebar')=>({
     role:'separator',tabIndex:0,'aria-orientation':'vertical' as const,
     'aria-label':target==='panel'?'Larghezza pannello Schede':'Larghezza elenco schede',
     'aria-valuenow':Math.round(target==='panel'?panelWidth:sidebarWidth),
     onPointerDown:(event:React.PointerEvent<HTMLDivElement>)=>{
      if(event.button!==0)return;
      event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
      resize.current={target,x:event.clientX,width:target==='panel'?panelWidth:sidebarWidth};
     },
     onPointerMove:(event:React.PointerEvent<HTMLDivElement>)=>{
      const state=resize.current;if(!state||state.target!==target)return;
      if(target==='panel')setPanelWidth(clampSheetsPanel(state.width+state.x-event.clientX,window.innerWidth));
      else setSidebarWidth(clampSheetsSidebar(state.width+event.clientX-state.x,panelWidth));
     },
     onPointerUp:()=>{resize.current=null;},onPointerCancel:()=>{resize.current=null;},
     onLostPointerCapture:()=>{resize.current=null;},
     onKeyDown:(event:React.KeyboardEvent<HTMLDivElement>)=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();const delta=event.key==='ArrowRight'?16:-16;
      if(target==='panel')setPanelWidth(width=>clampSheetsPanel(width-delta,window.innerWidth));
      else setSidebarWidth(width=>clampSheetsSidebar(width+delta,panelWidth));
     },
    });
   const initialRequest=useRef('');
   const registerLeaveGuard=useCallback((guard:(()=>Promise<void>)|null)=>{leaveGuard.current=guard;},[]);
   useEffect(()=>{
    registerPanelGuard?.(async()=>{await leaveGuard.current?.();});
    return ()=>registerPanelGuard?.(null);
   },[registerPanelGuard]);
   async function transition(next:Selection|null,close=false){
     if(switchingRef.current)return false;
     let finish!:()=>void;
     transitionFinished.current=new Promise<void>(resolve=>{finish=resolve;});
    switchingRef.current=true;setSwitching(true);setTransitionError(null);
    try{
     await leaveGuard.current?.();
       setNarrativeAction(null);
       if(close)onClose();else setSelected(next);
      return true;
    }catch{
      setTransitionError('Salvataggio non confermato: la scheda resta aperta. Verifica le modifiche prima di cambiare selezione.');
      return false;
     }finally{switchingRef.current=false;setSwitching(false);finish();}
   }
 const handleConfirmCopy=async()=>{
    if(!copyEnabled||!copySource||!copyTargetId||copyBusy.current||
    !copyCampaigns.some(c=>c.id===copyTargetId))return;
   copyBusy.current=true;
  setIsCopying(true);setActionError(null);
  try{
    await leaveGuard.current?.();
    await copyCharacterToCampaign(fetch,copySource.id,copyTargetId,ownerId);
    setCopyDialogOpen(false);setCopyTargetId(null);
    onChanged();
  }catch(e){
   setActionError(e instanceof Error?e.message:'Impossibile copiare il personaggio nella campagna di destinazione');
  }finally{
    setIsCopying(false);
    copyBusy.current=false;
  }
 };
  const openCopyDialog=(source?:CharacterEntry)=>{
   const row=source??characters.find(c=>selected?.kind==='pg'&&c.id===selected.id);
    if(!copyEnabled||!row||copyBusy.current)return;
   setCopySource(row);setCopyDialogOpen(true);setCopyTargetId(null);setActionError(null);
  };
  const closeCopyDialog=()=>{
   if(copyBusy.current)return;
   setCopyDialogOpen(false);setCopyTargetId(null);
  };
 useEffect(()=>{
  let active=true;
  if(!copyDialogOpen)return;
   setCopyCampaigns([]);
   setCopyLoading(true);setCopyLoadError(null);
  void listOwnedCampaigns(fetch,ownerId).then(list=>{
   if(!active)return;
   setCopyCampaigns(list.filter(c=>c.ruleset===ruleset&&c.id!==campaignId));
   }).catch(e=>{if(active)setCopyLoadError(e instanceof Error?e.message:'Caricamento campagne non riuscito');})
    .finally(()=>{if(active)setCopyLoading(false);});
  return()=>{active=false;};
  },[copyDialogOpen,ownerId,ruleset,campaignId,copyLoadRetry]);
 const requestKey=campaignId+':'+ownerId+':'+retry;
 useEffect(()=>{
  let active=true;
   setBusy(true);setError(null);setCharacters([]);setAssignments(null);setLoadedKey('');
   void Promise.all([listCharacterDrafts(fetch,campaignId,ownerId),listCharacterAssignments(fetch,campaignId)])
    .then(([list,links])=>{if(active){
     const activeRows=list.filter(c=>c.status==='active');
     if([...links.keys()].some(id=>!activeRows.some(c=>c.id===id)))
      throw Error('Assegnazioni e schede non allineate');
     setCharacters(activeRows);setAssignments(links);setLoadedKey(requestKey);
    }})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:'Impossibile caricare le schede');})
   .finally(()=>{if(active)setBusy(false);});
  return()=>{active=false;};
  },[campaignId,ownerId,retry]);
  useEffect(()=>{
   let active=true;
   setNpcs([]);setMonsters([]);setNarrativeError(null);setNarrativeBusy(narrativeEnabled);
   if(!narrativeEnabled)return;
   void Promise.all([
    listArubaNarrativeContent(fetch,campaignId,'npcs'),
    listArubaNarrativeContent(fetch,campaignId,'monsters'),
   ]).then(([png,mostri])=>{if(active){setNpcs(png);setMonsters(mostri);}})
    .catch(e=>{if(active)setNarrativeError(e instanceof Error?e.message:'Impossibile caricare PNG e Mostri');})
    .finally(()=>{if(active)setNarrativeBusy(false);});
   return()=>{active=false;};
   },[campaignId,ownerId,narrativeEnabled,retry]);
   useEffect(()=>{
    if(initialSelection){
     const key=initialSelection.kind+':'+initialSelection.id+':'+(initialSelection.requestId??'');
     const list=initialSelection.kind==='pg'?characters:initialSelection.kind==='npcs'?npcs:monsters;
     if(initialRequest.current!==key&&list.some(row=>row.id===initialSelection.id)){
      initialRequest.current=key;void transition(initialSelection);
     }
    }else if(!selected&&!busy&&!error&&loadedKey===requestKey){
      const first=split.active[0]?{kind:'pg' as const,id:split.active[0].id}:
       npcs[0]?{kind:'npcs' as const,id:npcs[0].id}:
       monsters[0]?{kind:'monsters' as const,id:monsters[0].id}:
       split.available[0]&&groups.available?{kind:'pg' as const,id:split.available[0].id}:null;
     if(first)setSelected(first);
    }
     },[initialSelection,characters,assignments,npcs,monsters,busy,error,loadedKey,requestKey,selected,groups.available]);
  const runNarrativeAction=async(kind:'pg'|'npcs'|'monsters',entityId:string,action:'rename'|'visibility')=>{
   await transitionFinished.current;
   if(await transition({kind,id:entityId}))
    setNarrativeAction({kind,entityId,action,requestId:++narrativeActionId.current});
  };
  return <section className="aruba-session-characters-host" aria-label="Schede della sessione">
    <SlideOverPanel isOpen onClose={()=>{if(copyDialogOpen)closeCopyDialog();else void transition(null,true);}} widthClassName="max-w-none"
    rightOffset="5rem" panelWidth={panelWidth}
    leftResizeHandle={<div className="aruba-session-panel-resize" {...resizeHandle('panel')}/>}>
     <div className="aruba-session-sheets-split" data-session-sheets-split data-campaign-id={campaignId}
      style={{gridTemplateColumns:`${sidebarWidth}px minmax(0,1fr)`}}>
    <aside className="aruba-session-character-list" aria-label="Lista schede della campagna">
      <SectionHeader title="Personaggi" count={split.active.length} isOpen={groups.pg}
      onToggle={()=>setGroups(g=>({...g,pg:!g.pg}))}/>
    {(busy||loadedKey!==requestKey&&!error)&&<p role="status">Caricamento schede…</p>}
    {error&&<div role="alert" className="error"><p>{error}</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Riprova caricamento schede</button></div>}
     {!busy&&!error&&loadedKey===requestKey&&!characters.length&&<p>Nessun personaggio nella campagna.</p>}
      {groups.pg&&!busy&&!error&&loadedKey===requestKey&&<div className="space-y-1 px-2 pb-2">{split.active.map(c=>
       <ArubaSessionSheetRow key={c.id} disabled={switching} name={c.name}
        onTokenPointerDown={beginTokenDrag({entityKind:'pg',entityId:c.id,name:c.name,
         ownerProfileId:c.personalOwnerId??c.ownerId})}
       subtitle={c.personalOwnerDisplayName||ownerDisplayName||(typeof c.sheetData.player==='string'?c.sheetData.player:'')||(typeof c.sheetData.style==='string'?c.sheetData.style:'')}
       selected={selected?.kind==='pg'&&selected.id===c.id}
        onOpen={()=>void transition({kind:'pg',id:c.id})} label={'Apri scheda di '+c.name}
        menuItems={c.personalOwnerId?undefined:[
         {key:'rename',icon:<Pencil className="h-4 w-4"/>,label:'Rinomina',
          onClick:()=>void runNarrativeAction('pg',c.id,'rename')},
         {key:'copy',icon:<Copy className="h-4 w-4"/>,label:"Copia in un'altra campagna",
          disabled:!copyEnabled,tooltip:copyEnabled?undefined:'Servizio copia non ancora disponibile',
          onClick:()=>openCopyDialog(c)},
        ]}
       portrait={<ArubaSessionSheetPortrait campaignId={campaignId} characterId={c.id} name={c.name} enabled={portraitsEnabled}/>}/>
       )}</div>}
      {!busy&&!error&&loadedKey===requestKey&&<div data-session-sheets-available>
       <SectionHeader title="PRECOMPILATI" count={split.available.length} isOpen={groups.available}
        onToggle={()=>setGroups(g=>({...g,available:!g.available}))}/>
       {groups.available&&<div className="space-y-1 px-2 pb-2">{split.available.map(c=>
         <ArubaSessionSheetRow key={c.id} disabled={switching} name={c.name}
          onTokenPointerDown={beginTokenDrag({entityKind:'pg',entityId:c.id,name:c.name,
           ownerProfileId:c.personalOwnerId??c.ownerId})}
         subtitle={typeof c.sheetData.style==='string'?c.sheetData.style:''}
         selected={selected?.kind==='pg'&&selected.id===c.id}
         onOpen={()=>void transition({kind:'pg',id:c.id})} label={'Apri scheda di '+c.name}
         menuItems={[
          {key:'rename',icon:<Pencil className="h-4 w-4"/>,label:'Rinomina',
           onClick:()=>void runNarrativeAction('pg',c.id,'rename')},
          {key:'copy',icon:<Copy className="h-4 w-4"/>,label:"Copia in un'altra campagna",
           disabled:!copyEnabled,tooltip:copyEnabled?undefined:'Servizio copia non ancora disponibile',
           onClick:()=>openCopyDialog(c)},
         ]}
         portrait={<ArubaSessionSheetPortrait campaignId={campaignId} characterId={c.id} name={c.name} enabled={portraitsEnabled}/>}/>
       )}</div>}
      </div>}
     {narrativeEnabled&&<>
      {narrativeBusy&&<p role="status">Caricamento PNG e Mostri…</p>}
      {narrativeError&&<p role="alert" className="error">{narrativeError}</p>}
      {(['npcs','monsters'] as const).map(kind=>{
       const entries=kind==='npcs'?npcs:monsters;
       const label=kind==='npcs'?'PNG':'Mostri';
       return <div key={kind}>
        <SectionHeader title={label} count={entries.length} isOpen={groups[kind]}
         extraAction={groups[kind]?<button type="button" disabled aria-disabled="true" aria-label={'Nuova cartella '+(kind==='npcs'?'PNG':'Mostri')} title={'Cartelle '+(kind==='npcs'?'PNG':'Mostri')+' non ancora disponibili su Aruba'} className="flex shrink-0 cursor-not-allowed items-center rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] p-1.5 text-[var(--dash-muted)] disabled:opacity-40"><FolderPlus className="h-3.5 w-3.5"/></button>:undefined}
         onToggle={()=>setGroups(g=>({...g,[kind]:!g[kind]}))}/>
        {groups[kind]&&<div className="space-y-1 px-2 pb-2">{entries.map(entry=>
          <ArubaSessionSheetRow key={entry.id} disabled={switching} name={entry.name||entry.title||'Senza nome'}
           onTokenPointerDown={beginTokenDrag({entityKind:kind==='npcs'?'png':'mostro',
            entityId:entry.id,name:entry.name||entry.title||'Senza nome',
            portraitImageUrl:entry.portraitImageUrl,
            portraitSourceImageUrl:entry.portraitSourceImageUrl,
            portraitCropArea:entry.portraitCropArea,
            hiddenFromPlayers:!entry.visibleToPlayers,ownerProfileId:ownerId})}
          subtitle={kind==='npcs'?entry.role||'PNG':'Mostro'}
          hiddenFromPlayers={!entry.visibleToPlayers}
          selected={selected?.kind===kind&&selected.id===entry.id}
          onOpen={()=>void transition({kind,id:entry.id})}
           label={'Apri scheda '+(kind==='npcs'?'PNG':'Mostro')+' di '+(entry.name||entry.title||'Senza nome')}
           menuItems={[
            {key:'rename',icon:<Pencil className="h-4 w-4"/>,label:'Rinomina',
             onClick:()=>void runNarrativeAction(kind,entry.id,'rename')},
            {key:'visibility',icon:entry.visibleToPlayers?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4"/>,
             label:entry.visibleToPlayers?'Rendi invisibile ai giocatori':'Rendi visibile ai giocatori',
             onClick:()=>void runNarrativeAction(kind,entry.id,'visibility')},
           ]}
          portrait={<ArubaSessionSheetPortrait {...entry} campaignId={campaignId} name={entry.name||entry.title||'Senza nome'}/>}/>
        )}</div>}
        {groups[kind]&&!narrativeBusy&&!narrativeError&&entries.length===0&&<p className="muted">Nessun {label} nella campagna.</p>}
       </div>;
      })}
     </>}
     </aside>
    <div className="aruba-session-sidebar-resize" style={{left:sidebarWidth-4}} {...resizeHandle('sidebar')}/>
    <section className="aruba-session-sheet-content" aria-label="Dettaglio scheda della campagna">
     {transitionError&&<p role="alert" className="error">{transitionError}</p>}
     {selected?.kind==='pg'&&
      <div className="flex items-center justify-end">
        <button type="button" onClick={()=>openCopyDialog()} disabled={!copyEnabled||isCopying||switching}
         title={copyEnabled?undefined:'Servizio copia non ancora disponibile'}
        className="inline-flex items-center gap-2 rounded-lg border border-[var(--dash-border)] px-4 py-2 text-sm font-medium text-[var(--dash-text)] transition-opacity hover:opacity-80 disabled:opacity-50">
        <Copy className="h-4 w-4 shrink-0"/>Copia in un'altra campagna
       </button>
      </div>
     }
     {!selected?<p className="muted">Seleziona una scheda dall'elenco a sinistra.</p>:
      selected.kind==='pg'?<ArubaCharacterDetailPanel embedded
       key={campaignId+':pg:'+selected.id} characterId={selected.id} campaignId={campaignId}
        ownerId={ownerId} ownerDisplayName={ownerDisplayName} notesEnabled={notesEnabled} portraitsEnabled={portraitsEnabled}
        requestedAction={narrativeAction?.kind==='pg'&&narrativeAction.entityId===selected.id?narrativeAction:undefined}
        onActionConsumed={id=>setNarrativeAction(current=>current?.requestId===id?null:current)}
       visualAssetsEnabled={visualAssetsEnabled} onClose={()=>{}}
       onChanged={saved=>{if(saved)setCharacters(rows=>rows.map(row=>row.id===saved.id?saved:row));onChanged();}}
       onArchived={()=>{setSelected(null);setRetry(n=>n+1);onChanged();}}
       registerLeaveGuard={registerLeaveGuard}/>:
      <ArubaNarrativeDetailPanel embedded key={campaignId+':'+selected.kind+':'+selected.id}
       campaignId={campaignId} kind={selected.kind} entityId={selected.id} requestId={selected.requestId??0}
       isHSC={ruleset==='hsc'} ruleset={ruleset} notesEnabled={narrativeNotesEnabled}
        visualAssetsEnabled={visualAssetsEnabled} onClose={()=>{}} registerLeaveGuard={registerLeaveGuard}
        requestedAction={narrativeAction?.kind===selected.kind&&narrativeAction.entityId===selected.id?narrativeAction:undefined}
        onActionConsumed={id=>setNarrativeAction(current=>current?.requestId===id?null:current)}
       onSaved={saved=>{
        if(selected.kind==='npcs')setNpcs(rows=>rows.map(row=>row.id===saved.id?saved:row));
        else setMonsters(rows=>rows.map(row=>row.id===saved.id?saved:row));
        onChanged();
       }}/>}
      <Dialog.Root open={copyDialogOpen} onOpenChange={open=>{if(!open)closeCopyDialog();}}>
       <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[1100] bg-black/80"/>
        <Dialog.Content onEscapeKeyDown={e=>e.stopPropagation()}
         onPointerDownOutside={e=>{if(isCopying)e.preventDefault();}}
         className="fixed left-1/2 top-1/2 z-[1101] w-[calc(100%_-_2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--dash-border)] bg-[var(--dash-panel)] p-5 text-[var(--dash-text)] shadow-2xl">
         <Dialog.Title className="mb-1 text-base font-semibold">Copia in un'altra campagna</Dialog.Title>
         <Dialog.Description className="mb-4 text-sm opacity-75">
           Scegli dove copiare {copySource?.name}. L'originale resterà qui invariato.
         </Dialog.Description>
         <div className="mb-4 max-h-56 space-y-1 overflow-y-auto">
          {copyLoading?<p role="status">Caricamento campagne…</p>:copyLoadError?
           <div role="alert"><p>{copyLoadError}</p><button type="button" onClick={()=>setCopyLoadRetry(n=>n+1)}>Riprova caricamento campagne</button></div>:
          copyCampaigns.length===0?
           <p className="text-sm text-[var(--dash-text)] opacity-60">
            Nessuna campagna compatibile trovata (stesso regolamento, diversa da quella attiva).
          </p>:
          copyCampaigns.map((c)=>(
            <button key={c.id} type="button" disabled={isCopying} aria-pressed={copyTargetId===c.id} onClick={()=>setCopyTargetId(c.id)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors"
            style={{backgroundColor:copyTargetId===c.id?'var(--dash-border)':'transparent',color:'var(--dash-text)'}}>
            {c.name}
           </button>
          ))}
        </div>
         {actionError&&<p role="alert" className="mb-3 text-xs text-red-300">{actionError}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={isCopying} onClick={closeCopyDialog} className="inline-flex items-center gap-2 rounded-lg border border-[var(--dash-border)] px-4 py-2 text-sm font-medium text-[var(--dash-text)] transition-opacity hover:opacity-80">
          <X className="h-4 w-4 shrink-0" aria-hidden="true"/>
          Annulla
         </button>
          <button type="button" onClick={handleConfirmCopy} disabled={!copyTargetId||isCopying||copyLoading||!!copyLoadError}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-[#f4efe8] transition-opacity"
          style={{backgroundColor:'var(--dash-border)',opacity:!copyTargetId||isCopying?0.5:1}}>
          {isCopying?'Copia in corso...':'Conferma'}
         </button>
        </div>
        </Dialog.Content>
       </Dialog.Portal>
      </Dialog.Root>
    </section>
    </div>
  </SlideOverPanel>
 </section>;
}
