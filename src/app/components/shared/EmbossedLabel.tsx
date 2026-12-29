import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

export type EmbossedTone = 'black' | 'red' | 'blue' | 'yellow' | 'green' | 'gold';
export type EmbossedSize = 'sm' | 'md' | 'lg';

/** Base and legibility floor (px) per label size. Below the floor the label
 *  stops shrinking and falls back to ellipsis instead of unreadable text. */
const SIZE_LIMITS: Record<EmbossedSize, { base: number; min: number }> = {
  sm: { base: 11, min: 9 },
  md: { base: 13, min: 10 },
  lg: { base: 16, min: 12 },
};

function cutAngles(seed: string): CSSProperties {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const next = () => {
    h ^= h >>> 15;
    h = Math.imul(h, 2246822519);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967295;
  };
  const cut = () => `${(next() * 0.11).toFixed(3)}em`;
  return {
    '--cut-lt': cut(),
    '--cut-lb': cut(),
    '--cut-rt': cut(),
    '--cut-rb': cut(),
  } as CSSProperties;
}

/** Dynamic Dymo-style embossed tape label (HTML text, no per-label images).
 *  Long text shrinks just enough to fit, never below the size's legibility
 *  floor; only beyond that floor does it truncate with an ellipsis. */
export function EmbossedLabel({
  children,
  tone = 'black',
  size = 'md',
  className = '',
  title,
  interactive = false,
}: {
  children: ReactNode;
  tone?: EmbossedTone;
  size?: EmbossedSize;
  className?: string;
  title?: string;
  /** Only labels that are themselves clickable get pointer cursor + glow. */
  interactive?: boolean;
}) {
  const seed = typeof children === 'string' || typeof children === 'number' ? String(children) : 'label';
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const label = labelRef.current;
    if (!wrap || !label) return;
    const text = label.firstElementChild as HTMLElement | null;
    if (!text) return;
    const { base, min } = SIZE_LIMITS[size];
    let raf = 0;
    let lastParentWidth = -1;

    const apply = () => {
      label.style.fontSize = '';
      const cs = getComputedStyle(label);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const natural = text.scrollWidth + padL + padR;
      const available = wrap.getBoundingClientRect().width;
      if (available > 0 && natural > available + 0.5) {
        const scaled = base * (available / natural);
        const target = Math.max(min, Math.min(base, scaled));
        if (target < base - 0.05) label.style.fontSize = `${target.toFixed(2)}px`;
      }
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    };
    const onResize = () => {
      const parent = wrap.parentElement;
      const width = parent ? parent.getBoundingClientRect().width : 0;
      if (width === lastParentWidth) return;
      lastParentWidth = width;
      schedule();
    };

    apply();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && wrap.parentElement) {
      ro = new ResizeObserver(onResize);
      ro.observe(wrap.parentElement);
    }
    window.addEventListener('resize', schedule);
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (cancelled) return;
      lastParentWidth = -1;
      apply();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [seed, size]);

  return (
    <span
      ref={wrapRef}
      data-embossed-label
      data-tone={tone}
      className={`embossed-label-wrap embossed-label--${tone}${interactive ? ' embossed-label-wrap--interactive' : ''} ${className}`.trim()}
      style={cutAngles(seed)}
      title={title}
    >
      <span ref={labelRef} className={`embossed-label embossed-label--${tone} embossed-label--${size}`}>
        <span className="embossed-label-text">{children}</span>
      </span>
    </span>
  );
}
