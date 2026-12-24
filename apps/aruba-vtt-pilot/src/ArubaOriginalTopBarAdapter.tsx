import {createContext,useCallback,useContext,useEffect,useSyncExternalStore,type ReactNode} from 'react';
import {listCampaignAccountInvites,markCampaignAccountInviteRead} from './client.mjs';
/** Adapters to mount the EXACT original TopBar without its historical
 * Supabase services. Targeted campaign invites come from Aruba; unsupported
 * legacy services stay explicitly unavailable. */
export type TopBarQaUser={id:string;email:string;displayName:string;avatarUrl?:string;role:'standard'|'admin'};
const Context=createContext<TopBarQaUser|null>(null);
let currentUser:TopBarQaUser|null=null;
const identityKey='__HG_ARUBA_TOPBAR_IDENTITY__' as const;
export function ArubaTopBarQaIdentity({user,children}:{user:TopBarQaUser;children:ReactNode}){
 currentUser=user;
 (globalThis as typeof globalThis&Record<typeof identityKey,TopBarQaUser>)[identityKey]=user;
 return <Context.Provider value={user}>{children}</Context.Provider>;
}
export function useAuth(){return {user:useContext(Context)??currentUser??(globalThis as typeof globalThis&Partial<Record<typeof identityKey,TopBarQaUser>>)[identityKey]??null,session:null};}
export const supabase=null;
export type NotificationRow={
 id:string;type:string;data:Record<string,unknown>;read:boolean;created_at:string;
};
type InviteState={enabled:boolean;refresh:()=>Promise<void>;respond:(id:string,action:'accept'|'decline')=>Promise<{campaignId?:string}>};
let inviteState:InviteState={enabled:false,refresh:async()=>{},respond:async()=>({})};
let refreshCampaigns:()=>Promise<void>=async()=>{};
const inviteListeners=new Set<()=>void>();
const subscribeInvite=(listener:()=>void)=>{inviteListeners.add(listener);return()=>{inviteListeners.delete(listener);};};
const readInviteState=()=>inviteState;
export function setArubaTopBarInviteState(value:InviteState){inviteState=value;inviteListeners.forEach(listener=>listener());}
export function setArubaTopBarCampaignRefresh(value:()=>Promise<void>){refreshCampaigns=value;}
// The original app shares notifications through a React context. The adapter
// replaces it with one module store so the bell and every row stay in sync.
let notifications:NotificationRow[]=[];
const notificationListeners=new Set<()=>void>();
const subscribeNotifications=(listener:()=>void)=>{notificationListeners.add(listener);return()=>{notificationListeners.delete(listener);};};
const readNotifications=()=>notifications;
const setNotifications=(next:NotificationRow[]|((previous:NotificationRow[])=>NotificationRow[]))=>{
 notifications=typeof next==='function'?next(notifications):next;
 notificationListeners.forEach(listener=>listener());
};
async function refreshNotificationList(){
 if(!inviteState.enabled){setNotifications([]);return;}
 try{
  const invites=await listCampaignAccountInvites(fetch.bind(window));
  setNotifications(invites.map(invite=>({
   id:invite.id,type:'campaign_invite',read:invite.read,created_at:invite.createdAt,
   data:{campaignId:invite.campaignId,campaignName:invite.campaignName,
    inviterDisplayName:invite.ownerDisplayName,status:invite.status},
  })));
 }catch{/* Preserve the last known notifications during a transient outage. */}
}
let updateSubscribers=0;
let updateSource:EventSource|null=null;
let fallbackTimer:ReturnType<typeof setInterval>|null=null;
function subscribeNotificationUpdates(){
 updateSubscribers++;
 if(updateSubscribers===1){
  const fallback=()=>{
   if(fallbackTimer===null)fallbackTimer=setInterval(()=>void refreshNotificationList(),5000);
  };
  if(typeof EventSource==='function'){
   updateSource=new EventSource('/vtt/notifications/events');
   updateSource.addEventListener('open',()=>{
    if(fallbackTimer!==null){clearInterval(fallbackTimer);fallbackTimer=null;}
    void refreshNotificationList();
   });
   updateSource.addEventListener('notifications-changed',()=>void refreshNotificationList());
   updateSource.onerror=fallback;
  }else fallback();
  document.addEventListener('visibilitychange',onVisible);
 }
 return ()=>{
  if(--updateSubscribers!==0)return;
  updateSource?.close();updateSource=null;
  if(fallbackTimer!==null){clearInterval(fallbackTimer);fallbackTimer=null;}
  document.removeEventListener('visibilitychange',onVisible);
 };
}
function onVisible(){if(document.visibilityState==='visible')void refreshNotificationList();}
export function useNotifications(){
 const rows=useSyncExternalStore(subscribeNotifications,readNotifications);
 const state=useSyncExternalStore(subscribeInvite,readInviteState);
  const refresh=useCallback(refreshNotificationList,[]);
  useEffect(()=>{void refresh();},[refresh,state.enabled]);
  useEffect(()=>state.enabled?subscribeNotificationUpdates():undefined,[state.enabled]);
  const markAsRead=useCallback(async(id:string)=>{
   await markCampaignAccountInviteRead(fetch.bind(window),id);
   setNotifications(previous=>previous.map(row=>row.id===id?{...row,read:true}:row));
  },[]);
  const markAllAsRead=useCallback(async()=>{
   await Promise.all(notifications.filter(row=>!row.read).map(row=>
    markCampaignAccountInviteRead(fetch.bind(window),row.id)));
   setNotifications(previous=>previous.map(row=>({...row,read:true})));
  },[]);
 const respondToInvite=useCallback(async(id:string,action:'accept'|'decline')=>{
  const result=await inviteState.respond(id,action);
  await refresh();return result;
 },[refresh]);
 return {notifications:rows,unreadCount:rows.filter(row=>!row.read).length,
  markAllAsRead,markAsRead,respondToInvite,refresh};
}
export function useCampaign(){
 return {refreshJoinedCampaigns:async()=>{await refreshCampaigns();}};
}
export const projectId='disabled';
export const publicAnonKey='';
export async function loadCharactersByOwner(){throw Error('Funzione Supabase non disponibile su Aruba');}
export async function loadAvailableCharactersForInvite(){throw Error('Funzione Supabase non disponibile su Aruba');}
export async function assignCharacterToCampaign(){throw Error('Funzione Supabase non disponibile su Aruba');}
export async function claimCharacter(){throw Error('Funzione Supabase non disponibile su Aruba');}
