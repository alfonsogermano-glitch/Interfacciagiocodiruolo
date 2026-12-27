import type {PointerEvent,ReactNode} from 'react';
import {EntityKebabMenu,type EntityKebabMenuItem} from '../../../src/app/components/session/shared/EntityKebabMenu';
import hiddenSealC from './assets/hidden-seal-c.svg';

/** Geometry copied from original SessionCharactersPanel.renderListItem. */
export function ArubaSessionSheetRow({name,subtitle,portrait,selected,disabled,onOpen,label,hiddenFromPlayers=false,menuItems,menuOpensRow=true,onRowPointerDown,dragCardId,dragEntityType,dropLineAbove=false}:{
 name:string;subtitle:string;portrait:ReactNode;selected:boolean;disabled:boolean;
  onOpen:()=>void;label:string;hiddenFromPlayers?:boolean;
   menuItems?:EntityKebabMenuItem[];menuOpensRow?:boolean;
   onRowPointerDown?:(event:PointerEvent<HTMLButtonElement>)=>void;
   dragCardId?:string;dragEntityType?:string;dropLineAbove?:boolean;
}) {
  return <div className="relative flex items-center">
   <button type="button" disabled={disabled} aria-label={label}
  aria-current={selected?'true':undefined}
  data-folder-card-id={dragCardId}
  data-folder-entity-type={dragEntityType}
  onPointerDown={onRowPointerDown}
  onClick={onOpen}
   className={`aruba-session-entity-row relative flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${menuItems?.length?'pr-9 ':''}${
   selected?'bg-[var(--dash-surface-2)]':'hover:bg-[var(--dash-surface-2)]/50'}`}>
  {dropLineAbove&&<div data-card-drop-line className="pointer-events-none absolute -top-px left-3 right-3 z-[4] h-0.5 bg-[var(--dash-accent)]"/>}
  <div className={`relative h-9 w-9 shrink-0 overflow-visible rounded-md bg-[var(--dash-input)]${hiddenFromPlayers?' aruba-hidden-thumb':''}`}>
    {portrait}
   {hiddenFromPlayers&&<img data-hidden-seal src={hiddenSealC} alt="Nascosto ai giocatori" title="Nascosto ai giocatori" draggable={false}
    className="pointer-events-none absolute -bottom-[5px] -right-[5px] z-[4] h-[22px] w-[22px] drop-shadow-[0_2px_2px_rgba(0,0,0,0.55)]"/>}
  </div>
  <div className="min-w-0">
   <div className="truncate text-sm font-medium text-[var(--dash-text-strong)]">{name}</div>
   <div className="truncate text-xs text-[var(--dash-muted)]">{subtitle}</div>
  </div>
  </button>
   {!!menuItems?.length&&<div className="absolute right-1" aria-label={'Azioni di '+name}>
     <EntityKebabMenu items={menuItems} onOpen={menuOpensRow?onOpen:undefined} disabled={disabled}
    colors={{panel:'var(--dash-panel)',border:'var(--dash-border)',text:'var(--dash-text)'}}/>
  </div>}
 </div>;
}
