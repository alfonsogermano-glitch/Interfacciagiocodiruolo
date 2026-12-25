// Small verified scope store for the original dice components. The campaign
// and identity come only from the authenticated bootstrap published by main.tsx.
import {useSyncExternalStore} from 'react';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Scope={userId:string;campaignId:string;enabled:boolean;faceImagesEnabled?:boolean;standardStylesEnabled?:boolean};
let current:Readonly<Scope&{revision:number}>|null=null;
let revision=0;
const listeners=new Set<()=>void>();
const emit=()=>listeners.forEach(listener=>listener());
function subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function setArubaDiceScope(scope:Scope|null){
 if(scope&&(!UUID.test(scope.userId)||!UUID.test(scope.campaignId)))throw Error('Ambito dadi non valido.');
  revision++;
  current=scope?Object.freeze({...scope,revision}):null;
 if(scope){
  sessionStorage.setItem('hollowgate.aruba.dice-user',scope.userId);
  sessionStorage.setItem('hollowgate.aruba.dice-campaign',scope.campaignId);
  sessionStorage.setItem('hollowgate.aruba.dice-library-core',scope.enabled?'1':'0');
 }else{
  sessionStorage.removeItem('hollowgate.aruba.dice-user');
  sessionStorage.removeItem('hollowgate.aruba.dice-campaign');
  sessionStorage.removeItem('hollowgate.aruba.dice-library-core');
 }
 emit();
}
export function getArubaDiceScope(){return current;}
export function subscribeArubaDiceScope(listener:()=>void){return subscribe(listener);}
export function useArubaDiceScope(){return useSyncExternalStore(subscribe,()=>current,()=>null);}
export function useAuth(){
 const scope=useArubaDiceScope();
 return {user:scope?{id:scope.userId}:null,session:null};
}
export function useCampaign(){
 const scope=useArubaDiceScope();
 return {activeCampaign:scope?{id:scope.campaignId}:null,activeCampaignId:scope?.campaignId??null};
}
