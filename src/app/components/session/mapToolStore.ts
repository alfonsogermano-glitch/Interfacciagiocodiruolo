import { useSyncExternalStore } from 'react';
import type { SessionGridLineStyle, SessionGridSettings, SessionGridType } from '../../../types/mapGeometry';

export type { SessionGridLineStyle, SessionGridSettings, SessionGridType } from '../../../types/mapGeometry';

export type SessionMapTool = 'move' | 'select' | 'grid' | 'measure' | 'draw' | 'pin' | 'fog' | 'walls' | 'pointer';
export type SessionMapSelectionMode = 'rectangle' | 'freehand';
export type SessionMapMeasureMode = 'line' | 'circle' | 'cone' | 'visibility';
export type SessionMapMeasureSnapMode = 'default' | 'full-step' | 'half-step' | 'off';
export type SessionMapSnapMode = SessionMapMeasureSnapMode;
export type SessionMapDrawMode = 'grab' | 'freehand' | 'polygon' | 'line' | 'rectangle' | 'circle' | 'triangle' | 'hexagon' | 'text' | 'eraser';
export type SessionMapFogMode = 'grab' | 'room-fill' | 'quick-select' | 'polygon' | 'freehand' | 'rectangle' | 'circle' | 'triangle' | 'hexagon' | 'cutter';
export type SessionMapFogOperation = 'cover' | 'reveal';
export type SessionMapFogOverlapMode = 'fit' | 'trim' | 'join' | 'overlay';
export type SessionMapFogSettings = { mode: SessionMapFogMode; operation: SessionMapFogOperation; magnetEnabled: boolean; gridSnapMode: SessionMapSnapMode; previewAsPlayer: boolean; overlapMode: SessionMapFogOverlapMode; color: string; strokeWidth: number; styleRevision: number; fullMapCovered: boolean };
export type SessionMapDrawingStyle = { strokeColor: string; fillColor: string; strokeWidth: number; opacity: number; fillOpacity: number; lineStyle: 'solid' | 'dashed' | 'dotted' | 'dash-dot' | 'long-dash' };
export type SessionMapTextStyle = { content: string; fontSize: number; fontFamily: string; bold: boolean; italic: boolean; underline: boolean; strike: boolean; align: 'left' | 'center' | 'right'; color: string; strokeColor: string; horizontalScale: number; orientation: 'horizontal' | 'vertical' };
export const DEFAULT_SESSION_DRAW_STYLE: SessionMapDrawingStyle = { strokeColor: '#22d3ee', fillColor: '#22d3ee', strokeWidth: 4, opacity: 1, fillOpacity: 0.18, lineStyle: 'solid' };
export const DEFAULT_SESSION_TEXT_STYLE: SessionMapTextStyle = { content: 'Testo', fontSize: 24, fontFamily: 'Arial', bold: false, italic: false, underline: false, strike: false, align: 'left', color: '#ffffff', strokeColor: '#111827', horizontalScale: 1, orientation: 'horizontal' };
export const DEFAULT_SESSION_GRID: SessionGridSettings = { visible: true, type: 'square', lineStyle: 'solid', color: '#38bdf8', opacity: 0, snap: false, squareSnapMode: 'half-step', distance: 5, unit: 'Metri', cellSize: 100 };
const FOG_PREFERENCES_STORAGE_KEY = 'hollowgate.map-fog-preferences';

function isToolSnapMode(value: unknown): value is SessionMapSnapMode {
  return value === 'default' || value === 'full-step' || value === 'half-step' || value === 'off';
}
function loadFogPreferences(): Pick<SessionMapFogSettings, 'magnetEnabled' | 'gridSnapMode'> {
  const defaults = { magnetEnabled: true, gridSnapMode: 'default' as const };
  if (typeof window === 'undefined') return defaults;
  try {
    const stored = JSON.parse(window.localStorage.getItem(FOG_PREFERENCES_STORAGE_KEY) ?? 'null');
    let gridSnapMode: SessionMapSnapMode = defaults.gridSnapMode;
    if (typeof stored?.gridSnapEnabled === 'boolean') {
      gridSnapMode = stored.gridSnapEnabled
        ? (stored.gridSnapMode === 'full-step' ? 'full-step' : 'half-step')
        : 'off';
    } else if (isToolSnapMode(stored?.gridSnapMode)) {
      gridSnapMode = stored.gridSnapMode;
    }
    return {
      magnetEnabled: typeof stored?.magnetEnabled === 'boolean' ? stored.magnetEnabled : defaults.magnetEnabled,
      gridSnapMode,
    };
  } catch {
    return defaults;
  }
}

let activeMapTool: SessionMapTool = 'move';
const listeners = new Set<() => void>();
let selectionMode: SessionMapSelectionMode = 'rectangle';
const selectionModeListeners = new Set<() => void>();
let selectionArmed = false;
const selectionArmedListeners = new Set<() => void>();
let measureMode: SessionMapMeasureMode | null = null;
const measureModeListeners = new Set<() => void>();
let measurementsVisibleToAll = true;
const measurementVisibilityListeners = new Set<() => void>();
let drawMode: SessionMapDrawMode = 'freehand';
let drawStyle = DEFAULT_SESSION_DRAW_STYLE;
let textStyle = DEFAULT_SESSION_TEXT_STYLE;
let drawSnapshot: { mode: SessionMapDrawMode; style: SessionMapDrawingStyle; textStyle: SessionMapTextStyle } = { mode: drawMode, style: drawStyle, textStyle };
const drawListeners = new Set<() => void>();
let fogSettings: SessionMapFogSettings = { mode: 'grab', operation: 'cover', ...loadFogPreferences(), previewAsPlayer: false, overlapMode: 'overlay', color: '#111827', strokeWidth: 2, styleRevision: 0, fullMapCovered: false };
let fogSnapshot = fogSettings;
const fogListeners = new Set<() => void>();
let coverFullMapHandler: (() => void) | null = null;
let clearFogHandler: (() => void) | null = null;
let clearFogSelectionHandler: (() => void) | null = null;
let clearDrawingsHandler: (() => void) | null = null;
const gridListeners = new Set<() => void>();
let gridSettings = DEFAULT_SESSION_GRID;
let gridEditable = false;
let gridChange: ((settings: SessionGridSettings) => void) | null = null;
let gridSnapshot = { settings: gridSettings, editable: gridEditable };
let mapFitAvailable = false;
export type SessionMapFitMode = 'exact' | 'proportional' | 'reset';
let mapFitHandler: ((mode: SessionMapFitMode) => void) | null = null;
const mapFitListeners = new Set<() => void>();
let mapCenterAvailable = false;
let mapCenterHandler: (() => void) | null = null;
const mapCenterListeners = new Set<() => void>();
let mapUndoAvailable = false;
let mapRedoAvailable = false;
let mapUndoHandler: (() => void) | null = null;
let mapRedoHandler: (() => void) | null = null;
const mapHistoryListeners = new Set<() => void>();
let sessionMapCurrentUserId: string | null = null;
let sessionMapReady = false;
const sessionMapReadyListeners = new Set<() => void>();

export function setSessionMapCurrentUserId(userId: string | null) { sessionMapCurrentUserId = userId; }
export function getSessionMapCurrentUserId() { return sessionMapCurrentUserId; }
export function setSessionMapReady(ready: boolean) {
  if (sessionMapReady === ready) return;
  sessionMapReady = ready;
  sessionMapReadyListeners.forEach(listener => listener());
}
export function useSessionMapReady() {
  return useSyncExternalStore(listener => { sessionMapReadyListeners.add(listener); return () => sessionMapReadyListeners.delete(listener); }, () => sessionMapReady, () => false);
}
let mapCalibrationActive = false;
const mapCalibrationListeners = new Set<() => void>();

export function setActiveSessionMapTool(tool: SessionMapTool) {
  if (tool === activeMapTool) return;
  activeMapTool = tool;
  listeners.forEach(listener => listener());
}

export function setSessionMapSelectionMode(mode: SessionMapSelectionMode) {
  if (mode === selectionMode) return;
  selectionMode = mode;
  selectionModeListeners.forEach(listener => listener());
}

export function useSessionMapSelectionMode(): SessionMapSelectionMode {
  return useSyncExternalStore(
    listener => { selectionModeListeners.add(listener); return () => selectionModeListeners.delete(listener); },
    () => selectionMode,
    () => 'rectangle',
  );
}

export function setSessionMapSelectionArmed(armed: boolean) {
  if (armed === selectionArmed) return;
  selectionArmed = armed;
  selectionArmedListeners.forEach(listener => listener());
}

export function useSessionMapSelectionArmed() {
  return useSyncExternalStore(
    listener => { selectionArmedListeners.add(listener); return () => selectionArmedListeners.delete(listener); },
    () => selectionArmed,
    () => false,
  );
}

export function setSessionMapMeasureMode(mode: SessionMapMeasureMode | null) {
  if (mode === measureMode) return;
  measureMode = mode;
  measureModeListeners.forEach(listener => listener());
}

export function useSessionMapMeasureMode() {
  return useSyncExternalStore(
    listener => { measureModeListeners.add(listener); return () => measureModeListeners.delete(listener); },
    () => measureMode,
    () => null,
  );
}

export function setSessionMapMeasurementsVisibleToAll(visible: boolean) {
  if (visible === measurementsVisibleToAll) return;
  measurementsVisibleToAll = visible;
  measurementVisibilityListeners.forEach(listener => listener());
}

export function useSessionMapMeasurementsVisibleToAll() {
  return useSyncExternalStore(
    listener => { measurementVisibilityListeners.add(listener); return () => measurementVisibilityListeners.delete(listener); },
    () => measurementsVisibleToAll,
    () => true,
  );
}

// v2: release 271 could persist a legacy override ('off') created before the
// grid-default display/cycle contract, which made Measure look disabled even
// with grid snap enabled. Start from the grid default once, then persist the
// user's new choices under v2.
const MEASURE_PREFERENCES_STORAGE_KEY = 'hollowgate.map-measure-preferences.v2';
function loadMeasureSnapMode(): SessionMapMeasureSnapMode {
  if (typeof window === 'undefined') return 'default';
  try {
    const stored = JSON.parse(window.localStorage.getItem(MEASURE_PREFERENCES_STORAGE_KEY) ?? 'null');
    if (isToolSnapMode(stored?.snapMode)) return stored.snapMode;
  } catch { /* Storage may be unavailable; default follows the grid snap setting. */ }
  return 'default';
}
let measureSnapMode: SessionMapMeasureSnapMode = loadMeasureSnapMode();
const measureSnapListeners = new Set<() => void>();
export function setSessionMapMeasureSnapMode(mode: SessionMapMeasureSnapMode) {
  if (mode === measureSnapMode) return;
  measureSnapMode = mode;
  try {
    window.localStorage.setItem(MEASURE_PREFERENCES_STORAGE_KEY, JSON.stringify({ snapMode: measureSnapMode }));
  } catch { /* Storage may be unavailable; setting still works for the current session. */ }
  measureSnapListeners.forEach(listener => listener());
}
export function useSessionMapMeasureSnapMode() {
  return useSyncExternalStore(
    listener => { measureSnapListeners.add(listener); return () => measureSnapListeners.delete(listener); },
    () => measureSnapMode,
    () => 'default' as const,
  );
}

export function setSessionMapDrawMode(mode: SessionMapDrawMode) {
  drawMode = mode; drawSnapshot = { mode: drawMode, style: drawStyle, textStyle }; drawListeners.forEach(listener => listener());
}

export function updateSessionMapDrawStyle(update: Partial<SessionMapDrawingStyle>) {
  drawStyle = { ...drawStyle, ...update }; drawSnapshot = { mode: drawMode, style: drawStyle, textStyle }; drawListeners.forEach(listener => listener());
}

export function updateSessionMapTextStyle(update: Partial<SessionMapTextStyle>) { textStyle = { ...textStyle, ...update }; drawSnapshot = { mode: drawMode, style: drawStyle, textStyle }; drawListeners.forEach(listener => listener()); }

export function useSessionMapDrawSettings() {
  return useSyncExternalStore(listener => { drawListeners.add(listener); return () => drawListeners.delete(listener); }, () => drawSnapshot, () => ({ mode: 'freehand' as const, style: DEFAULT_SESSION_DRAW_STYLE, textStyle: DEFAULT_SESSION_TEXT_STYLE }));
}

export function configureSessionMapDrawingClear(handler: (() => void) | null) { clearDrawingsHandler = handler; }
export function requestSessionMapDrawingClear() { clearDrawingsHandler?.(); }

export function updateSessionMapFogSettings(update: Partial<SessionMapFogSettings>) {
  const styleChanged = (update.color !== undefined && update.color !== fogSettings.color) || (update.strokeWidth !== undefined && update.strokeWidth !== fogSettings.strokeWidth);
  fogSettings = { ...fogSettings, ...update, styleRevision: styleChanged ? fogSettings.styleRevision + 1 : fogSettings.styleRevision };
  if (update.magnetEnabled !== undefined || update.gridSnapMode !== undefined) {
    try {
      window.localStorage.setItem(FOG_PREFERENCES_STORAGE_KEY, JSON.stringify({ magnetEnabled: fogSettings.magnetEnabled, gridSnapMode: fogSettings.gridSnapMode }));
    } catch { /* Storage may be unavailable; settings still work for the current session. */ }
  }
  fogSnapshot = fogSettings;
  fogListeners.forEach(listener => listener());
}

export function useSessionMapFogSettings() {
  return useSyncExternalStore(listener => { fogListeners.add(listener); return () => fogListeners.delete(listener); }, () => fogSnapshot, () => fogSettings);
}

export function hydrateSessionMapFogStyle(style: Pick<SessionMapFogSettings, 'color' | 'strokeWidth'>) {
  if (style.color === fogSettings.color && style.strokeWidth === fogSettings.strokeWidth) return;
  fogSettings = { ...fogSettings, ...style };
  fogSnapshot = fogSettings;
  fogListeners.forEach(listener => listener());
}

export function setSessionMapFogFullMapCovered(covered: boolean) {
  if (fogSettings.fullMapCovered === covered) return;
  fogSettings = { ...fogSettings, fullMapCovered: covered };
  fogSnapshot = fogSettings;
  fogListeners.forEach(listener => listener());
}

export function configureSessionMapFogCoverFullMap(handler: (() => void) | null) { coverFullMapHandler = handler; }
export function requestSessionMapFogCoverFullMap() { coverFullMapHandler?.(); }
export function configureSessionMapFogClear(handler: (() => void) | null) { clearFogHandler = handler; }
export function requestSessionMapFogClear() { clearFogHandler?.(); }
export function configureSessionMapFogSelectionClear(handler: (() => void) | null) { clearFogSelectionHandler = handler; }
export function requestSessionMapFogSelectionClear() { clearFogSelectionHandler?.(); }
export function configureSessionGrid(settings: SessionGridSettings, editable: boolean, onChange: ((settings: SessionGridSettings) => void) | null) {
  gridSettings = settings;
  gridEditable = editable;
  gridChange = onChange;
  gridSnapshot = { settings: gridSettings, editable: gridEditable };
  gridListeners.forEach(listener => listener());
}

export function updateSessionGrid(update: Partial<SessionGridSettings>) {
  if (!gridEditable) return;
  gridSettings = { ...gridSettings, ...update };
  gridSnapshot = { settings: gridSettings, editable: gridEditable };
  gridListeners.forEach(listener => listener());
  gridChange?.(gridSettings);
}

export function useSessionGrid() {
  return useSyncExternalStore(
    listener => { gridListeners.add(listener); return () => gridListeners.delete(listener); },
    () => gridSnapshot,
    () => ({ settings: DEFAULT_SESSION_GRID, editable: false }),
  );
}

export function configureSessionMapFit(available: boolean, handler: ((mode: SessionMapFitMode) => void) | null) {
  const availabilityChanged = mapFitAvailable !== available;
  mapFitAvailable = available;
  mapFitHandler = handler;
  if (availabilityChanged) mapFitListeners.forEach(listener => listener());
}

export function requestSessionMapFit(mode: SessionMapFitMode) {
  mapFitHandler?.(mode);
}

export function useSessionMapFitAvailable() {
  return useSyncExternalStore(
    listener => { mapFitListeners.add(listener); return () => mapFitListeners.delete(listener); },
    () => mapFitAvailable,
    () => false,
  );
}

export function configureSessionMapCenter(available: boolean, handler: (() => void) | null) {
  const availabilityChanged = mapCenterAvailable !== available;
  mapCenterAvailable = available;
  mapCenterHandler = handler;
  if (availabilityChanged) mapCenterListeners.forEach(listener => listener());
}

export function requestSessionMapCenter() {
  mapCenterHandler?.();
}

export function useSessionMapCenterAvailable() {
  return useSyncExternalStore(
    listener => { mapCenterListeners.add(listener); return () => mapCenterListeners.delete(listener); },
    () => mapCenterAvailable,
    () => false,
  );
}

export function configureSessionMapHistory(undo: (() => void) | null, redo: (() => void) | null, canUndo: boolean, canRedo: boolean) {
  const availabilityChanged = mapUndoAvailable !== canUndo || mapRedoAvailable !== canRedo;
  mapUndoHandler = undo;
  mapRedoHandler = redo;
  mapUndoAvailable = canUndo;
  mapRedoAvailable = canRedo;
  if (availabilityChanged) mapHistoryListeners.forEach(listener => listener());
}

export function requestSessionMapUndo() { mapUndoHandler?.(); }
export function requestSessionMapRedo() { mapRedoHandler?.(); }

export function useSessionMapUndoAvailable() {
  return useSyncExternalStore(listener => { mapHistoryListeners.add(listener); return () => mapHistoryListeners.delete(listener); }, () => mapUndoAvailable, () => false);
}

export function useSessionMapRedoAvailable() {
  return useSyncExternalStore(listener => { mapHistoryListeners.add(listener); return () => mapHistoryListeners.delete(listener); }, () => mapRedoAvailable, () => false);
}

export function setSessionMapCalibrationActive(active: boolean) {
  if (active === mapCalibrationActive) return;
  mapCalibrationActive = active;
  mapCalibrationListeners.forEach(listener => listener());
}

export function useSessionMapCalibrationActive() {
  return useSyncExternalStore(
    listener => { mapCalibrationListeners.add(listener); return () => mapCalibrationListeners.delete(listener); },
    () => mapCalibrationActive,
    () => false,
  );
}

export function useActiveSessionMapTool(): SessionMapTool {
  return useSyncExternalStore(
    listener => { listeners.add(listener); return () => listeners.delete(listener); },
    () => activeMapTool,
    () => 'move',
  );
}

/**
 * Tear down transient, module-scoped session map state when the authenticated
 * campaign/player context changes or the GM host leaves. Do not clear user
 * preferences stored locally: only remove in-memory callbacks, edit authority,
 * private selections and transient overlays. This operation does not persist
 * map data and does not claim the map backend has been migrated.
 *
 * Explicit function rather than React unmount side effects: an Aruba session
 * coordinator can call it BEFORE making a different campaign visible.
 */
export function resetSessionMapRuntime(): void {
  // Withdraw authority before notifying subscribers, then clear callbacks.
  setSessionMapReady(false);
  setSessionMapCurrentUserId(null);
  configureSessionGrid({ ...DEFAULT_SESSION_GRID }, false, null);
  configureSessionMapFit(false, null);
  configureSessionMapCenter(false, null);
  configureSessionMapHistory(null, null, false, false);
  configureSessionMapDrawingClear(null);
  configureSessionMapFogCoverFullMap(null);
  configureSessionMapFogClear(null);
  configureSessionMapFogSelectionClear(null);

  // Undo residual selections and previously active tools in the SAME store
  // observed by the original TopBar and the original SessionWorkspace.
  setActiveSessionMapTool('move');
  setSessionMapSelectionMode('rectangle');
  setSessionMapSelectionArmed(false);
  setSessionMapMeasureMode(null);
  setSessionMapMeasurementsVisibleToAll(true);
  setSessionMapDrawMode('freehand');
  updateSessionMapDrawStyle({ ...DEFAULT_SESSION_DRAW_STYLE });
  updateSessionMapTextStyle({ ...DEFAULT_SESSION_TEXT_STYLE });
  updateSessionMapFogSettings({
    mode:'grab',
    operation:'cover',
    previewAsPlayer:false,
    overlapMode:'overlay',
    color:'#111827',
    strokeWidth:2,
    fullMapCovered:false,
  });
  setSessionMapCalibrationActive(false);
}
