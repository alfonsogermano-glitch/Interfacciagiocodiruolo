import {listArubaChapters,listArubaNarrativeContent,listArubaNarrativeLocations} from './client.mjs';

/** Chapter/location placement is ancillary to an independently authorized
 * sheet. Invalid ancillary collections must not turn a PNG/Monster read into
 * a crash. Session expiration still revokes the entire view. */
export async function loadNarrativeDetail(fetchImpl,campaignId,kind,entityId){
 const [entityResult,chapterResult,locationResult]=await Promise.allSettled([
  listArubaNarrativeContent(fetchImpl,campaignId,kind),
  listArubaChapters(fetchImpl,campaignId),
  listArubaNarrativeLocations(fetchImpl,campaignId),
 ]);
 if(entityResult.status==='rejected')throw entityResult.reason;
 for(const result of [chapterResult,locationResult])
  if(result.status==='rejected'&&
     String(result.reason?.message).startsWith('Sessione scaduta:'))
   throw result.reason;
 const item=entityResult.value.find(candidate=>candidate.id===entityId);
 if(!item)throw Error('Contenuto non trovato o non autorizzato');
 if(item.recoveredPlaceholder===true)
  throw Error('Segnaposto tecnico di recupero: la scheda originale non �� presente. Il record �� in attesa di pulizia, non viene aperto come una scheda valida.');
 return {
  item,
  chapters:chapterResult.status==='fulfilled'?chapterResult.value:[],
  placementAvailable:chapterResult.status==='fulfilled',
  chapterWarning:chapterResult.status==='rejected'
   ?'Capitoli non disponibili o non validi: la scheda resta consultabile, ma i collegamenti ai capitoli non sono modificabili.'
   :null,
  locations:locationResult.status==='fulfilled'?locationResult.value:[],
  locationsAvailable:locationResult.status==='fulfilled',
  locationWarning:locationResult.status==='rejected'
   ?'Luoghi non disponibili o non validi: il collegamento al luogo non �� modificabile.'
   :null,
 };
}
