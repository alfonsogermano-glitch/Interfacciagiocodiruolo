import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {originalNoteStyles} from '../original-note-styles.mjs';
const theme=readFileSync(new URL('../../../src/styles/theme.css',import.meta.url),'utf8');
test('Aruba includes original editor layout and widget styles without resetting the application theme',()=>{
 const css=originalNoteStyles(theme);
 for(const selector of ['.tiptap-content {','.tiptap-row {','.tiptap-textbox {','.tiptap-collapse','.tiptap-note-table',
  '.tiptap-slash-menu','--note-row-gap:','outline: none;'])assert.ok(css.includes(selector),selector);
 assert.doesNotMatch(css,/@theme|@layer base|--background:|--dash-accent:|\[data-menu-dots\]/);
 assert.throws(()=>originalNoteStyles(''),/boundaries|tokens/);
});
test('wizard utility fallback cannot override Notes hover interaction layers',()=>{
 const css=readFileSync(new URL('../src/legacy-wizard.css',import.meta.url),'utf8');
 assert.match(css,/@import "tailwindcss\/utilities" layer\(utilities\) source\(none\)/);
 assert.doesNotMatch(css,/@import "tailwindcss\/utilities" source\(none\)/);
});
