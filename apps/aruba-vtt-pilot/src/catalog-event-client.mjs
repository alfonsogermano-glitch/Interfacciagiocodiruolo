export function subscribeCatalogEvents(onChange,{EventSourceImpl=globalThis.EventSource}={}){
 if(typeof EventSourceImpl!=='function')return ()=>{};
 const source=new EventSourceImpl('/vtt/catalog/events');
 let closed=false;
 const refresh=()=>{if(!closed)onChange();};
 source.addEventListener('open',refresh);
 source.addEventListener('catalog-changed',refresh);
 return ()=>{closed=true;source.close();};
}
