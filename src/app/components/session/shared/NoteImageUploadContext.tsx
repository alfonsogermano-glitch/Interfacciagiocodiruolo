import {createContext,useContext,type ReactNode} from 'react';
export type PreparedNoteImage={blob:Blob;width:number;height:number;originalBytes:number};
export type NativeNoteImageUploader={
 prepare:(file:File)=>Promise<PreparedNoteImage>;
 upload:(image:PreparedNoteImage)=>Promise<{src:string;release:()=>Promise<void>}>;
};
const context=createContext<NativeNoteImageUploader|null>(null);
export const useNoteImageUploader=()=>useContext(context);
export function NoteImageUploadProvider({value,children}:{value:NativeNoteImageUploader|null;children:ReactNode}){
 return <context.Provider value={value}>{children}</context.Provider>;
}
