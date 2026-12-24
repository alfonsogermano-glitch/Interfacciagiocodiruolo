import {useRef,useState} from 'react';
import {TrashIcon as Trash2,ArrowCounterClockwiseIcon as RotateCcw} from '@phosphor-icons/react';
import {EntityKebabMenu} from '../../../src/app/components/session/shared/EntityKebabMenu';
import {ConfirmDialog} from '../../../src/app/components/shared/ConfirmDialog';

export function ArubaCampaignTrashMenu({trash}:{
 trash:{canEmptyTrash:boolean;canRestoreAll:boolean;count:number;emptyTrash:()=>Promise<void>;restoreAll:()=>Promise<void>};
}){
 const [confirm,setConfirm]=useState<'empty'|'restore-all'|null>(null),[busy,setBusy]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const pending=useRef(false);
 if(!trash.canEmptyTrash&&!trash.canRestoreAll)return null;
 const performAction=async()=>{
  if(pending.current)return;
  pending.current=true;setBusy(true);setError(null);
  try{if(confirm==='restore-all')await trash.restoreAll();else await trash.emptyTrash();setConfirm(null);}
  catch(e){setError(e instanceof Error?e.message:'Operazione non riuscita');}
  finally{pending.current=false;setBusy(false);}
 };
 return <div aria-label="Menù cestino">
  <EntityKebabMenu disabled={busy}
   colors={{panel:'var(--dash-panel)',border:'var(--dash-border)',text:'var(--dash-text)'}}
   items={[
    {key:'restore-all',icon:<RotateCcw className="h-4 w-4"/>,label:'Ripristina tutti',
     disabled:!trash.canRestoreAll||trash.count===0||busy,
     tooltip:trash.canRestoreAll?undefined:'Servizio ripristino completo non ancora disponibile',
     onClick:()=>{setError(null);setConfirm('restore-all');}},
    {key:'empty',icon:<Trash2 className="h-4 w-4"/>,label:'Svuota cestino',
     disabled:!trash.canEmptyTrash||trash.count===0||busy,danger:true,
     onClick:()=>{setError(null);setConfirm('empty');}},
   ]}/>
  {confirm&&<ConfirmDialog title={confirm==='restore-all'?'Ripristinare tutti gli elementi?':'Svuotare il cestino?'}
   danger={confirm==='empty'}
   message={(confirm==='restore-all'?
    'Tutte le note e le cartelle nel cestino di questa campagna verranno ripristinate. Le note ripristinate saranno private; potrai mostrarle dal loro menù.':
    'Tutte le note e le cartelle già nel cestino di questa campagna saranno eliminate definitivamente. Le note attive e le immagini non verranno toccate.')+(error?'\n\n'+error:'')}
   confirmLabel={busy?'Operazione in corso…':confirm==='restore-all'?'Ripristina tutti':'Elimina definitivamente'}
   onConfirm={()=>void performAction()} onCancel={()=>{if(!pending.current)setConfirm(null);}}/>}
 </div>;
}
