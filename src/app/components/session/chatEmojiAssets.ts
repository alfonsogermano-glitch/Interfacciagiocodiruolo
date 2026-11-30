import manifest from '../../../data/chatEmojiManifest.json';

const files = import.meta.glob('../../../assets/chat-emoji/*.svg', {
  eager: true, import: 'default', query: '?url&no-inline',
}) as Record<string, string>;
const names: Record<string, string> = manifest;

export function chatEmojiAsset(char: string): string | null {
  const name = names[char] ?? names[char.replace(/\uFE0F/g, '')];
  return name ? files[`../../../assets/chat-emoji/${name}.svg`] ?? null : null;
}
