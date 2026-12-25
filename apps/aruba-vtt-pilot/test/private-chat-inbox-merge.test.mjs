import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshPrivateInbox,mergePrivateMessages} from '../src/ArubaPrivateChatService.ts';

const base={campaignId:'c',kind:'message',senderId:'a',senderName:'A',recipientId:'b',
 recipientName:'B',content:'x',createdAt:'2026-01-01T00:00:00.000Z'};
test('private inbox merge never resurrects deleted rows and keeps recent realtime arrivals',()=>{
 const deleted={...base,id:'m1',deletedAt:'2026-01-01T00:01:00.000Z'};
 const revived={...base,id:'m1',content:'stale'};
 assert.deepEqual(mergePrivateMessages([deleted],[revived]),[deleted]);
 const recent={...base,id:'recent',recipientId:'c',createdAt:new Date().toISOString()};
 const threads={...base,id:'older',senderId:'x',recipientId:'y',createdAt:'2025-01-01T00:00:00.000Z'};
 const merged=refreshPrivateInbox([recent,threads],[{...base,id:'inbox',createdAt:'2025-06-01T00:00:00.000Z'}]);
 assert.deepEqual(merged.map(m=>m.id),['inbox','recent']);
});
