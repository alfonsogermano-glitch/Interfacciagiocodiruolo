import {Children,cloneElement,createContext,isValidElement,useContext,useRef,useState,type CSSProperties,type FocusEvent as ReactFocusEvent,type MouseEvent as ReactMouseEvent,type ReactElement,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
type TooltipState={visible:boolean;show:(target:EventTarget|null)=>void;hide:()=>void;triggerRef:RefObject<HTMLElement|null>};
const Context=createContext<TooltipState|null>(null);
function callHandler(handler:unknown,event:unknown){
 if(typeof handler==='function')(handler as (value:unknown)=>void)(event);
}
export function Tooltip({children}:{children:ReactNode}){
 const [visible,setVisible]=useState(false);
 const triggerRef=useRef<HTMLElement|null>(null);
 const show=(target:EventTarget|null)=>{
  if(target instanceof HTMLElement)triggerRef.current=target;
  setVisible(true);
 };
 const hide=()=>setVisible(false);
 // No DOM wrapper (Radix Tooltip.Root renders none): a wrapping positioned
 // flex/inline span would become the containing block of absolute triggers
 // such as map tokens and POIs, shifting them off their real coordinates.
 return <Context.Provider value={{visible,show,hide,triggerRef}}>{children}</Context.Provider>;
}
export function TooltipTrigger({children,asChild}:{children:ReactNode;asChild?:boolean}){
 const context=useContext(Context);
 if(asChild&&isValidElement(children)){
  const child=Children.only(children) as ReactElement<Record<string,unknown>>;
  const props=child.props;
  return cloneElement(child,{
   onMouseEnter:(event:ReactMouseEvent<HTMLElement>)=>{callHandler(props.onMouseEnter,event);context?.show(event.currentTarget);},
   onMouseLeave:(event:ReactMouseEvent<HTMLElement>)=>{callHandler(props.onMouseLeave,event);context?.hide();},
   onFocus:(event:ReactFocusEvent<HTMLElement>)=>{callHandler(props.onFocus,event);context?.show(event.currentTarget);},
   onBlur:(event:ReactFocusEvent<HTMLElement>)=>{callHandler(props.onBlur,event);context?.hide();},
  });
 }
 return <span onMouseEnter={(event)=>context?.show(event.currentTarget)} onMouseLeave={()=>context?.hide()} onFocus={(event)=>context?.show(event.currentTarget)} onBlur={()=>context?.hide()}>{children}</span>;
}
export function TooltipContent({children,side='top'}:{children:ReactNode;side?:'top'|'bottom'|'left'|'right'}){
 const context=useContext(Context);
 if(!context?.visible)return null;
 const rect=context.triggerRef.current?.getBoundingClientRect()??{left:0,right:0,top:0,bottom:0,width:0,height:0};
 const style:CSSProperties={position:'fixed',right:'auto',bottom:'auto',zIndex:1300};
 if(side==='right'){style.left=rect.right+8;style.top=rect.top+rect.height/2;style.transform='translateY(-50%)';}
 else if(side==='left'){style.left=rect.left-8;style.top=rect.top+rect.height/2;style.transform='translate(-100%,-50%)';}
 else if(side==='bottom'){style.left=rect.left+rect.width/2;style.top=rect.bottom+8;style.transform='translateX(-50%)';}
 else {style.left=rect.left+rect.width/2;style.top=rect.top-8;style.transform='translate(-50%,-100%)';}
 return createPortal(<span className="aruba-tooltip-bubble aruba-tooltip-portal" data-side={side} role="tooltip" style={style}>{children}</span>,document.body);
}
