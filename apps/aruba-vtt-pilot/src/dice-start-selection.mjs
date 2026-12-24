// A committed result must not suppress a start that is still fresh: this is
// what happens when the roller switches windows immediately after throwing.
export function selectFreshDiceStarts(starts,known,senderId,{initial=false,now=Date.now()}={}){
 const fresh=initial?[]:starts.filter(start=>!known.has(start.id)
  &&start.senderId!==senderId
  &&Number.isFinite(Date.parse(start.createdAt))
  &&now-Date.parse(start.createdAt)>=0
  &&now-Date.parse(start.createdAt)<4000);
 for(const start of starts)known.add(start.id);
 return fresh;
}
