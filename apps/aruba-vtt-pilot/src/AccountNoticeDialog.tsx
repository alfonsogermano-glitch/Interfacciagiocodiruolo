import {useEffect,type ReactNode} from 'react';
import {NewspaperIcon,BugIcon,X} from '@phosphor-icons/react';

export type AccountNoticeKind='news'|'bug';
const CONTENT:Record<AccountNoticeKind,{title:string;Icon:typeof BugIcon;body:ReactNode}>={
 news:{title:'News e Novità',Icon:NewspaperIcon,body:<>
  <p>La pagina delle novità del vecchio sito non è ancora stata migrata su Aruba.</p>
  <p>Non esiste quindi ancora un contenuto aggiornato da mostrare qui. Nessun link esterno verrà aperto automaticamente.</p>
 </>},
 bug:{title:'Segnala un Bug',Icon:BugIcon,body:<>
  <p>Il servizio di segnalazione non è ancora collegato ad Aruba.</p>
  <p>Per ora puoi descrivere il problema al gestore del sito: la segnalazione non verrà inviata a un indirizzo inventato.</p>
 </>},
};

export function AccountNoticeDialog({kind,onClose}:{kind:AccountNoticeKind;onClose:()=>void}){
 const {title,Icon,body}=CONTENT[kind];
 useEffect(()=>{
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};
  document.addEventListener('keydown',onKey);
  return()=>document.removeEventListener('keydown',onKey);
 },[onClose]);
 return <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4"
  onClick={onClose}>
  <section role="dialog" aria-modal="true" aria-labelledby="account-notice-title"
   onClick={event=>event.stopPropagation()}
   className="w-full max-w-md rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-6 text-[var(--dash-text)] shadow-2xl">
   <header className="mb-4 flex items-center justify-between gap-3">
    <h2 id="account-notice-title" className="flex items-center gap-2 text-lg font-semibold">
     <Icon className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true"/>{title}
    </h2>
    <button type="button" onClick={onClose} aria-label="Chiudi avviso"
     className="rounded-full p-1 text-[var(--dash-muted)] hover:text-[var(--dash-text)]"><X size={18}/></button>
   </header>
   <div className="space-y-2 text-sm text-[var(--dash-muted)]">{body}</div>
   <div className="mt-6 flex justify-end">
    <button type="button" onClick={onClose} autoFocus
     className="rounded-lg border border-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-[var(--dash-text-strong)]">
     Ho capito
    </button>
   </div>
  </section>
 </div>;
}
