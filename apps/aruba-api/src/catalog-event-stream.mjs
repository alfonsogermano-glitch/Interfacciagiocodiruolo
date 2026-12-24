// User-scoped invalidation only: no sheet IDs, contents, names or ownership
// information. Normal catalog GET endpoints retain all authorization checks.
export function createCatalogEventStream({changes,eventName='catalog-changed'}){
 if(typeof changes?.subscribe!=='function')throw TypeError('Catalog change source required');
 if(!['catalog-changed','notifications-changed'].includes(eventName))throw TypeError('Invalid event name');
 return {
  open(userId,res,verifySession){
   res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8',
    'cache-control':'no-store, no-transform','x-accel-buffering':'no',
    'x-content-type-options':'nosniff'});
   let closed=false,pending=false,dirty=false;
   let unsubscribe=()=>{};
   let timer;
   const close=()=>{
    if(closed)return;
    closed=true;clearInterval(timer);unsubscribe();res.end();
   };
   const send=async(changed=false)=>{
    dirty ||= changed;
    if(closed||pending)return;
    pending=true;
    try{
     do{
      const invalidate=dirty;dirty=false;
      if(!(await verifySession())){close();return;}
      if(closed)return;
       if(res.write(invalidate?`event: ${eventName}\ndata: {}\n\n`:': keepalive\n\n')===false){
       close();return;
      }
     }while(dirty&&!closed);
    }catch{close();}
    finally{pending=false;}
   };
   res.on('close',close);
   unsubscribe=changes.subscribe(userId,()=>void send(true));
   timer=setInterval(()=>void send(),15000);
   void send(true);
  },
 };
}
