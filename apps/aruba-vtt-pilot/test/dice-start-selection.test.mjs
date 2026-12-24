import test from 'node:test';
import assert from 'node:assert/strict';
import {selectFreshDiceStarts} from '../src/dice-start-selection.mjs';
test('a just-committed result does not cancel the fresh start on another screen',()=>{
 const now=1000000,known=new Set();
 const start={id:'one',senderId:'roller',createdAt:new Date(now-300).toISOString()};
 // The result may be committed already; only the start age, sender and
 // once-per-client ID determine whether the authorized animation begins.
 assert.deepEqual(selectFreshDiceStarts([start],known,'viewer',{now}),[start]);
 assert.deepEqual(selectFreshDiceStarts([start],known,'viewer',{now}),[]);
 assert.deepEqual(selectFreshDiceStarts([{...start,id:'old',createdAt:new Date(now-5000).toISOString()}],
  known,'viewer',{now}),[]);
 assert.deepEqual(selectFreshDiceStarts([{...start,id:'mine'}],known,'roller',{now}),[]);
});
test('initial hydration seeds start IDs but never replays recent rolls',()=>{
 const known=new Set(),now=1000000;
 const start={id:'one',senderId:'roller',createdAt:new Date(now).toISOString()};
 assert.deepEqual(selectFreshDiceStarts([start],known,'viewer',{initial:true,now}),[]);
 assert.deepEqual(selectFreshDiceStarts([start],known,'viewer',{now}),[]);
});
