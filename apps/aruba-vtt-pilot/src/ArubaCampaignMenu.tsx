import {useEffect,useRef,useState} from 'react';
import {CopyIcon as Copy,DownloadSimpleIcon as FileDown,DotsThreeVerticalIcon as MoreVertical,PencilIcon as Pencil,SlidersHorizontalIcon as Settings2,TrashIcon as Trash2,UserGearIcon as UserRoundCog} from '@phosphor-icons/react';
import {useCampaignDeletion} from './ArubaCampaignDeletion';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator,DropdownMenuTrigger} from '../../../src/app/components/ui/dropdown-menu';

/** Shared owner menu. Unsupported operations are deliberately not simulated. */
export function ArubaCampaignMenu({campaignId,name,createdAt,onEdit,onManage,editEnabled=true}:{
 name:string;createdAt:string;onEdit:()=>void;onManage:()=>void;editEnabled?:boolean;
 campaignId:string;
}){
 const deletion=useCampaignDeletion();
 const triggerRef=useRef<HTMLButtonElement|null>(null);
 const [dangerColor,setDangerColor]=useState<string|undefined>();
 useEffect(()=>{
  const element=triggerRef.current;
  if(!element)return;
  const style=getComputedStyle(element);
  setDangerColor(style.getPropertyValue('--dash-danger-menu').trim()||
   style.getPropertyValue('--dash-danger-text').trim()||
   style.getPropertyValue('--dash-danger-border').trim()||undefined);
 },[]);
 return <div className="shrink-0" onClick={event=>event.stopPropagation()}>
  <DropdownMenu>
   <DropdownMenuTrigger asChild>
    <button ref={triggerRef} type="button" aria-label={'Menu campagna '+name}
     className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--dash-muted)] hover:bg-[var(--dash-panel)]">
     <MoreVertical className="h-4 w-4"/>
    </button>
   </DropdownMenuTrigger>
   <DropdownMenuContent align="end" className="max-w-[320px] border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-text)]">
    <DropdownMenuItem disabled={!editEnabled} onSelect={onEdit}><Pencil className="h-4 w-4"/> Impostazioni Campagna</DropdownMenuItem>
    <DropdownMenuItem onSelect={onManage}><Settings2 className="h-4 w-4"/> Gestione campagna</DropdownMenuItem>
    <DropdownMenuItem disabled><Copy className="h-4 w-4"/> Duplica Campagna <small>Prossimamente</small></DropdownMenuItem>
    <DropdownMenuItem disabled><UserRoundCog className="h-4 w-4"/> Seleziona nuovo Game Master <small>Prossimamente</small></DropdownMenuItem>
    <DropdownMenuItem disabled><FileDown className="h-4 w-4"/> Esporta le note <small>Prossimamente</small></DropdownMenuItem>
    <DropdownMenuSeparator/>
    <DropdownMenuItem disabled={!deletion.enabled} onSelect={()=>deletion.request(campaignId)}
     style={dangerColor?{color:dangerColor}:undefined} className="destructive-action">
     <Trash2 className="h-4 w-4"/> Cancella campagna
     {!deletion.enabled&&<small>Non disponibile su Aruba</small>}
    </DropdownMenuItem>
    <DropdownMenuSeparator/>
    <p className="px-2 py-2 text-xs text-[var(--dash-muted)]">
     Creata il {new Date(createdAt).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})}
    </p>
   </DropdownMenuContent>
  </DropdownMenu>
 </div>;
}
