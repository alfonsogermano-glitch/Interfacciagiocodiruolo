import type {CampaignChatParticipant} from './ArubaPrivateChatService';

// Only the authorized directory response from this API supplies Aruba presence.
// The legacy broadcast transport is deliberately not used as an online signal.
export function onlineCampaignParticipants(participants:CampaignChatParticipant[],_presence:Record<string,unknown>):CampaignChatParticipant[]{
 return participants.filter(participant=>participant.isOnline===true)
  .sort((a,b)=>Number(b.isGm)-Number(a.isGm)||a.name.localeCompare(b.name,'it')||a.id.localeCompare(b.id));
}
