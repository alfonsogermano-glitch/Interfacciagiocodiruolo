import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('chat action trigger is inside each card and never expands the right gutter',()=>{
 const panel=readFileSync(new URL('../../../src/app/components/session/SessionChatPanel.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../../../src/app/components/session/dice/DiceRollHistoryCard.tsx',import.meta.url),'utf8');
 assert.match(panel,/data-chat-kebab className="absolute right-1 top-1 z-40 h-5 w-5"/);
 assert.doesNotMatch(panel,/absolute -right-5 inset-y-0/);
 assert.match(panel,/chatActions=\{kebab\}/);
 assert.match(card,/variant === 'chat' && chatActions/);
 assert.match(card,/relative mt-0\.5 rounded-lg/);
 assert.match(panel,/py-2 pl-3 pr-8 text-sm/);
 assert.match(panel,/const canDelete = Boolean\(user && \(isGm/);
 assert.match(panel,/item\.roll\.rollerId : item\.message\.senderId/);
 assert.match(panel,/\{canDelete && <button\s+type="button"\s+aria-label="Cancella"/);
 assert.match(panel,/\(canDelete \? 1 : 0\)/);
});
