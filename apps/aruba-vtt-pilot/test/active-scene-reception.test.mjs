import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptsSceneBroadcast,canApplyLoadedScene} from '../src/active-scene-reception.mjs';

const campaignId='11111111-1111-4111-8111-111111111111';
const scene={id:'scene',campaignId,sceneId:'scene',chapterId:'chapter',
 title:'Scene',description:'',chapterTitle:'Chapter',mapUrl:null,
 sceneImageUrl:null,mapMetadata:{},mapRegions:[],contextMetadata:{},publishedAt:new Date().toISOString()};

test('scene broadcasts cannot cross campaigns or accept malformed payloads',()=>{
 assert.equal(acceptsSceneBroadcast(campaignId,scene),true);
 assert.equal(acceptsSceneBroadcast(campaignId,null),true);
 assert.equal(acceptsSceneBroadcast('22222222-2222-4222-8222-222222222222',scene),false);
 assert.equal(acceptsSceneBroadcast(campaignId,{...scene,mapRegions:'bad'}),false);
 assert.equal(acceptsSceneBroadcast(campaignId,undefined),false);
});

test('the owner document restore applies the same campaign and shape boundary',()=>{
 const canRestore=value=>canApplyLoadedScene({
  alive:true,scope:campaignId,campaignId,receivedAtLoad:0,receivedNow:0
 })&&acceptsSceneBroadcast(campaignId,value);
 assert.equal(canRestore(scene),true);
 assert.equal(canRestore(null),true);
 assert.equal(canRestore({...scene,campaignId:'22222222-2222-4222-8222-222222222222'}),false);
 assert.equal(canRestore({...scene,mapRegions:'bad'}),false);
});

test('late owner load cannot replace a newer scene received from the channel',()=>{
 const state={alive:true,scope:campaignId,campaignId,receivedAtLoad:1,receivedNow:1};
 assert.equal(canApplyLoadedScene(state),true);
 assert.equal(canApplyLoadedScene({...state,receivedNow:2}),false);
 assert.equal(canApplyLoadedScene({...state,scope:'another-campaign'}),false);
 assert.equal(canApplyLoadedScene({...state,alive:false}),false);
});
