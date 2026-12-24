// Volatile, per-tab conflict drafts. Never persist private Notes in browser
// storage; callers must authorize the Note again before displaying a draft.
const drafts=new Map();
const key=(userId,campaignId,noteId)=>`${userId}:${campaignId}:${noteId}`;
export function holdConflictedNoteDraft(userId,campaignId,note,parentId=null){
 if(!userId||!campaignId||!note?.id)throw Error('Invalid Note draft identity');
 drafts.set(key(userId,campaignId,note.id),{note,parentId});
}
export function readConflictedNoteDraft(userId,campaignId,noteId){
 return drafts.get(key(userId,campaignId,noteId))?.note??null;
}
export function forgetConflictedNoteDraft(userId,campaignId,noteId){
 drafts.delete(key(userId,campaignId,noteId));
}
export function overlayAuthorizedNoteDrafts(userId,campaignId,remote){
 return remote.map(note=>readConflictedNoteDraft(userId,campaignId,note.id)??note);
}
export function pruneUnauthorizedNoteDrafts(userId,campaignId,parentId,authorizedNotes){
 const ids=new Set(authorizedNotes.map(note=>note.id));
 const prefix=`${userId}:${campaignId}:`;
 for(const [draftKey,draft] of drafts){
  if(draftKey.startsWith(prefix)&&draft.parentId===parentId&&!ids.has(draft.note.id))
   drafts.delete(draftKey);
 }
}
