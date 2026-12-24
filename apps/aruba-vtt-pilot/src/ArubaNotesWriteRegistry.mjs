/**
 * Notes are saved independently from character sheet JSON.
 * The host detail must not close while either save queue is unfinished.
 * Pure module intentionally has no browser storage or timers.
 */
const records=new Map();
const key=(campaignId,characterId)=>campaignId+'/'+characterId;
const record=(campaignId,characterId)=>{
 const id=key(campaignId,characterId);
 let found=records.get(id);
  if(!found){found={pending:new Map(),errors:new Map(),listeners:new Set()};records.set(id,found);}
 return found;
};
const errorOf=value=>value.errors.values().next().value??null;
const broadcast=value=>{for(const listener of value.listeners){
 try{listener(errorOf(value));}catch{/* Observers must not alter write outcomes. */}
}};
export function registerArubaNoteWrite(campaignId,characterId,noteId,promise){
 const current=record(campaignId,characterId);
 current.pending.set(noteId,promise);
 // Handle both outcomes without creating an unhandled rejected .finally.
 void promise.then(()=>{
  if(current.pending.get(noteId)===promise){
   current.pending.delete(noteId);current.errors.delete(noteId);broadcast(current);
  }
 },error=>{
  if(current.pending.get(noteId)===promise){
   current.pending.delete(noteId);
    current.errors.set(noteId,error instanceof Error?error.message:'Salvataggio Note fallito');
   broadcast(current);
  }
 });
}
export async function awaitArubaNoteWrites(campaignId,characterId){
 const current=record(campaignId,characterId);
 // Edits can be queued while an earlier batch is settling. Drain those too;
 // never let one note's success clear another note's unsaved failure.
 while(current.pending.size){
  const result=await Promise.allSettled([...current.pending.values()]);
  const failure=result.find(item=>item.status==='rejected');
  if(failure)throw failure.reason;
 }
 if(errorOf(current))throw Error(errorOf(current));
}
export function subscribeArubaNoteError(campaignId,characterId,listener){
 const current=record(campaignId,characterId);
 current.listeners.add(listener);
  try{listener(errorOf(current));}catch{/* Isolate presentation listeners. */}
 return ()=>current.listeners.delete(listener);
}
