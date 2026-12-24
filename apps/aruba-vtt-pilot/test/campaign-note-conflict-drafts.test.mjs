import test from 'node:test';
import assert from 'node:assert/strict';
import {holdConflictedNoteDraft,readConflictedNoteDraft,overlayAuthorizedNoteDrafts,
 pruneUnauthorizedNoteDrafts,forgetConflictedNoteDraft} from '../src/campaign-note-conflict-drafts.mjs';

test('volatile Note drafts require a fresh authorized read and stay isolated by identity and parent',()=>{
 const user='player',other='gm',campaign='synthetic',parent='parent',id='child';
 const draft={id,content_rich:{text:'unsaved private draft'}};
 holdConflictedNoteDraft(user,campaign,draft,parent);
 assert.equal(readConflictedNoteDraft(user,campaign,id),draft);
 assert.equal(readConflictedNoteDraft(other,campaign,id),null);
 assert.deepEqual(overlayAuthorizedNoteDrafts(user,campaign,[]),[]);
 assert.deepEqual(overlayAuthorizedNoteDrafts(user,campaign,[{id,content_rich:null}]),[draft]);
 pruneUnauthorizedNoteDrafts(user,campaign,'different-parent',[]);
 assert.equal(readConflictedNoteDraft(user,campaign,id),draft);
 pruneUnauthorizedNoteDrafts(user,campaign,parent,[]);
 assert.equal(readConflictedNoteDraft(user,campaign,id),null);
 holdConflictedNoteDraft(user,campaign,draft,parent);
 forgetConflictedNoteDraft(user,campaign,id);
 assert.equal(readConflictedNoteDraft(user,campaign,id),null);
});
