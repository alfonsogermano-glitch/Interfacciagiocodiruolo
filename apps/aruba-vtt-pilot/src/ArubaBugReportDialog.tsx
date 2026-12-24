import {useState} from 'react';
import {CircleNotchIcon,PaperPlaneTiltIcon,XIcon} from '@phosphor-icons/react';

/** Same shape as the original bug modal, with the Aruba transport. */
export function ArubaBugReportDialog({onClose}:{onClose:()=>void}){
 const [message,setMessage]=useState('');
 const [sending,setSending]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [sent,setSent]=useState(false);
 const send=async()=>{
  if(!message.trim()||sending)return;
  setSending(true);setError(null);
  try{
   const response=await fetch('/vtt/bug-reports',{method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message.trim()})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error??`Invio non riuscito (HTTP ${response.status})`);
   setSent(true);
  }catch(e){setError(e instanceof Error?e.message:'Invio non riuscito. Riprova.');}
  finally{setSending(false);}
 };
 return <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/85 p-4" onClick={onClose}>
  <section role="dialog" aria-modal="true" aria-labelledby="bug-title" onClick={e=>e.stopPropagation()}
   className="w-full max-w-[460px] rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-bg)] p-8 text-[var(--dash-text)]">
   <button type="button" onClick={onClose} aria-label="Chiudi"
    className="float-right text-[var(--dash-muted)]"><XIcon size={20}/></button>
   {sent?<>
    <h2 id="bug-title" className="mb-4 text-center font-serif text-2xl font-bold">Grazie!</h2>
    <p className="text-center text-sm text-[var(--dash-muted)]">Il tuo report è stato inviato. Grazie per il tuo aiuto!</p>
    <div className="mt-6 flex justify-center">
     <button type="button" onClick={onClose}
      className="rounded-full border-[1.5px] border-[var(--dash-accent)] px-6 py-2 text-[var(--dash-accent)]">Chiudi</button>
    </div>
   </>:<>
    <h2 id="bug-title" className="mb-5 text-center font-serif text-2xl font-bold">Segnala un bug</h2>
    <textarea value={message} maxLength={5000} disabled={sending}
     onChange={event=>setMessage(event.target.value)}
     placeholder="Descrivi cosa è successo, cosa ti aspettavi e come riprodurlo..."
     className="min-h-[130px] w-full box-border rounded-[10px] border border-[var(--dash-border)] bg-[var(--dash-surface)] p-3 text-sm text-[var(--dash-text)]"/>
    {error&&<p role="alert" className="mt-2 text-sm text-[var(--dash-danger-menu,#f87171)]">{error}</p>}
    <div className="mt-6 flex gap-3">
     <button type="button" onClick={onClose} disabled={sending}
      className="flex-1 rounded-full border border-[var(--dash-border)] py-2">Annulla</button>
     <button type="button" onClick={()=>void send()} disabled={sending||!message.trim()}
      className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[var(--dash-accent)] py-2 text-[var(--dash-accent)]">
      {sending?<CircleNotchIcon size={16} className="animate-spin"/>:<PaperPlaneTiltIcon size={16}/>}
      {sending?'Invio…':'Invia report'}
     </button>
    </div>
   </>}
  </section>
 </div>;
}
