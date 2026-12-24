import {useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {GearIcon as SettingsIcon,UserCircleIcon as UserCircle2,ShieldIcon as Shield,XIcon as X} from '@phosphor-icons/react';
import {PALETTES} from './account-settings.mjs';
import {ArubaAdminUsers} from './ArubaAdminUsers';
import {ArubaAccountProfile} from './ArubaAccountProfile';

type Settings={language:'it'|'en';palette:string};
type User={id:string;email:string;displayName:string;avatarUrl?:string;role:'standard'|'admin'};
export function ArubaAccountSettings({user,draft,onDraftChange,onSave,onClose,onProfileUpdated,
 adminUsersEnabled=false}:{
 user:User;draft:Settings;onDraftChange:(value:Settings)=>void;onSave:()=>void;onClose:()=>void;
 onProfileUpdated:(user:User)=>void;adminUsersEnabled?:boolean;
}){
  const [tab,setTab]=useState<'general'|'profile'|'administration'>('general');
  const contentRef=useRef<HTMLDivElement>(null);
 const tabs=[['general','Generale',SettingsIcon],['profile','Profilo',UserCircle2],
  ...(user.role==='admin'?[['administration','Amministrazione',Shield] as const]:[]) ] as const;
  return createPortal(<div data-dashboard-palette={draft.palette} role="dialog" aria-modal="true"
   aria-label="Impostazioni" className="fixed inset-0 z-[20000] flex items-center justify-center bg-black/70 p-4">
   <div data-settings-panel className="flex h-[min(720px,calc(100vh-2rem))] w-full max-w-2xl min-h-0 flex-col rounded-2xl border border-[var(--dash-border)] bg-[var(--dash-surface)] p-6 text-[var(--dash-text)] shadow-2xl">
    <header className="mb-5 flex shrink-0 items-center justify-between">
    <span className="text-xs uppercase tracking-[.14em] text-[var(--dash-accent-2)]">Impostazioni</span>
    <button type="button" onClick={onClose} aria-label="Chiudi Impostazioni"
     className="rounded-md p-2 text-[var(--dash-muted)] hover:bg-[var(--dash-surface-2)]"><X size={16}/></button>
   </header>
    <nav aria-label="Sezioni Impostazioni" className="mb-6 flex shrink-0 gap-2 overflow-x-auto border-b border-[var(--dash-border)]">
     {tabs.map(([id,label,Icon])=><button type="button" key={id} onClick={()=>{setTab(id);if(contentRef.current)contentRef.current.scrollTop=0;}}
      aria-current={tab===id?'page':undefined}
      className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm ${tab===id?'border-[var(--dash-accent)] text-[var(--dash-text-strong)]':'border-transparent text-[var(--dash-muted)] hover:text-[var(--dash-text)]'}`}>
      <Icon size={16}/>{label}</button>)}
    </nav>
    <div ref={contentRef} data-settings-content className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2">
   {tab==='general'?<>
    <section className="border-b border-[var(--dash-border)] pb-5">
     <h2 className="mb-3 text-sm font-medium text-[var(--dash-text-strong)]">Personalizzazione</h2>
     <div className="space-y-4">
      <label className="block text-sm">Lingua
       <select value={draft.language} onChange={event=>onDraftChange({...draft,language:event.target.value as Settings['language']})}
        className="mt-2 w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2">
        <option value="it">Italiano</option><option value="en">English</option>
       </select>
      </label>
      <label className="block text-sm">Palette
       <select value={draft.palette} onChange={event=>onDraftChange({...draft,palette:event.target.value as Settings['palette']})}
        className="mt-2 w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2">
        {PALETTES.map(([id,label])=><option key={id} value={id}>{label}</option>)}
       </select>
      </label>
     </div>
    </section>
    <div className="mt-6 flex justify-end gap-3">
     <button type="button" onClick={onClose} className="rounded-md border border-[var(--dash-border-soft)] px-4 py-2 text-sm">Esci senza salvare</button>
     <button type="button" onClick={onSave} className="rounded-md border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-4 py-2 text-sm">Salva impostazioni</button>
    </div>
   </>:null}
   <div hidden={tab!=='profile'}>
    <ArubaAccountProfile user={user} onUpdated={onProfileUpdated}
     onClose={onClose} palette={draft.palette}/>
   </div>
    {tab==='administration'&&user.role==='admin'&&adminUsersEnabled&&<ArubaAdminUsers actorId={user.id}/>}
    </div>
   </div>
 </div>,document.body);
}
