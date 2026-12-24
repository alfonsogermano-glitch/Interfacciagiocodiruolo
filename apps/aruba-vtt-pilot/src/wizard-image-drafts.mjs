// Browser-memory only. A preview is NOT an uploaded/persisted media record.
// The server commits character + all selected media in one transaction.
const drafts=new Map();
let scope=null;
export function resetWizardImageScope(actor){
 if(scope!==actor){drafts.clear();scope=actor;}
}
export function stageWizardImage(url,source=null){
 if(!/^data:image\/(?:jpeg|png|webp);base64,/.test(url))throw Error('Anteprima immagine non valida');
 const requestId=crypto.randomUUID(),preview=url+'#hg-draft='+requestId;
 drafts.set(preview,{url,source,requestId});
 return preview;
}
function image(url,revision){
 const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url??'');
 if(!match)throw Error('Immagine della bozza non valida: selezionala di nuovo.');
 return {mimeType:match[1],dataBase64:match[2],revision};
}
export function wizardMediaPayload(character,knownMedia={}){
 const media={};let requestId=null;
 for(const [role,key] of [['portrait','portraitImageUrl'],['cover','coverImageUrl']]){
  const url=character[key],draft=drafts.get(url);
  if(draft){
   requestId??=draft.requestId;
   media[role]=image(draft.url,knownMedia[role]??0);
   if(role==='portrait'&&draft.source)media.source=image(draft.source,knownMedia.source??0);
  }else if(typeof url==='string'&&url.startsWith('data:')){
   throw Error('Anteprima non più disponibile: seleziona di nuovo la foto. La bozza non è stata salvata.');
  }else if(typeof url==='string'&&url&&!url.startsWith('/vtt/')){
   throw Error('Per salvare una nuova foto su Aruba usa il selettore immagine, non un URL esterno.');
  }
 }
 return requestId?{media,requestId}:null;
}
