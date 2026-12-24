// Only retain an optimistic editor draft if the authorized read still exposes
// that Note. An absent Note may indicate membership or privacy revocation.
export function mergeAuthorizedCampaignNotes(remote,local,protectedIds){
 const authorized=new Set(remote.map(note=>note.id));
 return [...remote.filter(note=>!protectedIds.has(note.id)),
  ...local.filter(note=>protectedIds.has(note.id)&&authorized.has(note.id))];
}
