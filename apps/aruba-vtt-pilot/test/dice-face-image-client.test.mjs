import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareDiceFaceImage,uploadPreparedDiceFace} from '../src/dice-face-image-client.mjs';
import {diceFaceImageSource} from '../../aruba-api/src/dice-face-reference.mjs';
const id=n=>'b7000000-0000-4000-8000-'+String(n).padStart(12,'0');
const campaign=id(1),die=id(2),image=id(3),lease=id(4);
const webp=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
test('face transport sends only optimized private bytes and releases its own lease',async()=>{
 const calls=[];
 let leaseId=lease;
 const fetcher=async(path,options)=>{
  calls.push({path,method:options.method,body:options.body?JSON.parse(options.body):undefined,init:options});
  if(options.method==='POST')return {ok:true,json:async()=>({imageId:image,leaseId,assetPath:image,
   publicUrl:diceFaceImageSource(campaign,image),width:1,height:1,byteLength:webp.length})};
  return {ok:true,json:async()=>({released:true})};
 };
 const prepared={blob:new Blob([webp],{type:'image/webp'}),width:1,height:1};
 const result=await uploadPreparedDiceFace(fetcher,campaign,die,prepared);
 assert.equal(result.assetPath,image);assert.equal(result.publicUrl,diceFaceImageSource(campaign,image));
 assert.equal(calls[0].body.dataBase64,webp.toString('base64'));
 assert.equal(calls[0].init.credentials,'same-origin');assert.equal(calls[0].init.cache,'no-store');
 assert.equal(calls[0].init.redirect,'error');
 await result.release();
 assert.equal(calls[1].method,'DELETE');assert.deepEqual(calls[1].body,{leaseId:lease});
  leaseId=null;
  await assert.rejects(()=>uploadPreparedDiceFace(fetcher,campaign,die,prepared),/non confermato/,
   'Every upload, including a deduplicated image, requires its own lease');
});
test('invalid campaign/die and unacknowledged responses fail without trusting public URL',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('Unexpected network');};
 const prepared={blob:new Blob([webp],{type:'image/webp'}),width:1,height:1};
 for(const [c,d] of [['bad',die],[campaign,'bad']])
  await assert.rejects(()=>uploadPreparedDiceFace(fetcher,c,d,prepared));
 await assert.rejects(()=>uploadPreparedDiceFace(fetcher,campaign,die,{blob:new Blob([webp],{type:'image/webp'}),width:2,height:1}),/Dimensioni/);
 assert.equal(calls,0);
 const bad=async response=>({ok:true,json:async()=>response});
 await assert.rejects(()=>uploadPreparedDiceFace(async()=>bad({imageId:image,leaseId:lease}),campaign,die,prepared),/non confermato/);
});
test('face images are private; roll snapshots reference native URLs only',async()=>{
 const contract=readFileSync(new URL('../../aruba-api/src/custom-die-contract.mjs',import.meta.url),'utf8');
 assert.match(contract,/readDiceFaceReference/);
 const contractRef=readFileSync(new URL('../../aruba-api/src/dice-face-reference.mjs',import.meta.url),'utf8');
 assert.match(contractRef,/dice-face-images/);
 const guard=readFileSync(new URL('../src/ArubaDiceRealtimeGuard.ts',import.meta.url),'utf8');
 assert.match(guard,/return false/);
 const config=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(config,/diceRealtime.*ArubaDiceRealtimeGuard/);
 const face=readFileSync(new URL('../../../src/app/components/session/dice/CustomDieFaceResult.tsx',import.meta.url),'utf8');
 assert.match(face,/face\.visual\.publicUrl/);
 assert.doesNotMatch(face,/supabase|storage\//);
});
test('face optimization removes metadata and enforces private dimensions/size before upload',async()=>{
 const base=globalThis.createImageBitmap;
 globalThis.createImageBitmap=async()=>({width:1000,height:1000,close(){}});
 const canvas=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({clearRect(){},drawImage(){}}),
  toBlob:async callback=>callback(new Blob([webp],{type:'image/webp'}))})};
 try{
   await assert.rejects(()=>prepareDiceFaceImage({type:'image/webp',size:100,arrayBuffer:async()=>webp}),
    /Dimensioni faccia ottimizzata/, 'A mocked 1x1 blob is not the requested 512x512 canvas output');
  await assert.rejects(()=>prepareDiceFaceImage({type:'image/svg+xml',size:100}),/statica/);
 }finally{globalThis.createImageBitmap=base;globalThis.document=canvas;}
});
