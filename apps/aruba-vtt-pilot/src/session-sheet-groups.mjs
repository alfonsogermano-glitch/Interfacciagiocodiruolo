// Presentation preferences only. Never use browser storage as assignment authority.
const defaults=Object.freeze({pg:true,available:false,npcs:true,monsters:true});
export function sheetGroupKey(userId,campaignId,role){
 if(!/^[\da-f-]{36}$/i.test(userId)||!/^[\da-f-]{36}$/i.test(campaignId)||
  !['gm','player'].includes(role))throw Error('Contesto gruppi non valido');
 return `hollowgate.session-sheet-groups.v1:${userId}:${campaignId}:${role}`;
}
export function readSheetGroups(storage,key){
 try{
  const saved=JSON.parse(storage.getItem(key));
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return {...defaults};
  return Object.fromEntries(Object.entries(defaults).map(([name,value])=>
   [name,typeof saved[name]==='boolean'?saved[name]:value]));
 }catch{return {...defaults};}
}
export function writeSheetGroups(storage,key,groups){
 try{storage.setItem(key,JSON.stringify(Object.fromEntries(
  Object.keys(defaults).map(name=>[name,groups[name]===true]))));}catch{}
}
export function splitGmSheets(characters,assignments){
 if(!Array.isArray(characters)||!(assignments instanceof Map))throw Error('Assegnazioni non verificate');
 return {
  active:characters.filter(c=>c.personalOwnerId||assignments.has(c.id)),
  available:characters.filter(c=>!c.personalOwnerId&&!assignments.has(c.id)),
 };
}
