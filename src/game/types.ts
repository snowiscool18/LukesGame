import * as THREE from 'three';

export type SurfaceType = 'carpet' | 'marble' | 'wood' | 'asphalt' | 'grass';

export interface AABBCollider {
  id?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  active: boolean;
  surface?: SurfaceType;
}

export interface RampCollider {
  id?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yAtMinZ: number;
  yAtMaxZ: number;
  active: boolean;
  surface?: SurfaceType;
}

export interface Interactable {
  id: string;
  label: () => string;
  position: THREE.Vector3;
  radius: number;
  keyHint?: string;
  enabled?: () => boolean;
  onInteract: () => void;
}

export interface ZoneInfo {
  id: string;
  name: string;
  kicker: string;
  subtitle: string;
  floorLabel: string;
  indoor: boolean;
  discoveryId?: string;
}

export interface DiscoveryItem {
  id: string;
  title: string;
  unlocked: boolean;
}

export interface MinimapVehicle {
  x: number;
  z: number;
  color: string;
  isPolice?: boolean;
}

export interface BuildingFootprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  color: string;
}
