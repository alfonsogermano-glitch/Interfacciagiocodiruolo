import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Avatar,AvatarFallback,AvatarImage} from '../ui/avatar';

type Bubble={top:number;left:number;placement:'top'|'bottom';
 panel:string;border:string;text:string};
// Portaled bubble: the Aruba Tooltip alias renders inside the card, whose
// overflow-hidden clips it. Fixed positioning escapes every card/panel clip.
// The portal is outside the themed subtree, so colors are read from the
// trigger instead of relying on inherited CSS variables.
export function ClaimantAvatar({name,avatarUrl}:{name:string;avatarUrl?:string|null}){
 const button=useRef<HTMLButtonElement|null>(null);
 const [bubble,setBubble]=useState<Bubble|null>(null);
 const label=`Richiesto da ${name}`;
 const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase()||'?';
 const show=()=>{
  const node=button.current;
  if(!node)return;
  const box=node.getBoundingClientRect();
  const style=getComputedStyle(node);
  const value=(property:string,fallback:string)=>style.getPropertyValue(property).trim()||fallback;
  const half=90;
  const below=box.bottom+8+34<=window.innerHeight;
  setBubble({
   top:below?box.bottom+8:box.top-8,
   left:Math.max(half+8,Math.min(box.left+box.width/2,window.innerWidth-half-8)),
   placement:below?'bottom':'top',
   panel:value('--dash-panel','#26251e'),
   border:value('--dash-border','#8d7045'),
   text:value('--dash-text','#f1e2c1'),
  });
 };
 const hide=()=>setBubble(null);
 useEffect(()=>{
  if(!bubble)return;
  const close=()=>setBubble(null);
  window.addEventListener('scroll',close,true);
  window.addEventListener('resize',close);
  return()=>{
   window.removeEventListener('scroll',close,true);
   window.removeEventListener('resize',close);
  };
 },[bubble]);
 return <>
  <button ref={button} type="button" aria-label={label}
   aria-describedby={bubble?'claimant-avatar-tooltip':undefined}
   className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--dash-accent)]"
   onClick={event=>event.stopPropagation()} onMouseEnter={show} onMouseLeave={hide}
   onFocus={show} onBlur={hide}>
   <Avatar className="size-7 border border-[var(--dash-border-soft)]">
    {avatarUrl&&<AvatarImage src={avatarUrl} alt="" className="object-cover"/>}
    <AvatarFallback className="bg-[var(--dash-surface-2)] text-[10px] font-semibold text-[var(--dash-text)]">
     {initials}
    </AvatarFallback>
   </Avatar>
  </button>
  {bubble&&createPortal(
   <span id="claimant-avatar-tooltip" role="tooltip" data-placement={bubble.placement}
    style={{position:'fixed',top:bubble.top,left:bubble.left,
     transform:bubble.placement==='bottom'?'translate(-50%,0)':'translate(-50%,-100%)',
     backgroundColor:bubble.panel,borderColor:bubble.border,color:bubble.text}}
    className="pointer-events-none z-[20000] whitespace-nowrap rounded-md border px-3 py-1.5 text-xs shadow-lg">
    {label}
   </span>,document.body)}
 </>;
}
