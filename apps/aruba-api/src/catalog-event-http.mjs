import {createCatalogEventStream} from './catalog-event-stream.mjs';
export function withCatalogEvents({fallback,getSessionUser,changes,path='/vtt/catalog/events',eventName='catalog-changed'}){
  if(!['/vtt/catalog/events','/vtt/notifications/events'].includes(path))throw TypeError('Invalid stream path');
  const stream=createCatalogEventStream({changes,eventName});
  return async(req,res)=>{
   if(req.url!==path)return fallback(req,res);
  const reject=status=>{
   res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});
   res.end(JSON.stringify({error:status===401?'Non autenticato':'Catalogo non disponibile'}));
  };
  if(req.method!=='GET')return reject(405);
  const matches=(req.headers.cookie??'').split(';').map(value=>value.trim())
   .filter(value=>value.startsWith('__Host-hg_session='));
  const token=matches.length===1?matches[0].slice('__Host-hg_session='.length):null;
  if(!/^[A-Za-z0-9_-]{43}$/.test(token??''))return reject(401);
  try{
   const user=await getSessionUser(token);
   if(!user)return reject(401);
   return stream.open(user.id,res,async()=> (await getSessionUser(token))?.id===user.id);
  }catch{
   if(!res.headersSent)reject(503);else res.end();
  }
 };
}
