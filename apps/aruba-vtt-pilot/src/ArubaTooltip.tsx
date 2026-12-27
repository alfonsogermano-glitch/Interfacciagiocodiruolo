import {Children,cloneElement,createContext,isValidElement,useContext,useRef,useState,type CSSProperties,type ReactElement,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
type TooltipState={visible:boolean;setVisible:(v:boolean)=>void;rootRef:RefObject<HTMLSpanElement|null>};
const Context=createContext<TooltipState|null>(null);
export function Tooltip({children}:{children:ReactNode}){
 const [visible,setVisible]=useState(false);
 const rootRef=useRef<HTMLSpanElement|null>(null);
 return <span ref={rootRef} className="aruba-tooltip-root"><Context.Provider value={{visible,setVisible,rootRef}}>{children}</Context.Provider></span>;
}
export function TooltipTrigger({children,asChild}:{children:ReactNode;asChild?:boolean}){
 const context=useContext(Context);
 if(asChild&&isValidElement(children)){
  const child=Children.only(children) as ReactElement<Record<string,unknown>>;
  return cloneElement(child,{onMouseEnter:()=>context?.setVisible(true),onMouseLeave:()=>context?.setVisible(false),
   onFocus:()=>context?.setVisible(true),onBlur:()=>context?.setVisible(false)});
 }
 return <span onMouseEnter={()=>context?.setVisible(true)} onMouseLeave={()=>context?.setVisible(false)}>{children}</span>;
}
export function TooltipContent({children,side='top'}:{children:ReactNode;side?:'top'|'bottom'|'left'|'right'}){
 const context=useContext(Context);
 if(!context?.visible)return null;
 const rect=context.rootRef.current?.getBoundingClientRect()??{left:0,right:0,top:0,bottom:0,width:0,height:0};
 const style:CSSProperties={position:'fixed',right:'auto',bottom:'auto',zIndex:1300};
 if(side==='right'){style.left=rect.right+8;style.top=rect.top+rect.height/2;style.transform='translateY(-50%)';}
 else if(side==='left'){style.left=rect.left-8;style.top=rect.top+rect.height/2;style.transform='translate(-100%,-50%)';}
 else if(side==='bottom'){style.left=rect.left+rect.width/2;style.top=rect.bottom+8;style.transform='translateX(-50%)';}
 else {style.left=rect.left+rect.width/2;style.top=rect.top-8;style.transform='translate(-50%,-100%)';}
 return createPortal(<span className="aruba-tooltip-bubble aruba-tooltip-portal" data-side={side} role="tooltip" style={style}>{children}</span>,document.body);
}
