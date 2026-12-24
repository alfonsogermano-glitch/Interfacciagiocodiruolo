import {useState,type FormEvent} from 'react';

export function ArubaDeleteCampaignDialog({campaign,onDelete,onClose}:{
 campaign:{id:string;name:string};
 onDelete:(id:string,confirmationName:string)=>Promise<void>;
 onClose:()=>void;
}){
 const [name,setName]=useState('');
 const [pending,setPending]=useState(false);
 const [error,setError]=useState<string|null>(null);
 async function submit(event:FormEvent){
  event.preventDefault();
  if(pending||name!==campaign.name)return;
  setPending(true);setError(null);
  try{await onDelete(campaign.id,name);onClose();}
  catch(reason){setError(reason instanceof Error?reason.message:'Cancellazione non confermata. Riprova.');}
  finally{setPending(false);}
 }
 return <div className="modal-backdrop" role="presentation">
  <form role="dialog" aria-modal="true" aria-labelledby="delete-campaign-title"
   onSubmit={event=>void submit(event)} className="modal">
   <h2 id="delete-campaign-title">Cancella campagna</h2>
   <p className="muted">{campaign.name}</p>
   <p>La cancellazione è definitiva e non può essere annullata. Verranno eliminati tutti i contenuti della campagna.</p>
   <p>I PG personali dei giocatori resteranno nei rispettivi account, scollegati dalla campagna. Le altre campagne non saranno modificate.</p>
   <label>Digita il nome esatto della campagna per confermare
    <input value={name} onChange={event=>setName(event.target.value)} disabled={pending}
     autoComplete="off" spellCheck={false} autoFocus/>
   </label>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="modal-actions">
    <button type="button" className="secondary" disabled={pending} onClick={onClose}>Annulla</button>
    <button type="submit" disabled={pending||name!==campaign.name}
     className="border border-[var(--dash-danger-border)] bg-[var(--dash-danger-bg)] text-[var(--dash-danger-text)]">
     {pending?'Cancellazione…':'Cancella definitivamente'}
    </button>
   </div>
  </form>
 </div>;
}
