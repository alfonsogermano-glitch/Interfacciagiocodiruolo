import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetGroupKey,readSheetGroups,writeSheetGroups,splitGmSheets} from '../src/session-sheet-groups.mjs';
const gm='3c298159-e7d1-4507-ad06-b44765968162';
const player='78e9543f-bb7c-440b-a8fb-bccb4f966295';
const campaign='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
test('group choices survive remount/login and are isolated per actor and campaign',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 const key=sheetGroupKey(gm,campaign,'gm');
 assert.deepEqual(readSheetGroups(storage,key),{pg:true,available:false,npcs:true,monsters:true});
 writeSheetGroups(storage,key,{pg:false,available:true,npcs:false,monsters:true});
 assert.deepEqual(readSheetGroups(storage,key),{pg:false,available:true,npcs:false,monsters:true});
 assert.equal(readSheetGroups(storage,sheetGroupKey(player,campaign,'player')).available,false);
 assert.equal(readSheetGroups(storage,sheetGroupKey(gm,player,'gm')).pg,true);
 storage.setItem(key,'{"pg":"false","available":true}');
 assert.equal(readSheetGroups(storage,key).pg,true);
 storage.setItem(key,'not-json');
 assert.equal(readSheetGroups(storage,key).available,false);
});
test('only authoritative links or personal attachment enter active GM group',()=>{
 const characters=[{id:'one'},{id:'two',personalOwnerId:player},{id:'three'}];
 const {active,available}=splitGmSheets(characters,new Map([['three',player]]));
 assert.deepEqual(active.map(c=>c.id),['two','three']);
 assert.deepEqual(available.map(c=>c.id),['one']);
 assert.throws(()=>splitGmSheets(characters,null));
});
