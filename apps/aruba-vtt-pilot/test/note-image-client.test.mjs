import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareNoteImage,uploadNoteImage} from '../src/note-image-client.mjs';
test('image transport sends optimized bytes only and releases only its own upload lease',async()=>{
 const previous=globalThis.FileReader;
 globalThis.FileReader=class{
  async readAsDataURL(blob){
   this.result=`data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
   this.onload();
  }
 };
 try{
  const id=n=>'a1000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const [campaign,note,image,lease]=[1,2,3,4].map(id);
  const prepared={blob:new Blob(['optimized only'],{type:'image/webp'}),width:10,height:8};
  const calls=[];
  let leaseId=lease;
  const fetcher=async(path,options)=>{
   calls.push({path,...options,body:JSON.parse(options.body)});
   return {ok:true,json:async()=>options.method==='POST'?
    {imageId:image,leaseId,src:`/vtt/campaigns/${campaign}/note-images/${image}/content`,
     width:10,height:8,byteLength:prepared.blob.size}:{released:true}};
  };
  const result=await uploadNoteImage(fetcher,campaign,note,prepared);
  assert.deepEqual(calls[0].body,{mimeType:'image/webp',dataBase64:Buffer.from('optimized only').toString('base64')});
  assert.equal(calls[0].credentials,'include');
  await result.release();
  assert.equal(calls[1].method,'DELETE');assert.deepEqual(calls[1].body,{leaseId:lease});
  leaseId=null;
  const committed=await uploadNoteImage(fetcher,campaign,note,prepared);
  const count=calls.length;await committed.release();
  assert.equal(calls.length,count,'Already committed image has no pending lease to delete');
 }finally{globalThis.FileReader=previous;}
});
test('invalid attachment scope and oversized output fail before any network request',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('Unexpected network');};
 await assert.rejects(()=>uploadNoteImage(fetcher,'bad','bad',{}),/non valida/);
 const id='a1000000-0000-4000-8000-000000000001';
 await assert.rejects(()=>uploadNoteImage(fetcher,id,id,{blob:new Blob([Buffer.alloc(524289)])}),/non valida/);
 assert.equal(calls,0);
});
test('Note optimization rejects large map files before reading or decoding them',async()=>{
 let read=false;
 await assert.rejects(()=>prepareNoteImage({type:'image/png',size:50*1024*1024,
  arrayBuffer:()=>{read=true;throw Error('Must not decode map');}}),/mappe grandi/);
 assert.equal(read,false);
});
test('Note optimization rejects executable/animated containers instead of treating them as static files',async()=>{
 for(const type of ['image/svg+xml','image/gif','text/html','application/pdf'])
  await assert.rejects(()=>prepareNoteImage({type,size:100}),/statica JPEG, PNG o WebP/);
});
test('image attachment context is per selected tab and server capability, never legacy local file paths',async()=>{
 const {readFileSync}=await import('node:fs');
 const hook=readFileSync(new URL('../src/ArubaCampaignEntityTabs.ts',import.meta.url),'utf8');
 assert.match(hook,/notesContext\.noteImagesEnabled&&note&&mayEdit\(note\)/);
 assert.match(hook,/uploadNoteImage\(fetch,scopeCampaignId!,id,image\)/);
 const core=readFileSync(new URL('../../../src/app/components/session/shared/NoteSubTabs.tsx',import.meta.url),'utf8');
 assert.match(core,/noteImageUpload=\{nestedTabs\.getNoteImageUploader\?\.\(selectedSubTab\.id\)\}/);
});
