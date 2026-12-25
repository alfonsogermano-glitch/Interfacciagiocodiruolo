import type { Icon as PhosphorIcon } from '@phosphor-icons/react';
import type { ComponentType } from 'react';
import {
  ArrowLeftIcon,
  GhostIcon as Ghost,
  SwordIcon as Swords,
  BookmarkSimpleIcon as Bookmark,
  GitBranchIcon as GitBranch,
  MapTrifoldIcon as Map,
  LightbulbIcon as Lightbulb,
  ScrollIcon as Scroll,
  PlayIcon as Play,
  ImageIcon as Image,
  FileTextIcon as FileText,
} from '@phosphor-icons/react';

interface GmSectionSidebarProps {
  activeTab: string;
  onChangeTab: (tabId: string) => void;
  onGoBack?: () => void;
  iconOverrides?: Partial<Record<string, ComponentType<{className?:string}>>>;
}

const PRIMARY_SECTIONS: { id: string; label: string; icon: PhosphorIcon }[] = [
  { id: 'chapters', label: 'Capitoli e Scene', icon: GitBranch },
  { id: 'scene-encounter', label: 'Preparazione', icon: Play },
  { id: 'players', label: 'Schede', icon: FileText },
  { id: 'npcs', label: 'PNG', icon: Ghost },
  { id: 'monsters', label: 'Mostri', icon: Swords },
  { id: 'clues', label: 'Indizi', icon: Lightbulb },
  { id: 'equipment-catalog', label: 'Archivio Oggetti', icon: Bookmark },
];

const SECONDARY_SECTIONS: { id: string; label: string; icon: PhosphorIcon }[] = [
  { id: 'map', label: 'Mappa legacy', icon: Map },
  { id: 'situations', label: 'Eventi legacy', icon: Scroll },
  { id: 'phases', label: 'Fasi di Gioco', icon: Play },
  { id: 'combat', label: 'Combattimento', icon: Swords },
  { id: 'visual-assets', label: 'Asset Grafici', icon: Image },
];

function SectionButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: ComponentType<{className?:string}>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-[11px] transition-colors ${
        active
          ? 'bg-[var(--dash-accent)] text-[var(--dash-text-strong)]'
          : 'text-[var(--dash-text)] hover:bg-[var(--dash-surface-2)] hover:text-[var(--dash-text-strong)]'
      }`}
    >
      <Icon className="h-[18px] w-[18px]" />
      {label}
    </button>
  );
}

export function GmSectionSidebar({ activeTab, onChangeTab, onGoBack, iconOverrides }: GmSectionSidebarProps) {
  return (
    <aside className="flex h-full w-20 shrink-0 flex-col items-center gap-1 overflow-y-auto border-l border-[var(--dash-border)] bg-[var(--dash-sidebar-bg)] py-3">
      {onGoBack && <>
        <button
          type="button"
          onClick={onGoBack}
          aria-label="Torna alla campagna"
          title="Torna alla campagna"
          className="flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-[11px] text-[var(--dash-text)] transition-colors hover:bg-[var(--dash-surface-2)] hover:text-[var(--dash-text-strong)]"
        >
          <ArrowLeftIcon className="h-[18px] w-[18px]" />
          Campagna
        </button>
        <div className="my-2 h-px w-8 bg-[var(--dash-border)]" />
      </>}
      {PRIMARY_SECTIONS.map(section => (
        <SectionButton
          key={section.id}
          icon={iconOverrides?.[section.id] ?? section.icon}
          label={section.label}
          active={activeTab === section.id}
          onClick={() => onChangeTab(section.id)}
        />
      ))}

      <div className="my-2 h-px w-8 bg-[var(--dash-border)]" />

      {SECONDARY_SECTIONS.map(section => (
        <SectionButton
          key={section.id}
          icon={iconOverrides?.[section.id] ?? section.icon}
          label={section.label}
          active={activeTab === section.id}
          onClick={() => onChangeTab(section.id)}
        />
      ))}
    </aside>
  );
}
