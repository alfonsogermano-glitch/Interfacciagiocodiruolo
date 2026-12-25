import {ArubaCampaignNotesProvider} from './ArubaCampaignNotesContext';
import {SessionNotesPanel} from '../../../src/app/components/session/SessionNotesPanel';

/** The actual original two-column Notes panel, with Aruba transports.
 * Access is capability-gated by main.tsx and authorized by the API.
 * Owner identity must come from a trusted authenticated campaign response. */
export function ArubaOriginalSessionNotesBoundary({campaignId,userId,ownerId,trashEmptyEnabled=false,trashRestoreAllEnabled=false,trashPurgeEnabled=false,noteImagesEnabled=false}:{
  campaignId:string;userId:string;ownerId:string;trashEmptyEnabled?:boolean;
  trashRestoreAllEnabled?:boolean;trashPurgeEnabled?:boolean;
  noteImagesEnabled?:boolean;
}){
 const isOwner=!!ownerId&&userId===ownerId;
 return <ArubaCampaignNotesProvider enabled campaignId={campaignId}
   userId={userId} ownerId={ownerId} isGm={isOwner} trashEmptyEnabled={trashEmptyEnabled&&isOwner}
    trashRestoreAllEnabled={trashRestoreAllEnabled&&isOwner} trashPurgeEnabled={trashPurgeEnabled&&isOwner} noteImagesEnabled={noteImagesEnabled}>
  <SessionNotesPanel/>
 </ArubaCampaignNotesProvider>;
}
