import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadArubaMapPoiNotes} from '../src/ArubaMapPoiNotes.ts';
const campaign='f24f6bdd-a5f7-4521-aa16-bc0854dc5841';
const shared='c2244c0b-4b67-45c2-901a-2b4d3f7c8c42';
const gm='d2244c0b-4b67-45c2-901a-2b4d3f7c8c42';
const priv='e2244c0b-4b67-45c2-901a-2b4d3f7c8c42';
const notes=[
 {id:shared,title:'Indizio',contentRich:{type:'doc',content:[]},parentId:null,position:0,visibility:'all',scope:'shared',folderId:null,creatorId:null,editorOwnerId:null,updatedAt:null,titleIcon:null,tabOrder:null,campaignId:campaign},
 {id:gm,title:'Segreto GM',contentRich:null,parentId:null,position:1,visibility:'all',scope:'gm',folderId:null,creatorId:null,editorOwnerId:null,updatedAt:null,titleIcon:null,tabOrder:null,campaignId:campaign},
 {id:priv,title:'Privata',contentRich:null,parentId:null,position:2,visibility:'private',scope:'shared',folderId:null,creatorId:null,editorOwnerId:null,updatedAt:null,titleIcon:null,tabOrder:null,campaignId:campaign},
];
test('map POI note linking uses the authenticated Aruba notes endpoint',async()=>{
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(url,init)=>{
  calls.push({url:String(url),init});
  return {ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>({notes})};
 };
 try{
  const all=await loadArubaMapPoiNotes(campaign,true);
  assert.deepEqual(all,[
   {id:shared,label:'Indizio',visibleToPlayers:true},
   {id:gm,label:'Segreto GM',visibleToPlayers:false},
   {id:priv,label:'Privata',visibleToPlayers:false},
  ]);
  const player=await loadArubaMapPoiNotes(campaign,false);
  assert.deepEqual(player,[{id:shared,label:'Indizio',visibleToPlayers:true}]);
  assert.equal(calls[0].url,`/vtt/campaign-notes?campaignId=${campaign}`);
  assert.equal(calls[0].init.credentials,'same-origin');
  assert.equal(calls[0].init.redirect,'error');
  assert.doesNotMatch(calls[0].url,/supabase|make-server/);
  await assert.rejects(()=>loadArubaMapPoiNotes('bad',true),/Campagna non valida/);
 }finally{globalThis.fetch=original;}
});
test('Aruba build isolates MapViewport POI notes from legacy Supabase',()=>{
 const vite=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(vite,/aruba-map-poi-notes/);
 assert.match(vite,/Original MapViewport POI notes contract changed/);
 assert.match(vite,/loadArubaMapPoiNotes\(campaignId, isOwner\)/);
 assert.match(vite,/MapViewport\.tsx/);
});
