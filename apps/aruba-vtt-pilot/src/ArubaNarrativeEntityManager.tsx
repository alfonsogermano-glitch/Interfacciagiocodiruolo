import {useEffect,useMemo,useRef,useState} from 'react';
import {PlusIcon as Plus,GhostIcon as Ghost,SwordIcon as Swords,MapPinIcon as MapPin,TrashIcon as Trash2} from '@phosphor-icons/react';
import {EntityCard} from '../../../src/app/components/session/shared/EntityCard';
import {EntityFilterToolbar,type SortMode,type ViewMode} from '../../../src/app/components/session/shared/EntityFilterToolbar';
import {EntityPagination,paginateItems} from '../../../src/app/components/session/shared/EntityPagination';
import {EntityKebabMenu} from '../../../src/app/components/session/shared/EntityKebabMenu';
import {EntityDetailView} from '../../../src/app/components/session/shared/EntityDetailView';
import {ConfirmDialog} from '../../../src/app/components/shared/ConfirmDialog';
import {RulesetTag} from '../../../src/app/components/shared/RulesetTag';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';
import {formatCampaignChapterLabel} from '../../../src/services/campaign/campaignChapterLabel';
import {CAMPAIGN_STORAGE_KEYS} from '../../../src/services/campaign/campaignStorageKeys';
import {MONSTER_BASE_CATALOG} from '../../../src/data/monsterBaseCatalog';
import {
 listArubaChapters,listArubaNarrativeContent,listArubaNarrativeLocations,
 saveArubaNarrativeContent,deleteArubaNarrativeContent,
} from './client.mjs';
import {ArubaNarrativeDetailPanel} from './ArubaNarrativeDetailPanel';
import {ArubaNarrativeImageEditor} from './ArubaNarrativeImageEditor';
import {ArubaSheetBoundary} from './ArubaSheetBoundary';
import {createArubaNpcDraft,createArubaMonsterDraft,applyArubaMonsterBase,sortArubaNarrativeItems} from './ArubaNarrativeDrafts.mjs';
import {persistenceKey} from './ArubaChapterPersistenceMode';

type Kind='npcs'|'monsters';
type Item=Record<string,any>&{id:string;campaignId:string;name?:string};
const menuColors={panel:'var(--dash-panel)',border:'var(--dash-border)',text:'var(--dash-text)'};

export function ArubaNarrativeEntityManager({campaignId,campaignName,kind,enabled,initialSelection,ruleset='hsc',ownerId,narrativeNotesEnabled=false,visualAssetsEnabled=false}:{
 campaignId:string;campaignName:string;kind:Kind;enabled:boolean;
 initialSelection?:{id:string;requestId:number}|null;
 ruleset?:string;ownerId?:string;narrativeNotesEnabled?:boolean;visualAssetsEnabled?:boolean;
}){
 const isNpc=kind==='npcs';
 const meta=isNpc?{singular:'PNG',plural:'PNG',Icon:Ghost}:{singular:'Mostro',plural:'Mostri',Icon:Swords};
 const [items,setItems]=useState<Item[]>([]);
 const [chapters,setChapters]=useState<any[]>([]);
 const [chaptersAvailable,setChaptersAvailable]=useState(false);
 const [locations,setLocations]=useState<any[]>([]);
 const [locationsAvailable,setLocationsAvailable]=useState(false);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [draft,setDraft]=useState<Item|null>(null);
 const [deleteTarget,setDeleteTarget]=useState<Item|null>(null);
 const [search,setSearch]=useState('');
 const [sort,setSort]=useState<SortMode>('recent');
 const [viewMode,setViewMode]=useState<ViewMode>('list');
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(12);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [useActiveChapterFilter,setUseActiveChapterFilter]=useState(false);
 const [selectedChapterFilterId,setSelectedChapterFilterId]=useState('all');
 const [includeUnassignedInChapterFilter,setIncludeUnassignedInChapterFilter]=useState(false);
 const [narrativeFilter,setNarrativeFilter]=useState('all');
 const [archiveQuickFilter,setArchiveQuickFilter]=useState<'all'|'campaign'|'unassigned'>('all');
 const [activeChapterId,setActiveChapterId]=useState<string|null>(()=>{
  if(typeof window==='undefined')return null;
  try{return window.localStorage.getItem(persistenceKey(CAMPAIGN_STORAGE_KEYS.activeChapter));}catch{return null;}
 });
 const [baseMonsterId,setBaseMonsterId]=useState('');
 const handledSelection=useRef('');
 const activeChapterTitle=chapters.find(chapter=>chapter.id===activeChapterId)?.title??null;

 useEffect(()=>{
  const sync=()=>{try{setActiveChapterId(window.localStorage.getItem(persistenceKey(CAMPAIGN_STORAGE_KEYS.activeChapter)));}catch{}};
  window.addEventListener('focus',sync);return()=>window.removeEventListener('focus',sync);
 },[]);

 useEffect(()=>{
  let active=true;
  if(!enabled){setLoading(false);setItems([]);return;}
  setLoading(true);setError('');
  const sessionError=(reason:unknown)=>String((reason as Error)?.message??'').startsWith('Sessione scaduta:');
  void Promise.all([
   listArubaNarrativeContent(fetch.bind(window),campaignId,kind),
   listArubaChapters(fetch.bind(window),campaignId).catch(reason=>{if(sessionError(reason))throw reason;return null;}),
   listArubaNarrativeLocations(fetch.bind(window),campaignId).catch(reason=>{if(sessionError(reason))throw reason;return null;}),
  ]).then(([list,chapterList,locationList])=>{
   if(!active)return;
   setItems(list as Item[]);
   setChapters(Array.isArray(chapterList)?chapterList:[]);
   setChaptersAvailable(Array.isArray(chapterList));
   setLocations(Array.isArray(locationList)?locationList:[]);
   setLocationsAvailable(Array.isArray(locationList));
   if(initialSelection&&(list as Item[]).some(item=>item.id===initialSelection.id)){
    setSelectedId(initialSelection.id);setDraft(null);
   }
  }).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Caricamento non riuscito');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[campaignId,kind,enabled,initialSelection?.requestId]);

 useEffect(()=>{
  if(!initialSelection)return;
  const key=initialSelection.requestId+':'+initialSelection.id;
  if(handledSelection.current===key)return;
  if(!items.some(item=>item.id===initialSelection.id))return;
  handledSelection.current=key;setDraft(null);setSelectedId(initialSelection.id);
 },[initialSelection,items]);

 const effectiveChapterFilterId=useActiveChapterFilter
  ? activeChapterId
  : selectedChapterFilterId==='all'?null:selectedChapterFilterId;
 const isFilteringSpecificChapter=effectiveChapterFilterId!==null;
 useEffect(()=>{if(!isFilteringSpecificChapter)setIncludeUnassignedInChapterFilter(false);},[isFilteringSpecificChapter]);

 const visibleItems=useMemo(()=>{
  const query=search.trim().toLowerCase();
  let filtered=items.filter(item=>{
   if(isNpc){
    if(effectiveChapterFilterId){
     const inChapter=item.chapterId===effectiveChapterFilterId||
      (includeUnassignedInChapterFilter&&item.chapterId==null);
     if(!inChapter)return false;
    }
   }else{
    if(narrativeFilter!=='all'&&item.chapterId!==narrativeFilter)return false;
    if(archiveQuickFilter==='campaign'&&!item.chapterId&&!item.environmentId)return false;
    if(archiveQuickFilter==='unassigned'&&(item.chapterId||item.environmentId))return false;
   }
   if(!query)return true;
   return [item.name,item.role,item.description,item.attacco,item.difesa]
    .filter(Boolean).some(value=>String(value).toLowerCase().includes(query));
  });
  return sortArubaNarrativeItems(filtered,sort);
 },[items,search,sort,isNpc,effectiveChapterFilterId,includeUnassignedInChapterFilter,narrativeFilter,archiveQuickFilter]);

 const {pageItems,totalPages,safePage,startIndex,endIndex}=paginateItems(visibleItems,page,pageSize);
 useEffect(()=>{setPage(1);},[search,sort,pageSize,effectiveChapterFilterId,includeUnassignedInChapterFilter,narrativeFilter,archiveQuickFilter]);

 const selectedItem=selectedId?(draft?.id===selectedId?draft:items.find(item=>item.id===selectedId)??(draft?.id===selectedId?draft:null)):null;
 const isViewingDraft=!!draft&&selectedId===draft.id;

 const handleAdd=()=>{
  const next=isNpc?createArubaNpcDraft(campaignId,ruleset,ownerId):createArubaMonsterDraft(campaignId,ruleset,ownerId);
  setDraft(next as Item);setSelectedId(next.id);setBaseMonsterId('');setError('');
 };
 const handleSelect=(id:string)=>{setDraft(null);setSelectedId(id);};
 const handleDraftUpdate=(updated:Item)=>{if(draft&&updated.id===draft.id)setDraft(updated);};
 const handleConfirmCreate=async()=>{
  if(!draft||!String(draft.name??'').trim()||saving)return;
  setSaving(true);setError('');
  try{
   const saved=await saveArubaNarrativeContent(fetch.bind(window),campaignId,kind,draft) as Item;
   setItems(current=>[saved,...current]);setDraft(null);setSelectedId(saved.id);setBaseMonsterId('');
  }catch(reason){setError(reason instanceof Error?reason.message:'Salvataggio non riuscito');}
  finally{setSaving(false);}
 };
 const handleDelete=async()=>{
  if(!deleteTarget||saving)return;
  setSaving(true);setError('');
  try{
   await deleteArubaNarrativeContent(fetch.bind(window),campaignId,kind,deleteTarget.id);
   setItems(current=>current.filter(item=>item.id!==deleteTarget.id));
   if(selectedId===deleteTarget.id){setSelectedId(null);setDraft(null);}
   setDeleteTarget(null);
  }catch(reason){setError(reason instanceof Error?reason.message:'Eliminazione non riuscita');}
  finally{setSaving(false);}
 };
 const handleSpendAudacia=()=>{
  if(!selectedItem||!draft)return;
  const next=Math.max(0,(selectedItem.audacia??0)-1);
  setDraft({...draft,audacia:next});
 };
 const pathFor=useMemo(()=>{
  const byId=new Map(locations.map(location=>[location.id,location]));
  return (environmentId?:string|null)=>{
   if(!environmentId)return '';
   const parts:string[]=[];const seen=new Set<string>();let current=byId.get(environmentId);
   while(current&&!seen.has(current.id)){
    seen.add(current.id);parts.unshift(current.name||'Luogo senza nome');
    const parent=current.parentLocationId??current.parent_location_id??null;
    if(!parent)break;current=byId.get(parent);
   }
   return parts.join(' - ');
  };
 },[locations]);
 const luogoNavigate=(item:Item)=>{
  if(typeof window==='undefined')return;
  const target={tabId:'chapters',entityId:item.chapterId??undefined,entityType:item.chapterId?'chapter':'environment'};
  window.dispatchEvent(new CustomEvent('hsc-dashboard-navigate',{detail:target}));
  window.dispatchEvent(new CustomEvent('dashboard:navigate',{detail:target}));
 };
 const renderLuogoBadge=(item:Item)=>item.environmentId?(
  <Tooltip>
   <TooltipTrigger asChild>
    <button type="button" onClick={event=>{event.preventDefault();event.stopPropagation();luogoNavigate(item);}}
     className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-md border border-[var(--dash-accent)] bg-[var(--dash-panel)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dash-text-strong)] transition-colors hover:border-[var(--dash-accent-2)] hover:text-[var(--dash-accent-2)]">
     <MapPin className="h-3 w-3 shrink-0"/><span className="truncate">{pathFor(item.environmentId)||'Luogo non trovato'}</span>
    </button>
   </TooltipTrigger>
   <TooltipContent side="top">{pathFor(item.environmentId)||'Luogo non trovato'}</TooltipContent>
  </Tooltip>
 ):null;
 const headerActionFor=(item:Item)=>(
  <EntityKebabMenu colors={menuColors} items={[{
   key:'delete',icon:<Trash2 className="h-4 w-4"/>,
   label:isNpc?'Elimina PNG':'Elimina mostro',
   onClick:()=>setDeleteTarget(item),danger:true,
  }]}/>
 );
 const portraitEditor=(item:Item,isDraft:boolean)=>visualAssetsEnabled&&!isDraft?
  <ArubaNarrativeImageEditor entity={item as any} campaignId={campaignId} kind={kind}
   onUpdate={next=>{if(isDraft)setDraft(next as Item);}}/>:
  <p className="muted" role="status">{visualAssetsEnabled?'Salva la scheda prima di caricare immagini.':'Asset grafici non abilitati: immagini e cornici non sono modificabili.'}</p>;

 const detailContent=selectedItem?(
  isViewingDraft?<>
   <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[var(--dash-accent)] bg-[var(--dash-panel)] px-3 py-2 text-xs text-[var(--dash-text)]">
    <span>{`Bozza non salvata: premi "${isNpc?'Crea PNG':'Crea Mostro'}" per salvarla.`}</span>
    <button type="button" onClick={()=>void handleConfirmCreate()} disabled={!String(selectedItem.name??'').trim()||saving}
     className="shrink-0 rounded-md border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--dash-text-strong)] transition-colors hover:bg-[var(--dash-accent-2)] disabled:cursor-not-allowed disabled:opacity-50">
     {isNpc?'Crea PNG':'Crea Mostro'}
    </button>
   </div>
   {!isNpc&&<div className="mb-4 rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-4">
    <div className="mb-3">
     <h3 className="text-[var(--dash-text)]">Crea da mostro base</h3>
     <p className="mt-1 text-xs text-[var(--dash-muted)]">Puoi partire da un mostro del catalogo e poi modificarlo liberamente.</p>
    </div>
    <select value={baseMonsterId} onChange={event=>{
     const value=event.target.value;setBaseMonsterId(value);
     const base=MONSTER_BASE_CATALOG.find(entry=>entry.id===value);
     if(base&&draft)setDraft(applyArubaMonsterBase(draft,base) as Item);
    }} className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-sm text-[var(--dash-text)]">
     <option value="">Seleziona mostro...</option>
     {MONSTER_BASE_CATALOG.map(base=><option key={base.id} value={base.id}>{base.name}</option>)}
    </select>
   </div>}
   <ArubaSheetBoundary>
    <EntityDetailView entityType={isNpc?'npc':'monster'} entity={selectedItem}
     onUpdate={handleDraftUpdate} canEdit campaignId={campaignId} accessToken={null}
     isHSC={ruleset==='hsc'} showRail isDraft
     arubaIsolatedNarrative arubaReadOnlyMedia
     arubaNarrativeChapters={chaptersAvailable?chapters:undefined}
     arubaNarrativeEnvironments={locationsAvailable?locations:undefined}
     arubaNarrativePlacementUnavailable={!chaptersAvailable}
     arubaRuleset={ruleset as any}
     arubaPortraitEditor={portraitEditor(selectedItem,true)}
     monsterAudaciaExtraAction={!isNpc&&(selectedItem.maxFreschezza??0)>0?
      <button type="button" onClick={handleSpendAudacia} disabled={(selectedItem.audacia??0)<=0}
       className="mt-3 w-full rounded-md border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-3 py-2 text-sm text-[var(--dash-text-strong)] transition-colors hover:bg-[var(--dash-accent-2)] disabled:cursor-not-allowed disabled:opacity-50">
       Spendi 1 Audacia
      </button>:undefined}/>
   </ArubaSheetBoundary>
  </>:
  <ArubaNarrativeDetailPanel embedded key={campaignId+':'+kind+':'+selectedItem.id}
   campaignId={campaignId} kind={kind} entityId={selectedItem.id} requestId={0}
   isHSC={ruleset==='hsc'} ruleset={ruleset} notesEnabled={narrativeNotesEnabled}
   visualAssetsEnabled={visualAssetsEnabled} showRail
   headerAction={headerActionFor(selectedItem)} onClose={()=>{}}
   onSaved={saved=>setItems(current=>current.map(item=>item.id===saved.id?saved as Item:item))}/>
 ):(<div className="flex h-full min-h-[240px] items-center justify-center rounded-2xl border border-dashed border-[var(--dash-border-soft)] bg-[var(--dash-surface)]/60 text-center">
  <div>
   <meta.Icon className="mx-auto mb-3 h-10 w-10 text-[var(--dash-muted)]"/>
   <p className="text-sm text-[var(--dash-muted)]">Seleziona {isNpc?'un PNG':'un mostro'} dalla lista, o creane uno nuovo.</p>
  </div>
 </div>);

 if(!enabled)return <div className="placeholder"><span className="placeholder-mark">?</span><h2>Archivio {meta.plural} non disponibile</h2><p>Il servizio Aruba �� disabilitato e non vengono mostrati dati simulati.</p></div>;
 return <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
  <div className="space-y-4 lg:col-span-1">
   <div className="flex items-center justify-between">
    <h2 className="flex items-center text-[var(--dash-text)]">{meta.plural}
     {ruleset!=='custom'&&<span className="ml-2"><RulesetTag rulesetId={ruleset as any}/></span>}
    </h2>
    <Tooltip>
     <TooltipTrigger asChild>
      <button type="button" onClick={handleAdd} aria-label={`Crea un nuovo ${isNpc?'PNG':'mostro'}`}
       className="rounded-lg border-2 border-[var(--dash-border)] bg-[var(--dash-border)] p-2 text-[var(--dash-text)] transition-colors hover:bg-[var(--dash-border)]">
       <Plus className="h-5 w-5"/>
      </button>
     </TooltipTrigger>
     <TooltipContent side="top">Crea un nuovo {isNpc?'PNG':'mostro'}</TooltipContent>
    </Tooltip>
   </div>
   {error&&<p role="alert" className="error">{error}</p>}
   <EntityFilterToolbar search={search} onSearchChange={setSearch}
    searchPlaceholder={isNpc?'Cerca PNG...':'Cerca mostri...'}
    sort={sort} onSortChange={setSort} viewMode={viewMode} onViewModeChange={setViewMode}
    filtersOpen={filtersOpen} onToggleFilters={()=>setFiltersOpen(value=>!value)}
    filtersPanel={isNpc?<div className="space-y-3">
      <div>
       <label className="mb-2 block text-sm text-[var(--dash-text-strong)]">Filtro narrativo</label>
       <select value={selectedChapterFilterId} onChange={event=>setSelectedChapterFilterId(event.target.value)}
        disabled={useActiveChapterFilter}
        className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-[var(--dash-text)] disabled:opacity-50">
        <option value="all">Tutta la campagna</option>
        {chapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}
       </select>
      </div>
      <label className="flex items-center gap-3 text-sm text-[var(--dash-text-strong)]">
       <input type="checkbox" checked={useActiveChapterFilter} onChange={event=>setUseActiveChapterFilter(event.target.checked)}
        className="h-4 w-4 accent-[var(--dash-accent)]"/>Usa automaticamente il capitolo attivo
      </label>
      <label className={`flex items-center gap-3 text-sm ${isFilteringSpecificChapter?'text-[var(--dash-text-strong)]':'text-[var(--dash-muted)]'}`}>
       <input type="checkbox" checked={includeUnassignedInChapterFilter}
        onChange={event=>setIncludeUnassignedInChapterFilter(event.target.checked)}
        disabled={!isFilteringSpecificChapter} className="h-4 w-4 accent-[var(--dash-accent)]"/>
       Mostra anche i PNG non assegnati ad alcun capitolo
      </label>
      <div className="text-xs text-[var(--dash-muted)]">
       {useActiveChapterFilter
        ? activeChapterTitle
         ? includeUnassignedInChapterFilter
          ? `Filtro attivo: capitolo corrente (${activeChapterTitle}) + PNG non assegnati`
          : `Filtro attivo: capitolo corrente (${activeChapterTitle})`
         : 'Filtro attivo: nessun capitolo attivo selezionato'
        : selectedChapterFilterId==='all'
         ? 'Filtro attivo: tutta la campagna'
         : includeUnassignedInChapterFilter
          ? `Filtro attivo: ${chapters.find(chapter=>chapter.id===selectedChapterFilterId)?.title??'Capitolo'} + PNG non assegnati`
          : `Filtro attivo: ${chapters.find(chapter=>chapter.id===selectedChapterFilterId)?.title??'Capitolo'}`}
      </div>
     </div>:<div>
      <label className="mb-2 block text-sm text-[var(--dash-text-strong)]">Ambito narrativo</label>
      <select value={narrativeFilter} onChange={event=>setNarrativeFilter(event.target.value)}
       className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-[var(--dash-text)]">
       <option value="all">Tutta la campagna</option>
       {chapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}
      </select>
     </div>}>
    {!isNpc&&<>
     <button type="button" onClick={()=>setArchiveQuickFilter('all')}
      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${archiveQuickFilter==='all'?'border-[var(--dash-accent)] bg-[var(--dash-accent)] text-[var(--dash-text-strong)]':'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-muted)] hover:text-[var(--dash-text)]'}`}>Tutti</button>
     <button type="button" onClick={()=>setArchiveQuickFilter('campaign')}
      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${archiveQuickFilter==='campaign'?'border-[var(--dash-accent)] bg-[var(--dash-accent)] text-[var(--dash-text-strong)]':'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-muted)] hover:text-[var(--dash-text)]'}`}>In una Campagna</button>
     <button type="button" onClick={()=>setArchiveQuickFilter('unassigned')}
      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${archiveQuickFilter==='unassigned'?'border-[var(--dash-accent)] bg-[var(--dash-accent)] text-[var(--dash-text-strong)]':'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-muted)] hover:text-[var(--dash-text)]'}`}>In nessuna Campagna</button>
    </>}
   </EntityFilterToolbar>
   {loading?<div className="rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-5 py-8 text-center text-sm text-[var(--dash-muted)]">Caricamento {isNpc?'PNG...':'mostri...'}</div>
    :visibleItems.length===0?<div className="rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-5 py-8 text-center">
      <meta.Icon className="mx-auto mb-3 h-10 w-10 text-[var(--dash-muted)]"/>
      <div className="text-xs uppercase tracking-[0.16em] text-[var(--dash-accent-2)]">
       {items.length===0?`Nessun ${isNpc?'PNG':'mostro'} in questa campagna`:`Nessun ${isNpc?'PNG':'mostro'} corrisponde ai filtri`}
      </div>
     </div>:<>
      <div className={viewMode==='list'?'space-y-2':'grid gap-3 sm:grid-cols-2'}>
       {pageItems.map(item=>(
        <EntityCard key={item.id} variant={viewMode}
         name={item.name||(isNpc?'PNG senza nome':'Mostro senza nome')}
         subtitle={isNpc?item.role||'PNG':item.description}
         secondaryText={!isNpc?formatCampaignChapterLabel(campaignName,item.chapterId?chapters.find(chapter=>chapter.id===item.chapterId)?.title??null:null):undefined}
         photoUrl={item.portraitImageUrl} photoSourceUrl={item.portraitSourceImageUrl} photoCropArea={item.portraitCropArea}
         tokenColor={item.tokenColor} tokenBackgroundColor={item.tokenBackgroundColor}
         tokenBorderStyle={item.tokenBorderStyle} tokenBorderThickness={item.tokenBorderThickness}
         tokenBorderVisible={item.tokenBorderVisible} tokenBorderLabel={item.tokenBorderLabel}
         badge={!isNpc?<div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dash-text)]">
           {item.isCustom?'Custom':'Standard'}
          </span>{renderLuogoBadge(item)}
         </div>:undefined}
         onClick={()=>handleSelect(item.id)}/>
       ))}
      </div>
      <EntityPagination page={safePage} onPageChange={setPage} pageSize={pageSize} onPageSizeChange={setPageSize}
       totalPages={totalPages} startIndex={startIndex} endIndex={endIndex} totalItems={visibleItems.length}
       itemLabelPlural={isNpc?'PNG':'mostri'}/>
     </>}
  </div>
  <div className="lg:col-span-2">
   {!isViewingDraft&&selectedItem&&!isNpc&&renderLuogoBadge(selectedItem)&&
    <div className="mb-3">{renderLuogoBadge(selectedItem)}</div>}
   {detailContent}
  </div>
  {deleteTarget&&<ConfirmDialog
   title={`Eliminare definitivamente ${deleteTarget.name||(isNpc?'questo PNG':'questo mostro')}?`}
   message="Questa azione non pu�� essere annullata."
   confirmLabel="Elimina definitivamente"
   onConfirm={()=>void handleDelete()} onCancel={()=>setDeleteTarget(null)}/>}
 </div>;
}
