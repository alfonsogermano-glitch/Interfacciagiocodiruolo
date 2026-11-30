import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const root=new URL('../../../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
test('offered emoji have locally bundled pinned graphics and safe SVGs',()=>{
 const manifest=JSON.parse(read('src/data/chatEmojiManifest.json'));
 assert.ok(Object.keys(manifest).length>1900);
 assert.equal(manifest['😀'],'1f600');
 assert.equal(manifest['🫪'],'1faea');
 assert.equal(manifest['🫫'],undefined,'draft emoji without graphics must not be offered');
 for(const name of new Set(Object.values(manifest))){
  assert.match(name,/^[a-f0-9-]+$/);
  const path=new URL(`src/assets/chat-emoji/${name}.svg`,root);
  assert.ok(existsSync(path),name);
  const svg=readFileSync(path,'utf8');
  assert.doesNotMatch(svg,/<script|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?:https?:|\/\/|data:|javascript:)/i);
 }
 assert.ok(read('src/assets/chat-emoji/ATTRIBUTION.md').includes('CC BY 4.0'));
});
test('picker, text, quotes and reaction badges share image rendering',()=>{
 const picker=read('src/app/components/session/EmojiPicker.tsx');
 const text=read('src/app/components/session/EmojiFlag.tsx');
 const chat=read('src/app/components/session/SessionChatPanel.tsx');
 assert.match(picker,/emojis:group\.emojis\.filter\(item=>Boolean\(chatEmojiAsset/);
 assert.match(picker,/<EmojiFlag char=\{item\.char\}/);
 assert.match(chat,/<EmojiFlag char=\{char\}/);
 assert.match(text,/children\.matchAll\(EMOJI_IN_TEXT\)/);
 assert.match(text,/src=\{file\}/);
 assert.doesNotMatch(text,/https:\/\/.*\.svg/);
});
test('remote public chat refresh is bounded and disposed on scope change',()=>{
 const chat=read('src/app/components/session/SessionChatPanel.tsx');
 assert.match(chat,/window\.setInterval\(\(\) => void refresh\(\), 3000\)/);
 assert.match(chat,/if \(pending \|\| cancelled/);
 assert.match(chat,/if \(cancelled\) return;/);
 assert.match(chat,/window\.clearInterval\(timer\)/);
});
