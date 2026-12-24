// A lease belongs to one upload, never to a deduplicated image path.
export function createScopedDiceFaceUploader({getScope,prepare,upload}){
 function checked(input){
  const scope=getScope();
  if(!scope?.enabled||scope.faceImagesEnabled!==true||
   scope.userId!==input.ownerProfileId||scope.campaignId!==input.campaignId)
   throw Error('Ambito immagini faccia non corrispondente alla sessione.');
  return scope;
 }
 return async input=>{
  const scope=checked(input);
  const stillCurrent=()=>{
   if(checked(input)!==scope)throw Error('La sessione immagini faccia è cambiata.');
  };
  const prepared=await prepare(input.file);
  stillCurrent();
  const result=await upload(input.campaignId,input.customDieId,prepared);
  let released=false,inFlight=null;
  const release=()=>{
   if(released)return Promise.resolve();
   if(inFlight)return inFlight;
   inFlight=Promise.resolve().then(()=>result.release()).then(()=>{released=true;}).finally(()=>{inFlight=null;});
   return inFlight;
  };
  try{stillCurrent();}
  catch(error){
   // Release only this upload's lease. Server TTL handles network failures.
   try{await release();}catch{}
   throw error;
  }
  return {assetPath:result.assetPath,publicUrl:result.publicUrl,release};
 };
}
