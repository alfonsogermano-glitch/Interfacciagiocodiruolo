import type { CSSProperties } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip';
import classifiedStampRound from '../../../../../apps/aruba-vtt-pilot/src/assets/classified-stamp-round.png';

const STAMP_FILTER =
  'drop-shadow(0 0 1px #f7ecd8) drop-shadow(0 0 1px #f7ecd8) '
  + 'drop-shadow(0 0 1px #f7ecd8) drop-shadow(0 2px 4px rgba(0,0,0,.9))';

/** Round CLASSIFIED stamp for hidden PNG/Mostri, with palette-styled "Nascosto" tooltip. */
export function HiddenClassifiedStamp({ className, opacity = 0.82 }: { className: string; opacity?: number }) {
  const style: CSSProperties = { opacity, filter: STAMP_FILTER };
  return (
    <div className={`pointer-events-auto ${className}`}>
      <Tooltip>
        <TooltipTrigger asChild>
          <img
            data-hidden-stamp
            src={classifiedStampRound}
            alt="Nascosto"
            draggable={false}
            tabIndex={0}
            className="block h-auto w-full cursor-help object-contain"
            style={style}
          />
        </TooltipTrigger>
        <TooltipContent side="right">Nascosto</TooltipContent>
      </Tooltip>
    </div>
  );
}
