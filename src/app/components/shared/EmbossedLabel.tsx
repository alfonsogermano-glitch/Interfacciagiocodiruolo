import type { CSSProperties, ReactNode } from 'react';

export type EmbossedTone = 'black' | 'red' | 'blue' | 'yellow' | 'green' | 'gold';
export type EmbossedSize = 'sm' | 'md' | 'lg';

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

/** Dynamic Dymo-style embossed tape label (HTML text, no per-label images). */
export function EmbossedLabel({
  children,
  tone = 'black',
  size = 'md',
  className = '',
  title,
}: {
  children: ReactNode;
  tone?: EmbossedTone;
  size?: EmbossedSize;
  className?: string;
  title?: string;
}) {
  const seed = typeof children === 'string' || typeof children === 'number' ? String(children) : 'label';
  return (
    <span
      data-embossed-label
      data-tone={tone}
      className={`embossed-label-wrap embossed-label--${tone} ${className}`.trim()}
      style={cutAngles(seed)}
      title={title}
    >
      <span className={`embossed-label embossed-label--${tone} embossed-label--${size}`}>
        <span className="embossed-label-text">{children}</span>
      </span>
    </span>
  );
}
