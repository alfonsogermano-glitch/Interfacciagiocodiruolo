import { SkullIcon as Skull, SwordIcon as Swords, CastleTurretIcon as Castle, SparkleIcon as Sparkles, FileTextIcon as FileText, BookOpenIcon as BookOpen } from '@phosphor-icons/react';
import { RULESETS, type RulesetId } from '../../campaigns/campaignTypes';

export const RULESET_ICONS: Record<RulesetId, React.ReactNode> = {
  hsc: <Skull className="h-3.5 w-3.5" />,
  dnd5e: <Swords className="h-3.5 w-3.5" />,
  pathfinder: <Castle className="h-3.5 w-3.5" />,
  coc7e: <FileText className="h-3.5 w-3.5" />,
  cocclassic: <BookOpen className="h-3.5 w-3.5" />,
  custom: <Sparkles className="h-3.5 w-3.5" />,
};

export function RulesetTag({
  rulesetId,
  onPaper = false,
}: {
  rulesetId: RulesetId;
  onPaper?: boolean;
}) {
  if (rulesetId === 'custom') return null;
  const ruleset = RULESETS[rulesetId] ?? RULESETS.custom;
  // Sfondo neutro scuro quasi opaco (non a tinta del ruleset.color, che a
  // opacità piena farebbe sparire il testo/bordo dello stesso colore) -
  // stile unico indipendente dal contesto: leggibile sia sui pannelli
  // neutri dell'app (CampaignsPage, MyCharactersPage, EntityDetailView) sia
  // sopra una foto di copertina (banner di CampaignHome, card Panoramica),
  // dove una tinta leggera si mescolava con l'immagine sottostante.
  const style = {
    borderColor: rulesetId === 'hsc'
      ? 'color-mix(in srgb, var(--ruleset-hsc-tag-ink) 70%, transparent)'
      : onPaper ? '#b9a17c' : `${ruleset.color}55`,
    backgroundColor: 'rgba(0,0,0,0.85)',
    color: rulesetId === 'hsc' ? 'var(--ruleset-hsc-tag-ink)' : onPaper ? '#f5e9d4' : ruleset.color,
  };

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tracking-wide"
      style={style}
    >
      {RULESET_ICONS[rulesetId]}
      {ruleset.name}
    </span>
  );
}
