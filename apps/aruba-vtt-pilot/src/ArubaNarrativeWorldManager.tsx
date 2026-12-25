import {useEffect,useState} from 'react';
import {PlusIcon as Plus,CheckCircleIcon as CheckCircle,CircleIcon as Circle,XIcon as X,MapPinIcon as MapPin,TrashIcon as Trash2,ScrollIcon as Scroll,CaretDownIcon as ChevronDown,CaretRightIcon as ChevronRight,LightningIcon as Lightning,FileTextIcon as FileText} from '@phosphor-icons/react';
import {ConfirmDialog} from '../../../src/app/components/shared/ConfirmDialog';
import {listArubaNarrativeContent,listArubaNarrativeLocations,saveArubaNarrativeContent,deleteArubaNarrativeContent} from './client.mjs';

type Kind='clues'|'events';
type Item=Record<string,any>&{id:string;campaignId:string;title?:string};
type LocationSummary={id:string;name:string;chapterId?:string|null;parentLocationId?:string|null;campaignId?:string|null};

export function ArubaNarrativeWorldManager({campaignId,kind,enabled}:{campaignId:string;kind:Kind;enabled:boolean}){
 const [items,setItems]=useState<Item[]>([]);
 const [locations,setLocations]=useState<LocationSummary[]>([]);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [showAddForm,setShowAddForm]=useState(false);
 const [expandedId,setExpandedId]=useState<string|null>(null);
 const [newClue,setNewClue]=useState({title:'',description:'',location:'',environmentId:''});
 const [deleteTarget,setDeleteTarget]=useState<Item|null>(null);

 useEffect(()=>{
  let active=true;
  if(!enabled){setLoading(false);setItems([]);setLocations([]);return;}
  setLoading(true);setError('');
  const sessionError=(reason:unknown)=>String((reason as Error)?.message??'').startsWith('Sessione scaduta:');
  void Promise.all([
   listArubaNarrativeContent(fetch.bind(window),campaignId,kind),
   listArubaNarrativeLocations(fetch.bind(window),campaignId).catch(reason=>{if(sessionError(reason))throw reason;return [];}),
  ]).then(([list,locationList])=>{
   if(!active)return;
   setItems(list as Item[]);setLocations(locationList as LocationSummary[]);
  }).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Caricamento non riuscito');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[campaignId,kind,enabled]);

 const replaceItem=(saved:Item)=>setItems(current=>
  current.some(item=>item.id===saved.id)?current.map(item=>item.id===saved.id?saved:item):[...current,saved]);

 const addClue=async()=>{
  if(!newClue.title.trim()||saving)return;
  const selected=locations.find(location=>location.id===newClue.environmentId);
  const clue:Item={
   id:crypto.randomUUID(),campaignId,chapterId:selected?.chapterId??null,
   environmentId:newClue.environmentId||null,title:newClue.title.trim(),
   description:newClue.description,location:newClue.location,discovered:false,connectedTo:[],
  };
  setSaving(true);setError('');
  try{
   const saved=await saveArubaNarrativeContent(fetch.bind(window),campaignId,'clues',clue) as Item;
   replaceItem(saved);setNewClue({title:'',description:'',location:'',environmentId:''});setShowAddForm(false);
  }catch(reason){setError(reason instanceof Error?reason.message:'Salvataggio non riuscito');}
  finally{setSaving(false);}
 };
 const toggleDiscovered=async(id:string)=>{
  const clue=items.find(item=>item.id===id);if(!clue||saving)return;
  const updated={...clue,discovered:!clue.discovered};
  setSaving(true);setError('');
  try{
   const saved=await saveArubaNarrativeContent(fetch.bind(window),campaignId,'clues',updated) as Item;
   replaceItem(saved);
  }catch(reason){setError(reason instanceof Error?reason.message:'Aggiornamento non riuscito');}
  finally{setSaving(false);}
 };
 const addSituation=async()=>{
  if(saving)return;
  const situation:Item={id:crypto.randomUUID(),campaignId,chapterId:null,environmentId:null,
   title:'Nuova Situazione',trigger:'',description:'',consequences:[],choices:[]};
  setSaving(true);setError('');
  try{
   const saved=await saveArubaNarrativeContent(fetch.bind(window),campaignId,'events',situation) as Item;
   replaceItem(saved);setExpandedId(saved.id);
  }catch(reason){setError(reason instanceof Error?reason.message:'Salvataggio non riuscito');}
  finally{setSaving(false);}
 };
 const updateSituationEnvironment=async(situation:Item,environmentId:string)=>{
  if(saving)return;
  const selected=locations.find(location=>location.id===environmentId);
  const updated={...situation,environmentId:environmentId||null,chapterId:selected?.chapterId??null};
  setSaving(true);setError('');
  try{
   const saved=await saveArubaNarrativeContent(fetch.bind(window),campaignId,'events',updated) as Item;
   replaceItem(saved);
  }catch(reason){setError(reason instanceof Error?reason.message:'Aggiornamento non riuscito');}
  finally{setSaving(false);}
 };
 const handleDelete=async()=>{
  if(!deleteTarget||saving)return;
  setSaving(true);setError('');
  try{
   await deleteArubaNarrativeContent(fetch.bind(window),campaignId,kind,deleteTarget.id);
   setItems(current=>current.filter(item=>item.id!==deleteTarget.id));
   if(expandedId===deleteTarget.id)setExpandedId(null);
   setDeleteTarget(null);
  }catch(reason){setError(reason instanceof Error?reason.message:'Eliminazione non riuscita');}
  finally{setSaving(false);}
 };
 const environmentOptions=locations.filter(environment=>
  environment.campaignId==null||environment.campaignId===campaignId);

 if(!enabled)return <div className="placeholder"><span className="placeholder-mark">?</span><h2>Archivio {kind==='clues'?'Indizi':'Eventi'} non disponibile</h2><p>Il servizio Aruba �� disabilitato e non vengono mostrati dati simulati.</p></div>;
 if(loading)return <p className="muted" role="status">Caricamento...</p>;

 if(kind==='clues')return <div className="space-y-6">
  <div className="flex items-center justify-between">
   <div>
    <h2 className="text-[var(--dash-text)]">Indizi</h2>
    <p className="text-[var(--dash-muted)] text-sm">Scoperti: {items.filter(item=>item.discovered).length} / {items.length}</p>
   </div>
   <button type="button" onClick={()=>setShowAddForm(value=>!value)}
    className="flex items-center gap-2 rounded-lg border-2 border-[var(--dash-border)] bg-[var(--dash-border)] px-4 py-2 text-[var(--dash-text)] transition-colors hover:bg-[var(--dash-accent)]">
    <Plus className="h-5 w-5"/>Aggiungi Indizio
   </button>
  </div>
  {error&&<p role="alert" className="error">{error}</p>}
  {showAddForm&&<div className="rounded-lg border-2 border-[var(--dash-border)] bg-[var(--dash-surface-2)] p-6">
   <h3 className="mb-4 text-[var(--dash-text)]">Nuovo Indizio</h3>
   <div className="mb-4 space-y-4">
    <input type="text" placeholder="Titolo indizio" value={newClue.title}
     onChange={event=>setNewClue({...newClue,title:event.target.value})}
     className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-[var(--dash-text)]"/>
    <textarea placeholder="Descrizione dettagliata" value={newClue.description}
     onChange={event=>setNewClue({...newClue,description:event.target.value})}
     className="h-24 w-full resize-none rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-[var(--dash-text)]"/>
    <input type="text" placeholder="Dove si trova?" value={newClue.location}
     onChange={event=>setNewClue({...newClue,location:event.target.value})}
     className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-[var(--dash-text)]"/>
    <select value={newClue.environmentId} onChange={event=>setNewClue({...newClue,environmentId:event.target.value})}
     className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-[var(--dash-text)]">
     <option value="">Nessun ambiente collegato</option>
     {environmentOptions.map(environment=><option key={environment.id} value={environment.id}>{environment.name}</option>)}
    </select>
   </div>
   <div className="flex gap-2">
    <button type="button" onClick={()=>void addClue()} disabled={saving||!newClue.title.trim()}
     className="rounded bg-[var(--dash-accent)] px-4 py-2 text-[var(--dash-text)] hover:bg-[var(--dash-accent-2)] disabled:cursor-not-allowed disabled:opacity-50">Aggiungi</button>
    <button type="button" onClick={()=>setShowAddForm(false)}
     className="inline-flex items-center gap-1.5 rounded bg-[var(--dash-border)] px-4 py-2 text-[var(--dash-muted)] hover:bg-[var(--dash-input)]">
     <X className="h-4 w-4 shrink-0" aria-hidden="true"/>Annulla
    </button>
   </div>
  </div>}
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
   {items.map(clue=><div key={clue.id}
    className={`rounded-lg border-2 bg-[var(--dash-surface-2)] p-6 transition-all ${clue.discovered?'border-[var(--dash-accent)] bg-[var(--dash-accent)]/20':'border-[var(--dash-border)]'}`}>
    <div className="mb-4 flex items-start justify-between">
     <div className="flex-1">
      <div className="mb-2 flex items-center gap-2">
       {clue.discovered?<CheckCircle className="h-5 w-5 text-[var(--dash-accent-2)]"/>:<Circle className="h-5 w-5 text-[var(--dash-muted)]"/>}
       <h3 className="text-[var(--dash-text)]">{clue.title}</h3>
      </div>
      <p className="mb-2 flex items-center gap-1 text-sm text-[var(--dash-muted)]">
       <MapPin className="h-3.5 w-3.5"/>{clue.location||'Luogo non specificato'}
      </p>
      {clue.environmentId&&<p className="mb-2 text-xs text-[var(--dash-text)]">
       Ambiente: {locations.find(environment=>environment.id===clue.environmentId)?.name??'Ambiente non trovato'}
      </p>}
     </div>
     <button type="button" aria-label={`Elimina indizio ${clue.title}`} onClick={()=>setDeleteTarget(clue)}
      className="text-[var(--dash-muted)] hover:text-[var(--dash-danger-text)]">
      <Trash2 className="h-4 w-4"/>
     </button>
    </div>
    <p className="mb-4 text-[var(--dash-muted)]">{clue.description}</p>
    <button type="button" disabled={saving} onClick={()=>void toggleDiscovered(clue.id)}
     className={`w-full rounded py-2 transition-colors ${clue.discovered?'bg-[var(--dash-accent)] text-[var(--dash-text-strong)] hover:bg-[var(--dash-accent-2)]':'bg-[var(--dash-border)] text-[var(--dash-text)] hover:bg-[var(--dash-accent)]'}`}>
     {clue.discovered?'Scoperto':'Segna come Scoperto'}
    </button>
   </div>)}
  </div>
  {deleteTarget&&<ConfirmDialog title="Eliminare questo indizio?" message={`"${deleteTarget.title??''}" verr�� eliminato definitivamente.`}
   confirmLabel="Elimina" onConfirm={()=>void handleDelete()} onCancel={()=>setDeleteTarget(null)}/>}
 </div>;

 return <div className="space-y-6">
  <div className="flex items-center justify-between">
   <div>
    <h2 className="text-[var(--dash-text)]">Situazioni & Scelte</h2>
    <p className="text-[var(--dash-muted)] text-sm">Scenari basati sulle azioni dei personaggi</p>
   </div>
   <button type="button" disabled={saving} onClick={()=>void addSituation()}
    className="flex items-center gap-2 rounded-lg border-2 border-[var(--dash-border)] bg-[var(--dash-border)] px-4 py-2 text-[var(--dash-text)] transition-colors hover:bg-[var(--dash-border)]">
    <Plus className="h-5 w-5"/>Aggiungi Situazione
   </button>
  </div>
  {error&&<p role="alert" className="error">{error}</p>}
  <div className="space-y-4">
   {items.map(situation=><div key={situation.id} className="overflow-hidden rounded-lg border-2 border-[var(--dash-border)] bg-[var(--dash-surface-2)]">
    <div onClick={()=>setExpandedId(expandedId===situation.id?null:situation.id)}
     className="flex cursor-pointer items-center justify-between p-4 transition-colors hover:bg-[var(--dash-input)]">
     <div className="flex items-center gap-3">
      {expandedId===situation.id?<ChevronDown className="h-5 w-5 text-[var(--dash-accent)]"/>:<ChevronRight className="h-5 w-5 text-[var(--dash-accent)]"/>}
      <Scroll className="h-5 w-5 text-[var(--dash-accent)]"/>
      <h3 className="text-[var(--dash-text)]">{situation.title}</h3>
      {situation.environmentId&&<span className="rounded-full border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] px-2 py-0.5 text-[11px] text-[var(--dash-text)]">
       {locations.find(environment=>environment.id===situation.environmentId)?.name??'Ambiente'}
      </span>}
     </div>
     <button type="button" aria-label={`Elimina situazione ${situation.title??''}`}
      onClick={event=>{event.stopPropagation();setDeleteTarget(situation);}}
      className="text-[var(--dash-muted)] hover:text-[var(--dash-danger-text)]">
      <Trash2 className="h-4 w-4"/>
     </button>
    </div>
    {expandedId===situation.id&&<div className="space-y-4 p-6 pt-0">
     <div className="rounded-lg bg-[var(--dash-input)] p-4">
      <h4 className="mb-2 flex items-center gap-2 text-[var(--dash-text)]"><Lightning className="h-4 w-4"/>Trigger</h4>
      <p className="text-[var(--dash-muted)]">{situation.trigger||'Non specificato'}</p>
     </div>
     <div className="rounded-lg bg-[var(--dash-input)] p-4">
      <h4 className="mb-2 flex items-center gap-2 text-[var(--dash-text)]"><FileText className="h-4 w-4"/>Descrizione</h4>
      <p className="text-[var(--dash-muted)]">{situation.description||'Nessuna descrizione'}</p>
     </div>
     {(Array.isArray(situation.consequences)&&situation.consequences.length>0)&&<div className="rounded-lg bg-[var(--dash-input)] p-4">
      <div className="rounded-lg bg-[var(--dash-input)] p-4">
       <h4 className="mb-2 text-[var(--dash-text)]">Ambiente collegato</h4>
       <select value={situation.environmentId??''}
        onChange={event=>void updateSituationEnvironment(situation,event.target.value)}
        disabled={saving}
        className="w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-surface-2)] px-3 py-2 text-[var(--dash-text)]">
        <option value="">Nessun ambiente collegato</option>
        {environmentOptions.map(environment=><option key={environment.id} value={environment.id}>{environment.name}</option>)}
       </select>
      </div>
      <h4 className="mb-2 text-[var(--dash-text)]">Possibili Conseguenze</h4>
      <ul className="space-y-1">
       {situation.consequences.map((consequence:string,index:number)=><li key={index} className="flex items-start gap-2 text-[var(--dash-muted)]">
        <span>{index+1}.</span><span>{consequence}</span>
       </li>)}
      </ul>
     </div>}
     {Array.isArray(situation.choices)&&situation.choices.length>0&&<div className="rounded-lg bg-[var(--dash-input)] p-4">
      <h4 className="mb-3 text-[var(--dash-text)]">Scelte Possibili</h4>
      <div className="space-y-3">
       {situation.choices.map((choice:any,index:number)=><div key={index} className="rounded border border-[var(--dash-border)] bg-[var(--dash-surface-2)] p-3">
        <p className="mb-1 text-[var(--dash-text)]">{choice.text}</p>
        <p className="pl-4 text-sm text-[var(--dash-muted)]">{choice.outcome}</p>
       </div>)}
      </div>
     </div>}
    </div>}
   </div>)}
  </div>
  {deleteTarget&&<ConfirmDialog title="Eliminare questa situazione?" message={`"${deleteTarget.title??''}" verr�� eliminata definitivamente.`}
   confirmLabel="Elimina" onConfirm={()=>void handleDelete()} onCancel={()=>setDeleteTarget(null)}/>}
 </div>;
}
