import type { ReactNode } from 'react';
import { DiceFiveIcon as Dices, EyeSlashIcon as EyeOff, ArrowCounterClockwiseIcon as RotateCcw } from '@phosphor-icons/react';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip';
import { NoteIconGlyph } from '../shared/NoteIconGrid';
import type { CustomDieFace, DiceAppearance, RollComparisonResult, RollResult } from './diceTypes.ts';
import { formatPrimaryRollResult } from './diceResultSummary.ts';
import { CustomDieFaceResult } from './CustomDieFaceResult';
import { DiceTypeIcon } from './DiceTypeIcon';
import { StyledStandardDieIcon } from './StyledStandardDieIcon';
import { useDiceAppearance } from './DiceAppearanceContext';
import { groupCustomDieResults } from './customDieResultGrouping.ts';
import { isNumericCustomDie } from './diceCustomDie.ts';

const CHAT_DIE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
type ChatDieSides = (typeof CHAT_DIE_SIDES)[number];

function isChatDieSides(sides: number): sides is ChatDieSides {
  return (CHAT_DIE_SIDES as readonly number[]).includes(sides);
}

function StandardDieResult({
  sides,
  face,
  contribution,
  appearance,
  forceGeneric = false,
}: {
  sides: number;
  face: number;
  contribution: number | null;
  appearance?: DiceAppearance;
  forceGeneric?: boolean;
}) {
  return (
    <>
      {!forceGeneric && isChatDieSides(sides)
        ? appearance
          ? <StyledStandardDieIcon sides={sides} appearance={appearance} className={sides === 100 ? 'h-[24px] w-[46px]' : 'h-[24px] w-[24px]'} />
          : <DiceTypeIcon sides={sides} className={sides === 100 ? 'h-[24px] !gap-px [&>img]:!h-[24px] [&>img]:!w-[24px]' : 'h-[24px] w-[24px]'} />
        : <><Dices className="h-[24px] w-[24px]" /><span>d{sides}</span></>}
      <span>: {face}</span>
      {contribution !== face && <span className="text-[10px]">({contribution})</span>}
    </>
  );
}

function customFaceDisplayName(face: Pick<CustomDieFace, 'label' | 'visual'>): string {
  if (face.label) return face.label;
  if (face.visual.kind === 'text') return face.visual.text;
  return '';
}

function CompareOutcome({ result }: { result: RollComparisonResult }) {
  if (result.success !== undefined) {
    return <span className={`text-sm font-bold ${result.success ? 'text-emerald-400' : 'text-red-400'}`}>{result.success ? 'Successo' : 'Fallimento'}</span>;
  }
  return (
    <span className="flex flex-wrap gap-1.5 text-sm font-bold">
      {(result.successes ?? 0) > 0 && <span className="text-emerald-400">{result.successes} Successi</span>}
      {(result.failures ?? 0) > 0 && <span className="text-red-400">{result.failures} Fallimenti</span>}
    </span>
  );
}

export function DiceRollHistoryCard({ result, onReroll, variant = 'default', chatActions }: { result: RollResult; onReroll: () => void; variant?: 'default' | 'chat'; chatActions?: ReactNode }) {
  const primary = formatPrimaryRollResult(result);
  const { getStandardAppearance } = useDiceAppearance();
  const avatarSize = variant === 'chat' ? 'h-10 w-10' : 'h-7 w-7';
  const compactSingleDie = variant === 'chat' && result.diceGroups.reduce((count, group) => count + group.rolls.length, 0) === 1
    && result.comparisons.length === 0 && !result.formulaId && result.origin !== 'modifier';
  return (
    <article data-dice-roll-history-card className={variant === 'chat' ? '' : 'rounded-lg border border-[var(--dash-border)] bg-[var(--dash-panel)]/95 p-2 shadow-md'}>
      <div className={`flex gap-2 ${variant === 'chat' ? 'items-start' : 'items-stretch'}`}>
        <div data-dice-player-actions className="flex shrink-0 flex-col items-center gap-1">
          <div className={`flex ${avatarSize} shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--dash-border)] bg-[var(--dash-surface-2)]`}>
            {result.rollerAvatarUrl
              ? <img src={result.rollerAvatarUrl} alt="" className="h-full w-full object-cover" />
              : <span className={`font-semibold text-[var(--dash-text)] ${variant === 'chat' ? 'text-sm' : 'text-xs'}`}>{result.rollerName.slice(0, 1).toUpperCase()}</span>}
          </div>
          {result.origin !== 'modifier' && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" data-dice-reroll onClick={onReroll} aria-label="Ritira" className="rounded-md border border-[var(--dash-border)] bg-[var(--dash-surface)] p-1 text-[var(--dash-muted)] transition-colors hover:bg-[var(--dash-surface-2)] hover:text-[var(--dash-text)]">
                  <RotateCcw className="h-3 w-3" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Ritira</TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="min-w-0 flex-1">
          {variant === 'chat' && <div className="text-xs font-semibold text-[var(--dash-text-strong)]">{result.rollerName}</div>}
          <div className={variant === 'chat' ? 'relative mt-0.5 rounded-lg rounded-tl-none border border-[var(--dash-border)] bg-[var(--dash-surface)] py-2 pl-3 pr-8 text-sm text-[var(--dash-text)]' : ''}>
            {variant === 'chat' && <Dices data-chat-roll-watermark aria-hidden="true" focusable="false" strokeWidth={1.2} className="pointer-events-none absolute bottom-1 right-1 h-10 w-10 max-h-full select-none text-[var(--dash-muted)] opacity-[0.08]" />}
            {variant === 'chat' && chatActions}
          <div className={variant === 'chat' ? 'relative z-[1]' : ''}>
           <div className={`flex items-start justify-between gap-2 ${variant === 'chat' ? 'min-h-0' : ''}`}>
            <div className="min-w-0 flex-1">
              {variant !== 'chat' && <div className="break-words text-sm font-semibold leading-tight text-[var(--dash-text-strong)]">{result.rollerName}</div>}
              {(result.formulaId || result.visibility === 'secret' || result.origin === 'modifier') && (
                <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1.5">
                  {(result.formulaId || result.origin === 'modifier') && (
                    <div className="flex min-w-[8rem] flex-1 items-center gap-1.5 break-words text-xs leading-tight text-[var(--dash-muted)]">
                      {result.formulaIconName && <NoteIconGlyph name={result.formulaIconName} data-dice-roll-formula-icon className="h-3.5 w-3.5 shrink-0 text-[var(--dash-accent)]" />}
                      <span className="min-w-0 break-words">{result.formulaName}</span>
                    </div>
                  )}
                  {result.visibility === 'secret' && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span data-dice-roll-secret className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--dash-border)] bg-[var(--dash-input)] px-1 py-0.5 text-[10px] font-medium leading-none text-[var(--dash-muted)]">
                          <EyeOff className="h-2.5 w-2.5" />Segreto
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>Tiro segreto</TooltipContent>
                    </Tooltip>
                  )}
                </div>
              )}
            </div>
            {!compactSingleDie && primary !== null && primary !== '' && (
              <div className="shrink-0 text-right">
                <div className="text-[10px] uppercase leading-none tracking-wide text-[var(--dash-muted)]">Totale</div>
                <div className="mt-0.5 text-xl font-bold leading-none text-[var(--dash-text-strong)]">{primary}</div>
              </div>
            )}
          </div>
           <div className={`break-words whitespace-pre-wrap rounded bg-[var(--dash-input)] px-1.5 py-0.5 font-mono text-[11px] leading-tight text-[var(--dash-text)] ${variant === 'chat' ? 'mt-0.5' : 'mt-1'} ${compactSingleDie ? 'flex items-center justify-between gap-2' : ''}`}>
             <span>{result.formulaText}</span>
             {compactSingleDie && primary !== null && primary !== '' && <span className="shrink-0 font-sans text-xs font-bold text-[var(--dash-text-strong)]">Totale {primary}</span>}
           </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {result.diceGroups.flatMap((group) => group.customDieSnapshot?.resultDisplayMode === 'grouped'
              ? groupCustomDieResults(group).map((grouped) => (
                <Tooltip key={grouped.id}>
                  <TooltipTrigger asChild>
                    <span data-custom-die-grouped-result className={`inline-flex w-auto min-w-0 max-w-full items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] leading-none ${grouped.active ? 'border-[var(--dash-border)] bg-[var(--dash-surface-2)] text-[var(--dash-text)]' : 'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-muted)] line-through opacity-60'}`}>
                      <span className="flex shrink-0 items-center -space-x-1">{grouped.faces.map((face, index) => <CustomDieFaceResult key={`${face.role}:${face.index}:${index}`} face={face} className="h-[24px] w-[24px]" symbolColor={face.symbolColor ?? group.customDieSnapshot?.symbolColor} bodyColor={group.customDieSnapshot?.bodyColor} skinId={group.customDieSnapshot?.skinId ?? 'none'} textureScale={group.customDieSnapshot?.textureScale} />)}</span>
                      {grouped.faces.map(customFaceDisplayName).filter(Boolean).join(' / ') && <span className="min-w-0 truncate" style={{ color: grouped.faces.find((face) => face.symbolColor)?.symbolColor ?? group.customDieSnapshot?.symbolColor }}>{grouped.faces.map(customFaceDisplayName).filter(Boolean).join(' / ')}</span>}
                      <span data-custom-die-group-count className="shrink-0 text-[24px] font-semibold leading-none">×{grouped.count}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{group.customDieName ?? 'Dado Custom'}{grouped.contribution !== null ? `: ${grouped.contribution}` : ''}</TooltipContent>
                </Tooltip>
              ))
              : group.rolls.map((die) => {
              const tooltip = `${die.customDieName ?? (die.source === 'explosion' ? 'Rilancio esplosivo' : `d${die.sides}`)}${die.active ? '' : ' - escluso'}`;
              // I tiri passati conservano la skin del momento del lancio: lo snapshot
              // salvato nel gruppo ha precedenza. Il contesto serve solo per i payload
              // legacy senza appearance.
              const historyStandardAppearance = group.appearance
                ?? (!die.customFace && isChatDieSides(die.sides)
                  ? getStandardAppearance(die.sides)
                  : undefined);
              const customFaceText = die.customFace && die.customFace.visual.kind === 'text' && die.customFace.visual.text.trim() !== ''
                ? die.customFace.visual.text
                : null;
              return (
                <Tooltip key={die.id}>
                  <TooltipTrigger asChild>
                    <span className={`inline-flex w-auto min-w-0 max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] leading-none ${die.active ? 'border-[var(--dash-border)] bg-[var(--dash-surface-2)] text-[var(--dash-text)]' : 'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] text-[var(--dash-muted)] line-through opacity-60'}`}>
                      {die.customFace
                        ? <>
                          <CustomDieFaceResult
                            face={die.customFace}
                            className="h-[24px] w-[24px]"
                            symbolColor={die.customFace.symbolColor ?? group.customDieSnapshot?.symbolColor}
                            bodyColor={group.customDieSnapshot?.bodyColor}
                            skinId={group.customDieSnapshot?.skinId ?? 'none'}
                            textureScale={group.customDieSnapshot?.textureScale}
                          />
                          {customFaceText && (
                            <span data-custom-die-text-label className="min-w-0 flex-1 break-words font-semibold" style={{ color: die.customFace.symbolColor ?? group.customDieSnapshot?.symbolColor }}>{customFaceText}</span>
                          )}
                          {die.customFace.label && <span>{die.customFace.label}</span>}
                          {die.customFace.numericValue !== null && <span className="text-[10px]">({die.customFace.numericValue})</span>}
                        </>
                        : <StandardDieResult sides={die.sides} face={die.face} contribution={die.contribution} appearance={historyStandardAppearance} forceGeneric={Boolean(group.customDieSnapshot && isNumericCustomDie(group.customDieSnapshot))} />}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{tooltip}</TooltipContent>
                </Tooltip>
              );
              }))}
            {result.comparisons.map((comparison) => <CompareOutcome key={comparison.itemId} result={comparison} />)}
          </div>
          </div>
          </div>
        </div>
      </div>
    </article>
  );
}
