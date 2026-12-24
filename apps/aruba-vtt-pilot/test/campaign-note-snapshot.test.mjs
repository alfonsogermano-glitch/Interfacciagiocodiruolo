import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeAuthorizedCampaignNotes} from '../src/campaign-note-snapshot.mjs';

test('authorized Note refresh keeps pending/conflicted drafts but never resurrects revoked Notes',()=>{
 const remote=[{id:'one',content:'remote',revision:'2'},
  {id:'two',content:'remote-two',revision:'1'}];
 const local=[{id:'one',content:'unsaved-local',revision:'1'},
  {id:'two',content:'old-two',revision:'0'},
  {id:'revoked',content:'formerly-visible',revision:'1'}];
 assert.deepEqual(mergeAuthorizedCampaignNotes(remote,local,new Set(['one','revoked'])),[
  remote[1],local[0]]);
 assert.deepEqual(mergeAuthorizedCampaignNotes(remote,local,new Set()),remote);
});
