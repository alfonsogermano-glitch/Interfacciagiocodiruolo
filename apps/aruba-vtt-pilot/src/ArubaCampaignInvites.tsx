import {useRef,useState,type FormEvent} from 'react';
import {CheckIcon as Check,CopyIcon as Copy,KeyIcon as KeyRound,CircleNotchIcon as Loader2,UserPlusIcon as UserPlus,XIcon as X} from '@phosphor-icons/react';
import {EmbossedLabel} from '../../../src/app/components/shared/EmbossedLabel';
import {joinCampaignInvite,listCampaignInvitees,previewCampaignInvite,respondCampaignAccountInvite,rotateCampaignInvite,sendCampaignAccountInvite} from './client.mjs';

type Campaign={id:string;ownerId:string;name:string;description:string;ruleset:string;createdAt:string;logoUrl?:string|null;coverImageUrl?:string|null};
const fetcher=fetch.bind(window);

export function ArubaOwnerInviteDialog({campaign,userId,onClose,accountInviteEnabled=false,onInviteAccount}:{campaign:Campaign;userId:string;onClose:()=>void;accountInviteEnabled?:boolean;onInviteAccount?:()=>void}){
 const [invite,setInvite]=useState<{code:string;expiresAt:string}|null>(null);
 const [pending,setPending]=useState(false);
 const [copied,setCopied]=useState(false);
 const [error,setError]=useState<string|null>(null);
 async function rotate(){
  if(pending)return;setPending(true);setError(null);setCopied(false);
  try{const value=await rotateCampaignInvite(fetcher,campaign.id,userId);setInvite(value);}
  catch(reason){setInvite(null);setError(reason instanceof Error?reason.message:'Impossibile generare il codice invito');}
  finally{setPending(false);}
 }
 async function copy(){
  if(!invite)return;
  try{await navigator.clipboard.writeText(invite.code);setCopied(true);}
  catch{setError('Copia non disponibile: seleziona manualmente il codice.');}
 }
  return <div className="modal-backdrop" role="presentation" onClick={onClose}>
   <div className="modal aruba-owner-invite-dialog" role="dialog" aria-modal="true" aria-label="Invita giocatori" onClick={event=>event.stopPropagation()}>
   <div className="flex items-center justify-between gap-4"><div><div className="overline">INVITO CAMPAGNA</div><h2>Invita giocatori</h2></div>
    <button type="button" className="secondary" aria-label="Chiudi invito" onClick={onClose}><X className="h-4 w-4"/></button></div>
   <p className="muted">{campaign.name}</p>
   {accountInviteEnabled&&onInviteAccount&&<button type="button" className="secondary" onClick={onInviteAccount}><UserPlus className="h-4 w-4"/>Invita un account</button>}
   {!invite?<p className="footnote">Genera un nuovo codice valido per sette giorni. Un codice precedente verrà revocato.</p>:
    <div className="rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-input)] p-4">
     <div className="overline">CODICE MOSTRATO UNA SOLA VOLTA</div>
     <div className="mt-2 flex items-center gap-2"><div className="min-w-0 flex-1"><EmbossedLabel tone="yellow" size="sm" className="select-all" title={invite.code}>{invite.code}</EmbossedLabel></div>
      <button type="button" className="secondary" onClick={()=>void copy()} aria-label="Copia codice invito">{copied?<Check className="h-4 w-4"/>:<Copy className="h-4 w-4"/>}</button></div>
     <p className="footnote">Scade il {new Date(invite.expiresAt).toLocaleString('it-IT')}.</p>
    </div>}
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Chiudi</button>
    <button type="button" disabled={pending} onClick={()=>void rotate()}>{pending?<Loader2 className="h-4 w-4 animate-spin"/>:<KeyRound className="h-4 w-4"/>}{invite?'Ruota codice':'Genera codice invito'}</button></div>
  </div>
 </div>;
}

export function ArubaJoinInviteDialog({userId,onJoined,onClose}:{userId:string;onJoined:(campaign:Campaign)=>void;onClose:()=>void}){
 const [code,setCode]=useState('');
 const [preview,setPreview]=useState<Campaign|null>(null);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState<string|null>(null);
 async function inspect(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(pending)return;setPending(true);setError(null);setPreview(null);
  try{setPreview(await previewCampaignInvite(fetcher,code,userId));}
  catch(reason){setError(reason instanceof Error?reason.message:'Impossibile verificare il codice invito');}
  finally{setPending(false);}
 }
 async function join(){
  if(pending||!preview)return;setPending(true);setError(null);
  try{const joined=await joinCampaignInvite(fetcher,code,userId);if(joined.id!==preview.id)throw new Error('Campagna invito non corrispondente');onJoined(joined);}
  catch(reason){setError(reason instanceof Error?reason.message:'Impossibile unirsi alla campagna');}
  finally{setPending(false);}
 }
 return <div className="modal-backdrop" role="presentation" onClick={onClose}>
  <div className="modal" role="dialog" aria-modal="true" aria-label="Unisciti a una campagna" onClick={event=>event.stopPropagation()}>
   <div className="flex items-center justify-between gap-4"><div><div className="overline">CODICE INVITO</div><h2>Unisciti a una campagna</h2></div>
    <button type="button" className="secondary" aria-label="Chiudi adesione" onClick={onClose}><X className="h-4 w-4"/></button></div>
   {!preview?<form onSubmit={event=>void inspect(event)}>
    <label>Codice invito<input value={code} onChange={event=>setCode(event.target.value.toUpperCase())} autoFocus maxLength={23} placeholder="HG-0123456789ABCDEF0123" autoComplete="off" spellCheck={false}/></label>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Annulla</button><button type="submit" disabled={pending||!code.trim()}>{pending&&<Loader2 className="h-4 w-4 animate-spin"/>}Continua</button></div>
   </form>:<div>
    <div className="rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-input)] p-4"><div className="overline">CAMPAGNA TROVATA</div><h3 className="mt-2 text-lg text-[var(--dash-text-strong)]">{preview.name}</h3><p className="muted">{preview.description||'Nessuna descrizione'}</p></div>
    <p className="footnote">L’adesione non assegna automaticamente alcun personaggio.</p>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="secondary" disabled={pending} onClick={()=>{setPreview(null);setError(null);}}>Indietro</button><button type="button" disabled={pending} onClick={()=>void join()}>{pending&&<Loader2 className="h-4 w-4 animate-spin"/>}Unisciti</button></div>
   </div>}
  </div>
 </div>;
}

export function ArubaAccountInviteDialog({campaign,userId,onClose,onInvited}:{campaign:Campaign;userId:string;onClose:()=>void;onInvited:()=>void}){
 const [query,setQuery]=useState('');
  const [results,setResults]=useState<{id:string;displayName:string;eligibility:'available'|'member'|'pending'}[]>([]);
  const [selected,setSelected]=useState<{id:string;displayName:string;eligibility:'available'|'member'|'pending'}|null>(null);
 const [pending,setPending]=useState(false);
 const [done,setDone]=useState('');
  const [error,setError]=useState<string|null>(null);
  const searchVersion=useRef(0);
  async function search(value:string){
   const version=++searchVersion.current;
   setQuery(value);setSelected(null);setResults([]);setError(null);
   if(value.trim().length<2){setResults([]);return;}
   try{
     const matches=await listCampaignInvitees(fetcher,userId,campaign.id,value.trim());
     if(version===searchVersion.current)setResults(matches);
   }catch(reason){
    if(version===searchVersion.current)setError(reason instanceof Error?reason.message:'Impossibile cercare gli account');
   }
 }
 async function send(){
  if(!selected||pending)return;setPending(true);setError(null);
  try{
   await sendCampaignAccountInvite(fetcher,userId,campaign.id,selected.id);
   setDone(`Invito inviato a ${selected.displayName}.`);onInvited();
  }catch(reason){setError(reason instanceof Error?reason.message:'Impossibile inviare l’invito');}
  finally{setPending(false);}
 }
  return <div className="modal-backdrop" role="presentation" onClick={onClose}>
   <div className="modal aruba-account-invite-dialog" role="dialog" aria-modal="true" aria-label="Invita un account" onClick={event=>event.stopPropagation()}>
   <div className="flex items-center justify-between gap-4"><div><div className="overline">INVITO ACCOUNT</div><h2>Invita un account</h2></div>
    <button type="button" className="secondary" aria-label="Chiudi invito account" onClick={onClose}><X className="h-4 w-4"/></button></div>
   <p className="muted">{campaign.name}</p>
   {done?<p className="footnote" role="status">{done}</p>:<>
     <label>Account<input value={query} onChange={event=>void search(event.target.value)} placeholder="Cerca per nome" autoFocus autoComplete="off"/></label>
     {!selected&&results.length>0&&<div className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto">
       {results.map(user=><button type="button" key={user.id} disabled={user.eligibility!=='available'}
        onClick={()=>{searchVersion.current++;setSelected(user);setQuery(user.displayName);setResults([]);setError(null);}}
        className="rounded border border-[var(--dash-border-soft)] px-3 py-2 text-left text-sm hover:border-[var(--dash-accent)] disabled:cursor-not-allowed disabled:opacity-60">
        {user.displayName}{user.eligibility==='member'?' (già in Campagna)':user.eligibility==='pending'?' (invito già inoltrato)':''}
      </button>)}
     </div>}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Chiudi</button>
     <button type="button" disabled={pending||!selected} onClick={()=>void send()}>{pending?<Loader2 className="h-4 w-4 animate-spin"/>:<UserPlus className="h-4 w-4"/>}Invia invito</button></div>
   </>}
  </div>
 </div>;
}
export async function acceptCampaignAccountInvite(fetcher,id:string){
 return respondCampaignAccountInvite(fetcher,id,'accept');
}
