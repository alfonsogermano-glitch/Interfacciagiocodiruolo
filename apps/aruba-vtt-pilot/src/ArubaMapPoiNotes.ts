import {listArubaCampaignNotes} from './campaign-notes-client.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function loadArubaMapPoiNotes(campaignId:string,isOwner:boolean){
 if(typeof campaignId!=='string'||!UUID.test(campaignId))
  throw Error('Campagna non valida');
 const fetcher=(...args:Parameters<typeof fetch>)=>fetch(...args);
 const notes=await listArubaCampaignNotes(fetcher,campaignId);
 return notes
  .filter(note=>isOwner||(note.scope!=='gm'&&(note.visibility??'all')==='all'))
  .map(note=>({id:note.id,label:note.title,
   visibleToPlayers:note.scope!=='gm'&&note.visibility==='all'}));
}
