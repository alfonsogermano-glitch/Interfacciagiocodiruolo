import {useEffect,useState} from 'react';
import {useArubaCampaignNotesContext} from './ArubaCampaignNotesContext';
import {loadCampaignDocumentOrNull,saveCampaignDocument} from './ArubaCampaignDocuments';
export {useAuth} from './ArubaCampaignNotesContext';

type NotesOrder={campaignNotes:string[];gmNotes:string[]};
const orders=new Map<string,NotesOrder>();
const loading=new Map<string,Promise<void>>();
const EVENT='hollowgate:notes-order-changed';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function normalizeOrder(value:unknown):NotesOrder{
 const source=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const list=(input:unknown)=>{
  if(!Array.isArray(input)||input.length>100)return [];
  const ids=input.filter((id):id is string=>typeof id==='string'&&UUID.test(id));
  return new Set(ids).size===ids.length?ids:[];
 };
 return {campaignNotes:list(source.campaignNotes),gmNotes:list(source.gmNotes)};
}
function notify(){if(typeof window!=='undefined')window.dispatchEvent(new Event(EVENT));}
async function ensureLoaded(campaignId:string){
 if(orders.has(campaignId))return;
 if(!loading.has(campaignId)){
  const task=loadCampaignDocumentOrNull<unknown>(campaignId,'notes-order')
   .then(value=>{orders.set(campaignId,normalizeOrder(value));})
   .finally(()=>{loading.delete(campaignId);});
  loading.set(campaignId,task);
 }
 await loading.get(campaignId);
}
export function useCampaign(){
 const {campaignId,ownerId,enabled}=useArubaCampaignNotesContext();
 const activeId=enabled?campaignId:null;
 const [order,setOrder]=useState<NotesOrder|undefined>(()=>activeId?orders.get(activeId):undefined);
 useEffect(()=>{
  if(!activeId)return;
  let active=true;
  const sync=()=>{if(active)setOrder(orders.get(activeId));};
  window.addEventListener(EVENT,sync);
  sync();
  if(!orders.has(activeId))void ensureLoaded(activeId).then(sync).catch(()=>{if(active)setOrder(undefined);});
  return()=>{active=false;window.removeEventListener(EVENT,sync);};
 },[activeId]);
 async function updateCampaign(targetId:string,changes:Record<string,unknown>){
  if(!enabled||!campaignId||targetId!==campaignId)
   throw Error('Campagna Note non attiva');
  if(!changes||typeof changes!=='object'||Array.isArray(changes))
   throw Error('Aggiornamento campagna non valido');
  const keys=Object.keys(changes);
  if(!keys.length||keys.some(key=>!['tabOrderCampaignNotes','tabOrderGmNotes'].includes(key)))
   throw Error('Aggiornamento campagna non supportato');
  await ensureLoaded(campaignId);
  const previous=orders.get(campaignId)??{campaignNotes:[],gmNotes:[]};
  const next:NotesOrder={...previous};
  if(Object.hasOwn(changes,'tabOrderCampaignNotes')){
   if(!Array.isArray(changes.tabOrderCampaignNotes)||
    changes.tabOrderCampaignNotes.length>100||
    changes.tabOrderCampaignNotes.some(id=>typeof id!=='string'||!UUID.test(id))||
    new Set(changes.tabOrderCampaignNotes).size!==changes.tabOrderCampaignNotes.length)
    throw Error('Ordine note non valido');
   next.campaignNotes=changes.tabOrderCampaignNotes as string[];
  }
  if(Object.hasOwn(changes,'tabOrderGmNotes')){
   if(!Array.isArray(changes.tabOrderGmNotes)||changes.tabOrderGmNotes.length>100||
    changes.tabOrderGmNotes.some(id=>typeof id!=='string'||!UUID.test(id))||
    new Set(changes.tabOrderGmNotes).size!==changes.tabOrderGmNotes.length)
    throw Error('Ordine note GM non valido');
   next.gmNotes=changes.tabOrderGmNotes as string[];
  }
  orders.set(campaignId,next);notify();
  try{await saveCampaignDocument(fetch,campaignId,'notes-order',next);}
  catch(error){orders.set(campaignId,previous);notify();throw error;}
 }
 const current=activeId?order??orders.get(activeId):undefined;
 return {
  activeCampaignId:enabled?campaignId:null,
  activeCampaign:enabled&&ownerId?{
   ownerId,
   ...(current?.campaignNotes.length?{tabOrderCampaignNotes:current.campaignNotes}:{}),
   ...(current?.gmNotes.length?{tabOrderGmNotes:current.gmNotes}:{}),
  }:null,
  updateCampaign,
 };
}
