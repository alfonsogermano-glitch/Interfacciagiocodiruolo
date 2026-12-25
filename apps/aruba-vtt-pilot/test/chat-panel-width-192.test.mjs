import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Aruba chat panel matches original 480px default, resize handle and stored width',()=>{
 const panel=read('../src/ArubaSessionChatPanel.tsx');
 assert.match(panel,/CHAT_PANEL_STORAGE_KEY='hollowgate\.chat\.panel-width'/);
 assert.match(panel,/CHAT_PANEL_DEFAULT_WIDTH=480/);
 assert.match(panel,/CHAT_PANEL_MIN_WIDTH=320/);
 assert.match(panel,/viewportWidth-100-80-16/);
 assert.match(panel,/widthClassName="max-w-none"/);
 assert.match(panel,/leftResizeHandle=\{handle\}/);
 assert.match(panel,/data-chat-panel-resizer="true"/);
 assert.match(panel,/Ridimensiona finestra chat/);
 assert.doesNotMatch(panel,/panelWidth=\{420\}/);
});
