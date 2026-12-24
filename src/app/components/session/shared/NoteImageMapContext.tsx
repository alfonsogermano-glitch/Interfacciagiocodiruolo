import {createContext,useContext,type ReactNode} from 'react';
const context=createContext<{campaignId:string;enabled:boolean}|null>(null);
export const NOTE_IMAGE_MAP_DRAG_TYPE='application/x-hollowgate-note-image';
export const useNoteImageMap=()=>useContext(context);
export function NoteImageMapProvider({campaignId,enabled,children}:{campaignId:string;enabled:boolean;children:ReactNode}){
 return <context.Provider value={{campaignId,enabled}}>{children}</context.Provider>;
}
export function noteImageMapSource(src:string,campaignId:string):string|null{
 const escaped=campaignId.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const match=new RegExp('^/vtt/campaigns/'+escaped+'/note-images/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/content$','i').exec(src);
 return match?`/vtt/campaigns/${campaignId}/map-note-images/${match[1].toLowerCase()}/content`:null;
}
