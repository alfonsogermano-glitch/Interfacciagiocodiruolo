// Native transport for the original panel. The scope must
// come from verified bootstrap/current campaign, never from a saved die.
import {validateCustomDieDefinition,validateCustomDiePatch} from '../../aruba-api/src/custom-die-contract.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value){
 if(typeof value!=='string'||!UUID.test(value))throw Error('Identificativo libreria dadi non valido.');
 return value;
}
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function metadata(row,scope,folder=false){
 if(!object(row)||!UUID.test(row.id)||row.campaignId!==scope.campaignId||row.ownerProfileId!==scope.userId||
  !Number.isSafeInteger(row.sortOrder)||row.sortOrder<0||
  [row.createdAt,row.updatedAt].some(value=>typeof value!=='string'||!Number.isFinite(Date.parse(value))))
  throw Error('Risposta libreria dadi non valida.');
 const parent=folder?row.parentFolderId:row.folderId;
 if(parent!==null&&!UUID.test(parent))throw Error('Cartella restituita non valida.');
}
export function createDiceLibraryCoreClient({fetchImpl=globalThis.fetch,getScope}){
 if(typeof fetchImpl!=='function'||typeof getScope!=='function')throw TypeError('Trasporto e ambito verificato richiesti.');
 const observed=new Map();
 function scope(campaignId,userId){
  const current=getScope();
  if(!current||current.enabled!==true)throw Error('Libreria dadi Custom non abilitata.');
  id(current.campaignId);id(current.userId);
  if((campaignId!==undefined&&campaignId!==current.campaignId)||(userId!==undefined&&userId!==current.userId))
   throw Error('Ambito libreria dadi non corrispondente alla sessione attiva.');
  return {...current};
 }
  const key=s=>s.userId+':'+s.campaignId+':'+(s.revision??0);
  const sameScope=(a,b)=>key(a)===key(b)&&a.faceImagesEnabled===b.faceImagesEnabled;
  const validation=s=>({faceImagesEnabled:s.faceImagesEnabled===true,campaignId:s.campaignId});
 const known=(kind,node,s)=>{
  id(node);
  if(observed.get(kind+':'+node)!==key(s))throw Error('Ricarica la libreria dadi nella campagna attiva.');
 };
 async function request(s,suffix,method='GET',body){
  const response=await fetchImpl(`/vtt/campaigns/${s.campaignId}/${suffix}`,{
   method,credentials:'same-origin',cache:'no-store',redirect:'error',
   headers:{accept:'application/json',...(body!==undefined?{'content-type':'application/json'}:{})},
   ...(body!==undefined?{body:JSON.stringify(body)}:{}),
  });
  // Reject late responses after logout, campaign/user switch or capability loss.
  const current=scope();
   if(!sameScope(current,s))throw Error('La campagna o la sessione è cambiata durante la richiesta.');
  const data=await response.json();
  const afterDecode=scope();
   if(!sameScope(afterDecode,s))throw Error('La campagna o la sessione è cambiata durante la richiesta.');
  if(!response.ok)throw Error(typeof data?.error==='string'?data.error:'Libreria dadi non disponibile.');
  return data;
 }
 function die(row,s){
  metadata(row,s);
  const {id:dieId,campaignId,ownerProfileId,folderId,sortOrder,createdAt,updatedAt,...definition}=row;
   return {...validateCustomDieDefinition(definition,validation(s)),id:dieId,campaignId,ownerProfileId,folderId,sortOrder,createdAt,updatedAt};
 }
 function folder(row,s){
  metadata(row,s,true);
  const allowed=['id','campaignId','ownerProfileId','name','iconName','parentFolderId','sortOrder','createdAt','updatedAt'];
  if(Object.keys(row).some(k=>!allowed.includes(k))||typeof row.name!=='string'||!row.name.trim()||row.name.length>200||
   (row.iconName!==null&&(typeof row.iconName!=='string'||!/^[a-zA-Z0-9:_-]{1,100}$/.test(row.iconName))))
   throw Error('Cartella restituita non valida.');
  return {...row};
 }
 function remember(kind,rows,s){
  const ids=new Set();
  for(const row of rows){if(ids.has(row.id))throw Error('Elementi duplicati nella libreria dadi.');ids.add(row.id);}
  for(const row of rows)observed.set(kind+':'+row.id,key(s));
  return rows;
 }
 function ack(data,property){if(data?.[property]!==true)throw Error('Operazione libreria dadi non confermata.');}
 return {
  async loadCustomDice(campaignId,userId){
   const s=scope(campaignId,userId),data=await request(s,'custom-dice');
   if(!Array.isArray(data?.dice)||data.dice.length>200)throw Error('Lista dadi non valida.');
   return remember('custom-die',data.dice.map(row=>die(row,s)),s);
  },
  async createCustomDie(input){
   if(!object(input))throw Error('Definizione dado non valida.');
   const {campaignId,ownerProfileId,id:dieId,folderId=null,...definition}=input;
   const s=scope(campaignId,ownerProfileId);
   if(dieId!==undefined)id(dieId);
   if(folderId!==null)known('folder',folderId,s);
    const body={...validateCustomDieDefinition(definition,validation(s)),...(dieId!==undefined?{id:dieId}:{}),folderId};
   const result=die((await request(s,'custom-dice','POST',body))?.die,s);
   return remember('custom-die',[result],s)[0];
  },
  async updateCustomDie(dieId,patch){
   const s=scope();known('custom-die',dieId,s);
    const result=die((await request(s,'custom-dice/'+dieId,'PATCH',validateCustomDiePatch(patch,validation(s))))?.die,s);
   return remember('custom-die',[result],s)[0];
  },
  async deleteCustomDie(dieId){
   const s=scope();known('custom-die',dieId,s);
   ack(await request(s,'custom-dice/'+dieId,'DELETE'),'deleted');observed.delete('custom-die:'+dieId);
  },
  async loadDiceFormulaFolders(campaignId,userId){
   const s=scope(campaignId,userId),data=await request(s,'dice-folders');
   if(!Array.isArray(data?.folders)||data.folders.length>200)throw Error('Lista cartelle non valida.');
   return remember('folder',data.folders.map(row=>folder(row,s)),s);
  },
  async createDiceFormulaFolder(input){
   if(!object(input))throw Error('Cartella non valida.');
   const {campaignId,ownerProfileId,name,iconName=null,parentFolderId=null}=input;
   const s=scope(campaignId,ownerProfileId);
   if(parentFolderId!==null)known('folder',parentFolderId,s);
   const result=folder((await request(s,'dice-folders','POST',{name,iconName,parentFolderId}))?.folder,s);
   return remember('folder',[result],s)[0];
  },
  async updateDiceFormulaFolder(folderId,patch){
   const s=scope();known('folder',folderId,s);
   if(!object(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!['name','iconName'].includes(k)))
    throw Error('Modifica cartella non valida.');
   const result=folder((await request(s,'dice-folders/'+folderId,'PATCH',patch))?.folder,s);
   return remember('folder',[result],s)[0];
  },
  async deleteDiceFormulaFolder(folderId,deleteContents){
   const s=scope();known('folder',folderId,s);
   if(typeof deleteContents!=='boolean')throw Error('Conferma eliminazione cartella richiesta.');
   ack(await request(s,'dice-folders/'+folderId,'DELETE',{deleteContents}),'deleted');
   // Subtree contents may have been removed: require a reload before mutating
   // cached IDs again rather than guessing what survived.
   observed.clear();
  },
  async moveDiceLibraryNode(nodeType,nodeId,destinationFolderId,destinationIndex){
   const s=scope();
   if(!['formula','custom-die','folder'].includes(nodeType)||!Number.isInteger(destinationIndex)||destinationIndex<0||destinationIndex>1000)
    throw Error('Spostamento libreria non valido.');
   if(nodeType==='formula')id(nodeId);else known(nodeType,nodeId,s);
   if(destinationFolderId!==null)known('folder',destinationFolderId,s);
   ack(await request(s,'dice-library/move','POST',{nodeType,nodeId,destinationFolderId,destinationIndex}),'moved');
  },
 };
}
