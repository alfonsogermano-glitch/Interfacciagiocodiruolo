import {useEffect,useRef,useState} from 'react';
import {DraggablePortrait} from '../../../src/app/components/session/shared/DraggablePortrait';
import type {CropAreaPercent} from '../../../src/app/components/shared/SourceCroppedImage';
import type {TokenBorderStyle,TokenBorderThickness} from '../../../src/types/tokenStyle';
import {readCharacterPortrait} from './client.mjs';

export type SheetPortraitFields={
 portraitImageUrl?:string;portraitSourceImageUrl?:string|null;portraitCropArea?:CropAreaPercent|null;
};
export function ArubaSessionSheetPortrait({campaignId,characterId,name,enabled=true,onLoaded,onPointerDown,dragEnabled,hiddenFromPlayers=false,tokenColor,tokenBackgroundColor,tokenBorderStyle,tokenBorderThickness,tokenBorderVisible,tokenBorderLabel,...image}:SheetPortraitFields&{
 campaignId:string;characterId?:string;name:string;enabled?:boolean;
 onLoaded?:(url:string|null)=>void;
 onPointerDown?:(event:React.PointerEvent)=>void;
 dragEnabled?:boolean;hiddenFromPlayers?:boolean;
 tokenColor?:string|null;tokenBackgroundColor?:string|null;
 tokenBorderStyle?:TokenBorderStyle|null;tokenBorderThickness?:TokenBorderThickness|null;
 tokenBorderVisible?:boolean|null;tokenBorderLabel?:string|null;
}){
 const [portrait,setPortrait]=useState<string|null>(null);
 const onLoadedRef=useRef(onLoaded);onLoadedRef.current=onLoaded;
 useEffect(()=>{
  let active=true;setPortrait(null);
  if(!enabled||!characterId)return;
  void readCharacterPortrait(fetch,campaignId,characterId)
   .then(value=>{if(active){setPortrait(value);onLoadedRef.current?.(value);}})
   .catch(()=>{if(active){setPortrait(null);onLoadedRef.current?.(null);}});
  return()=>{active=false;};
 },[campaignId,characterId,enabled]);
 return <DraggablePortrait size={36} chrome="flush" name={name}
  onPointerDown={onPointerDown}
  dragEnabled={dragEnabled??Boolean(onPointerDown)}
  hiddenFromPlayers={hiddenFromPlayers}
  tokenColor={tokenColor} tokenBackgroundColor={tokenBackgroundColor}
  tokenBorderStyle={tokenBorderStyle} tokenBorderThickness={tokenBorderThickness}
  tokenBorderVisible={tokenBorderVisible} tokenBorderLabel={tokenBorderLabel}
  url={characterId?portrait??undefined:image.portraitImageUrl}
  sourceImageUrl={characterId?undefined:image.portraitSourceImageUrl}
  cropArea={characterId?undefined:image.portraitCropArea}
  fallbackIcon={<img src="/vtt/assets/icon-source-1024.png" alt="" draggable={false}
   className="h-full w-full object-contain" style={{filter:'invert(1)',opacity:.9}}/>}/>;
}
