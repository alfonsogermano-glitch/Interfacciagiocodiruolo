import {createContext,useContext,useState,type ReactNode} from 'react';
import {ArubaDeleteCampaignDialog} from './ArubaDeleteCampaignDialog';
import {deleteOwnedCampaign} from './campaign-delete.mjs';
type Campaign={id:string;name:string;ownerId:string};
const Context=createContext<{enabled:boolean;request:(id:string)=>void}>({enabled:false,request:()=>{}});
export const useCampaignDeletion=()=>useContext(Context);
export function ArubaCampaignDeletion({userId,enabled,campaigns,onDeleted,children}:{
 userId:string;enabled:boolean;campaigns:Campaign[];onDeleted:(id:string)=>void;children:ReactNode;
}){
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const selected=enabled?campaigns.find(c=>c.id===selectedId&&c.ownerId===userId):undefined;
 return <Context.Provider value={{enabled,request:id=>{
  if(enabled&&campaigns.some(c=>c.id===id&&c.ownerId===userId))setSelectedId(id);
 }}}>
  {children}
  {selected&&<ArubaDeleteCampaignDialog key={selected.id} campaign={selected}
   onClose={()=>setSelectedId(null)} onDelete={async(id,name)=>{
    if(!enabled||!campaigns.some(c=>c.id===id&&c.ownerId===userId))throw Error('Cancellazione non autorizzata');
    await deleteOwnedCampaign(fetch.bind(window),id,name);
    onDeleted(id);
   }}/>}
 </Context.Provider>;
}
