// Exact secret-roll payload validation for the verified campaign DataChannel.
// Only a player's secret roll addressed to the current GM is accepted.
const SKIN_IDS = new Set(['none','fire','ice','lightning','poison','stone','metal','obsidian','arcane']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNullableFinite = value => value === null || (typeof value === 'number' && Number.isFinite(value));
const isTextureScale = value => typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 200;
const isSkinId = value => typeof value === 'string' && SKIN_IDS.has(value);
function isDiceAppearance(value) {
  if (!isRecord(value)) return false;
  return typeof value.bodyColor === 'string' && value.bodyColor.length > 0
    && typeof value.symbolColor === 'string' && value.symbolColor.length > 0
    && isSkinId(value.skinId)
    && typeof value.effectsEnabled === 'boolean'
    && (value.textureScale === undefined || isTextureScale(value.textureScale));
}
function isCustomFace(value) {
  if (!isRecord(value)) return false;
  if (typeof value.index !== 'number' || !Number.isInteger(value.index) || value.index < 1) return false;
  if (value.role !== 'single' && value.role !== 'tens' && value.role !== 'units') return false;
  if (value.numericValue !== null && value.numericValue !== undefined
    && (typeof value.numericValue !== 'number' || !Number.isFinite(value.numericValue))) return false;
  if (value.resultGroup !== null && value.resultGroup !== undefined
    && (typeof value.resultGroup !== 'number' || !Number.isInteger(value.resultGroup) || value.resultGroup < 1)) return false;
  if (!isRecord(value.visual)) return false;
  if (value.visual.kind === 'icon') return typeof value.visual.iconName === 'string' && value.visual.iconName.length > 0;
  if (value.visual.kind === 'image') {
    return typeof value.visual.assetPath === 'string' && value.visual.assetPath.length > 0
      && typeof value.visual.publicUrl === 'string' && value.visual.publicUrl.length > 0;
  }
  if (value.visual.kind === 'text') return typeof value.visual.text === 'string' && value.visual.text.trim().length > 0;
  return false;
}
function hasExpectedCustomFaces(faces, sides) {
  const roles = sides === 100 ? ['tens','units'] : ['single'];
  const expectedPerRole = sides === 100 ? 10 : sides;
  return roles.every(role => {
    const indices = faces.filter(face => isRecord(face) && face.role === role).map(face => face.index);
    return indices.length === expectedPerRole && new Set(indices).size === expectedPerRole
      && indices.every(index => typeof index === 'number' && index >= 1 && index <= expectedPerRole);
  });
}
function isCustomDieSnapshot(value) {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || !value.id.length) return false;
  if (typeof value.name !== 'string' || !value.name.length) return false;
  if (typeof value.sides !== 'number' || !Number.isInteger(value.sides) || value.sides < 2 || value.sides > 999) return false;
  if (!Array.isArray(value.faces) || !value.faces.every(isCustomFace)) return false;
  const definitionMode = value.definitionMode === undefined ? 'faces' : value.definitionMode;
  if (definitionMode !== 'faces' && definitionMode !== 'numeric') return false;
  if (definitionMode === 'numeric') {
    if (value.faces.length !== 0 || value.resultDisplayMode === 'grouped') return false;
  } else {
    if (value.sides > 20 && value.sides !== 100) return false;
    const expectedFaces = value.sides === 100 ? 20 : value.sides;
    if (value.faces.length !== expectedFaces || !hasExpectedCustomFaces(value.faces, value.sides)) return false;
  }
  if (typeof value.bodyColor !== 'string' || typeof value.symbolColor !== 'string') return false;
  if (value.skinId !== undefined && !isSkinId(value.skinId)) return false;
  if (value.effectsEnabled !== undefined && typeof value.effectsEnabled !== 'boolean') return false;
  if (value.textureScale !== undefined && !isTextureScale(value.textureScale)) return false;
  if (value.resultDisplayMode !== undefined
    && value.resultDisplayMode !== 'single' && value.resultDisplayMode !== 'grouped') return false;
  return true;
}
function isSourceItemPayload(value) {
  if (!isRecord(value) || typeof value.kind !== 'string') return false;
  if (value.kind !== 'custom-die') return true;
  return typeof value.id === 'string' && typeof value.customDieId === 'string'
    && typeof value.quantity === 'number' && Number.isInteger(value.quantity) && value.quantity >= 1
    && isCustomDieSnapshot(value.customDie);
}
function isRollDiePayload(value) {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || !value.id.length) return false;
  if (typeof value.groupItemId !== 'string' || !value.groupItemId.length) return false;
  if (typeof value.sides !== 'number' || !Number.isFinite(value.sides)) return false;
  if (typeof value.face !== 'number' || !Number.isFinite(value.face)) return false;
  if (!isNullableFinite(value.contribution)) return false;
  if (typeof value.active !== 'boolean') return false;
  if (value.keepMatched !== undefined && typeof value.keepMatched !== 'boolean') return false;
  if (value.customDieId !== undefined && typeof value.customDieId !== 'string') return false;
  if (value.customDieName !== undefined && typeof value.customDieName !== 'string') return false;
  if (value.physicalRole !== undefined && value.physicalRole !== 'single'
    && value.physicalRole !== 'tens' && value.physicalRole !== 'units') return false;
  if (value.logicalRollIndex !== undefined
    && (!Number.isInteger(value.logicalRollIndex) || Number(value.logicalRollIndex) < 0)) return false;
  if (value.customFace !== undefined && !isCustomFace(value.customFace)) return false;
  return true;
}
function isDiceGroupPayload(value) {
  if (!isRecord(value)) return false;
  if (typeof value.itemId !== 'string' || !value.itemId.length) return false;
  if (!Array.isArray(value.rolls) || !value.rolls.every(isRollDiePayload)) return false;
  if (!Array.isArray(value.activeRollIds) || !value.activeRollIds.every(id => typeof id === 'string')) return false;
  if (!isNullableFinite(value.contribution)) return false;
  if (value.appearance !== undefined && !isDiceAppearance(value.appearance)) return false;
  if (value.customDieSnapshot !== undefined && !isCustomDieSnapshot(value.customDieSnapshot)) return false;
  return true;
}
function isArithmeticStepPayload(value) {
  if (!isRecord(value)) return false;
  if (typeof value.itemId !== 'string' || !value.itemId.length) return false;
  if (value.scope !== 'dice' && value.scope !== 'total') return false;
  if (value.scope === 'dice' && (typeof value.groupItemId !== 'string' || !value.groupItemId.length)) return false;
  if (value.scope === 'total' && value.groupItemId !== undefined) return false;
  return typeof value.before === 'number' && Number.isFinite(value.before)
    && typeof value.after === 'number' && Number.isFinite(value.after);
}
export function isSecretDiceRollPayload(value, campaignId, expectedRollerId) {
  if (!isRecord(value) || typeof campaignId !== 'string' || !UUID.test(campaignId)) return false;
  for (const key of ['id','campaignId','rollerId','rollerName','formulaName','formulaText'])
    if (typeof value[key] !== 'string' || !value[key].length || value[key].length > 8192) return false;
  if (value.campaignId !== campaignId) return false;
  if (!UUID.test(value.rollerId)) return false;
  if (expectedRollerId !== undefined && value.rollerId !== expectedRollerId) return false;
  if (value.visibility !== 'secret') return false;
  if (!isNullableFinite(value.total)) return false;
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) return false;
  if (!Array.isArray(value.sourceItems) || value.sourceItems.length > 100 || !value.sourceItems.every(isSourceItemPayload)) return false;
  if (!Array.isArray(value.diceGroups) || value.diceGroups.length > 100 || !value.diceGroups.every(isDiceGroupPayload)) return false;
  if (!Array.isArray(value.arithmeticSteps) || value.arithmeticSteps.length > 500 || !value.arithmeticSteps.every(isArithmeticStepPayload)) return false;
  if (!Array.isArray(value.comparisons) || value.comparisons.length > 200) return false;
  if (value.formulaId !== undefined && typeof value.formulaId !== 'string') return false;
  if (value.rollerAvatarUrl !== undefined && typeof value.rollerAvatarUrl !== 'string') return false;
  if (value.origin !== undefined && value.origin !== 'modifier') return false;
  return true;
}
// GM host policy for a player-authored dice_roll: only a secret roll owned by
// that exact authenticated player is accepted. Public rolls use persisted chat.
export function isSecretDiceRollEvent(campaignId, {event, payload, userId} = {}) {
  return event === 'dice_roll' && isSecretDiceRollPayload(payload, campaignId, userId);
}
