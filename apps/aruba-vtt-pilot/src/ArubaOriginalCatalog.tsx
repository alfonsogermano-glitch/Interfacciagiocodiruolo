import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {subscribeCatalogEvents} from './catalog-event-client.mjs';
import {reclaimCharacter} from './ArubaCatalogService';
import {MyCharactersPage,type CampaignCatalogNpc} from '../../../src/app/components/gm/MyCharactersPage';
import {listArubaNarrativeContent} from './client.mjs';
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
export function ArubaOriginalCatalog({user,campaigns,joinedCampaigns,refreshCampaigns,refreshJoinedCampaigns,onJoinInvite,narrativeEnabled,onOpenCampaignNpc}:Scope&{
 user:TopBarQaUser;onJoinInvite:()=>void;narrativeEnabled:boolean;
 onOpenCampaignNpc:(campaignId:string,npcId:string)=>void;
}){
  const [detail,setDetail]=useState<{entityType:'character'|'npc'|'monster';id:string}|null>(null);
  const [catalogRevision,setCatalogRevision]=useState(0);
  const detailRef=useRef(detail);
  detailRef.current=detail;
   const queued=useRef(false);
   const [campaignNpcs,setCampaignNpcs]=useState<CampaignCatalogNpc[]>([]);
   const ownedCampaigns=campaigns.filter(campaign=>campaign.ownerId===user.id);
   const ownedIds=ownedCampaigns.map(campaign=>campaign.id).join(',');
   useEffect(()=>{
    let active=true;
    setCampaignNpcs([]);
    if(narrativeEnabled&&ownedCampaigns.length){
     void Promise.allSettled(ownedCampaigns.map(async campaign=>{
      const items=await listArubaNarrativeContent(fetch,campaign.id,'npcs');
      return items.map((item:CampaignCatalogNpc)=>({
       id:item.id,campaignId:campaign.id,campaignName:campaign.name,
       ruleset:campaign.ruleset,name:item.name??'PNG senza nome',
       description:item.description,chapterId:item.chapterId,
       portraitImageUrl:item.portraitImageUrl,
       portraitSourceImageUrl:item.portraitSourceImageUrl,
       portraitCropArea:item.portraitCropArea,
      }));
     })).then(results=>{
      if(active)setCampaignNpcs(results.flatMap(result=>result.status==='fulfilled'?result.value:[]));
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
 return <ArubaTopBarQaIdentity user={user}>
  <Context.Provider value={{campaigns,joinedCampaigns,refreshCampaigns,refreshJoinedCampaigns}}>
      <MyCharactersPage detailContext={detail} onJoinInvite={onJoinInvite} catalogRevision={catalogRevision}
       campaignNpcs={campaignNpcs} onOpenCampaignNpc={onOpenCampaignNpc}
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
 </ArubaTopBarQaIdentity>;
}
