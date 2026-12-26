import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {CopyIcon as Copy,CopySimpleIcon as CopyPlus,EyeIcon as Eye,EyeSlashIcon as EyeOff,MagnifyingGlassIcon as Search,TrashIcon as Trash2,UserMinusIcon as UserMinus} from '@phosphor-icons/react';
import {subscribeCatalogEvents} from './catalog-event-client.mjs';
import {reclaimCharacter} from './ArubaCatalogService';
import {MyCharactersPage,type CampaignCatalogNpc} from '../../../src/app/components/gm/MyCharactersPage';
import {listArubaNarrativeContent,saveArubaNarrativeContent,setArubaNarrativeVisibility,deleteArubaNarrativeContent} from './client.mjs';
import {copyArubaNarrativeContent,unassignArubaNarrativeContent} from './campaign-entity-folders-client.mjs';
import {EntityKebabMenu} from '../../../src/app/components/session/shared/EntityKebabMenu';
import {ConfirmDialog} from '../../../src/app/components/shared/ConfirmDialog';
import {Switch} from '../../../src/app/components/ui/switch';
import polaroidFrame from './assets/polaroid-frame.png';
import polaroidTexture from './assets/polaroid-texture.png';
import polaroidNotepad from './assets/polaroid-notepad.jpg';
import pgCoffeeRing from './assets/pg-coffee-ring.png';
import pgNotepad from './assets/pg-notepad-soft-lines.png';
import pgMagnifier from './assets/pg-magnifier.png';
import npcKey from './assets/npc-vintage-key.png';
import {ArubaTopBarQaIdentity,type TopBarQaUser} from './ArubaOriginalTopBarAdapter';
import type {Campaign} from '../../../src/app/campaigns/campaignTypes';
import {unavailableCatalogAction} from './catalog-client.mjs';

type Scope={campaigns:Campaign[];joinedCampaigns:Campaign[];
refreshCampaigns:()=>Promise<void>;refreshJoinedCampaigns:()=>Promise<void>};
const Context=createContext<Scope|null>(null);
export const catalogContractEnabled=true;
export function useCampaign(){
 const scope=useContext(Context);
 if(!scope)throw Error('Contesto catalogo Aruba mancante');
 return {...scope,previewInviteCode:unavailableCatalogAction,joinCampaignByCode:unavailableCatalogAction};
}

const ITEM_MENU_COLORS={panel:'var(--dash-surface)',border:'var(--dash-border-soft)',text:'var(--dash-text)'};

export function ArubaOriginalCatalog({user,campaigns,joinedCampaigns,refreshCampaigns,refreshJoinedCampaigns,onJoinInvite,narrativeEnabled,onOpenCampaignNpc,onOpenCampaignMonster}:Scope&{
 user:TopBarQaUser;onJoinInvite:()=>void;narrativeEnabled:boolean;
 onOpenCampaignNpc:(campaignId:string,npcId:string)=>void;
 onOpenCampaignMonster?:(campaignId:string,monsterId:string)=>void;
}){
  const [detail,setDetail]=useState<{entityType:'character'|'npc'|'monster';id:string}|null>(null);
  const [catalogRevision,setCatalogRevision]=useState(0);
  const detailRef=useRef(detail);
  detailRef.current=detail;
   const queued=useRef(false);
   const [campaignNpcs,setCampaignNpcs]=useState<CampaignCatalogNpc[]>([]);
   const [campaignMonsters,setCampaignMonsters]=useState<CampaignCatalogNpc[]>([]);
   const [actionError,setActionError]=useState<string|null>(null);
   const [actionNotice,setActionNotice]=useState<string|null>(null);
   const [busy,setBusy]=useState(false);
   const [copyItem,setCopyItem]=useState<CampaignCatalogNpc|null>(null);
   const [copyTarget,setCopyTarget]=useState('');
   const [copyError,setCopyError]=useState<string|null>(null);
   const [unassignItem,setUnassignItem]=useState<CampaignCatalogNpc|null>(null);
   const [deleteItem,setDeleteItem]=useState<CampaignCatalogNpc|null>(null);
   const ownedCampaigns=campaigns.filter(campaign=>campaign.ownerId===user.id);
   const ownedIds=ownedCampaigns.map(campaign=>campaign.id).join(',');
   useEffect(()=>{
    let active=true;
    setCampaignNpcs([]);setCampaignMonsters([]);
    if(narrativeEnabled&&ownedCampaigns.length){
     const rows=(campaign:Campaign,kind:'npcs'|'monsters',items:any[]):CampaignCatalogNpc[]=>items.map(item=>({
       kind,id:item.id,campaignId:campaign.id,campaignName:campaign.name,
       ruleset:campaign.ruleset,name:item.name??(kind==='npcs'?'PNG senza nome':'Mostro senza nome'),
       description:item.description,chapterId:item.chapterId,
       visibleToPlayers:item.visibleToPlayers!==false,
       createdAt:typeof item.createdAt==='string'?item.createdAt:undefined,
       portraitImageUrl:item.portraitImageUrl,
       portraitSourceImageUrl:item.portraitSourceImageUrl,
       portraitCropArea:item.portraitCropArea,
     }));
     void Promise.allSettled(ownedCampaigns.flatMap(campaign=>[
       listArubaNarrativeContent(fetch,campaign.id,'npcs').then(items=>rows(campaign,'npcs',items)),
       listArubaNarrativeContent(fetch,campaign.id,'monsters').then(items=>rows(campaign,'monsters',items)),
     ])).then(results=>{
      if(!active)return;
      const all=results.flatMap(result=>result.status==='fulfilled'?result.value:[]);
      setCampaignNpcs(all.filter(item=>item.kind==='npcs'));
      setCampaignMonsters(all.filter(item=>item.kind==='monsters'));
     });
    }
    return()=>{active=false;};
   },[user.id,narrativeEnabled,ownedIds,catalogRevision]);
  useEffect(()=>{
   queued.current=false;
   return subscribeCatalogEvents(()=>{
    // Keep an open editor untouched. Apply queued list invalidation on close.
    if(detailRef.current){queued.current=true;return;}
    setCatalogRevision(value=>value+1);
   });
  },[user.id]);
  useEffect(()=>{
   if(!detail&&queued.current){queued.current=false;setCatalogRevision(value=>value+1);}
  },[detail]);

  const kindOf=(item:CampaignCatalogNpc)=>item.kind??'npcs';
  const refresh=()=>setCatalogRevision(value=>value+1);
  async function duplicateItem(item:CampaignCatalogNpc){
   if(busy)return;setBusy(true);setActionError(null);setActionNotice(null);
   try{
    const kind=kindOf(item);
    const rows=await listArubaNarrativeContent(fetch,item.campaignId,kind);
    const source=rows.find((row:any)=>row.id===item.id);
    if(!source)throw Error('Contenuto non trovato nella campagna');
    const clone:any={...source,id:crypto.randomUUID(),name:'Copia di '+(source.name??item.name)};
    delete clone.createdAt;delete clone.updatedAt;
    await saveArubaNarrativeContent(fetch,item.campaignId,kind,clone);
    refresh();setActionNotice(`"${item.name}" duplicato con successo`);
   }catch(reason){setActionError(reason instanceof Error?reason.message:'Duplicazione non riuscita');}
   finally{setBusy(false);}
  }
  async function toggleVisibility(item:CampaignCatalogNpc){
   if(busy)return;setBusy(true);setActionError(null);setActionNotice(null);
   try{
    const next=item.visibleToPlayers===false;
    await setArubaNarrativeVisibility(fetch,item.campaignId,kindOf(item),item.id,next);
    refresh();
   }catch(reason){setActionError(reason instanceof Error?reason.message:'Visibilit\u00e0 non aggiornata');}
   finally{setBusy(false);}
  }
  async function confirmUnassign(){
   if(!unassignItem||busy)return;setBusy(true);setActionError(null);
   try{
    await unassignArubaNarrativeContent(fetch,unassignItem.campaignId,kindOf(unassignItem),unassignItem.id);
    setUnassignItem(null);refresh();setActionNotice('Contenuto rimosso dalla campagna');
   }catch(reason){setActionError(reason instanceof Error?reason.message:'Rimozione dalla campagna non riuscita');}
   finally{setBusy(false);}
  }
  async function confirmDelete(){
   if(!deleteItem||busy)return;setBusy(true);setActionError(null);
   try{
    await deleteArubaNarrativeContent(fetch,deleteItem.campaignId,kindOf(deleteItem),deleteItem.id);
    setDeleteItem(null);refresh();setActionNotice('Contenuto eliminato definitivamente');
   }catch(reason){setActionError(reason instanceof Error?reason.message:'Eliminazione non riuscita');}
   finally{setBusy(false);}
  }
  async function confirmCopy(){
   if(!copyItem||!copyTarget||busy)return;setBusy(true);setCopyError(null);
   try{
    await copyArubaNarrativeContent(fetch,copyItem.campaignId,kindOf(copyItem),copyItem.id,copyTarget);
    setCopyItem(null);setCopyTarget('');refresh();setActionNotice('Copia completata');
   }catch(reason){setCopyError(reason instanceof Error?reason.message:'Copia non riuscita');}
   finally{setBusy(false);}
  }
  const copyCandidates=copyItem?ownedCampaigns.filter(campaign=>
   campaign.id!==copyItem.campaignId&&campaign.ruleset===copyItem.ruleset):[];
  const campaignItemMenu=(item:CampaignCatalogNpc)=>{
   const kind=kindOf(item),visible=item.visibleToPlayers!==false;
   return <EntityKebabMenu
    colors={ITEM_MENU_COLORS}
    items={[
     {key:'duplicate',icon:<CopyPlus className="h-4 w-4"/>,label:'Duplica',
      disabled:busy,onClick:()=>void duplicateItem(item)},
     {key:'copy',icon:<Copy className="h-4 w-4"/>,label:"Copia in un'altra campagna",
      disabled:busy,onClick:()=>{setCopyItem(item);setCopyTarget('');setCopyError(null);setActionError(null);}},
     {key:'assign-toggle',icon:<UserMinus className="h-4 w-4"/>,label:'Rimuovi dalla campagna',
      disabled:busy,onClick:()=>{setActionError(null);setUnassignItem(item);}},
     ...(kind==='npcs'?[{
      key:'requestable',icon:<Search className="h-4 w-4"/>,label:'Richiedibile',
      onClick:()=>{},disabled:true,tooltip:'Non disponibile per questo set di regole',
      trailing:<Switch checked={false} disabled className="pointer-events-none"/>,
     }]:[]),
     {key:'toggle-visibility',icon:visible?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4"/>,
      label:visible?'Rendi invisibile ai giocatori':'Rendi visibile ai giocatori',
      disabled:busy,onClick:()=>void toggleVisibility(item)},
     {key:'delete',icon:<Trash2 className="h-4 w-4"/>,label:'Elimina definitivamente',
      danger:true,disabled:busy,onClick:()=>{setActionError(null);setDeleteItem(item);}},
    ]}
    footer={<div className="px-2 py-1.5 text-xs" style={{color:ITEM_MENU_COLORS.text,opacity:0.7}}>
     {item.createdAt&&<div>Creato il {new Date(item.createdAt).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})}</div>}
    </div>}
   />;
  };
 return <ArubaTopBarQaIdentity user={user}>
  <Context.Provider value={{campaigns,joinedCampaigns,refreshCampaigns,refreshJoinedCampaigns}}>
      <MyCharactersPage detailContext={detail} onJoinInvite={onJoinInvite} catalogRevision={catalogRevision}
       campaignNpcs={campaignNpcs} campaignMonsters={campaignMonsters}
       onOpenCampaignNpc={onOpenCampaignNpc} onOpenCampaignMonster={onOpenCampaignMonster}
       campaignItemMenu={campaignItemMenu}
      polaroidFrameUrl={polaroidFrame}
      polaroidTexturedFrameUrl={polaroidTexture}
        polaroidInfoBackgroundUrl={polaroidNotepad}
        pgInfoBackgroundUrl={pgNotepad}
        pgPaperDecorationUrl={pgMagnifier}
        pgCoffeeRingUrl={pgCoffeeRing}
       npcPaperDecorationUrl={npcKey}
     onReclaimCharacter={async id=>{await reclaimCharacter(id);setCatalogRevision(value=>value+1);}}
    onOpenDetail={(entityType,id)=>setDetail({entityType,id})} onCloseDetail={()=>setDetail(null)}/>
  </Context.Provider>
  {copyItem&&<div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 p-4" role="presentation"
    onClick={()=>{if(!busy){setCopyItem(null);setCopyError(null);}}}>
   <div role="dialog" aria-modal="true" aria-label="Copia in un'altra campagna"
    className="w-full max-w-sm rounded-2xl border border-[var(--dash-border)] bg-[var(--dash-panel)] p-5 text-[var(--dash-text)] shadow-2xl"
    onClick={event=>event.stopPropagation()}>
    <h3 className="mb-1 text-base font-semibold">Copia in un'altra campagna</h3>
    <p className="mb-4 text-sm opacity-75">Scegli dove copiare {copyItem.name}. L'originale resterà qui invariato.</p>
    <div className="mb-4 max-h-56 space-y-1 overflow-y-auto">
     {copyCandidates.length===0?
      <p className="text-sm opacity-60">Nessuna campagna compatibile trovata (stesso regolamento, diversa da quella attuale).</p>:
      copyCandidates.map(campaign=><button key={campaign.id} type="button" disabled={busy}
       aria-pressed={copyTarget===campaign.id} onClick={()=>setCopyTarget(campaign.id)}
       className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors"
       style={{backgroundColor:copyTarget===campaign.id?'var(--dash-border)':'transparent',color:'var(--dash-text)'}}>
       {campaign.name}
      </button>)}
    </div>
    {copyError&&<p role="alert" className="mb-3 text-xs text-red-300">{copyError}</p>}
    <div className="flex justify-end gap-2">
     <button type="button" disabled={busy} onClick={()=>{setCopyItem(null);setCopyError(null);}}
      className="inline-flex items-center gap-2 rounded-lg border border-[var(--dash-border)] px-4 py-2 text-sm font-medium">Annulla</button>
     <button type="button" disabled={!copyTarget||busy} onClick={()=>void confirmCopy()}
      className="rounded-lg px-4 py-2 text-sm font-semibold text-[#f4efe8]"
      style={{backgroundColor:'var(--dash-border)',opacity:!copyTarget||busy?0.5:1}}>
      {busy?'Copia in corso...':'Conferma'}
     </button>
    </div>
   </div>
  </div>}
  {unassignItem&&<ConfirmDialog
   title={`Rimuovere ${unassignItem.kind==='monsters'?'il mostro':'il PNG'} dalla campagna?`}
   message={`${unassignItem.name} verrà scollegato da questa campagna. Potrai ritrovarlo e riassegnarlo da Personaggi.`}
   confirmLabel="Rimuovi" danger={false}
   extraContent={actionError?<p role="alert" className="text-xs text-red-300">{actionError}</p>:undefined}
   onConfirm={()=>void confirmUnassign()}
   onCancel={()=>{if(!busy)setUnassignItem(null);}}/>}
  {deleteItem&&<ConfirmDialog
   title={`Eliminare definitivamente ${deleteItem.name}?`}
   message="Questa azione non può essere annullata e cancellerà anche tutte le sue tab, comprese quelle nascoste."
   confirmLabel="Elimina definitivamente"
   extraContent={actionError?<p role="alert" className="text-xs text-red-300">{actionError}</p>:undefined}
   onConfirm={()=>void confirmDelete()}
   onCancel={()=>{if(!busy)setDeleteItem(null);}}/>}
  {(actionError||actionNotice)&&!unassignItem&&!deleteItem&&
   <div role={actionError?'alert':'status'} className="fixed bottom-6 right-6 z-[1200] max-w-sm rounded-xl border border-[var(--dash-border)] bg-[var(--dash-panel)] px-4 py-3 text-sm text-[var(--dash-text-strong)] shadow-2xl">
    {actionError||actionNotice}
   </div>}
 </ArubaTopBarQaIdentity>;
}
