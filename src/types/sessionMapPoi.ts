export interface SessionMapPoiLightConfig {
  color?: string;
  intensity?: number;
}

export interface SessionMapPoi {
  id: string;
  x: number;
  y: number;
  iconName: string;
  color: string;
  visibleToPlayers: boolean;
  locked: boolean;
  /** Pinned POIs stay fixed for dragging/players but remain editable by the GM. */
  pinned: boolean;
  size: number;
  rotation: number;
  lightRadius: number;
  lightConfig?: SessionMapPoiLightConfig;
  light?: SessionMapLightSource;
  vision?: SessionMapVisionSource;
  noteId: string | null;
  noteVisibleToPlayers: boolean;
  label: string;
  labelVisible: boolean;
  createdByProfileId: string | null;
  createdAt: string;
  updatedAt: string;
}
import type { SessionMapLightSource, SessionMapVisionSource } from './sessionMapLighting';
