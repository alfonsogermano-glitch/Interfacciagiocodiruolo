import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const shared=name=>readFileSync(new URL('../../../src/app/components/session/shared/'+name,import.meta.url),'utf8');
test('GM section does not dim root titles or add a redundant eye-off badge',()=>{
 const row=shared('NoteListRow.tsx');
 assert.doesNotMatch(row,/\$\{note\.hidden \? 'opacity-50'/);
 assert.match(row,/!note\.hidden && gmNoteHidden && <EyeOff/);
});
test('subtab trash uses the same themed danger menu as parent notes',()=>{
 assert.match(shared('NoteSubTabs.tsx'),/\bsharedNoteMenu\b/);
 const bar=shared('EntityTabBar.tsx');
 assert.match(bar,/sharedNoteMenu \? <EntityKebabMenu/);
 assert.match(bar,/label:deleteMenuLabel,danger:true/);
 assert.match(bar,/!sharedNoteMenu && openMenuTabId/);
});
test('undo absolute slot is outside its tooltip and reserved at the right edge',()=>{
 const button=shared('NoteUndoButton.tsx');
 assert.ok(button.indexOf('data-note-undo-slot')<button.indexOf('<Tooltip>'));
 assert.match(button,/position: 'absolute', right: 0, top: 0/);
 assert.doesNotMatch(button,/className=\{`absolute/);
 assert.match(shared('EntityTabBar.tsx'),/paddingRight: canEdit && scopeEditor \? 40/);
});
test('Aruba subtab visibility uses parent ownership and privacy, not a section transition',()=>{
 const hook=readFileSync(new URL('../src/ArubaCampaignEntityTabs.ts',import.meta.url),'utf8');
 assert.match(hook,/privacyOwner=\(note:Note\)=>nested\?note\.owner_profile_id/);
 assert.match(hook,/hidden:nested\?n\.visibility==='private':n\.hidden/);
 assert.match(hook,/if\(nested\)\{[\s\S]*?privacyOwner\(note\)!==currentUserId[\s\S]*?handleSetNoteVisibility\(id,note\.visibility==='private'\?'all':'private'\)\.catch\(fail\);[\s\S]*?return;/);
 assert.match(hook,/return !!note&&notesContext\.isGm&&privacyOwner\(note\)===currentUserId/);
});
