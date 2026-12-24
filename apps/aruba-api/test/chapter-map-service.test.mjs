import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChapterMapService,validateChapterMap} from '../src/chapter-map-service.mjs';

const actor='00000000-0000-4000-8000-000000000001';
const campaign='00000000-0000-4000-8000-000000000002';
const chapter='00000000-0000-4000-8000-000000000003';
const bytes=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
const body={mimeType:'image/webp',fileName:'Synthetic test.webp',dataBase64:bytes.toString('base64')};

test('chapter map accepts only bounded static WebP, not caller identities or metadata',()=>{
 assert.equal(validateChapterMap(body).width,1);
 for(const patch of [
  {mimeType:'image/svg+xml'}, {dataBase64:'not base64'}, {fileName:'../bad\n'},
  {ownerId:actor}, {dataBase64:'A'.repeat(5700000)},
 ]){
  assert.throws(()=>validateChapterMap({...body,...patch}));
 }
});
test('map save binds actor, campaign, chapter and verifies private read integrity',async()=>{
 const calls=[];
 const service=createChapterMapService({pool:{query:async(sql,params)=>{
  calls.push({sql,params});
  if(sql.includes('save_owned_chapter_map'))return {rows:[{chapter:{id:chapter}}]};
  return {rows:[{mime_type:'image/webp',bytes,digest:createHash('sha256').update(bytes).digest()}]};
 }}});
 assert.deepEqual(await service.save(actor,campaign,chapter,body),{chapter:{id:chapter}});
 assert.deepEqual(calls[0].params.slice(0,3),[actor,campaign,chapter]);
 assert.equal(calls[0].params[3],body.fileName);
 assert.deepEqual((await service.read(actor,campaign,chapter)).bytes,bytes);
 assert.match(calls[1].sql,/read_member_chapter_map/);
});
test('missing map and tampered bytes fail closed',async()=>{
 const denied=createChapterMapService({pool:{query:async()=>({rows:[]})}});
 await assert.rejects(()=>denied.save(actor,campaign,chapter,body),/non autorizzato/);
 await assert.rejects(()=>denied.read(actor,campaign,chapter),/non disponibile/);
 const corrupt=createChapterMapService({pool:{query:async()=>({rows:[{
  mime_type:'image/webp',bytes,digest:Buffer.alloc(32),
 }]})}});
 await assert.rejects(()=>corrupt.read(actor,campaign,chapter),/Invalid stored/);
});
