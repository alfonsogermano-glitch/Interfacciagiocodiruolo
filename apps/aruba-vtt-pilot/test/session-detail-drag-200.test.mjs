import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('detail-sheet portrait drags are token-only and never morph into list cards',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/dnd\.handlePointerDown\(event,\{kind:'card',id,group:'detail'\}\)/);
 assert.match(panel,/dnd\.draggedItem\?\.group==='detail'\?false:isPointerOverList/);
 assert.doesNotMatch(panel,/\?\{kind:'card',id:`pg:\$\{selected\.id\}`,group:'pg-active'\}/);
});
