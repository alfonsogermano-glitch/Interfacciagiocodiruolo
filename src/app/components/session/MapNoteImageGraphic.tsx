import {useEffect,useState} from 'react';
import type {SessionMapDrawing} from '../../../types/sessionMapDrawing';
/** The first optimistic frame may precede the authorized document commit.
 * Fetch only through the map endpoint; never fall back to the private Note. */
export function MapNoteImageGraphic({drawing,interactive=false,highlighted=false,cursorClass='cursor-pointer'}:{drawing:SessionMapDrawing;interactive?:boolean;highlighted?:boolean;cursorClass?:string}){
 const [url,setUrl]=useState<string|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  let cancelled=false,objectURL:string|null=null,timer:ReturnType<typeof setTimeout>|null=null;
  const abort=new AbortController();
  setUrl(null);setError(false);
  const read=async(attempt=0)=>{
   try{
    const src=drawing.imageSrc??'';
    if(!/^\/vtt\/campaigns\/[0-9a-f-]{36}\/map-note-images\/[0-9a-f-]{36}\/content$/i.test(src))
     throw Error('Map image source not supported');
    const response=await fetch(src,{credentials:'include',cache:'no-cache',signal:abort.signal});
    if(!response.ok){
     if(response.status===404&&attempt<15&&!cancelled){timer=setTimeout(()=>void read(attempt+1),Math.min(3000,400+attempt*300));return;}
     throw Error('Map image not authorized');
    }
    const blob=await response.blob();
    if(!['image/png','image/webp','image/jpeg'].includes(blob.type)||blob.size>524288)throw Error('Invalid map image');
    if(cancelled)return;
    objectURL=URL.createObjectURL(blob);setUrl(objectURL);
   }catch{if(!cancelled)setError(true);}
  };
  void read();
  return()=>{cancelled=true;abort.abort();if(timer)clearTimeout(timer);if(objectURL)URL.revokeObjectURL(objectURL);};
 },[drawing.imageSrc]);
 return <g data-map-note-image={drawing.id} data-map-note-image-error={error||undefined}>
  {url?<image href={url} width={drawing.width} height={drawing.height} preserveAspectRatio="none"
   opacity={drawing.style.opacity} className={interactive?`pointer-events-auto ${cursorClass}`.trim():undefined}
   style={{filter:highlighted?'drop-shadow(0 0 3px #22d3ee)':undefined}}/>:
   <><rect width={drawing.width} height={drawing.height} fill="#171613" stroke="#745b37"/>
    <text x="8" y="22" fill="#eadfc9" fontSize="12">{error?'Immagine non disponibile':'Caricamento immagine…'}</text></>}
 </g>;
}
