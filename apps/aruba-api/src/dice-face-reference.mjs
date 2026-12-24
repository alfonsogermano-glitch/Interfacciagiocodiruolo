const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const pattern=new RegExp(`^/vtt/campaigns/(${UUID})/dice-face-images/(${UUID})/content$`);
export function diceFaceImageSource(campaign,image){
 const value=`/vtt/campaigns/${campaign}/dice-face-images/${image}/content`;
 if(!pattern.test(value))throw Error('Riferimento faccia non valido.');
 return value;
}
export function readDiceFaceReference(visual,campaign=null){
 if(!visual||typeof visual!=='object'||Array.isArray(visual)||
  Object.keys(visual).sort().join(',')!=='assetPath,kind,publicUrl'||visual.kind!=='image'||
  typeof visual.publicUrl!=='string')throw Error('Riferimento immagine faccia non valido.');
 const match=pattern.exec(visual.publicUrl);
 if(!match||visual.assetPath!==match[2]||(campaign!==null&&campaign!==match[1]))
  throw Error('La faccia deve usare un’immagine Aruba della stessa campagna.');
 return {campaignId:match[1],imageId:match[2]};
}
