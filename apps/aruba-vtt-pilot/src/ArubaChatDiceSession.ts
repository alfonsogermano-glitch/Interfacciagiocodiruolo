import {useSyncExternalStore} from 'react';
import type {RollResult} from '../../../src/app/components/session/dice/diceTypes';
let rolls:RollResult[]=[];const listeners=new Set<()=>void>();const emit=()=>listeners.forEach(fn=>fn());
let rerollInSession:((source:RollResult)=>RollResult|null)|null=null;
export function registerArubaChatReroll(callback:((source:RollResult)=>RollResult|null)|null){rerollInSession=callback;}
export function publishArubaRoll(roll:RollResult){rolls=[roll,...rolls.filter(item=>item.id!==roll.id)].slice(0,100);emit();}
export function clearArubaRolls(){rolls=[];emit();}
export function useDiceSession(){
 const current=useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn);},()=>rolls,()=>rolls);
  return {rolls:current,clearLocalHistory:clearArubaRolls,removeRoll:(id:string)=>{rolls=rolls.filter(item=>item.id!==id);emit();},rerollResult:(source:RollResult)=>rerollInSession?.(source)??null};
}
