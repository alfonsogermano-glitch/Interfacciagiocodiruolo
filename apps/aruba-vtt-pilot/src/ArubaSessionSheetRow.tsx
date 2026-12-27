import {EyeSlashIcon as EyeOff} from '@phosphor-icons/react';
import type {PointerEvent,ReactNode} from 'react';
import {EntityKebabMenu,type EntityKebabMenuItem} from '../../../src/app/components/session/shared/EntityKebabMenu';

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
  <div className="relative h-9 w-9 shrink-0 overflow-visible rounded-md bg-[var(--dash-input)]">
    {portrait}
   {hiddenFromPlayers&&<div className="pointer-events-none absolute -bottom-1 -right-1 z-[3] flex h-[18px] w-[18px] items-center justify-center rounded-full border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] text-[var(--dash-text-strong)] shadow-sm">
    <EyeOff weight="bold" className="h-3 w-3"/>
   </div>}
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
