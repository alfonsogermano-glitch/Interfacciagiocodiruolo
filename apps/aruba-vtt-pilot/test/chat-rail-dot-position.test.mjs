import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('public and private unread dots are anchored to the chat icon, not the rail button',()=>{
 const rail=readFileSync(new URL('../src/ArubaSessionRightRail.tsx',import.meta.url),'utf8');
 assert.match(rail,/<span className="relative inline-flex">\s*<Icon[^>]+\/>\s*\{id==='chat'&&privateUnread/);
 assert.match(rail,/\{id==='chat'&&chatUnread&&<span data-chat-unread/);
 assert.match(rail,/data-chat-unread[^>]+className="absolute -right-1 -top-1/);
 assert.doesNotMatch(rail,/session-rail-link'\+\(id==='chat'\?' relative'/);
});
