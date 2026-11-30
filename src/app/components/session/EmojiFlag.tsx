import { useState, type ReactNode } from 'react';
import { EMOJI_GROUPS } from '../../../data/emojiData';
import { chatEmojiAsset } from './chatEmojiAssets';

const REGIONAL = /[\u{1F1E6}-\u{1F1FF}]/u;
const TAG = /[\u{E0020}-\u{E007F}]/u;
const emojiNames = new Map(EMOJI_GROUPS.flatMap(group => group.emojis.map(item => [item.char, item.name] as const)));
const EMOJI_IN_TEXT = new RegExp([...emojiNames.keys()].sort((a,b)=>b.length-a.length)
  .map(char=>char.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'), 'gu');

function toFileName(codePoints: string[]): string {
  return codePoints.map((char) => char.codePointAt(0)?.toString(16) ?? '').join('-');
}

/** Nome file SVG Twemoji per una bandiera (sigle paese o suddivisioni UK), altrimenti null. */
export function flagImageName(char: string): string | null {
  const codePoints = [...char];
  if (codePoints.length === 2 && codePoints.every((cp) => REGIONAL.test(cp))) {
    return toFileName(codePoints);
  }
  if (
    codePoints[0] === '\u{1F3F4}'
    && codePoints.length > 1
    && codePoints.slice(1).every((cp) => TAG.test(cp))
  ) {
    return toFileName(codePoints);
  }
  return null;
}

/**
 * All chat emoji use bundled graphics, independently of installed OS fonts.
 * Missing graphics show a readable name, never an unsupported black glyph.
 */
export function EmojiFlag({ char, className }: { char: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const file = chatEmojiAsset(char);
  if (!file || failed) return <span className={className}>[{emojiNames.get(char) ?? 'emoji'}]</span>;
  return (
    <img
      src={file}
      alt={char}
      draggable={false}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/** Preserves stored Unicode; renders known emoji consistently in chat/quotes. */
export function FlagText({ children, className }: { children: string; className?: string }) {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  for (const match of children.matchAll(EMOJI_IN_TEXT)) {
    const index = match.index ?? 0;
    if (index > lastIndex) nodes.push(children.slice(lastIndex, index));
    nodes.push(
      <EmojiFlag
        key={index}
        char={match[0]}
        className="inline-block h-[1.15em] w-[1.4em] align-[-0.2em]"
      />,
    );
    lastIndex = index + match[0].length;
  }
  if (lastIndex < children.length) nodes.push(children.slice(lastIndex));
  return <span className={className}>{nodes}</span>;
}
