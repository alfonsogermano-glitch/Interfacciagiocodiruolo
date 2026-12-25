import type {ChatAttachment} from './ArubaChatService';
import {rewriteArubaLegacyMedia} from './ArubaLegacyMedia.mjs';
import {subscribeChatRefresh} from './chat-event-refresh.mjs';
import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';
export function subscribeParticipantUpdates(campaignId:string,callback:(people:CampaignChatParticipant[])=>void){
 return subscribeCampaignPresence(campaignId,callback);
}
export const PRIVATE_CHAT_BUCKET='aruba-chat-attachments';export const PRIVATE_CHAT_PAGE_SIZE=50;
export interface CampaignChatParticipant{id:string;name:string;avatarUrl?:string;isGm:boolean;isOnline?:boolean}
export interface PrivateChatMessage{id:string;campaignId:string;kind:'message'|'attachment';senderId:string;senderName:string;senderAvatarUrl?:string;recipientId:string;recipientName:string;recipientAvatarUrl?:string;content:string;createdAt:string;attachment?:ChatAttachment;deletedAt?:string}
export interface PrivateChatCursor{createdAt:string;id:string}
const req=async(path:string,init:RequestInit={})=>{const response=await fetch(path,{credentials:'same-origin',cache:'no-store',redirect:'error',...init,headers:{accept:'application/json',...(init.body?{'content-type':'application/json'}:{}),...init.headers}});const data=await response.json();if(!response.ok)throw new Error(data.error??'Chat privata non disponibile');return data;};
const root=(campaignId:string)=>`/vtt/campaigns/${campaignId}/chat`;
export async function loadPrivateChatParticipants(campaignId:string){return rewriteArubaLegacyMedia((await req(`${root(campaignId)}/participants`)).participants) as CampaignChatParticipant[];}
export async function loadPrivateChatInbox(campaignId:string){return rewriteArubaLegacyMedia((await req(`${root(campaignId)}/private`)).messages) as PrivateChatMessage[];}
export async function loadPrivateChatMessages(campaignId:string,peerId:string,_before?:PrivateChatCursor){return rewriteArubaLegacyMedia((await req(`${root(campaignId)}/private/${peerId}`)).messages) as PrivateChatMessage[];}
export async function sendPrivateChatMessage(input:{campaignId:string;senderId:string;recipientId:string;content?:string;attachment?:ChatAttachment}){return (await req(`${root(input.campaignId)}/private`,{method:'POST',body:JSON.stringify({recipientId:input.recipientId,content:input.content,attachment:input.attachment})})).message as PrivateChatMessage;}
export async function deletePrivateChatMessage(messageId:string){const scope=sessionStorage.getItem('hollowgate.aruba.chat-campaign');if(!scope)throw new Error('Campagna Chat mancante');await req(`${root(scope)}/private/${messageId}`,{method:'DELETE'});}
export async function clearPrivateChat(campaignId:string,peerId:string,_senderId:string){await req(`${root(campaignId)}/private-clear/${peerId}`,{method:'DELETE'});}
export function subscribePrivateChat(campaignId:string,userId:string,onMessage:(message:PrivateChatMessage)=>void,onStatus?:(ready:boolean)=>void){
 let alive=true;
 const known=new Map<string,string>();
 const stop=subscribeChatRefresh(campaignId,async()=>{
  const rows=await loadPrivateChatInbox(campaignId);
  if(!alive)return;
  for(const row of rows){
   const stamp=JSON.stringify(row);
   if(known.get(row.id)!==stamp){
    known.set(row.id,stamp);
    if(row.senderId===userId||row.recipientId===userId)onMessage(row);
   }
  }
  // Always re-read authoritative inbox too: clear/delete may remove rows
  // rather than return tombstones.
  onStatus?.(true);
 },{privateChat:true,onError:()=>{if(alive)onStatus?.(false);}});
 return()=>{alive=false;stop();};
}
export function privateChatPeer(message:PrivateChatMessage,userId:string):CampaignChatParticipant{return message.senderId===userId?{id:message.recipientId,name:message.recipientName,isGm:false}:{id:message.senderId,name:message.senderName,isGm:false};}
export function belongsToPrivateThread(message:PrivateChatMessage,userId:string,peerId:string){return message.senderId===userId&&message.recipientId===peerId||message.senderId===peerId&&message.recipientId===userId;}
export function mergePrivateMessages(current:PrivateChatMessage[],incoming:PrivateChatMessage[]){const map=new Map(current.map(x=>[x.id,x]));for(const row of incoming){if(map.get(row.id)?.deletedAt&&!row.deletedAt)continue;map.set(row.id,row);}return [...map.values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));}
const threadKey=(message:PrivateChatMessage)=>message.senderId<message.recipientId?`${message.senderId}:${message.recipientId}`:`${message.recipientId}:${message.senderId}`;
export function refreshPrivateInbox(current:PrivateChatMessage[],inbox:PrivateChatMessage[]){const threads=new Set(inbox.map(threadKey));const recentLimit=new Date(Date.now()-60000).toISOString();const alive=current.filter(message=>threads.has(threadKey(message))||message.createdAt>recentLimit);return mergePrivateMessages(alive,inbox);}
const key=(campaignId:string,userId:string,peerId:string)=>`hollowgate.private-chat.last-seen:${userId}:${campaignId}:${peerId}`;
export function readPrivateChatLastSeen(campaignId:string,userId:string,peerId:string){try{return localStorage.getItem(key(campaignId,userId,peerId));}catch{return null;}}
export function markPrivateChatSeen(campaignId:string,userId:string,peerId:string,timestamp:string){try{const storageKey=key(campaignId,userId,peerId);const current=localStorage.getItem(storageKey);if(!current||timestamp>current)localStorage.setItem(storageKey,timestamp);window.dispatchEvent(new Event('hollowgate:private-chat-seen'));}catch{}}
export function isPrivateChatUnread(message:PrivateChatMessage,userId:string){const seen=readPrivateChatLastSeen(message.campaignId,userId,message.senderId);return !message.deletedAt&&message.recipientId===userId&&(!seen||message.createdAt>seen);}
