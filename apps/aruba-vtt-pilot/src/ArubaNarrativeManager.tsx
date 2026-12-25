import {ArubaNarrativeEntityManager} from './ArubaNarrativeEntityManager';
import {ArubaNarrativeWorldManager} from './ArubaNarrativeWorldManager';

export type ArubaNarrativeKind='npcs'|'monsters'|'clues'|'events';

/** Central narrative archives. PNG/Monsters reuse the original manager layout
 * and full EntityDetailView; Clues/Events reuse the original legacy layouts.
 * All data and writes pass through authenticated Aruba cookie endpoints. */
export function ArubaNarrativeManager({campaignId,campaignName,kind,enabled,initialSelection,ruleset='hsc',ownerId,narrativeNotesEnabled=false,visualAssetsEnabled=false}:{
 campaignId:string;campaignName?:string;kind:ArubaNarrativeKind;enabled:boolean;
 initialSelection?:{id:string;requestId:number}|null;
 ruleset?:string;ownerId?:string;narrativeNotesEnabled?:boolean;visualAssetsEnabled?:boolean;
}){
 if(!enabled)return <div className="placeholder"><span className="placeholder-mark">?</span>
  <h2>Archivio {kind==='npcs'?'PNG':kind==='monsters'?'Mostri':kind==='clues'?'Indizi':'Eventi'} non disponibile</h2>
  <p>Il servizio Aruba �� disabilitato e non vengono mostrati dati simulati.</p></div>;
 if(kind==='npcs'||kind==='monsters')
  return <ArubaNarrativeEntityManager campaignId={campaignId} campaignName={campaignName??'Campagna'}
   kind={kind} enabled initialSelection={initialSelection} ruleset={ruleset} ownerId={ownerId}
   narrativeNotesEnabled={narrativeNotesEnabled} visualAssetsEnabled={visualAssetsEnabled}/>;
 return <ArubaNarrativeWorldManager campaignId={campaignId} kind={kind} enabled/>;
}
