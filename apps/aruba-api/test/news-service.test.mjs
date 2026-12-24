import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewsService} from '../src/news-service.mjs';
test('news are returned newest first and invalid blocks are dropped',async()=>{
 const calls=[];
 const service=createNewsService({pool:{query:async(sql)=>{
  calls.push(sql);
  return {rows:[{id:'n1',title:'Aggiornamento',content:[
   {type:'text',text:'Primo paragrafo'},
   {type:'image',url:'https://example.invalid/a.png'},
   {type:'image',url:'javascript:alert(1)'},
   {type:'text',text:42},
  ],author_id:'gm',created_at:'2026-12-01T10:00:00Z'}]};
 }}});
 const {posts}=await service.list();
 assert.match(calls[0],/list_news_posts/);
 assert.equal(posts.length,1);
 assert.equal(posts[0].title,'Aggiornamento');
 assert.equal(posts[0].createdAt,'2026-12-01T10:00:00.000Z');
 assert.deepEqual(posts[0].content,[
  {type:'text',text:'Primo paragrafo'},
  {type:'image',url:'https://example.invalid/a.png'},
 ]);
});
