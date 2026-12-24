import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNoteImageService,validateNoteImage} from '../src/note-image-service.mjs';
const actor='a1000000-0000-4000-8000-000000000001',campaign='a1000000-0000-4000-8000-000000000002';
const note='a1000000-0000-4000-8000-000000000003',image='a1000000-0000-4000-8000-000000000004';
const dataBase64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=';
const draft={mimeType:'image/png',dataBase64};
test('optimized Note images accept canonical raster bytes and derive dimensions, never trust request dimensions or owner',()=>{
 const value=validateNoteImage(draft);assert.equal(value.width,1);assert.equal(value.height,1);
 for(const body of [{...draft,ownerId:actor},{...draft,width:1},{...draft,mimeType:'image/svg+xml'},
  {...draft,mimeType:'image/jpeg'},{...draft,dataBase64:dataBase64.slice(1)},
  {mimeType:'image/png',dataBase64:Buffer.alloc(524289).toString('base64')}])
  assert.throws(()=>validateNoteImage(body));
 const oversized=Buffer.from(dataBase64,'base64');oversized.writeUInt32BE(1601,16);
 assert.throws(()=>validateNoteImage({...draft,dataBase64:oversized.toString('base64')}),/1600/);
});
test('image service uses only authorized SQL procedures, canonical bytes, cookie actor and UUIDs',async()=>{
 const calls=[];
 const service=createNoteImageService({pool:{query:async(...args)=>{calls.push(args);return {rows:[{image_id:image,lease_id:note,removed:true}]};}}});
 const uploaded=await service.upload(actor,campaign,note,draft);
 assert.equal(uploaded.src,`/vtt/campaigns/${campaign}/note-images/${image}/content`);
 assert.equal(uploaded.byteLength,Buffer.from(dataBase64,'base64').length);
 assert.match(calls[0][0],/upload_member_note_image\(/);
 assert.deepEqual(calls[0][1].slice(0,6),[actor,campaign,note,'image/png',1,1]);
 assert.ok(Buffer.isBuffer(calls[0][1][6]));
 await service.cancel(actor,campaign,note,image,note);
 assert.match(calls[1][0],/cancel_member_note_image/);
 await assert.rejects(()=>service.upload(actor,campaign,'invalid',draft));
 assert.equal(calls.length,2);
});
test('quota, authorization and corruption fail closed with no fabricated upload success',async()=>{
 let rows=[];
 const pool={query:async()=>({rows})},service=createNoteImageService({pool});
 await assert.rejects(()=>service.upload(actor,campaign,note,draft),e=>e.status===404);
 await assert.rejects(()=>service.read(actor,campaign,image),e=>e.status===404);
 pool.query=async()=>{throw Object.assign(Error('Note image storage quota reached'),{code:'P0001'});};
 await assert.rejects(()=>service.upload(actor,campaign,note,draft),e=>e.status===409);
 const bytes=Buffer.from(dataBase64,'base64'),digest=createHash('sha256').update(bytes).digest();
 pool.query=async()=>({rows:[{mime_type:'image/png',bytes,digest}]});
 const read=await service.read(actor,campaign,image);
 assert.equal(read.mimeType,'image/png');assert.ok(read.etag.includes(digest.toString('hex')));
 pool.query=async()=>({rows:[{mime_type:'image/png',bytes,digest:Buffer.alloc(32)}]});
 await assert.rejects(()=>service.read(actor,campaign,image),/Invalid stored/);
});
