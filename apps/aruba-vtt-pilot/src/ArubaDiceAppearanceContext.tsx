import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {buildDefaultStandardDiceStyles,completeStandardDiceStyles,getStandardDieAppearance} from '../../../src/app/components/session/dice/diceAppearance';
import type {StandardDieAppearance,StandardDieSides} from '../../../src/app/components/session/dice/diceTypes';
import {useArubaDiceScope} from './ArubaDiceScope';

type Value={
 styles:StandardDieAppearance[];
 isLoading:boolean;
 getStandardAppearance:(sides:StandardDieSides)=>StandardDieAppearance;
 saveStyles:(styles:readonly StandardDieAppearance[])=>Promise<StandardDieAppearance[]>;
};
const DiceAppearanceContext=createContext<Value|null>(null);
const storageKey=(userId:string,campaignId:string)=>
 `hollowgate.aruba.dice-styles:${userId}:${campaignId}`;
function readStyles(userId:string|null|undefined,campaignId:string|null|undefined){
 const fallback=buildDefaultStandardDiceStyles();
 if(!userId||!campaignId)return fallback;
 try{
  const raw=window.localStorage.getItem(storageKey(userId,campaignId));
  if(!raw)return fallback;
  const parsed=JSON.parse(raw);
  return Array.isArray(parsed)
   ?completeStandardDiceStyles(parsed as StandardDieAppearance[])
   :fallback;
 }catch{return fallback;}
}
function cacheStyles(userId:string,campaignId:string,styles:StandardDieAppearance[]){
 try{window.localStorage.setItem(storageKey(userId,campaignId),JSON.stringify(styles));}catch{/* browser storage unavailable */}
}
export function DiceAppearanceProvider({children}:{children:ReactNode}){
 const scope=useArubaDiceScope();
 const userId=scope?.userId??null,campaignId=scope?.campaignId??null;
 const serverSync=scope?.standardStylesEnabled===true;
 const [styles,setStyles]=useState(()=>readStyles(userId,campaignId));
 const [isLoading,setIsLoading]=useState(false);
 const loadSequence=useRef(0);
 useEffect(()=>{
  const sequence=++loadSequence.current;
  setStyles(readStyles(userId,campaignId));
  setIsLoading(false);
  if(!userId||!campaignId||!serverSync)return;
  setIsLoading(true);
  void fetch(`/vtt/campaigns/${encodeURIComponent(campaignId)}/dice-standard-styles`,{
   credentials:'same-origin',cache:'no-store',redirect:'error',
   headers:{accept:'application/json'},
  }).then(async response=>{
   if(!response.ok)throw Error('Stili dadi non disponibili');
   const data=await response.json();
   if(!Array.isArray(data?.styles))throw Error('Risposta stili dadi non valida');
   const next=completeStandardDiceStyles(data.styles as StandardDieAppearance[]);
   if(loadSequence.current!==sequence)return;
   cacheStyles(userId,campaignId,next);
   setStyles(next);
  }).catch(()=>{/* keep the cached/local styles during a transient failure */})
   .finally(()=>{if(loadSequence.current===sequence)setIsLoading(false);});
 },[userId,campaignId,serverSync]);
 const getStandardAppearance=useCallback((sides:StandardDieSides)=>
  getStandardDieAppearance(styles,sides)??buildDefaultStandardDiceStyles().find(item=>item.sides===sides)!,
 [styles]);
 const saveStyles=useCallback(async(next:readonly StandardDieAppearance[])=>{
  if(!userId||!campaignId)throw Error('Apri una campagna prima di personalizzare i dadi.');
  const merged=completeStandardDiceStyles(next);
  if(serverSync){
   const response=await fetch(`/vtt/campaigns/${encodeURIComponent(campaignId)}/dice-standard-styles`,{
    method:'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{accept:'application/json','content-type':'application/json'},
    body:JSON.stringify({styles:merged}),
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(typeof data?.error==='string'?data.error:'Salvataggio personalizzazione dadi non riuscito.');
   if(!Array.isArray(data?.styles))throw Error('Conferma personalizzazione dadi non valida.');
   const saved=completeStandardDiceStyles(data.styles as StandardDieAppearance[]);
   cacheStyles(userId,campaignId,saved);
   setStyles(saved);
   return saved;
  }
  try{window.localStorage.setItem(storageKey(userId,campaignId),JSON.stringify(merged));}
  catch{throw Error('Impossibile salvare la personalizzazione dei dadi in questo browser.');}
  setStyles(merged);
  return merged;
 },[userId,campaignId,serverSync]);
 const value=useMemo<Value>(()=>({styles,isLoading,getStandardAppearance,saveStyles}),
  [styles,isLoading,getStandardAppearance,saveStyles]);
 return <DiceAppearanceContext.Provider value={value}>{children}</DiceAppearanceContext.Provider>;
}
export function useDiceAppearance(){
 const context=useContext(DiceAppearanceContext);
 if(!context)throw Error('useDiceAppearance deve essere usato dentro DiceAppearanceProvider.');
 return context;
}
