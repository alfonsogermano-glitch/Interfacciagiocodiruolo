// Presentation only. Write authorization remains on the server.
// Original legacy owner_profile_id is the author; native adapters can supply
// an explicit creator even when the editor/permission owner differs.
export function noteVisibilityPolicy({authorId,currentUserId,isGm,canEdit,hidden}){
 const known=typeof authorId==='string'&&authorId.length>0;
 const createdByGm=known&&isGm&&!!currentUserId&&authorId===currentUserId;
 return {
  createdByGm,
  privacy:canEdit&&known&&authorId===currentUserId&&!isGm&&!hidden,
  scope:canEdit&&createdByGm,
 };
}
