import {useState} from 'react';

export function ArubaLeaveCampaignDialog({name,onLeave,onClose}:{
 name:string;onLeave:()=>Promise<void>;onClose:()=>void;
}){
 const [pending,setPending]=useState(false);
 const [error,setError]=useState<string|null>(null);
 async function confirm(){
  if(pending)return;
  setPending(true);setError(null);
  try{await onLeave();onClose();}
  catch(reason){setError(reason instanceof Error?reason.message:'Impossibile lasciare la campagna');}
  finally{setPending(false);}
 }
 return <div className="modal-backdrop" role="presentation">
  <div className="modal" role="dialog" aria-modal="true" aria-labelledby="leave-campaign-title">
   <h2 id="leave-campaign-title">Lascia la campagna</h2>
   <p className="muted">{name}</p>
   <p>Vuoi lasciare questa campagna? I tuoi personaggi saranno scollegati e resteranno nel tuo account, disponibili per altre campagne. Non verranno cancellati.</p>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="modal-actions">
    <button type="button" className="secondary" disabled={pending} onClick={onClose}>Annulla</button>
    <button type="button" disabled={pending} onClick={()=>void confirm()}>
     {pending?'Uscita in corso…':'Lascia la campagna'}
    </button>
   </div>
  </div>
 </div>;
}
