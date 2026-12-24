// Real Chrome canvas/decoder smoke; no mocked raster output and no live API.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
const moduleUrl=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
let source=readFileSync(new URL('../src/dice-face-image-client.mjs',import.meta.url),'utf8');
for(const name of ['note-image-raster','dice-face-reference']){
 const dependency=readFileSync(new URL(`../../aruba-api/src/${name}.mjs`,import.meta.url),'utf8');
 source=source.replace(`../../aruba-api/src/${name}.mjs`,moduleUrl(dependency));
}
const browser=await chromium.launch({headless:true,channel:process.env.HG_BROWSER_CHANNEL??'chrome'});
try{
 const page=await browser.newPage();
 const results=await page.evaluate(async url=>{
  const {prepareDiceFaceImage,uploadPreparedDiceFace}=await import(url);
  const results=[];
  for(const mime of ['image/png','image/jpeg','image/webp']){
   const canvas=document.createElement('canvas');canvas.width=900;canvas.height=450;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#d12744';ctx.fillRect(0,0,900,450);
   ctx.fillStyle='white';ctx.font='80px sans-serif';ctx.fillText('Faccia 6',100,250);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,.9));
   const prepared=await prepareDiceFaceImage(new File([blob],'face',{type:mime}));
   const decoded=await createImageBitmap(prepared.blob);
   const campaign='b7000000-0000-4000-8000-000000000001';
   const die='b7000000-0000-4000-8000-000000000002';
   const image='b7000000-0000-4000-8000-000000000003';
   const lease='b7000000-0000-4000-8000-000000000004';
   const calls=[];
   const uploaded=await uploadPreparedDiceFace(async(path,options)=>{
    calls.push({path,body:JSON.parse(options.body),method:options.method});
    return {ok:true,json:async()=>options.method==='DELETE'?{released:true}:{
     imageId:image,leaseId:lease,assetPath:image,
     publicUrl:`/vtt/campaigns/${campaign}/dice-face-images/${image}/content`,
     width:prepared.width,height:prepared.height,byteLength:prepared.blob.size,
    }};
   },campaign,die,prepared);
   await uploaded.release();
   results.push({mime,width:decoded.width,height:decoded.height,size:prepared.blob.size,
    outputMime:prepared.blob.type,uploadedBytes:atob(calls[0].body.dataBase64).length,
    releaseLease:calls[1].body.leaseId,lease});
   decoded.close();
  }
  return results;
 },moduleUrl(source));
 for(const result of results){
  assert.equal(result.width,512);assert.equal(result.height,512);
  assert.equal(result.outputMime,'image/webp');
  assert.ok(result.size<=96*1024);assert.equal(result.uploadedBytes,result.size);
  assert.equal(result.releaseLease,result.lease);
 }
 console.log('DICE_FACE_REAL_BROWSER_OK:',JSON.stringify(results));
}finally{await browser.close();}
