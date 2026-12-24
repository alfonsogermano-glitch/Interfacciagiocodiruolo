import {useEffect,useState} from 'react';
import {ADMIN_USER_ORDERS,sortAdminUsers} from './admin-users-sort.mjs';
import {userOverview} from './user-overview.mjs';

type User={id:string;email:string;displayName:string;role:'admin'|'standard';registeredAt:string;blocked:boolean;
 campaigns:number;joinedCampaigns:number;characters:number;npcs:number;monsters:number;storageBytes:number};
type Impact={campaigns:number;characters:number;notes:number;chatMessages:number;memberships:number;bugReports:number};
const IMPACT_LABELS:[keyof Impact,string][] = [
 ['campaigns','Campagne possedute'],['characters','Personaggi'],
 ['notes','Note create'],['chatMessages','Messaggi in chat'],
 ['memberships','Appartenenze a campagne'],['bugReports','Segnalazioni bug'],
];
export function ArubaAdminUsers({actorId}:{actorId:string}){
 const [users,setUsers]=useState<User[]>([]);
 const [order,setOrder]=useState('name-asc');
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState<string|null>(null);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [revision,setRevision]=useState(0);
 const [deleting,setDeleting]=useState<User|null>(null);
 const [impact,setImpact]=useState<Impact|null>(null);
 const [impactError,setImpactError]=useState('');
 const [confirmName,setConfirmName]=useState('');
  const [deleteBusy,setDeleteBusy]=useState(false);
  const [confirmingBlock,setConfirmingBlock]=useState<User|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');
  void fetch('/vtt/admin/users',{credentials:'same-origin',cache:'no-store',signal:controller.signal})
   .then(async response=>{
    const body=await response.json();
    if(!response.ok||!Array.isArray(body.users))throw Error(body.error??'Elenco utenti non disponibile');
    return body.users as User[];
   }).then(rows=>{if(!controller.signal.aborted)setUsers(rows);})
   .catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Elenco utenti non disponibile');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[revision]);
 useEffect(()=>{
  if(!deleting)return;
  const controller=new AbortController();
  setImpact(null);setImpactError('');
  void fetch(`/vtt/admin/users/${encodeURIComponent(deleting.id)}/impact`,
   {credentials:'same-origin',cache:'no-store',signal:controller.signal})
   .then(async response=>{
    const body=await response.json();
    if(!response.ok||!body.impact)throw Error(body.error??'Impatto non disponibile');
    return body.impact as Impact;
   }).then(value=>{if(!controller.signal.aborted)setImpact(value);})
   .catch(reason=>{if(!controller.signal.aborted)setImpactError(reason instanceof Error?reason.message:'Impatto non disponibile');});
  return()=>controller.abort();
 },[deleting]);
  async function changeRole(target:User,role:'admin'|'standard'){
  if(saving||role===target.role)return;
  setSaving(target.id);setError('');setNotice('');
  try{
   const response=await fetch(`/vtt/admin/users/${encodeURIComponent(target.id)}/role`,{
    method:'PATCH',credentials:'same-origin',
    headers:{'content-type':'application/json'},body:JSON.stringify({role}),
   });
   const body=await response.json();
   if(!response.ok||body.role!==role)throw Error(body.error??'Modifica ruolo non riuscita');
   setUsers(current=>current.map(item=>item.id===target.id?{...item,role}:item));
   setNotice(`Tipologia di ${target.displayName} aggiornata.`);
   if(target.id===actorId)window.location.reload();
  }catch(reason){setError(reason instanceof Error?reason.message:'Modifica ruolo non riuscita');}
  finally{setSaving(null);}
  }
   async function changeBlocked(target:User){
    if(saving||target.id===actorId)return;
    const blocked=!target.blocked;
    setSaving(target.id);setError('');setNotice('');
   try{
    const response=await fetch(`/vtt/admin/users/${encodeURIComponent(target.id)}/block`,{
     method:'PATCH',credentials:'same-origin',headers:{'content-type':'application/json'},
     body:JSON.stringify({blocked}),
    });
    const body=await response.json();
    if(!response.ok||body.blocked!==blocked)throw Error(body.error??'Modifica blocco non riuscita');
     setUsers(current=>current.map(item=>item.id===target.id?{...item,blocked}:item));
     setNotice(`${target.displayName}: account ${blocked?'bloccato':'sbloccato'}.`);
     setConfirmingBlock(null);
    }catch(reason){setError(reason instanceof Error?reason.message:'Modifica blocco non riuscita');}
   finally{setSaving(null);}
  }
 function openDelete(target:User){
  setDeleting(target);setConfirmName('');setImpact(null);setImpactError('');setError('');setNotice('');
 }
 async function deleteUser(){
  if(!deleting||confirmName!==deleting.displayName||deleteBusy)return;
  setDeleteBusy(true);
  try{
   const response=await fetch(`/vtt/admin/users/${encodeURIComponent(deleting.id)}`,{
    method:'DELETE',credentials:'same-origin',
    headers:{'content-type':'application/json'},body:JSON.stringify({confirmName}),
   });
   const body=await response.json();
   if(!response.ok||!body.deleted)throw Error(body.error??'Eliminazione non riuscita');
   setUsers(current=>current.filter(item=>item.id!==deleting.id));
   setNotice(`Utente ${deleting.displayName} eliminato definitivamente.`);
   setDeleting(null);
  }catch(reason){setImpactError(reason instanceof Error?reason.message:'Eliminazione non riuscita');}
  finally{setDeleteBusy(false);}
 }
 return <section aria-label="Gestione Utenti" className="space-y-4 text-sm">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <h2 className="font-medium">Utenti registrati {!loading&&`(${users.length})`}</h2>
   <div className="flex items-center gap-2">
    <select aria-label="Ordina utenti" value={order} onChange={event=>setOrder(event.target.value)}
     className="rounded border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-xs">
     {ADMIN_USER_ORDERS.map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select>
    <button type="button" disabled={loading||!!saving} onClick={()=>setRevision(value=>value+1)}
     className="rounded border border-[var(--dash-border)] px-3 py-2 text-xs">Aggiorna</button>
   </div>
  </div>
  {error&&<p role="alert" className="text-red-300">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {loading?<p>Caricamento utenti…</p>:sortAdminUsers(users,order).map(item=><div key={item.id} data-admin-user={item.id}
   className="rounded-lg border border-[var(--dash-border)] bg-[var(--dash-panel)] p-3">
   <div className="min-w-0">
     <strong>{item.displayName}{item.id===actorId?' (tu)':''}</strong>
     {item.blocked&&<span className="ml-2 text-xs text-[var(--dash-danger-text)]">Bloccato</span>}
    <div className="break-all text-xs text-[var(--dash-muted)]">{item.email}</div>
    <div className="text-xs text-[var(--dash-muted)]">Registrato il {new Date(item.registeredAt).toLocaleDateString('it-IT')}</div>
    <div aria-label={`Attività di ${item.displayName}`}
     className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--dash-muted)]">
     {userOverview(item).map(label=><span key={label}>{label}</span>)}
    </div>
   </div>
   <div className="mt-2 flex flex-wrap items-center gap-2">
    <select aria-label={`Tipologia utente ${item.email}`} value={item.role} disabled={!!saving}
     onChange={event=>void changeRole(item,event.target.value as User['role'])}
     className="rounded border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2">
     <option value="standard">Utente standard</option><option value="admin">Amministratore</option>
    </select>
      {item.id!==actorId&&<button type="button" disabled={!!saving} onClick={()=>{setError('');setConfirmingBlock(item);}}
      className="rounded border border-[var(--dash-border)] px-3 py-2">
      {item.blocked?'Sblocca':'Blocca'}
     </button>}
     {item.id!==actorId&&<button type="button" onClick={()=>openDelete(item)}
     className="rounded border border-[var(--dash-danger-border)] px-3 py-2 text-[var(--dash-danger-text)]">
     Elimina
    </button>}
   </div>
  </div>)}
   {!loading&&!users.length&&!error&&<p>Nessun utente registrato.</p>}
   {confirmingBlock&&<div role="dialog" aria-modal="true" aria-label={confirmingBlock.blocked?'Sblocca utente':'Blocca utente'}
    className="fixed inset-0 z-[20001] flex items-center justify-center bg-black/80 p-4">
    <div className="w-full max-w-lg space-y-4 rounded-2xl border border-[var(--dash-border)] bg-[var(--dash-surface)] p-6 shadow-2xl">
     <h2 className="font-serif text-xl font-semibold text-[var(--dash-text)]">
      {confirmingBlock.blocked?'Sbloccare':'Bloccare'} {confirmingBlock.displayName}?
     </h2>
     <p className="leading-relaxed text-[var(--dash-muted)]">
      {confirmingBlock.blocked
       ?'L’utente potrà nuovamente accedere al sito. I suoi contenuti non sono stati modificati.'
       :'L’accesso al sito verrà sospeso temporaneamente. Le sessioni attive perderanno subito l’accesso; i contenuti dell’utente resteranno intatti.'}
     </p>
     {error&&<p role="alert" className="text-[var(--dash-danger-text)]">{error}</p>}
     <div className="flex flex-wrap justify-end gap-3">
      <button type="button" autoFocus onClick={()=>setConfirmingBlock(null)} disabled={!!saving}
       className="rounded border border-[var(--dash-border)] px-4 py-2">Annulla</button>
      <button type="button" onClick={()=>void changeBlocked(confirmingBlock)} disabled={!!saving}
       className="rounded border border-[var(--dash-border)] bg-[var(--dash-input)] px-4 py-2 text-[var(--dash-text)]">
       {saving? 'Attendi…':confirmingBlock.blocked?'Sblocca utente':'Blocca utente'}
      </button>
     </div>
    </div>
   </div>}
   {deleting&&<div role="dialog" aria-modal="true" aria-label="Elimina utente"
   className="fixed inset-0 z-[20001] flex items-center justify-center bg-black/80 p-4">
   <div className="w-full max-w-lg space-y-4 rounded-2xl border border-[var(--dash-danger-border)] bg-[var(--dash-surface)] p-6">
    <h2 className="text-lg font-semibold">Eliminare {deleting.displayName}?</h2>
    <p className="text-[var(--dash-muted)]">Questa operazione è <strong>irreversibile</strong>: elimina l’account e
     tutti i contenuti collegati, comprese le campagne possedute e ciò che è condiviso con altri giocatori.</p>
    {impact?<ul className="space-y-1" aria-label="Dati che saranno eliminati">
     {IMPACT_LABELS.map(([key,label])=><li key={key} className="flex justify-between gap-3 border-b border-[var(--dash-border-soft)] pb-1">
      <span>{label}</span><strong>{impact[key]}</strong></li>)}
    </ul>:impactError?<p role="alert" className="text-red-300">{impactError}</p>:<p>Calcolo dei dati collegati…</p>}
    <label className="block">Per confermare digita il nome esatto <strong>«{deleting.displayName}»</strong>
     <input value={confirmName} onChange={event=>setConfirmName(event.target.value)} autoFocus
      className="mt-2 w-full rounded border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2"/>
    </label>
    <div className="flex justify-end gap-3">
     <button type="button" onClick={()=>setDeleting(null)} disabled={deleteBusy}
      className="rounded border border-[var(--dash-border)] px-4 py-2">Annulla</button>
     <button type="button" onClick={()=>void deleteUser()}
      disabled={deleteBusy||!impact||confirmName!==deleting.displayName}
      className="rounded border border-[var(--dash-danger-border)] bg-[var(--dash-danger-bg)] px-4 py-2 text-[var(--dash-danger-text)]">
      {deleteBusy?'Eliminazione…':'Elimina definitivamente'}
     </button>
    </div>
   </div>
  </div>}
 </section>;
}
