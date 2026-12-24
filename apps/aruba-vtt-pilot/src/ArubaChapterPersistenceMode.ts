// Keeps the original ChapterManager backup-mirror keys namespaced to Aruba.
export function persistenceKey(key: string): string {
  return 'hollowgate.aruba.chapters.' + key;
}

export function persistenceOwner(): string {
  return 'aruba';
}

export function shouldUseLocalMode(): boolean {
  return false;
}
