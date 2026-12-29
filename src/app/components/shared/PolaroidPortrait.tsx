import {EntityPortraitImage} from './EntityPortraitImage';
import type {CropAreaPercent} from './SourceCroppedImage';
import '../../../../apps/aruba-vtt-pilot/src/assets/polaroid-hand-font.css';

/** Opt-in card portrait. The frame PNG has a transparent opening; the image
 * remains underneath it, so the textured border is never covered. */
export function PolaroidPortrait({name,url,sourceImageUrl,cropArea,frameUrl,texturedFrameUrl,decorationUrl,decorationKind,size}:{
 name:string;
 url?:string|null;
 sourceImageUrl?:string|null;
 cropArea?:CropAreaPercent|null;
 frameUrl:string;
  texturedFrameUrl?:string;
  decorationUrl?:string;
    decorationKind?:'magnifier'|'key'|'stamp'|'claws';
 size:56|140;
}){
  const hasPortrait=Boolean(url||(sourceImageUrl&&cropArea));
  const portrait=()=>hasPortrait?
   <EntityPortraitImage portraitImageUrl={url} portraitSourceImageUrl={sourceImageUrl}
    portraitCropArea={cropArea} alt={name} draggable={false}
    style={{width:'100%',height:'100%',objectFit:'cover'}}/>:
   <div className="flex h-full w-full items-center justify-center">
    <img src="/icon-source-1024.png" alt="" className="h-[75%] w-[75%] object-contain"
     style={{filter:'invert(1) drop-shadow(0 0 1px #17100c) drop-shadow(0 0 1px #17100c)',opacity:0.9}}/>
   </div>;
  return <div data-polaroid-portrait className="relative shrink-0 overflow-hidden bg-black"
   style={{width:size,height:Math.round(size*1393/1149)}}>
  {!hasPortrait&&texturedFrameUrl&&<img data-polaroid-texture src={texturedFrameUrl} alt=""
   draggable={false} className="pointer-events-none absolute inset-0 h-full w-full"/>}
  <div className="absolute overflow-hidden"
    style={{left:'7.83%',top:'7.82%',width:'85.03%',height:'73.94%'}}>
    {portrait()}
  </div>
    <img data-polaroid-frame src={frameUrl} alt="" draggable={false}
     className="pointer-events-none absolute inset-0 h-full w-full"/>
    {size===140&&<div className="pointer-events-none absolute left-[11px] right-[10px] top-[82%] bottom-[1.5%] z-[1] flex items-center justify-center"
      style={{transform:'rotate(-1.5deg)'}}>
     <span data-polaroid-written-name aria-hidden="true"
      className="line-clamp-2 w-full break-words text-center text-[13px] leading-[13px] text-[#1c130d]"
       style={{fontFamily:'"Nervous Hand", monospace',letterSpacing:'-0.3px',
       textShadow:'0.4px 0.2px 0.3px rgba(24, 15, 10, .5)'}}>
      {name}
     </span>
    </div>}
    {size===140&&decorationUrl&&decorationKind==='magnifier'&&
     <div data-polaroid-magnified aria-hidden="true"
      className="pointer-events-none absolute left-[10px] top-[89px] z-[1] h-[54px] w-[54px] overflow-hidden rounded-full bg-black"
      style={!hasPortrait&&texturedFrameUrl?{
       backgroundImage:`url("${texturedFrameUrl}")`,backgroundSize:'140px 170px',
       backgroundPosition:'-10px -38px',
      }:undefined}>
      <div className="absolute h-[126px] w-[119px]"
       style={{left:1,top:-76,transform:'scale(1.12)',transformOrigin:'25px 103px'}}>
       {portrait()}
      </div>
     </div>}
     {size===140&&decorationUrl&&<img data-polaroid-decoration src={decorationUrl} alt=""
      aria-hidden="true" draggable={false}
       style={decorationKind==='key'?{filter:'drop-shadow(-1px -1px 1px rgba(255, 227, 169, .85)) drop-shadow(1px 2px 2px rgba(17, 8, 5, .95)) drop-shadow(0 2px 3px rgba(17, 8, 5, .6))'}:
        decorationKind==='stamp'?{filter:'drop-shadow(1px 2px 1px var(--dash-card-shadow))'}:
        decorationKind==='claws'?{filter:'drop-shadow(0 1px 1.2px rgba(0, 0, 0, .6))'}:
        {transformOrigin:'28% 38%'}}
       className={`pointer-events-none absolute z-[2] h-auto ${
           decorationKind==='key'?'right-[-1px] bottom-[32px] w-[30%] -rotate-[28deg]':
           decorationKind==='claws'?'right-[5px] bottom-[22px] w-[40%]':
           decorationKind==='stamp'?'left-[2px] top-[7px] w-[62%]':'bottom-0 left-0 w-[92%] -rotate-[12deg]'
       }`}/>}
 </div>;
}
