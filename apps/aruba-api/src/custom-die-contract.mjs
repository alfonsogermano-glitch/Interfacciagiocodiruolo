// Native Aruba core contract. No identity, storage URLs or legacy transports
// are accepted as part of a die definition. Image faces need a separate,
// authorized asset lifecycle before they can be enabled.
import {readDiceFaceReference} from './dice-face-reference.mjs';
export class CustomDieRejected extends Error {
 constructor(message,status=400){super(message);this.status=status;}
}
const fields=['name','sides','quickRollQuantity','definitionMode','resultDisplayMode',
 'faces','bodyColor','symbolColor','skinId','effectsEnabled','textureScale','iconName'];
const skins=['none','fire','ice','lightning','poison','stone','metal','obsidian','arcane'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const reject=message=>{throw new CustomDieRejected(message);};
function keys(value,allowed){
 if(!object(value)||Object.keys(value).some(key=>!allowed.includes(key)))
  reject('Campi del dado Custom non validi.');
}
function text(value,max,label){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value))
  reject(`${label} non valido.`);
 return value.trim();
}
function icon(value){
 if(value===null)return null;
 const result=text(value,100,'Icona');
 if(!/^[a-zA-Z0-9:_-]+$/.test(result))reject('Icona non valida.');
 return result;
}
function faces(value,{faceImagesEnabled=false,campaignId=null}={}){
 if(!Array.isArray(value)||value.length>20)reject('Facce del dado non valide.');
 return value.map(face=>{
  keys(face,['index','role','visual','label','numericValue','resultGroup','isLibraryIcon']);
  if(!Number.isInteger(face.index)||face.index<1||face.index>20||
    !['single','tens','units'].includes(face.role))reject('Indice o gruppo della faccia non valido.');
  if(face.numericValue!==null&&(typeof face.numericValue!=='number'||!Number.isFinite(face.numericValue)))
   reject('Valore numerico della faccia non valido.');
  if(face.resultGroup!=null&&(!Number.isSafeInteger(face.resultGroup)||face.resultGroup<1))
   reject('Gruppo risultato non valido.');
  if(face.isLibraryIcon!==undefined&&typeof face.isLibraryIcon!=='boolean')reject('Icona libreria non valida.');
  if(!object(face.visual))reject('Aspetto faccia non valido.');
  let visual;
  if(face.visual.kind==='icon'){
   keys(face.visual,['kind','iconName']);
   visual={kind:'icon',iconName:icon(face.visual.iconName)};
   if(visual.iconName===null)reject('Icona faccia mancante.');
  }else if(face.visual.kind==='text'){
   keys(face.visual,['kind','text']);
   const value=text(face.visual.text,200,'Testo faccia');
   if(value.replace(/\r\n?/g,'\n').split('\n').length>2)reject('La faccia supporta al massimo due righe.');
   visual={kind:'text',text:value.replace(/\r\n?/g,'\n')};
   }else if(face.visual.kind==='image'){
    if(!faceImagesEnabled)
     throw new CustomDieRejected('Le immagini delle facce richiedono lo storage Custom autorizzato, non ancora abilitato.',409);
    try{readDiceFaceReference(face.visual,campaignId);}catch{reject('Riferimento immagine faccia non autorizzato.');}
    visual={kind:'image',assetPath:face.visual.assetPath,publicUrl:face.visual.publicUrl};
  }else reject('Tipo di faccia non valido.');
  return {index:face.index,role:face.role,visual,
   label:face.label==null?null:(face.label===''?'':text(face.label,200,'Etichetta')),
   numericValue:face.numericValue,resultGroup:face.resultGroup??null,
   isLibraryIcon:face.isLibraryIcon??false};
 });
}
export function validateCustomDiePatch(input,options={}){
 keys(input,fields);
 if(Object.keys(input).length===0)reject('Modifica dado vuota.');
 const out={};
 for(const [key,value] of Object.entries(input)){
  switch(key){
   case 'name':out.name=text(value,200,'Nome dado');break;
   case 'iconName':out.iconName=icon(value);break;
   case 'sides':
    if(!Number.isInteger(value)||value<2||value>999)reject('Il dado deve avere da 2 a 999 facce.');
    out.sides=value;break;
   case 'quickRollQuantity':
    if(!Number.isInteger(value)||value<1||value>1000)reject('Quantità non valida.');
    out.quickRollQuantity=value;break;
   case 'definitionMode':
    if(!['faces','numeric'].includes(value))reject('Modalità dado non valida.');
    out.definitionMode=value;break;
   case 'resultDisplayMode':
    if(!['single','grouped'].includes(value))reject('Modalità risultato non valida.');
    out.resultDisplayMode=value;break;
   case 'faces':out.faces=faces(value,options);break;
   case 'bodyColor':case 'symbolColor':
    if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))reject('Colore non valido.');
    out[key]=value.toLowerCase();break;
   case 'skinId':
    if(!skins.includes(value))reject('Aspetto dado non valido.');
    out.skinId=value;break;
   case 'effectsEnabled':
    if(typeof value!=='boolean')reject('Effetti dado non validi.');
    out.effectsEnabled=value;break;
   case 'textureScale':
    if(!Number.isInteger(value)||value<100||value>200)reject('Scala texture non valida.');
    out.textureScale=value;break;
  }
 }
 return out;
}
export function validateCustomDieDefinition(input,options={}){
 const die=validateCustomDiePatch(input,options);
 for(const required of ['name','sides','faces'])if(!(required in die))reject('Definizione dado incompleta.');
 const result={quickRollQuantity:1,definitionMode:'faces',resultDisplayMode:'single',
  bodyColor:'#20242f',symbolColor:'#ffffff',skinId:'none',effectsEnabled:false,
  textureScale:138,iconName:null,...die};
 if(result.definitionMode==='numeric'){
  if(result.faces.length!==0||result.resultDisplayMode!=='single')reject('Il dado numerico non ammette facce o risultati raggruppati.');
 }else{
  if(result.sides>20&&result.sides!==100)reject('Le facce personalizzate sono disponibili fino al d20 e sul d100.');
  const roles=result.sides===100?['tens','units']:['single'];
  const count=result.sides===100?10:result.sides;
  if(result.faces.length!==count*roles.length)reject('Numero di facce configurate non corretto.');
  for(const role of roles){
   const indices=result.faces.filter(face=>face.role===role).map(face=>face.index).sort((a,b)=>a-b);
   if(indices.length!==count||indices.some((index,i)=>index!==i+1))reject('Indici delle facce duplicati o incompleti.');
  }
  if(result.sides===100&&result.quickRollQuantity>500)reject('Il d100 a facce supporta al massimo 500 dadi.');
 }
 if(new TextEncoder().encode(JSON.stringify(result)).length>65536)reject('Definizione dado troppo grande.');
 return result;
}
