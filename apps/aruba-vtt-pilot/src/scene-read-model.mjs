/** Read-only compatibility for migrated Scene payloads that retained SQL columns. */
function legacyUtcTimestamp(value) {
  if (typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(value)) return value;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return value;
  const canonical = new Date(time).toISOString();
  return canonical.slice(0, 19) === value.slice(0, 19) ? canonical : value;
}

export function normalizeSceneReadModel(scene) {
  if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return scene;
  const normalized = { ...scene };
  for (const [modern, legacy] of [['createdAt', 'created_at'], ['updatedAt', 'updated_at']]) {
    if (!Object.hasOwn(scene, modern) && Object.hasOwn(scene, legacy)) {
      normalized[modern] = legacyUtcTimestamp(scene[legacy]);
    }
  }
  const legacyRow = Object.hasOwn(scene, 'created_at') || Object.hasOwn(scene, 'updated_at') ||
    Object.hasOwn(scene, 'campaign_id') || Object.hasOwn(scene, 'chapter_id');
  if (legacyRow) {
    if (normalized.mapRegions === null || normalized.mapRegions === undefined) normalized.mapRegions = [];
    if (normalized.nextSceneIds === null || normalized.nextSceneIds === undefined) normalized.nextSceneIds = [];
    if (normalized.contextMetadata === null || normalized.contextMetadata === undefined) normalized.contextMetadata = {};
    if (normalized.status === null || normalized.status === undefined) normalized.status = 'draft';
    if (normalized.sortOrder === null || normalized.sortOrder === undefined) normalized.sortOrder = 0;
    if (normalized.description === null || normalized.description === undefined) normalized.description = '';
    if (normalized.notes === null || normalized.notes === undefined) normalized.notes = '';
    if (normalized.imageUrl === undefined) normalized.imageUrl = null;
  }
  return normalized;
}
