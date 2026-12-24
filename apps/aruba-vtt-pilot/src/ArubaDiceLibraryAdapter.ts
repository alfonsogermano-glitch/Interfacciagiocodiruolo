// Native adapter for the original Custom dice services. It is inert until the
// verified server capability and a current campaign scope are published.
import {createDiceLibraryCoreClient} from './dice-library-core-client.mjs';
import {getArubaDiceScope,subscribeArubaDiceScope} from './ArubaDiceScope.tsx';
export {setArubaDiceScope,getArubaDiceScope} from './ArubaDiceScope.tsx';
import {validateCustomDieDefinition} from '../../aruba-api/src/custom-die-contract.mjs';
import type {SavedCustomDie,DiceFormulaFolder} from '../../../src/app/components/session/dice/diceTypes.ts';
export const CUSTOM_DICE_LIBRARY_CHANGED_EVENT='hollowgate:dice-custom-library-changed';
export function isArubaDiceLibraryEnabled(){
  return getArubaDiceScope()?.enabled===true;
}
function scope(){
 const current=getArubaDiceScope();
 if(!current?.enabled)throw Error('Libreria dadi Custom non abilitata per questa sessione.');
 return current;
}
const core=createDiceLibraryCoreClient({getScope:scope});
export function notifyCustomDiceLibraryChanged(){
 window.dispatchEvent(new CustomEvent(CUSTOM_DICE_LIBRARY_CHANGED_EVENT));
}
function assertScope(campaignId?:string,ownerProfileId?:string,allowDisabled=false){
  const current=allowDisabled?getArubaDiceScope():scope();
  if(!current)return null;
 if(campaignId!==undefined&&campaignId!==current.campaignId||ownerProfileId!==undefined&&ownerProfileId!==current.userId)
   throw Error('Ambito libreria dadi non corrispondente alla campagna attiva.');
  return current;
}
function wrap(die:SavedCustomDie):SavedCustomDie{
 customDice.set(die.id,die);
 return die;
}
const customDice=new Map<string,SavedCustomDie>();
subscribeArubaDiceScope(()=>customDice.clear());
export async function loadCustomDice(campaignId:string,ownerProfileId:string){
  if(!assertScope(campaignId,ownerProfileId,true)?.enabled)return [];
 const rows=await core.loadCustomDice(campaignId,ownerProfileId);
 customDice.clear();rows.forEach(die=>customDice.set(die.id,die));
 return rows as SavedCustomDie[];
}
export async function createCustomDie(input:{
 id?:string;campaignId:string;ownerProfileId:string;name:string;sides:number;
 quickRollQuantity?:number;definitionMode?:string;resultDisplayMode?:string;faces:unknown[];
 bodyColor?:string;symbolColor?:string;skinId?:string;effectsEnabled?:boolean;textureScale?:number;
 iconName?:string|null;folderId?:string|null;
}):Promise<SavedCustomDie>{
 assertScope(input.campaignId,input.ownerProfileId);
 const created=await core.createCustomDie({...input,definitionMode:input.definitionMode as never,
  resultDisplayMode:input.resultDisplayMode as never,skinId:input.skinId as never});
 return wrap(created as SavedCustomDie);
}
export async function updateCustomDie(id:string,patch:Record<string,unknown>){
 const die=await core.updateCustomDie(id,patch as never);
 return wrap(die as SavedCustomDie);
}
export async function deleteCustomDie(id:string){await core.deleteCustomDie(id);customDice.delete(id);}
export async function duplicateCustomDie(die:SavedCustomDie,name:string){
 assertScope(die.campaignId,die.ownerProfileId);
  const {id,sortOrder,createdAt,updatedAt,...definition}=die;
  return createCustomDie({...definition,name,
  faces:die.faces.map(face=>({...face,visual:{...face.visual}}))} as never);
}
export async function loadDiceFormulaFolders(campaignId:string,ownerProfileId:string){
  if(!assertScope(campaignId,ownerProfileId,true)?.enabled)return [];
 const folders=await core.loadDiceFormulaFolders(campaignId,ownerProfileId);
 return folders as DiceFormulaFolder[];
}
export async function createDiceFormulaFolder(input:{campaignId:string;ownerProfileId:string;parentFolderId:string|null;name:string;iconName?:string|null}){
 assertScope(input.campaignId,input.ownerProfileId);
 return core.createDiceFormulaFolder(input) as Promise<DiceFormulaFolder>;
}
export async function updateDiceFormulaFolder(id:string,patch:{name?:string;iconName?:string|null}){
 return core.updateDiceFormulaFolder(id,patch) as Promise<DiceFormulaFolder>;
}
export async function deleteDiceFormulaFolder(id:string,deleteContents:boolean){
 await core.deleteDiceFormulaFolder(id,deleteContents);
}
export async function moveDiceLibraryNode(nodeType:'formula'|'custom-die'|'folder',nodeId:string,destinationFolderId:string|null,destinationIndex:number){
 if(nodeType==='custom-die'&&!customDice.has(nodeId))throw Error('Ricarica la libreria dadi prima dello spostamento.');
 await core.moveDiceLibraryNode(nodeType,nodeId,destinationFolderId,destinationIndex);
}
export function resolveCachedCustomDie(id:string){
 const current=scope(),die=customDice.get(id);
 if(!die||die.campaignId!==current.campaignId||die.ownerProfileId!==current.userId)
  throw Error('Ricarica la libreria dadi nella campagna attiva.');
 const {id:dieId,campaignId,ownerProfileId,folderId,sortOrder,createdAt,updatedAt,...definition}=die;
 return validateCustomDieDefinition(definition,{faceImagesEnabled:current.faceImagesEnabled===true,campaignId:current.campaignId});
}
