import test from 'node:test';
import assert from 'node:assert/strict';
import {notifyCampaignNotesChanged,subscribeCampaignNotesChanged} from '../src/campaign-notes-events.mjs';

test('confirmed note changes invalidate every mounted campaign view, not other campaigns',()=>{
 const previous=globalThis.window;
 globalThis.window=new EventTarget();
 try{
  const calls=[];
  const offShared=subscribeCampaignNotesChanged('campaign-a',()=>calls.push('shared'));
  const offGm=subscribeCampaignNotesChanged('campaign-a',()=>calls.push('gm'));
  const offTrash=subscribeCampaignNotesChanged('campaign-a',()=>calls.push('trash'));
  const offOther=subscribeCampaignNotesChanged('campaign-b',()=>calls.push('other'));
  notifyCampaignNotesChanged('campaign-a');
  assert.deepEqual(calls,['shared','gm','trash']);
  offShared();offGm();offTrash();
  notifyCampaignNotesChanged('campaign-a');
  assert.deepEqual(calls,['shared','gm','trash']);
  offOther();
 }finally{
  if(previous===undefined)delete globalThis.window;
  else globalThis.window=previous;
 }
});
