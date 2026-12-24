import test from 'node:test';
import assert from 'node:assert/strict';
import {holdDiceRoll,releaseDiceRoll,visibleChatMessages} from '../src/dice-roll-reveal.mjs';
test('only the matching campaign roll is held locally until its animation finishes',()=>{
 const a='a',b='b',rows=[{kind:'roll',id:'one'},{kind:'roll',id:'two'},{kind:'message',id:'three'}];
 holdDiceRoll(a,'one');
 assert.deepEqual(visibleChatMessages(a,rows),rows.slice(1));
 assert.deepEqual(visibleChatMessages(b,rows),rows);
 releaseDiceRoll(b,'one');
 assert.deepEqual(visibleChatMessages(a,rows),rows.slice(1));
 releaseDiceRoll(a,'one');
 assert.deepEqual(visibleChatMessages(a,rows),rows);
});
