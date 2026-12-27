import type { CSSProperties, ReactNode } from 'react';
import { EyeSlashIcon as EyeOff } from '@phosphor-icons/react';
import { DraggablePortrait } from './DraggablePortrait';
import {PolaroidPortrait} from '../../shared/PolaroidPortrait';
import classifiedStamp from '../../../../../apps/aruba-vtt-pilot/src/assets/monster-classified-stamp.png';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../ui/tooltip';
import type { CropAreaPercent } from '../../shared/SourceCroppedImage';
import type { TokenBorderStyle, TokenBorderThickness } from '../../../../types/tokenStyle';

interface EntityCardProps {
  name: string;
  subtitle?: string;
  secondaryText?: string;
  photoUrl?: string | null;
  /** Sorgente+crop percentuale del registro immagini condiviso (Fase 1) -
   *  quando presenti insieme, hanno priorita' su photoUrl (vedi
   *  EntityPortraitImage). Assenti = comportamento invariato. */
  photoSourceUrl?: string | null;
  photoCropArea?: CropAreaPercent | null;
  /** Opt-in only for the Aruba Personaggi and campaign cards. */
  polaroidFrameUrl?: string;
  polaroidTexturedFrameUrl?: string;
  polaroidInfoBackgroundUrl?: string;
  polaroidListBackgroundUrl?: string;
  /** Fixed decoration over the PG polaroid, never over the notebook text. */
  paperDecorationUrl?: string;
   paperDecorationKind?: 'magnifier' | 'key' | 'stamp' | 'claws';
  pgCoffeeRingUrl?: string;
  paperStainUrl?: string;
  onClick?: () => void;
  hiddenBadge?: boolean;
  /** PNG/Mostri: timbro CLASSIFIED in alto a sinistra al posto dell'occhio. */
  hiddenStamp?: boolean;
  /** Badge extra dopo la descrizione, accanto alla campagna (es. RulesetTag). */
  badge?: ReactNode;
  /** Indicatore compatto mostrato accanto al nome (es. stato online). */
  nameIndicator?: ReactNode;
  cornerAction?: ReactNode;
  cornerActionWide?: boolean;
  children?: ReactNode;
  /** Bordo/sfondo accent-colorato al posto del neutro standard - per
   *  distinguere a colpo d'occhio card che rappresentano un'azione diversa
   *  dal solito (es. un PG non ancora tuo, richiedibile), senza dover
   *  aggiungere un secondo componente. Default false = comportamento
   *  invariato per tutti gli usi esistenti. */
  accent?: boolean;
  // 'list' e' una riga orizzontale compatta (portrait piu' piccolo, testo su
  // una riga sola) per la vista a lista di MyCharactersPage.tsx - stesse
  // funzionalita' (badge/menu/children), solo riorganizzate. Default 'grid'
  // per non toccare nessuno degli usi esistenti.
  variant?: 'grid' | 'list';
  tokenColor?: string | null;
  tokenBackgroundColor?: string | null;
  tokenBorderStyle?: TokenBorderStyle | null;
  tokenBorderThickness?: TokenBorderThickness | null;
  tokenBorderVisible?: boolean | null;
  tokenBorderLabel?: string | null;
}

export function EntityCard({
  name,
  subtitle,
  secondaryText,
  photoUrl,
  photoSourceUrl,
  photoCropArea,
  polaroidFrameUrl,
  polaroidTexturedFrameUrl,
  polaroidInfoBackgroundUrl,
  polaroidListBackgroundUrl,
  paperDecorationUrl,
  paperDecorationKind,
  pgCoffeeRingUrl,
  paperStainUrl,
  onClick,
  hiddenBadge,
  hiddenStamp,
  badge,
  nameIndicator,
  cornerAction,
  cornerActionWide = false,
  children,
  variant = 'grid',
  accent = false,
  tokenColor,
  tokenBackgroundColor,
  tokenBorderStyle,
  tokenBorderThickness,
  tokenBorderVisible,
  tokenBorderLabel,
}: EntityCardProps) {
  const shellClass = accent
    ? 'border-[var(--dash-accent)]/50 bg-[var(--dash-accent)]/[0.06]'
    : 'border-[var(--dash-border-soft)] bg-[var(--dash-surface)]';
  const paperStyle = polaroidFrameUrl && polaroidInfoBackgroundUrl ? {
    backgroundImage: `url("${polaroidInfoBackgroundUrl}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    '--dash-text-strong': 'var(--dash-bg)',
    '--dash-muted': 'var(--dash-surface)',
  } as CSSProperties : undefined;

  if (variant === 'list') {
    return (
      <div
        onClick={onClick}
        className={`group flex items-center ${polaroidFrameUrl ? '' : 'gap-3 rounded-xl py-2 pl-2 pr-3'} border ${shellClass} transition-colors hover:border-[var(--dash-accent)] ${
          onClick ? 'cursor-pointer' : ''
        }`}
      >
        <div className="relative shrink-0">
           {polaroidFrameUrl?<PolaroidPortrait frameUrl={polaroidFrameUrl} texturedFrameUrl={polaroidTexturedFrameUrl} size={56}
            name={name} url={photoUrl} sourceImageUrl={photoSourceUrl} cropArea={photoCropArea}/>:
          <DraggablePortrait
            url={photoUrl ?? undefined}
            sourceImageUrl={photoSourceUrl}
            cropArea={photoCropArea}
            name={name}
            fallbackIcon={
              <img
                src="/icon-source-1024.png"
                alt=""
                className="h-full w-full object-contain"
                style={{ filter: 'invert(1)', opacity: 0.9 }}
              />
            }
            size={56}
            tokenColor={tokenColor}
            tokenBackgroundColor={tokenBackgroundColor}
            tokenBorderStyle={tokenBorderStyle}
            tokenBorderThickness={tokenBorderThickness}
            tokenBorderVisible={tokenBorderVisible}
            tokenBorderLabel={tokenBorderLabel}
          />}

          {hiddenBadge && (
            <div className="absolute right-0.5 top-0.5 z-[3]">
              <Tooltip>
                <TooltipTrigger asChild>
                   <span tabIndex={0} aria-label="Nascosto" className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] text-[var(--dash-text-strong)] shadow-sm">
                     <EyeOff weight="bold" className="h-4 w-4" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="right">Nascosto</TooltipContent>
              </Tooltip>
            </div>
          )}
          {hiddenStamp && (
            <img data-hidden-stamp src={classifiedStamp} alt="Nascosto ai giocatori" title="Nascosto ai giocatori"
              draggable={false}
              className="pointer-events-none absolute left-[1px] top-[3px] z-[4] w-[62%] -rotate-2 drop-shadow-[1px_2px_1px_rgba(0,0,0,0.5)]" />
          )}
        </div>

          <div data-polaroid-info={paperStyle ? '' : undefined}
           style={paperStyle ? {
             ...paperStyle,
             backgroundImage: `url("${polaroidListBackgroundUrl ?? polaroidInfoBackgroundUrl}")`,
           } : undefined}
            className={`relative flex min-w-0 flex-1 items-center justify-between gap-4 overflow-hidden ${paperStyle ? 'self-stretch py-2 pl-[max(32px,10.5%)] pr-3' : ''}`}>
           {paperStyle && paperStainUrl && <img src={paperStainUrl} alt="" aria-hidden="true"
             className="pointer-events-none absolute bottom-0 right-1 h-20 w-20 object-contain opacity-35" />}
           <div className="relative z-[1] min-w-0 max-w-xs shrink-0">
            <div className="flex min-w-0 items-center gap-1.5"><h3 className="truncate font-serif text-sm font-semibold text-[var(--dash-text-strong)]">{name || 'Senza nome'}</h3>{nameIndicator}</div>
            {subtitle && <p className="truncate text-xs text-[var(--dash-muted)]">{subtitle}</p>}
          </div>

          {secondaryText && (
             <p className="relative z-[1] hidden min-w-0 max-w-md flex-1 truncate text-xs text-[var(--dash-muted)] lg:block">{secondaryText}</p>
          )}

          {(badge || children) && (
             <div className="relative z-[1] flex shrink-0 items-center gap-2">
              {badge}
              {children && (
                <div onClick={(e) => e.stopPropagation()}>
                  {children}
                </div>
              )}
            </div>
          )}
          {polaroidFrameUrl && cornerAction && (
             <div onClick={e => e.stopPropagation()} className="relative z-[1] shrink-0">
              {cornerAction}
            </div>
          )}
        </div>

        {!polaroidFrameUrl && cornerAction && (
          <div onClick={(e) => e.stopPropagation()} className="shrink-0">
            {cornerAction}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
       className={`group relative flex w-full items-stretch overflow-hidden ${polaroidFrameUrl ? 'max-w-[620px] max-[600px]:flex-col' : 'rounded-2xl'} border ${shellClass} transition-colors hover:border-[var(--dash-accent)] ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      <div className="relative shrink-0">
          {polaroidFrameUrl?<PolaroidPortrait frameUrl={polaroidFrameUrl} texturedFrameUrl={polaroidTexturedFrameUrl} decorationUrl={paperDecorationUrl} decorationKind={paperDecorationKind} size={140}
          name={name} url={photoUrl} sourceImageUrl={photoSourceUrl} cropArea={photoCropArea}/>:
        <DraggablePortrait
          url={photoUrl ?? undefined}
          name={name}
          fallbackIcon={
            <img
              src="/icon-source-1024.png"
              alt=""
              // Percentuale fissa del lato piu' corto del box (non h-full
              // w-full come nella variant list, dove il box e' sempre
              // quadrato): il box flush ha altezza variabile (segue quella
              // della card), un'icona che riempie il lato corto rimane
              // proporzionata qualunque sia la forma del box, invece di
              // sembrare "piccola e sperduta" con margini vuoti asimmetrici
              // quando il box e' molto piu' largo che alto (card PNG/Mostri
              // senza secondaryText, quindi piu' basse di quelle PG).
              className="h-[75%] w-[75%] object-contain"
              style={{ filter: 'invert(1)', opacity: 0.9 }}
            />
          }
          size={140}
          chrome="flush"
          tokenColor={tokenColor}
          tokenBackgroundColor={tokenBackgroundColor}
          tokenBorderStyle={tokenBorderStyle}
          tokenBorderThickness={tokenBorderThickness}
          tokenBorderVisible={tokenBorderVisible}
          tokenBorderLabel={tokenBorderLabel}
        />}

        {hiddenBadge && (
          <div className="absolute right-1 top-1 z-[3]">
            <Tooltip>
              <TooltipTrigger asChild>
                 <span tabIndex={0} aria-label="Nascosto" className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] text-[var(--dash-text-strong)] shadow-sm">
                   <EyeOff weight="bold" className="h-[18px] w-[18px]" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="right">Nascosto</TooltipContent>
            </Tooltip>
          </div>
        )}
        {hiddenStamp && (
          <img data-hidden-stamp src={classifiedStamp} alt="Nascosto ai giocatori" title="Nascosto ai giocatori"
            draggable={false}
            className="pointer-events-none absolute left-[2px] top-[7px] z-[4] w-[62%] -rotate-2 drop-shadow-[1px_2px_1px_rgba(0,0,0,0.5)]" />
        )}
      </div>

      {cornerAction && (
        <div onClick={e => e.stopPropagation()} className="absolute right-2 top-2 z-[3]">
          {cornerAction}
        </div>
      )}

        <div data-polaroid-info={paperStyle ? '' : undefined} style={paperStyle}
          className={`relative flex min-w-0 flex-1 flex-col p-2.5 ${paperStyle ? 'pl-[max(32px,10.5%)] max-[600px]:min-h-28 max-[600px]:w-full max-[600px]:pr-2' : ''} ${cornerActionWide ? 'pr-20' : 'pr-9'}`}>
           {paperStyle && paperStainUrl && <img src={paperStainUrl} alt="" aria-hidden="true"
             className="pointer-events-none absolute bottom-0 right-0 h-36 w-36 object-contain opacity-35" />}
           {pgCoffeeRingUrl && <img aria-hidden="true" data-pg-coffee-ring src={pgCoffeeRingUrl} alt=""
           className="pointer-events-none absolute bottom-2 right-3 h-16 w-16 object-contain opacity-90" />}
          <div className="relative z-[1] flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-1.5"><h3 className={`font-serif text-base font-semibold text-[var(--dash-text-strong)] ${paperStyle ? 'line-clamp-2 break-words max-[600px]:line-clamp-none' : 'truncate'}`}>{name || 'Senza nome'}</h3>{nameIndicator}</div>
         {subtitle && <p className="truncate text-sm text-[var(--dash-muted)]">{subtitle}</p>}
         {secondaryText && (
           <p className="mt-1 line-clamp-2 text-xs text-[var(--dash-muted)]">{secondaryText}</p>
         )}
          {(badge || children) && (
           <div className="mt-auto flex flex-col gap-1.5 pt-2">
            {badge}
             {children && (
               <div onClick={e => e.stopPropagation()}>
                 {children}
               </div>
             )}
            </div>
          )}
          </div>
       </div>
    </div>
  );
}
