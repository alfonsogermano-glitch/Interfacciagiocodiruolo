import { useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';
import tape01 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-01.png';
import tape02 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-02.png';
import tape03 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-03.png';
import tape04 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-04.png';
import tape05 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-05.png';
import tape06 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-06.png';
import tape07 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-07.png';
import tape08 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-08.png';
import tape09 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-09.png';
import tape10 from '../../../../apps/aruba-vtt-pilot/src/assets/tape-strips/tape-10.png';

// Masking-tape strips cut from the user's reference sheet (background made
// transparent). Natural aspect ratios let us pick the strip whose shape best
// matches the rendered title; CSS then stretches it to the exact text width.
const TAPES = [
  { id: 'tape-08', src: tape08, ratio: 188 / 110 },
  { id: 'tape-01', src: tape01, ratio: 209 / 110 },
  { id: 'tape-03', src: tape03, ratio: 232 / 109 },
  { id: 'tape-02', src: tape02, ratio: 273 / 109 },
  { id: 'tape-05', src: tape05, ratio: 359 / 109 },
  { id: 'tape-06', src: tape06, ratio: 401 / 110 },
  { id: 'tape-04', src: tape04, ratio: 401 / 109 },
  { id: 'tape-07', src: tape07, ratio: 410 / 110 },
  { id: 'tape-09', src: tape09, ratio: 585 / 109 },
  { id: 'tape-10', src: tape10, ratio: 838 / 108 },
].sort((a, b) => a.ratio - b.ratio);

export const TAPE_STRIPS = TAPES;

/** Pick the strip whose aspect ratio is closest (in log space) to the title. */
export function pickTapeForRatio(ratio: number) {
  if (!Number.isFinite(ratio) || ratio <= 0) return TAPES[Math.floor(TAPES.length / 2)];
  let best = TAPES[0];
  let bestDistance = Infinity;
  for (const tape of TAPES) {
    const distance = Math.abs(Math.log(tape.ratio / ratio));
    if (distance < bestDistance) {
      best = tape;
      bestDistance = distance;
    }
  }
  return best;
}

export function TapeHeading({
  as: Tag = 'h2' as ElementType,
  children,
  icon,
  className = '',
  id,
  style,
}: {
  as?: ElementType;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  id?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [tape, setTape] = useState(() => TAPES[Math.floor(TAPES.length / 2)]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let cancelled = false;
    const update = () => {
      if (cancelled) return;
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const next = pickTapeForRatio(rect.width / rect.height);
      setTape(previous => (previous.src === next.src ? previous : next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (document.fonts?.ready) void document.fonts.ready.then(update).catch(() => {});
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [children, className]);

  return (
    <Tag
      ref={ref}
      id={id}
      className={`tape-heading ${className}`.trim()}
      data-tape-strip={tape.id}
      style={{ ...style, ['--tape-heading-image' as string]: `url("${tape.src}")` } as CSSProperties}
    >
      {icon ? <span className="tape-heading-icon" aria-hidden="true">{icon}</span> : null}
      <span className="tape-heading-text">{children}</span>
    </Tag>
  );
}
