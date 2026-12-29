import { SkullIcon as Skull, SwordIcon as Swords, CastleTurretIcon as Castle, SparkleIcon as Sparkles, FileTextIcon as FileText, BookOpenIcon as BookOpen } from '@phosphor-icons/react';
import { RULESETS, type RulesetId } from '../../campaigns/campaignTypes';
import { EmbossedLabel } from './EmbossedLabel';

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
  return <EmbossedLabel tone="red" size="md">{ruleset.name}</EmbossedLabel>;
}
