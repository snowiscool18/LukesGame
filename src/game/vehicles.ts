import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider } from './types';
import {
  createGlowSpriteTexture,
  createHeadlightBeamTexture,
  createSoftShadowTexture,
} from './textures';

export type VehicleKind = 'sports' | 'sedan' | 'pickup' | 'box_truck' | 'bus';
export type VehicleState = 'traffic' | 'parked' | 'driven' | 'police_chase';

export interface PoliceLightbarHandles {
  redMat: THREE.MeshBasicMaterial;
  blueMat: THREE.MeshBasicMaterial;
  whiteMat: THREE.MeshBasicMaterial;
  redSprite: THREE.Sprite;
  blueSprite: THREE.Sprite;
}

export interface DrivableVehicle {
  id: string;
  displayName: string;
  kind: VehicleKind;
  color: string;
  isTaxi?: boolean;
  isPolice?: boolean;
  policeLightbar?: PoliceLightbarHandles;
  cargoLabel?: string;
  state: VehicleState;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Mesh[];
  steeringWheelPivot: THREE.Group;
  taillightMats: THREE.MeshBasicMaterial[];
  headlightBeamMat: THREE.MeshBasicMaterial;
  headlightSprites: THREE.Sprite[];
  width: number;
  length: number;
  wheelRadius: number;
  driverEyeLocal: THREE.Vector3;
  chaseDist: number;
  chaseHeight: number;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakeForce: number;
  wheelbase: number;
  maxSteer: number;
  turnRate: number;
  grip: number;
  driftGrip: number;
  mass: number;
  rollScale: number;
  pitchScale: number;
  suspStiffness: number;
  enginePitchScale: number;
  heavyHorn: boolean;
  gears: number;
  heading: number;
  curSpeed: number;
  velX: number;
  velZ: number;
  yawRate: number;
  steerAngle: number;
  bodyPitch: number;
  bodyRoll: number;
  suspOffset: number;
  suspVel: number;
  driftIntensity: number;
  gear: number;
  rpm: number;
  honkCooldown: number;
  collider: AABBCollider;
  // Optional AI traffic lane metadata
  axis?: 'x' | 'z';
  dir?: 1 | -1;
  laneCoord?: number;
  pos?: number;
  minPos?: number;
  maxPos?: number;
  cruiseSpeed?: number;
}

let cachedDashTex: THREE.CanvasTexture | null = null;
let cachedTaxiTex: THREE.CanvasTexture | null = null;
let cachedTaxiStripeTex: THREE.CanvasTexture | null = null;
let cachedPlateTex: THREE.CanvasTexture | null = null;
let cachedBusDestTex: THREE.CanvasTexture | null = null;
let cachedBusSideTex: THREE.CanvasTexture | null = null;
let cachedPoliceDoorTex: THREE.CanvasTexture | null = null;
let cachedPoliceRearTex: THREE.CanvasTexture | null = null;
let cachedPolicePlateTex: THREE.CanvasTexture | null = null;
const cachedBoxSideTex = new Map<string, THREE.CanvasTexture>();

/** Glowing cockpit instrument cluster: tachometer, speedometer, gear readout & mini nav screen */
export function createCarDashboardTexture(): THREE.CanvasTexture {
  if (cachedDashTex) return cachedDashTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0c111b';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  const drawDial = (cx: number, cy: number, r: number, label: string, color: string, fillFrac: number) => {
    ctx.fillStyle = '#111927';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, Math.PI * 0.78, Math.PI * 0.78 + Math.PI * 1.44 * fillFrac);
    ctx.stroke();

    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.78 + (i / 8) * Math.PI * 1.44;
      ctx.strokeStyle = i >= 6 ? '#ff6464' : 'rgba(226,232,240,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.stroke();
    }

    const na = Math.PI * 0.78 + Math.PI * 1.44 * (fillFrac * 0.35 + 0.1);
    ctx.strokeStyle = '#ff6b4a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 10), cy + Math.sin(na) * (r - 10));
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 10px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 20);
  };

  drawDial(98, 66, 44, 'RPM', '#f0c26b', 0.35);
  drawDial(204, 66, 44, 'MPH', '#6cc5ff', 0.25);

  ctx.fillStyle = '#141f30';
  ctx.beginPath();
  ctx.roundRect(142, 48, 18, 34, 4);
  ctx.fill();
  ctx.fillStyle = '#6be5a4';
  ctx.font = '700 16px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('D', 151, 71);

  ctx.fillStyle = '#0f2236';
  ctx.beginPath();
  ctx.roundRect(284, 18, 206, 92, 8);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(108, 197, 255, 0.25)';
  ctx.lineWidth = 2;
  for (let gx = 304; gx < 480; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 22);
    ctx.lineTo(gx, 106);
    ctx.stroke();
  }
  for (let gy = 38; gy < 100; gy += 24) {
    ctx.beginPath();
    ctx.moveTo(288, gy);
    ctx.lineTo(486, gy);
    ctx.stroke();
  }
  ctx.strokeStyle = '#f0c26b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(318, 92);
  ctx.lineTo(368, 92);
  ctx.lineTo(368, 56);
  ctx.lineTo(448, 56);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 11px -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AURELIA NAV', 296, 36);
  ctx.fillStyle = '#f0c26b';
  ctx.fillText('72°F', 446, 36);

  cachedDashTex = new THREE.CanvasTexture(c);
  cachedDashTex.colorSpace = THREE.SRGBColorSpace;
  return cachedDashTex;
}

function createTaxiSignTexture(): THREE.CanvasTexture {
  if (cachedTaxiTex) return cachedTaxiTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffd54f';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#15181e';
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 84, 256, 12);
  ctx.font = '900 54px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI', 128, 50);
  cachedTaxiTex = new THREE.CanvasTexture(c);
  cachedTaxiTex.colorSpace = THREE.SRGBColorSpace;
  return cachedTaxiTex;
}

function createTaxiStripeTexture(): THREE.CanvasTexture {
  if (cachedTaxiStripeTex) return cachedTaxiStripeTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2be22';
  ctx.fillRect(0, 0, 512, 48);
  const sq = 16;
  for (let x = 0; x < 512; x += sq) {
    for (let y = 8; y < 40; y += sq) {
      if (((x / sq) + (y / sq)) % 2 === 0) {
        ctx.fillStyle = '#15181e';
        ctx.fillRect(x, y, sq, sq);
      } else {
        ctx.fillStyle = '#f6f8fa';
        ctx.fillRect(x, y, sq, sq);
      }
    }
  }
  cachedTaxiStripeTex = new THREE.CanvasTexture(c);
  cachedTaxiStripeTex.colorSpace = THREE.SRGBColorSpace;
  cachedTaxiStripeTex.anisotropy = 8;
  return cachedTaxiStripeTex;
}

function createBoxTruckSideTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const key = `${label}|${accentHex}`;
  const existing = cachedBoxSideTex.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f1f4f8';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle vertical corrugated aluminum panel seams
  ctx.fillStyle = 'rgba(130, 145, 165, 0.14)';
  for (let x = 0; x < 1024; x += 48) {
    ctx.fillRect(x, 0, 4, 512);
  }

  // Dynamic diagonal brand accent band
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 355, 1024, 92);
  ctx.fillStyle = '#f0c26b';
  ctx.fillRect(0, 344, 1024, 11);

  // Crisp logo mark
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(72, 112, 112, 112, 20);
  ctx.fill();
  ctx.strokeStyle = '#f0c26b';
  ctx.lineWidth = 6;
  ctx.strokeRect(86, 126, 84, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.charAt(0), 128, 171);

  // Brand title & subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#152032';
  ctx.font = '900 72px -apple-system, sans-serif';
  ctx.fillText(label, 212, 164);

  ctx.fillStyle = '#536278';
  ctx.font = '700 28px -apple-system, sans-serif';
  ctx.fillText('LOCAL FREIGHT & LOGISTICS • AURELIA', 216, 232);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 32px -apple-system, sans-serif';
  ctx.fillText('EXPRESS CITY DELIVERY', 74, 405);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedBoxSideTex.set(key, tex);
  return tex;
}

function createBusDestinationTexture(): THREE.CanvasTexture {
  if (cachedBusDestTex) return cachedBusDestTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c1017';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ffb830';
  ctx.fillRect(10, 12, 68, 72);
  ctx.fillStyle = '#0c1017';
  ctx.font = '900 54px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('4', 44, 50);
  ctx.fillStyle = '#ffcb57';
  ctx.font = '800 34px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('DOWNTOWN • PIER', 96, 50);
  cachedBusDestTex = new THREE.CanvasTexture(c);
  cachedBusDestTex.colorSpace = THREE.SRGBColorSpace;
  cachedBusDestTex.anisotropy = 8;
  return cachedBusDestTex;
}

function createBusSideTexture(): THREE.CanvasTexture {
  if (cachedBusSideTex) return cachedBusSideTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#edf2f7';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#1b4f82';
  ctx.fillRect(0, 0, 1024, 24);
  ctx.fillStyle = '#e0aa43';
  ctx.fillRect(0, 152, 1024, 18);
  ctx.fillStyle = '#163d66';
  ctx.font = '900 62px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('METRO LINE 4  •  AURELIA TRANSIT', 512, 94);
  cachedBusSideTex = new THREE.CanvasTexture(c);
  cachedBusSideTex.colorSpace = THREE.SRGBColorSpace;
  cachedBusSideTex.anisotropy = 8;
  return cachedBusSideTex;
}

function createLicensePlateTexture(): THREE.CanvasTexture {
  if (cachedPlateTex) return cachedPlateTex;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f4f8';
  ctx.fillRect(0, 0, 160, 64);
  ctx.fillStyle = '#1d3c68';
  ctx.fillRect(0, 0, 160, 16);
  ctx.fillStyle = '#f0c26b';
  ctx.font = '700 10px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA', 80, 12);
  ctx.fillStyle = '#182235';
  ctx.font = '800 28px monospace';
  ctx.fillText('MRD 402', 80, 46);
  cachedPlateTex = new THREE.CanvasTexture(c);
  cachedPlateTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPlateTex;
}

function createPoliceDoorTexture(): THREE.CanvasTexture {
  if (cachedPoliceDoorTex) return cachedPoliceDoorTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f2f5fa';
  ctx.fillRect(0, 0, 512, 192);

  // Navy & gold double door stripe
  ctx.fillStyle = '#12264a';
  ctx.fillRect(0, 128, 512, 24);
  ctx.fillStyle = '#e0b44b';
  ctx.fillRect(0, 122, 512, 6);
  ctx.fillRect(0, 152, 512, 5);

  // Gold shield star badge
  ctx.save();
  ctx.translate(88, 70);
  ctx.fillStyle = '#12264a';
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(32, -26);
  ctx.lineTo(28, 12);
  ctx.lineTo(0, 40);
  ctx.lineTo(-28, 12);
  ctx.lineTo(-32, -26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8bf55';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f3cc62';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? 18 : 8;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Typography
  ctx.fillStyle = '#0f2140';
  ctx.font = '900 44px "Arial Black", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('AURELIA PD', 140, 62);

  ctx.fillStyle = '#254273';
  ctx.font = '800 22px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('POLICE  •  UNIT 12  •  911', 142, 102);

  cachedPoliceDoorTex = new THREE.CanvasTexture(c);
  cachedPoliceDoorTex.colorSpace = THREE.SRGBColorSpace;
  cachedPoliceDoorTex.anisotropy = 4;
  return cachedPoliceDoorTex;
}

function createPoliceRearTexture(): THREE.CanvasTexture {
  if (cachedPoliceRearTex) return cachedPoliceRearTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121620';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#e0b44b';
  ctx.fillRect(0, 8, 512, 5);
  ctx.fillRect(0, 83, 512, 5);
  ctx.fillStyle = '#f4f7fc';
  ctx.font = '900 54px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLICE', 256, 49);
  cachedPoliceRearTex = new THREE.CanvasTexture(c);
  cachedPoliceRearTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPoliceRearTex;
}

function createPolicePlateTexture(): THREE.CanvasTexture {
  if (cachedPolicePlateTex) return cachedPolicePlateTex;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#eef3fa';
  ctx.fillRect(0, 0, 160, 64);
  ctx.fillStyle = '#102752';
  ctx.fillRect(0, 0, 160, 18);
  ctx.fillStyle = '#f0c26b';
  ctx.font = '700 10px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA PD', 80, 13);
  ctx.fillStyle = '#0f203d';
  ctx.font = '900 28px monospace';
  ctx.fillText('PD 911', 80, 46);
  cachedPolicePlateTex = new THREE.CanvasTexture(c);
  cachedPolicePlateTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPolicePlateTex;
}

export interface VehicleSpec {
  width: number;
  length: number;
  wheelRadius: number;
  driverEyeLocal: THREE.Vector3;
  chaseDist: number;
  chaseHeight: number;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakeForce: number;
  wheelbase: number;
  maxSteer: number;
  turnRate: number;
  grip: number;
  driftGrip: number;
  mass: number;
  rollScale: number;
  pitchScale: number;
  suspStiffness: number;
  enginePitchScale: number;
  heavyHorn: boolean;
  gears: number;
  roofY: number;
}

export function getVehicleSpec(kind: VehicleKind): VehicleSpec {
  switch (kind) {
    case 'sports':
      return {
        width: 2.06,
        length: 4.46,
        wheelRadius: 0.34,
        driverEyeLocal: new THREE.Vector3(0.44, 1.07, -0.28),
        chaseDist: 5.7,
        chaseHeight: 2.1,
        maxSpeed: 30.5,
        reverseSpeed: 10.5,
        accel: 17.5,
        brakeForce: 28,
        wheelbase: 2.65,
        maxSteer: 0.56,
        turnRate: 2.25,
        grip: 9.2,
        driftGrip: 1.95,
        mass: 1.0,
        rollScale: 0.0028,
        pitchScale: 0.0018,
        suspStiffness: 42,
        enginePitchScale: 1.38,
        heavyHorn: false,
        gears: 6,
        roofY: 1.24,
      };
    case 'pickup':
      return {
        width: 2.14,
        length: 5.45,
        wheelRadius: 0.44,
        driverEyeLocal: new THREE.Vector3(0.5, 1.56, 0.08),
        chaseDist: 7.2,
        chaseHeight: 2.95,
        maxSpeed: 21.5,
        reverseSpeed: 8.2,
        accel: 11.2,
        brakeForce: 19,
        wheelbase: 3.4,
        maxSteer: 0.48,
        turnRate: 1.75,
        grip: 6.5,
        driftGrip: 2.35,
        mass: 1.85,
        rollScale: 0.0072,
        pitchScale: 0.0042,
        suspStiffness: 24,
        enginePitchScale: 0.78,
        heavyHorn: false,
        gears: 5,
        roofY: 1.94,
      };
    case 'box_truck':
      return {
        width: 2.34,
        length: 6.55,
        wheelRadius: 0.45,
        driverEyeLocal: new THREE.Vector3(0.58, 1.96, 1.96),
        chaseDist: 8.6,
        chaseHeight: 3.7,
        maxSpeed: 17.5,
        reverseSpeed: 6.5,
        accel: 7.8,
        brakeForce: 15,
        wheelbase: 4.1,
        maxSteer: 0.46,
        turnRate: 1.48,
        grip: 5.9,
        driftGrip: 3.2,
        mass: 3.1,
        rollScale: 0.0085,
        pitchScale: 0.0048,
        suspStiffness: 20,
        enginePitchScale: 0.62,
        heavyHorn: true,
        gears: 6,
        roofY: 2.98,
      };
    case 'bus':
      return {
        width: 2.5,
        length: 8.9,
        wheelRadius: 0.46,
        driverEyeLocal: new THREE.Vector3(0.66, 2.12, 2.95),
        chaseDist: 10.6,
        chaseHeight: 4.05,
        maxSpeed: 16.0,
        reverseSpeed: 6.0,
        accel: 6.6,
        brakeForce: 13.5,
        wheelbase: 5.4,
        maxSteer: 0.44,
        turnRate: 1.32,
        grip: 5.6,
        driftGrip: 3.8,
        mass: 4.8,
        rollScale: 0.0078,
        pitchScale: 0.0044,
        suspStiffness: 18,
        enginePitchScale: 0.54,
        heavyHorn: true,
        gears: 6,
        roofY: 3.02,
      };
    case 'sedan':
    default:
      return {
        width: 1.94,
        length: 4.55,
        wheelRadius: 0.35,
        driverEyeLocal: new THREE.Vector3(0.44, 1.28, -0.24),
        chaseDist: 6.2,
        chaseHeight: 2.5,
        maxSpeed: 23.0,
        reverseSpeed: 8.8,
        accel: 12.0,
        brakeForce: 23,
        wheelbase: 2.78,
        maxSteer: 0.52,
        turnRate: 2.0,
        grip: 7.8,
        driftGrip: 2.25,
        mass: 1.25,
        rollScale: 0.0046,
        pitchScale: 0.0028,
        suspStiffness: 32,
        enginePitchScale: 1.0,
        heavyHorn: false,
        gears: 5,
        roofY: 1.54,
      };
  }
}

/**
 * Updates the world-space axis-aligned collision box of a parked vehicle
 * so it wraps its rotated width × length cleanly.
 */
export function updateParkedCarCollider(v: DrivableVehicle): void {
  const c = Math.abs(Math.cos(v.heading));
  const s = Math.abs(Math.sin(v.heading));
  const halfX = (c * v.width + s * v.length) * 0.5;
  const halfZ = (s * v.width + c * v.length) * 0.5;
  const px = v.group.position.x;
  const pz = v.group.position.z;
  v.collider.minX = px - halfX;
  v.collider.maxX = px + halfX;
  v.collider.minZ = pz - halfZ;
  v.collider.maxZ = pz + halfZ;
  v.collider.minY = -0.12;
  v.collider.maxY = getVehicleSpec(v.kind).roofY;
}

export interface BuiltVehicleMesh {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Mesh[];
  steeringWheelPivot: THREE.Group;
  taillightMats: THREE.MeshBasicMaterial[];
  headlightBeamMat: THREE.MeshBasicMaterial;
  headlightSprites: THREE.Sprite[];
  policeLightbar?: PoliceLightbarHandles;
}

export interface VehicleBuildOptions {
  isTaxi?: boolean;
  isPolice?: boolean;
  cargoLabel?: string;
}

/**
 * Builds one of 5 unmistakably distinct drivable 3D vehicles:
 * - 'sports': Apex GT Supercar (low wedge, side intakes, GT wing, quad exhaust, red calipers)
 * - 'sedan': Meridian 4-Door Luxury Sedan (optional Yellow Cab livery + beacon, or Aurelia PD Police Interceptor)
 * - 'pickup': Titan 4x4 Lifted Crew-Cab Pickup (bullbar, fender flares, open bed, rollbar, spotlights, cargo)
 * - 'box_truck': Aurelia Commercial Cab-Over Box Truck (fuel tank, dual mirrors, branded cargo box, shutter door)
 * - 'bus': Aurelia Metro City Transit Bus (two-tone livery, LED route marquee, rooftop HVAC pods, grab poles)
 * Local axes: +Z front, -Z rear, +Y up, +X LEFT (US driver side).
 */
export function createDrivableVehicleMesh(
  bodyHex: string,
  kind: VehicleKind,
  opts?: VehicleBuildOptions
): BuiltVehicleMesh {
  const spec = getVehicleSpec(kind);
  const w = spec.width;
  const len = spec.length;
  const wr = spec.wheelRadius;
  const g = new THREE.Group();
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  const frontWheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  const taillightMats: THREE.MeshBasicMaterial[] = [];
  const headlightSprites: THREE.Sprite[] = [];
  let policeLightbar: PoliceLightbarHandles | undefined;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: kind === 'box_truck' ? 0.34 : 0.2,
    metalness: kind === 'sports' ? 0.56 : kind === 'box_truck' ? 0.2 : 0.42,
    clearcoat: kind === 'sports' ? 1.0 : 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#181c24', roughness: 0.68, metalness: 0.2 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#222730', roughness: 0.55, metalness: 0.55 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#22262f', roughness: 0.84 });
  const seatMat = new THREE.MeshStandardMaterial({
    color: kind === 'sports' ? '#252933' : kind === 'pickup' ? '#3d3732' : '#2f343f',
    roughness: 0.78,
  });
  const accentLeather = new THREE.MeshStandardMaterial({ color: '#a8222e', roughness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#9cc4dc',
    transparent: true,
    opacity: 0.22,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#dce3ec',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#15181e', roughness: 0.92 });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.32, 1.05) });
  const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.82, 0.12) });
  const whitePaintMat = new THREE.MeshPhysicalMaterial({
    color: '#eef2f6',
    roughness: 0.34,
    clearcoat: 0.5,
  });
  const glowTex = createGlowSpriteTexture();
  const dashMat = new THREE.MeshBasicMaterial({ map: createCarDashboardTexture() });
  const plateMat = new THREE.MeshBasicMaterial({ map: createLicensePlateTexture() });

  // Soft grounded contact shadow underneath vehicle (attached directly to g so it never pitches/rolls)
  const carShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.34, len * 1.14),
    new THREE.MeshBasicMaterial({
      map: createSoftShadowTexture(),
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
  );
  carShadow.rotation.x = -Math.PI / 2;
  carShadow.position.y = 0.025;
  g.add(carShadow);

  const steeringWheelPivot = new THREE.Group();

  const buildSteeringWheel = (x: number, y: number, z: number, radius: number, tiltX: number, sporty = false) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.24, 10), trimMat);
    col.position.set(x, y - 0.05, z + 0.11);
    col.rotation.x = tiltX;
    bodyPivot.add(col);

    steeringWheelPivot.position.set(x, y, z);
    steeringWheelPivot.rotation.x = tiltX - Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.12, 10, 26), trimMat);
    steeringWheelPivot.add(rim);
    if (sporty) {
      const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.04, 0.042), accentLeather);
      topMark.position.set(0, radius, 0);
      steeringWheelPivot.add(topMark);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.28, 0.04, 12), trimMat);
    hub.rotation.x = Math.PI / 2;
    steeringWheelPivot.add(hub);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.11, radius * 0.11, 0.046, 10), chromeMat);
    emblem.rotation.x = Math.PI / 2;
    steeringWheelPivot.add(emblem);
    for (let s = 0; s < 3; s++) {
      const a = (s * Math.PI * 2) / 3 + Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.026, radius * 0.85, 0.022), chromeMat);
      spoke.position.set(Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42, 0);
      spoke.rotation.z = a - Math.PI / 2;
      steeringWheelPivot.add(spoke);
    }
    bodyPivot.add(steeringWheelPivot);
  };

  const addPillar = (p0: THREE.Vector3, p1: THREE.Vector3, thickness = 0.068, mat: THREE.Material = trimMat) => {
    const curve = new THREE.LineCurve3(p0, p1);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 1, thickness * 0.5, 6, false), mat);
    bodyPivot.add(mesh);
  };

  // Track headlight/taillight positions per vehicle type
  let lightFrontY = 0.68;
  let lightRearY = 0.68;
  let lightFrontW = 0.36;
  let lightFrontH = 0.15;
  let lightRearW = 0.38;
  let lightRearH = 0.15;
  let wheelZ: [number, number] = [-1.38, 1.4];
  let wheelThick = 0.24;
  let wheelDarkAlloy = false;
  let showRedCalipers = false;
  let fullRearLightBar = false;

  if (kind === 'sports') {
    // === 1. APEX GT SUPERCAR ===
    lightFrontY = 0.56;
    lightRearY = 0.66;
    lightFrontW = 0.46;
    lightFrontH = 0.085;
    lightRearW = 0.44;
    lightRearH = 0.095;
    wheelZ = [-1.34, 1.32];
    wheelThick = 0.3;
    wheelDarkAlloy = true;
    showRedCalipers = true;
    fullRearLightBar = true;

    const hoodTopY = 0.72;
    const roofY = spec.roofY; // 1.24
    const roofZ = -0.22;
    const roofLen = 1.66;
    const frontBaseZ = 0.98;
    const frontTopZ = roofZ + roofLen * 0.5; // 0.61
    const rearTopZ = roofZ - roofLen * 0.5; // -1.05
    const rearBaseZ = -1.58;

    // Low underbody carbon pan & aero front splitter
    const pan = new THREE.Mesh(new RoundedBoxGeometry(w - 0.06, 0.12, len - 0.08, 2, 0.025), trimMat);
    pan.position.set(0, 0.24, 0);
    bodyPivot.add(pan);
    const splitter = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, 0.055, 0.44, 2, 0.018), trimMat);
    splitter.position.set(0, 0.2, len / 2 - 0.08);
    bodyPivot.add(splitter);

    // Wide sculpted low wedge nose hood (+Z)
    const hood = new THREE.Mesh(new RoundedBoxGeometry(w - 0.04, 0.44, 1.36, 4, 0.09), bodyMat);
    hood.position.set(0, 0.5, len / 2 - 0.68);
    hood.rotation.x = 0.07;
    hood.castShadow = true;
    bodyPivot.add(hood);

    // Front honeycomb intake grille
    const intake = new THREE.Mesh(new RoundedBoxGeometry(w * 0.64, 0.22, 0.12, 2, 0.02), trimMat);
    intake.position.set(0, 0.36, len / 2 - 0.04);
    bodyPivot.add(intake);

    // Mid-engine wide rear deck & muscular rear haunches (-Z)
    const deck = new THREE.Mesh(new RoundedBoxGeometry(w, 0.56, 1.56, 4, 0.09), bodyMat);
    deck.position.set(0, 0.54, -len / 2 + 0.78);
    deck.castShadow = true;
    bodyPivot.add(deck);

    // Louvered dark glass engine cover slats
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.026, 0.16), trimMat);
      slat.position.set(0, 0.84, -1.04 - i * 0.22);
      slat.rotation.x = -0.14;
      bodyPivot.add(slat);
    }

    // Wide front/rear wheel haunches + side air-intake scoops
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.46, 1.72, 3, 0.04), bodyMat);
      door.position.set(side * (w / 2 - 0.08), 0.5, -0.05);
      door.castShadow = true;
      bodyPivot.add(door);
      // Carbon side skirt
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.88), trimMat);
      skirt.position.set(side * (w / 2 - 0.01), 0.24, -0.05);
      bodyPivot.add(skirt);
      // Side air intake scoop behind door
      const scoop = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.34, 0.5, 2, 0.02), trimMat);
      scoop.position.set(side * (w / 2 - 0.02), 0.54, -0.78);
      bodyPivot.add(scoop);
      // Aerodynamic side mirrors on stems
      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.07), trimMat);
      mArm.position.set(side * (w / 2 + 0.03), 0.78, 0.44);
      bodyPivot.add(mArm);
      const mCap = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.08, 0.14, 2, 0.03), bodyMat);
      mCap.position.set(side * (w / 2 + 0.11), 0.81, 0.42);
      bodyPivot.add(mCap);
    }

    // Wide swan-neck carbon GT rear wing spoiler
    const wing = new THREE.Mesh(new RoundedBoxGeometry(w - 0.12, 0.055, 0.36, 2, 0.02), trimMat);
    wing.position.set(0, 1.12, -len / 2 + 0.2);
    wing.rotation.x = 0.16;
    wing.castShadow = true;
    bodyPivot.add(wing);
    for (const sx of [-0.94, 0.94]) {
      const endplate = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.16, 0.4, 2, 0.01), bodyMat);
      endplate.position.set(sx, 1.11, -len / 2 + 0.2);
      bodyPivot.add(endplate);
    }
    for (const sx of [-0.46, 0.46]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.16), darkSteelMat);
      strut.position.set(sx, 0.96, -len / 2 + 0.28);
      strut.rotation.x = 0.22;
      bodyPivot.add(strut);
    }

    // Rear diffuser & quad chrome exhaust tips
    const diffuser = new THREE.Mesh(new RoundedBoxGeometry(w * 0.78, 0.22, 0.18, 2, 0.02), trimMat);
    diffuser.position.set(0, 0.32, -len / 2 + 0.02);
    bodyPivot.add(diffuser);
    for (const ex of [-0.44, -0.32, 0.32, 0.44]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.16, 12), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.34, -len / 2 - 0.06);
      bodyPivot.add(pipe);
    }

    // Teardrop glasshouse & slim pillars
    const wx = w * 0.43;
    const tx = w * 0.36;
    for (const side of [-1, 1]) {
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, frontBaseZ), new THREE.Vector3(side * tx, roofY - 0.02, frontTopZ), 0.058);
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, -0.28), new THREE.Vector3(side * tx, roofY - 0.02, -0.26), 0.05);
      addPillar(new THREE.Vector3(side * wx, hoodTopY + 0.02, rearBaseZ), new THREE.Vector3(side * tx, roofY - 0.02, rearTopZ), 0.072);
    }
    const roof = new THREE.Mesh(new RoundedBoxGeometry(w * 0.76, 0.07, roofLen, 4, 0.03), bodyMat);
    roof.position.set(0, roofY, roofZ);
    roof.castShadow = true;
    bodyPivot.add(roof);
    const headliner = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, roofLen - 0.14), interiorMat);
    headliner.position.set(0, roofY - 0.038, roofZ);
    headliner.rotation.x = Math.PI / 2;
    bodyPivot.add(headliner);

    // Steeply raked windshield & fastback rear glass
    const wsVec = new THREE.Vector3(0, roofY - hoodTopY, frontTopZ - frontBaseZ);
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.76, Math.hypot(wsVec.y, wsVec.z)), glassMat);
    windshield.position.set(0, (hoodTopY + roofY) * 0.5, (frontBaseZ + frontTopZ) * 0.5);
    windshield.rotation.x = Math.atan2(wsVec.z, wsVec.y);
    bodyPivot.add(windshield);

    const rwVec = new THREE.Vector3(0, roofY - hoodTopY, rearBaseZ - rearTopZ);
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.72, Math.hypot(rwVec.y, rwVec.z)), glassMat);
    rearGlass.position.set(0, (hoodTopY + roofY) * 0.5, (rearBaseZ + rearTopZ) * 0.5);
    rearGlass.rotation.x = -Math.atan2(rwVec.z, rwVec.y);
    bodyPivot.add(rearGlass);

    for (const side of [-1, 1]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(roofLen - 0.06, roofY - hoodTopY - 0.06), glassMat);
      sideGlass.position.set(side * (w * 0.39), (hoodTopY + roofY) * 0.5, roofZ);
      sideGlass.rotation.y = Math.PI / 2;
      bodyPivot.add(sideGlass);
    }

    // Sport racing cockpit
    const dash = new THREE.Mesh(new RoundedBoxGeometry(w - 0.32, 0.28, 0.44, 3, 0.04), interiorMat);
    dash.position.set(0, hoodTopY - 0.02, 0.66);
    bodyPivot.add(dash);
    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.22), dashMat);
    dashScreen.position.set(0.14, hoodTopY + 0.01, 0.43);
    dashScreen.rotation.y = Math.PI;
    dashScreen.rotation.x = -0.18;
    bodyPivot.add(dashScreen);
    const consoleTunnel = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.24, 1.24, 2, 0.04), interiorMat);
    consoleTunnel.position.set(0, 0.42, 0.02);
    bodyPivot.add(consoleTunnel);
    buildSteeringWheel(0.44, 0.8, 0.25, 0.165, 1.28, true);

    for (const sx of [-0.44, 0.44]) {
      const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.12, 0.5, 3, 0.04), seatMat);
      cushion.position.set(sx, 0.42, -0.14);
      bodyPivot.add(cushion);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.52, 0.1, 3, 0.04), seatMat);
      back.position.set(sx, 0.68, -0.36);
      back.rotation.x = -0.24;
      bodyPivot.add(back);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.11), accentLeather);
      stripe.position.set(sx, 0.72, -0.37);
      stripe.rotation.x = -0.24;
      bodyPivot.add(stripe);
    }

    const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.14), plateMat);
    plateR.position.set(0, 0.48, -len / 2 - 0.012);
    plateR.rotation.y = Math.PI;
    bodyPivot.add(plateR);
  } else if (kind === 'pickup') {
    // === 2. TITAN 4x4 LIFTED CREW-CAB PICKUP TRUCK ===
    lightFrontY = 0.94;
    lightRearY = 0.98;
    lightFrontW = 0.38;
    lightFrontH = 0.22;
    lightRearW = 0.16;
    lightRearH = 0.38;
    wheelZ = [-1.68, 1.72];
    wheelThick = 0.32;
    wheelDarkAlloy = true;

    const hoodTopY = 1.24;
    const roofY = spec.roofY; // 1.94
    const bedFloorY = 0.9;
    const cabRearZ = -0.46;
    const cabFrontBaseZ = 1.1;
    const cabFrontTopZ = 0.88;

    // High-clearance steel chassis frame
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(w - 0.46, 0.24, len - 0.3, 2, 0.03), darkSteelMat);
    chassis.position.set(0, 0.6, 0);
    bodyPivot.add(chassis);

    // Tall boxy pickup front hood (+Z)
    const hood = new THREE.Mesh(new RoundedBoxGeometry(w - 0.04, 0.58, 1.62, 3, 0.06), bodyMat);
    hood.position.set(0, 0.96, len / 2 - 0.81);
    hood.castShadow = true;
    bodyPivot.add(hood);

    // Bold wide chrome slatted truck grille
    const grille = new THREE.Mesh(new RoundedBoxGeometry(w * 0.58, 0.38, 0.1, 2, 0.02), chromeMat);
    grille.position.set(0, 0.94, len / 2 - 0.01);
    bodyPivot.add(grille);
    for (const gy of [0.84, 0.94, 1.04]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.035, 0.12), trimMat);
      bar.position.set(0, gy, len / 2 + 0.005);
      bodyPivot.add(bar);
    }

    // Heavy front & rear steel bumpers + front bullbar
    const fBumper = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, 0.22, 0.22, 2, 0.04), trimMat);
    fBumper.position.set(0, 0.64, len / 2 + 0.04);
    bodyPivot.add(fBumper);
    const rBumper = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, 0.22, 0.2, 2, 0.04), chromeMat);
    rBumper.position.set(0, 0.66, -len / 2 - 0.02);
    bodyPivot.add(rBumper);
    // Bullbar loop
    const bullCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 0.68, len / 2 + 0.18),
      new THREE.Vector3(-0.46, 1.12, len / 2 + 0.22),
      new THREE.Vector3(0.46, 1.12, len / 2 + 0.22),
      new THREE.Vector3(0.56, 0.68, len / 2 + 0.18),
    ]);
    bodyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(bullCurve, 14, 0.038, 8, false), darkSteelMat));

    // Crew-cab lower floor & hollow side doors
    const cabFloor = new THREE.Mesh(new RoundedBoxGeometry(w - 0.08, 0.18, 1.58, 2, 0.03), trimMat);
    cabFloor.position.set(0, 0.68, 0.32);
    bodyPivot.add(cabFloor);

    for (const side of [-1, 1]) {
      const cabDoor = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.56, 1.58, 2, 0.04), bodyMat);
      cabDoor.position.set(side * (w / 2 - 0.08), 0.96, 0.32);
      cabDoor.castShadow = true;
      bodyPivot.add(cabDoor);
      // Side running boards / step bars
      const stepBar = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.06, 1.72, 2, 0.02), darkSteelMat);
      stepBar.position.set(side * (w / 2 + 0.02), 0.48, 0.32);
      bodyPivot.add(stepBar);
      // Chrome door handle & tall truck side mirror
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.24), chromeMat);
      handle.position.set(side * (w / 2 + 0.01), 1.1, 0.22);
      bodyPivot.add(handle);
      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), trimMat);
      mArm.position.set(side * (w / 2 + 0.06), 1.32, 0.82);
      bodyPivot.add(mArm);
      const mHead = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.2, 0.12, 2, 0.025), trimMat);
      mHead.position.set(side * (w / 2 + 0.18), 1.34, 0.82);
      bodyPivot.add(mHead);
    }

    // Black bolted fender flares over all 4 chunky wheels
    for (const wz of wheelZ) {
      for (const side of [-1, 1]) {
        const flare = new THREE.Mesh(
          new RoundedBoxGeometry(0.12, 0.14, wr * 2.15, 2, 0.03),
          trimMat
        );
        flare.position.set(side * (w / 2 + 0.01), wr + 0.48, wz);
        bodyPivot.add(flare);
      }
    }

    // Upright Crew-Cab Greenhouse + Amber Roof Markers
    const wx = w * 0.44;
    const tx = w * 0.42;
    for (const side of [-1, 1]) {
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, cabFrontBaseZ), new THREE.Vector3(side * tx, roofY - 0.03, cabFrontTopZ), 0.078);
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, 0.2), new THREE.Vector3(side * tx, roofY - 0.03, 0.2), 0.07);
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, cabRearZ + 0.05), new THREE.Vector3(side * tx, roofY - 0.03, cabRearZ + 0.05), 0.088);
    }
    const roof = new THREE.Mesh(new RoundedBoxGeometry(w * 0.88, 0.1, 1.44, 3, 0.04), bodyMat);
    roof.position.set(0, roofY, 0.22);
    roof.castShadow = true;
    bodyPivot.add(roof);
    for (const mx of [-0.42, 0, 0.42]) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.08), amberMat);
      marker.position.set(mx, roofY + 0.06, 0.8);
      bodyPivot.add(marker);
    }

    const wsVec = new THREE.Vector3(0, roofY - hoodTopY, cabFrontTopZ - cabFrontBaseZ);
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, Math.hypot(wsVec.y, wsVec.z)), glassMat);
    windshield.position.set(0, (hoodTopY + roofY) * 0.5, (cabFrontBaseZ + cabFrontTopZ) * 0.5);
    windshield.rotation.x = Math.atan2(wsVec.z, wsVec.y);
    bodyPivot.add(windshield);

    const rearCabGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, roofY - hoodTopY - 0.08), glassMat);
    rearCabGlass.position.set(0, (hoodTopY + roofY) * 0.5, cabRearZ + 0.05);
    bodyPivot.add(rearCabGlass);
    for (const side of [-1, 1]) {
      const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.36, roofY - hoodTopY - 0.1), glassMat);
      sGlass.position.set(side * (w * 0.43), (hoodTopY + roofY) * 0.5, 0.22);
      sGlass.rotation.y = Math.PI / 2;
      bodyPivot.add(sGlass);
    }

    // Elevated Pickup Cockpit Interior
    const dash = new THREE.Mesh(new RoundedBoxGeometry(w - 0.28, 0.36, 0.48, 2, 0.04), interiorMat);
    dash.position.set(0, hoodTopY - 0.02, 0.88);
    bodyPivot.add(dash);
    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.24), dashMat);
    dashScreen.position.set(0.18, hoodTopY + 0.02, 0.63);
    dashScreen.rotation.y = Math.PI;
    dashScreen.rotation.x = -0.14;
    bodyPivot.add(dashScreen);
    buildSteeringWheel(0.5, 1.35, 0.48, 0.19, 1.18);
    for (const sx of [-0.5, 0.5]) {
      const cBase = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.16, 0.52, 2, 0.04), seatMat);
      cBase.position.set(sx, 0.9, 0.24);
      bodyPivot.add(cBase);
      const cBack = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.58, 0.14, 2, 0.04), seatMat);
      cBack.position.set(sx, 1.24, -0.02);
      cBack.rotation.x = -0.12;
      bodyPivot.add(cBack);
    }

    // === HOLLOW OPEN REAR PICKUP BED + ROLL BAR + SPOTLIGHTS + CARGO ===
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.14, 2.24), trimMat);
    bedFloor.position.set(0, bedFloorY - 0.07, -1.58);
    bedFloor.receiveShadow = true;
    bodyPivot.add(bedFloor);
    // Bed ribs
    for (let rx = -0.75; rx <= 0.75; rx += 0.25) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 2.12), darkSteelMat);
      rib.position.set(rx, bedFloorY + 0.01, -1.58);
      bodyPivot.add(rib);
    }
    // Left & right bed walls + dark bed rail caps
    for (const side of [-1, 1]) {
      const bWall = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.56, 2.24, 2, 0.03), bodyMat);
      bWall.position.set(side * (w / 2 - 0.08), 1.0, -1.58);
      bWall.castShadow = true;
      bodyPivot.add(bWall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 2.24), trimMat);
      cap.position.set(side * (w / 2 - 0.08), 1.29, -1.58);
      bodyPivot.add(cap);
    }
    // Rear closed tailgate with chrome latch handle
    const tailgate = new THREE.Mesh(new RoundedBoxGeometry(w - 0.08, 0.56, 0.12, 2, 0.03), bodyMat);
    tailgate.position.set(0, 1.0, -2.66);
    tailgate.castShadow = true;
    bodyPivot.add(tailgate);
    const tgHandle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.05), chromeMat);
    tgHandle.position.set(0, 1.18, -2.725);
    bodyPivot.add(tgHandle);

    // Black tubular roll bar behind cab + 2 off-road spotlights
    const rollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 1.28, -0.62),
      new THREE.Vector3(-0.84, 2.02, -0.62),
      new THREE.Vector3(0.84, 2.02, -0.62),
      new THREE.Vector3(0.92, 1.28, -0.62),
    ]);
    bodyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(rollCurve, 16, 0.045, 8, false), darkSteelMat));
    for (const sx of [-0.34, 0.34]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.12, 14), trimMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx, 2.1, -0.58);
      bodyPivot.add(pod);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 14), headMat);
      lens.position.set(sx, 2.1, -0.518);
      bodyPivot.add(lens);
    }

    // Cargo inside open bed: wooden shipping crate + red steel toolbox!
    const crate = new THREE.Mesh(
      new RoundedBoxGeometry(0.86, 0.62, 0.72, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#c4965a', roughness: 0.82 })
    );
    crate.position.set(-0.38, bedFloorY + 0.31, -1.35);
    crate.castShadow = true;
    bodyPivot.add(crate);
    const toolbox = new THREE.Mesh(
      new RoundedBoxGeometry(0.72, 0.36, 0.42, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#b52828', roughness: 0.36, metalness: 0.55 })
    );
    toolbox.position.set(0.46, bedFloorY + 0.18, -1.96);
    toolbox.castShadow = true;
    bodyPivot.add(toolbox);

    const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plateMat);
    plateF.position.set(0, 0.64, len / 2 + 0.155);
    bodyPivot.add(plateF);
    const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plateMat);
    plateR.position.set(0, 0.66, -len / 2 - 0.125);
    plateR.rotation.y = Math.PI;
    bodyPivot.add(plateR);
  } else if (kind === 'box_truck') {
    // === 3. AURELIA COMMERCIAL CAB-OVER DELIVERY TRUCK ===
    lightFrontY = 0.96;
    lightRearY = 0.88;
    lightFrontW = 0.28;
    lightFrontH = 0.34;
    lightRearW = 0.32;
    lightRearH = 0.14;
    wheelZ = [-2.05, 2.05];
    wheelThick = 0.32;

    const cargoLabel = opts?.cargoLabel ?? 'AURELIA EXPRESS';
    const accentHex = bodyHex === '#eef2f6' ? '#1d4d82' : bodyHex;

    // Dark steel ladder chassis frame
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, len - 0.4), darkSteelMat);
    chassis.position.set(0, 0.66, 0);
    bodyPivot.add(chassis);

    // Cylindrical aluminum fuel tank mounted under right flank + rear mudflaps
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.96, 16), chromeMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(-0.88, 0.6, 0.56);
    bodyPivot.add(tank);
    for (const sx of [-0.92, 0.92]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.04), tireMat);
      flap.position.set(sx, 0.36, -2.56);
      bodyPivot.add(flap);
    }

    // Front Cab-Over Cab (Z ∈ [1.45, 3.22])
    const cabLower = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.86, 1.76, 3, 0.06), bodyMat);
    cabLower.position.set(0, 1.15, 2.34);
    cabLower.castShadow = true;
    bodyPivot.add(cabLower);

    // Flat upright truck grille & heavy steel front bumper
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 0.08), trimMat);
    grille.position.set(0, 1.12, 3.21);
    bodyPivot.add(grille);
    for (const gy of [1.0, 1.12, 1.24]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.035, 0.1), chromeMat);
      slat.position.set(0, gy, 3.22);
      bodyPivot.add(slat);
    }
    const fBumper = new THREE.Mesh(new RoundedBoxGeometry(2.24, 0.28, 0.22, 2, 0.04), trimMat);
    fBumper.position.set(0, 0.68, 3.24);
    bodyPivot.add(fBumper);

    // Cab pillars, roof, amber roof clearance lights & dual-tier commercial mirrors
    const cabRoof = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.14, 1.66, 3, 0.05), bodyMat);
    cabRoof.position.set(0, 2.48, 2.28);
    cabRoof.castShadow = true;
    bodyPivot.add(cabRoof);
    for (const mx of [-0.76, -0.38, 0, 0.38, 0.76]) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.048, 0.07), amberMat);
      marker.position.set(mx, 2.57, 3.04);
      bodyPivot.add(marker);
    }
    for (const side of [-1, 1]) {
      addPillar(new THREE.Vector3(side * 1.0, 1.54, 3.16), new THREE.Vector3(side * 1.0, 2.44, 3.06), 0.09);
      addPillar(new THREE.Vector3(side * 1.0, 1.54, 1.52), new THREE.Vector3(side * 1.0, 2.44, 1.52), 0.12, bodyMat);
      const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.88), glassMat);
      sGlass.position.set(side * 1.02, 2.0, 2.3);
      sGlass.rotation.y = Math.PI / 2;
      bodyPivot.add(sGlass);
      // Tall dual-tier commercial mirrors
      const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), trimMat);
      armTop.position.set(side * 1.14, 2.26, 2.98);
      bodyPivot.add(armTop);
      const armBot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), trimMat);
      armBot.position.set(side * 1.14, 1.68, 2.98);
      bodyPivot.add(armBot);
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.04), trimMat);
      barV.position.set(side * 1.26, 1.97, 2.98);
      bodyPivot.add(barV);
      const mirMain = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.38, 0.14, 2, 0.02), trimMat);
      mirMain.position.set(side * 1.28, 2.08, 2.98);
      bodyPivot.add(mirMain);
    }
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 0.92), glassMat);
    windshield.position.set(0, 1.99, 3.14);
    windshield.rotation.x = -0.11;
    bodyPivot.add(windshield);

    // Cab interior & high commercial steering wheel
    const dash = new THREE.Mesh(new RoundedBoxGeometry(1.94, 0.38, 0.56, 2, 0.04), interiorMat);
    dash.position.set(0, 1.48, 2.86);
    bodyPivot.add(dash);
    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.2), dashMat);
    dashScreen.position.set(0.32, 1.56, 2.57);
    dashScreen.rotation.y = Math.PI;
    dashScreen.rotation.x = -0.18;
    bodyPivot.add(dashScreen);
    buildSteeringWheel(0.58, 1.72, 2.38, 0.21, 1.05);
    const cabSeat = new THREE.Mesh(new RoundedBoxGeometry(1.74, 0.18, 0.56, 2, 0.03), seatMat);
    cabSeat.position.set(0, 1.28, 1.98);
    bodyPivot.add(cabSeat);

    // === TALL INSULATED WHITE CARGO BOX (Z ∈ [-3.22, 1.32]) ===
    const boxW = w;
    const boxH = 2.18;
    const boxL = 4.54;
    const boxY = 0.8 + boxH * 0.5;
    const boxZ = -0.95;
    const cargoBox = new THREE.Mesh(new RoundedBoxGeometry(boxW, boxH, boxL, 2, 0.04), whitePaintMat);
    cargoBox.position.set(0, boxY, boxZ);
    cargoBox.castShadow = true;
    cargoBox.receiveShadow = true;
    bodyPivot.add(cargoBox);

    // Branded side canvas decals on both flanks
    const sideDecalMat = new THREE.MeshBasicMaterial({ map: createBoxTruckSideTexture(cargoLabel, accentHex) });
    for (const side of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(boxL - 0.14, boxH - 0.14), sideDecalMat);
      decal.position.set(side * (boxW * 0.5 + 0.008), boxY, boxZ);
      decal.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      bodyPivot.add(decal);
    }

    // Metallic corner extrusions & rear roll-up shutter door with stainless latch
    for (const sx of [-boxW / 2 + 0.02, boxW / 2 - 0.02]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, boxH + 0.04, 0.08), chromeMat);
      post.position.set(sx, boxY, -3.21);
      bodyPivot.add(post);
      const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.08), amberMat);
      topMark.position.set(sx, spec.roofY - 0.05, 1.31);
      bodyPivot.add(topMark);
    }
    const shutter = new THREE.Mesh(
      new THREE.BoxGeometry(boxW - 0.24, boxH - 0.24, 0.04),
      new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.45, metalness: 0.35 })
    );
    shutter.position.set(0, boxY, -3.225);
    bodyPivot.add(shutter);
    for (let ry = 1.05; ry < 2.85; ry += 0.22) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(boxW - 0.28, 0.02, 0.055), darkSteelMat);
      slat.position.set(0, ry, -3.23);
      bodyPivot.add(slat);
    }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), chromeMat);
    latch.position.set(0.42, 1.02, -3.26);
    bodyPivot.add(latch);
    const rStep = new THREE.Mesh(new RoundedBoxGeometry(boxW - 0.14, 0.18, 0.24, 2, 0.03), darkSteelMat);
    rStep.position.set(0, 0.62, -3.26);
    bodyPivot.add(rStep);

    const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plateMat);
    plateF.position.set(0, 0.68, 3.355);
    bodyPivot.add(plateF);
  } else if (kind === 'bus') {
    // === 4. AURELIA METRO CITY TRANSIT BUS ===
    lightFrontY = 0.82;
    lightRearY = 0.92;
    lightFrontW = 0.38;
    lightFrontH = 0.18;
    lightRearW = 0.28;
    lightRearH = 0.36;
    wheelZ = [-2.7, 2.7];
    wheelThick = 0.32;

    const floor = new THREE.Mesh(new RoundedBoxGeometry(w, 0.48, len, 2, 0.06), bodyMat);
    floor.position.set(0, 0.68, 0);
    floor.castShadow = true;
    bodyPivot.add(floor);

    const frontApron = new THREE.Mesh(new RoundedBoxGeometry(w, 0.62, 0.28, 2, 0.05), bodyMat);
    frontApron.position.set(0, 1.18, len / 2 - 0.14);
    bodyPivot.add(frontApron);
    const rearWall = new THREE.Mesh(new RoundedBoxGeometry(w, 2.08, 0.38, 2, 0.05), bodyMat);
    rearWall.position.set(0, 1.88, -len / 2 + 0.19);
    bodyPivot.add(rearWall);
    // Rear tinted window, engine cooling louvers & route sign strip
    const rearWinFrame = new THREE.Mesh(new RoundedBoxGeometry(1.98, 0.86, 0.04, 2, 0.02), trimMat);
    rearWinFrame.position.set(0, 2.18, -len / 2 - 0.004);
    bodyPivot.add(rearWinFrame);
    const rearWin = new THREE.Mesh(
      new THREE.PlaneGeometry(1.86, 0.74),
      new THREE.MeshStandardMaterial({ color: '#1b2634', roughness: 0.16, metalness: 0.6 })
    );
    rearWin.position.set(0, 2.18, -len / 2 - 0.028);
    rearWin.rotation.y = Math.PI;
    bodyPivot.add(rearWin);
    const rearGrille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.04), darkSteelMat);
    rearGrille.position.set(0, 1.24, -len / 2 - 0.004);
    bodyPivot.add(rearGrille);
    for (const ry of [1.12, 1.24, 1.36]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.024, 0.052), trimMat);
      slat.position.set(0, ry, -len / 2 - 0.008);
      bodyPivot.add(slat);
    }
    const rearDest = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 0.22),
      new THREE.MeshBasicMaterial({ map: createBusDestinationTexture() })
    );
    rearDest.position.set(0, 2.74, -len / 2 - 0.012);
    rearDest.rotation.y = Math.PI;
    bodyPivot.add(rearDest);

    // Side body panels + transit branding stripes + panoramic windows
    const sideBannerMat = new THREE.MeshBasicMaterial({ map: createBusSideTexture() });
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.64, len - 0.26, 2, 0.03), bodyMat);
      panel.position.set(side * (w / 2 - 0.07), 1.2, 0);
      bodyPivot.add(panel);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(len - 1.6, 0.36), sideBannerMat);
      banner.position.set(side * (w / 2 + 0.008), 1.24, -0.2);
      banner.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      bodyPivot.add(banner);
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.44, 1.18), glassMat);
      sideGlass.position.set(side * (w / 2 - 0.05), 2.1, 0.04);
      sideGlass.rotation.y = Math.PI / 2;
      bodyPivot.add(sideGlass);
    }

    // Curb-side (-X) hollow bi-fold glass passenger entry door frame
    for (const dz of [2.56, 3.05, 3.54]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.88, 0.06), trimMat);
      mullion.position.set(-w / 2 - 0.01, 1.68, dz);
      bodyPivot.add(mullion);
    }
    for (const dy of [0.76, 2.6]) {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 1.04), trimMat);
      railBar.position.set(-w / 2 - 0.01, dy, 3.05);
      bodyPivot.add(railBar);
    }
    const entryGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.78), glassMat);
    entryGlass.position.set(-w / 2 - 0.02, 1.68, 3.05);
    entryGlass.rotation.y = -Math.PI / 2;
    bodyPivot.add(entryGlass);

    // Front panoramic windshield & long-arm transit mirrors
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, 1.32), glassMat);
    windshield.position.set(0, 2.1, len / 2 - 0.06);
    bodyPivot.add(windshield);
    for (const side of [-1, 1]) {
      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.1), trimMat);
      mArm.position.set(side * (w / 2 + 0.1), 2.28, len / 2 - 0.2);
      bodyPivot.add(mArm);
      const mHead = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.34, 0.14, 2, 0.025), trimMat);
      mHead.position.set(side * (w / 2 + 0.22), 2.14, len / 2 - 0.18);
      bodyPivot.add(mHead);
    }

    // Window mullions
    for (const pz of [-len / 2 + 0.25, -2.1, 0.2, 2.5, len / 2 - 0.12]) {
      for (const side of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.34, 0.14), trimMat);
        pil.position.set(side * (w / 2 - 0.08), 2.1, pz);
        bodyPivot.add(pil);
      }
    }

    // Rounded white transit roof + two sculpted rooftop HVAC pods
    const roof = new THREE.Mesh(new RoundedBoxGeometry(w, 0.2, len, 3, 0.06), whitePaintMat);
    roof.position.set(0, 2.82, 0);
    roof.castShadow = true;
    bodyPivot.add(roof);
    for (const hz of [-1.85, 1.35]) {
      const hvac = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.24, 1.95, 3, 0.06), whitePaintMat);
      hvac.position.set(0, 3.01, hz);
      hvac.castShadow = true;
      bodyPivot.add(hvac);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 1.4), trimMat);
      vent.position.set(0, 3.135, hz);
      bodyPivot.add(vent);
    }

    // Glowing LED destination marquee above windshield
    const marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.34),
      new THREE.MeshBasicMaterial({ map: createBusDestinationTexture() })
    );
    marquee.position.set(0, 2.74, len / 2 + 0.014);
    bodyPivot.add(marquee);

    // Driver cockpit & elevated wheel
    const dash = new THREE.Mesh(new RoundedBoxGeometry(w - 0.35, 0.46, 0.65, 2, 0.05), interiorMat);
    dash.position.set(0, 1.28, len / 2 - 0.56);
    bodyPivot.add(dash);
    const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), dashMat);
    gauge.position.set(0.55, 1.48, len / 2 - 0.88);
    gauge.rotation.y = Math.PI;
    gauge.rotation.x = 0.22;
    bodyPivot.add(gauge);
    buildSteeringWheel(0.66, 1.68, len / 2 - 0.97, 0.24, 0.95);

    // Passenger bench seats + yellow vertical grab poles
    const poleMat = new THREE.MeshStandardMaterial({ color: '#f2c12e', roughness: 0.32, metalness: 0.45 });
    for (let sz = -3.0; sz <= 1.8; sz += 1.2) {
      for (const side of [-1, 1]) {
        const sBase = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.12, 0.54, 2, 0.03), seatMat);
        sBase.position.set(side * 0.72, 1.08, sz);
        bodyPivot.add(sBase);
        const sBack = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.54, 0.1, 2, 0.03), seatMat);
        sBack.position.set(side * 0.72, 1.38, sz - 0.22);
        bodyPivot.add(sBack);
      }
      if (sz === -1.8 || sz === 0.6) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.86, 8), poleMat);
        pole.position.set(0.28, 1.86, sz);
        bodyPivot.add(pole);
      }
    }

    // Heavy rubberized transit bumpers
    for (const bz of [-len / 2 - 0.05, len / 2 + 0.05]) {
      const bumper = new THREE.Mesh(new RoundedBoxGeometry(w + 0.06, 0.24, 0.18, 2, 0.04), trimMat);
      bumper.position.set(0, 0.54, bz);
      bodyPivot.add(bumper);
    }
  } else {
    // === 5. MERIDIAN LUXURY 4-DOOR SEDAN (+ YELLOW CAB OR AURELIA PD INTERCEPTOR LIVERY) ===
    const isPolice = !!opts?.isPolice;
    if (isPolice) {
      wheelDarkAlloy = true;
    }
    const doorBodyMat = isPolice ? whitePaintMat : bodyMat;
    const roofBodyMat = isPolice ? whitePaintMat : bodyMat;
    const activePlateMat = isPolice
      ? new THREE.MeshBasicMaterial({ map: createPolicePlateTexture() })
      : plateMat;

    const hoodTopY = 0.9;
    const cabinFloorY = 0.36;
    const roofY = spec.roofY; // 1.54
    const roofZ = -0.2;
    const roofLen = 2.02;
    const frontBaseZ = 1.04;
    const frontTopZ = roofZ + roofLen * 0.5 - 0.13; // 0.68
    const rearTopZ = roofZ - roofLen * 0.5; // -1.21
    const rearBaseZ = -1.62;

    const floorPan = new THREE.Mesh(new RoundedBoxGeometry(w - 0.08, 0.14, len - 0.12, 2, 0.03), trimMat);
    floorPan.position.set(0, cabinFloorY, 0);
    bodyPivot.add(floorPan);

    const hood = new THREE.Mesh(new RoundedBoxGeometry(w, hoodTopY - 0.28, 1.46, 4, 0.08), bodyMat);
    hood.position.set(0, (hoodTopY + 0.28) * 0.5, len / 2 - 0.73);
    hood.castShadow = true;
    bodyPivot.add(hood);

    const trunk = new THREE.Mesh(new RoundedBoxGeometry(w, hoodTopY - 0.24, 1.18, 4, 0.08), bodyMat);
    trunk.position.set(0, (hoodTopY + 0.32) * 0.5, -len / 2 + 0.59);
    trunk.castShadow = true;
    bodyPivot.add(trunk);

    const sideLen = len - 2.48;
    const taxiStripeMat = opts?.isTaxi ? new THREE.MeshBasicMaterial({ map: createTaxiStripeTexture() }) : null;
    const policeDoorMat = isPolice ? new THREE.MeshBasicMaterial({ map: createPoliceDoorTexture() }) : null;
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.56, sideLen, 3, 0.04), doorBodyMat);
      door.position.set(side * (w / 2 - 0.07), 0.64, -0.14);
      door.castShadow = true;
      bodyPivot.add(door);

      // Chrome window beltline trim
      const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, sideLen + 0.08), chromeMat);
      beltTrim.position.set(side * (w / 2 + 0.004), 0.91, -0.14);
      bodyPivot.add(beltTrim);

      if (taxiStripeMat) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(sideLen - 0.06, 0.13), taxiStripeMat);
        stripe.position.set(side * (w / 2 + 0.008), 0.64, -0.14);
        stripe.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
        bodyPivot.add(stripe);
      }

      if (policeDoorMat) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(sideLen - 0.12, 0.46), policeDoorMat);
        decal.position.set(side * (w / 2 + 0.008), 0.64, -0.14);
        decal.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
        bodyPivot.add(decal);
      }

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.22), chromeMat);
      handle.position.set(side * (w / 2 + 0.005), 0.8, -0.18);
      bodyPivot.add(handle);

      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.08), trimMat);
      mirrorArm.position.set(side * (w / 2 + 0.04), 0.96, 0.54);
      bodyPivot.add(mirrorArm);
      const mirrorCap = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.1, 0.14, 2, 0.03), isPolice ? trimMat : bodyMat);
      mirrorCap.position.set(side * (w / 2 + 0.12), 0.99, 0.54);
      bodyPivot.add(mirrorCap);
    }

    const wx = w * 0.44;
    const tx = w * 0.4;
    for (const side of [-1, 1]) {
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, frontBaseZ), new THREE.Vector3(side * tx, roofY - 0.03, frontTopZ), 0.068);
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, -0.22), new THREE.Vector3(side * tx, roofY - 0.03, -0.24), 0.062);
      addPillar(new THREE.Vector3(side * wx, hoodTopY - 0.02, rearBaseZ), new THREE.Vector3(side * tx, roofY - 0.03, rearTopZ), 0.082);
    }
    const roof = new THREE.Mesh(new RoundedBoxGeometry(w * 0.84, 0.085, roofLen, 4, 0.035), roofBodyMat);
    roof.position.set(0, roofY, roofZ);
    roof.castShadow = true;
    bodyPivot.add(roof);
    const headliner = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.78, roofLen - 0.14), interiorMat);
    headliner.position.set(0, roofY - 0.046, roofZ);
    headliner.rotation.x = Math.PI / 2;
    bodyPivot.add(headliner);

    const wsVec = new THREE.Vector3(0, roofY - hoodTopY, frontTopZ - frontBaseZ);
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, Math.hypot(wsVec.y, wsVec.z)), glassMat);
    windshield.position.set(0, (hoodTopY + roofY) * 0.5, (frontBaseZ + frontTopZ) * 0.5);
    windshield.rotation.x = Math.atan2(wsVec.z, wsVec.y);
    bodyPivot.add(windshield);

    const rwVec = new THREE.Vector3(0, roofY - hoodTopY, rearBaseZ - rearTopZ);
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, Math.hypot(rwVec.y, rwVec.z)), glassMat);
    rearGlass.position.set(0, (hoodTopY + roofY) * 0.5, (rearBaseZ + rearTopZ) * 0.5);
    rearGlass.rotation.x = -Math.atan2(rwVec.z, rwVec.y);
    bodyPivot.add(rearGlass);

    for (const side of [-1, 1]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(roofLen - 0.1, roofY - hoodTopY - 0.08), glassMat);
      sideGlass.position.set(side * (w * 0.42), (hoodTopY + roofY) * 0.5, roofZ);
      sideGlass.rotation.y = Math.PI / 2;
      bodyPivot.add(sideGlass);
    }

    // Executive cockpit interior
    const dash = new THREE.Mesh(new RoundedBoxGeometry(w - 0.24, 0.34, 0.5, 3, 0.05), interiorMat);
    dash.position.set(0, hoodTopY - 0.04, frontBaseZ - 0.28);
    bodyPivot.add(dash);
    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.27), dashMat);
    dashScreen.position.set(0.14, hoodTopY + 0.02, frontBaseZ - 0.545);
    dashScreen.rotation.y = Math.PI;
    dashScreen.rotation.x = -0.14;
    bodyPivot.add(dashScreen);
    const consoleTunnel = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.28, 1.35, 2, 0.04), interiorMat);
    consoleTunnel.position.set(0, 0.56, 0.12);
    bodyPivot.add(consoleTunnel);
    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8), chromeMat);
    shifter.position.set(0, 0.77, 0.38);
    bodyPivot.add(shifter);
    const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), trimMat);
    shiftKnob.position.set(0, 0.87, 0.38);
    bodyPivot.add(shiftKnob);
    buildSteeringWheel(0.44, hoodTopY + 0.1, frontBaseZ - 0.72, 0.175, 1.26);

    for (const sx of [-0.44, 0.44]) {
      const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.14, 0.52, 3, 0.04), seatMat);
      cushion.position.set(sx, 0.56, -0.02);
      bodyPivot.add(cushion);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.56, 0.12, 3, 0.04), seatMat);
      back.position.set(sx, 0.86, -0.26);
      back.rotation.x = -0.18;
      bodyPivot.add(back);
      const hr = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.1, 3, 0.03), seatMat);
      hr.position.set(sx, 1.22, -0.32);
      bodyPivot.add(hr);
    }
    const rCushion = new THREE.Mesh(new RoundedBoxGeometry(w - 0.34, 0.15, 0.52, 3, 0.04), seatMat);
    rCushion.position.set(0, 0.56, -0.78);
    bodyPivot.add(rCushion);
    const rBack = new THREE.Mesh(new RoundedBoxGeometry(w - 0.34, 0.54, 0.13, 3, 0.04), seatMat);
    rBack.position.set(0, 0.85, -1.04);
    rBack.rotation.x = -0.16;
    bodyPivot.add(rBack);

    // Chrome slatted grille, twin exhaust pipes, bumpers & plates
    const grille = new THREE.Mesh(new RoundedBoxGeometry(w * 0.46, 0.22, 0.08, 2, 0.02), isPolice ? darkSteelMat : chromeMat);
    grille.position.set(0, 0.58, len / 2 + 0.01);
    bodyPivot.add(grille);
    for (const ex of [-0.52, 0.52]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.32, -len / 2 - 0.04);
      bodyPivot.add(pipe);
    }
    for (const bz of [-len / 2 - 0.02, len / 2 + 0.02]) {
      const bumper = new THREE.Mesh(
        new RoundedBoxGeometry(w + 0.05, 0.16, 0.14, 2, 0.04),
        isPolice ? trimMat : chromeMat
      );
      bumper.position.set(0, 0.42, bz);
      bodyPivot.add(bumper);
    }
    const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), activePlateMat);
    plateF.position.set(0, 0.42, len / 2 + 0.095);
    bodyPivot.add(plateF);
    const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), activePlateMat);
    plateR.position.set(0, 0.58, -len / 2 - 0.012);
    plateR.rotation.y = Math.PI;
    bodyPivot.add(plateR);

    if (opts?.isTaxi) {
      const tMat = new THREE.MeshBasicMaterial({ map: createTaxiSignTexture() });
      const signBox = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.22, 0.28, 2, 0.04), tMat);
      signBox.position.set(0, roofY + 0.14, roofZ + 0.08);
      bodyPivot.add(signBox);
    }

    if (isPolice) {
      // Rear trunk "POLICE" banner
      const rearBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(1.18, 0.2),
        new THREE.MeshBasicMaterial({ map: createPoliceRearTexture() })
      );
      rearBanner.position.set(0, 0.78, -len / 2 - 0.008);
      rearBanner.rotation.y = Math.PI;
      bodyPivot.add(rearBanner);

      // Heavy matte-black front push-bumper ram bar
      const pushZ = len / 2 + 0.16;
      for (const ux of [-0.46, 0.46]) {
        const upright = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.62, 0.1, 2, 0.02), darkSteelMat);
        upright.position.set(ux, 0.56, pushZ);
        upright.castShadow = true;
        bodyPivot.add(upright);
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.18), darkSteelMat);
        strut.position.set(ux, 0.42, pushZ - 0.08);
        bodyPivot.add(strut);
      }
      for (const cy of [0.46, 0.76]) {
        const crossbar = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.075, 0.08, 2, 0.015), darkSteelMat);
        crossbar.position.set(0, cy, pushZ + 0.015);
        bodyPivot.add(crossbar);
      }

      // Interior rear prisoner partition cage behind front seats
      const cageZ = -0.36;
      const cageBottom = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.28, 0.03), darkSteelMat);
      cageBottom.position.set(0, 0.74, cageZ);
      bodyPivot.add(cageBottom);
      const cageTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.04, 0.03), darkSteelMat);
      cageTop.position.set(0, 1.38, cageZ);
      bodyPivot.add(cageTop);
      for (let gx = -0.62; gx <= 0.62; gx += 0.155) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.56, 6), darkSteelMat);
        bar.position.set(gx, 1.12, cageZ);
        bodyPivot.add(bar);
      }

      // Driver-side A-pillar search spotlight
      const spotArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6), darkSteelMat);
      spotArm.rotation.z = Math.PI / 2;
      spotArm.position.set(w * 0.49, 1.06, 0.86);
      bodyPivot.add(spotArm);
      const spotCan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.13, 10), trimMat);
      spotCan.rotation.x = Math.PI / 2;
      spotCan.position.set(w * 0.57, 1.07, 0.9);
      bodyPivot.add(spotCan);
      const spotLens = new THREE.Mesh(new THREE.CircleGeometry(0.066, 10), headMat);
      spotLens.position.set(w * 0.57, 1.07, 0.968);
      bodyPivot.add(spotLens);

      // Rear trunk whip antenna
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.72, 6), darkSteelMat);
      antenna.position.set(-0.56, 1.24, -1.78);
      antenna.rotation.x = -0.1;
      bodyPivot.add(antenna);

      // Aerodynamic roof LED lightbar with red/white/blue blocks & glow sprites
      const lbY = roofY + 0.11;
      const lbZ = roofZ + 0.1;
      const lbMount = new THREE.Mesh(new RoundedBoxGeometry(1.16, 0.045, 0.28, 2, 0.015), darkSteelMat);
      lbMount.position.set(0, lbY - 0.045, lbZ);
      bodyPivot.add(lbMount);
      for (const mx of [-0.42, 0.42]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.18), trimMat);
        foot.position.set(mx, roofY + 0.05, lbZ);
        bodyPivot.add(foot);
      }

      const redMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.12, 0.18) });
      const blueMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.36, 1.55) });
      const whiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.0, 1.05) });

      const redBlock = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.095, 0.24, 2, 0.02), redMat);
      redBlock.position.set(-0.34, lbY + 0.01, lbZ);
      bodyPivot.add(redBlock);
      const whiteBlock = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.09, 0.22, 2, 0.018), whiteMat);
      whiteBlock.position.set(0, lbY + 0.01, lbZ);
      bodyPivot.add(whiteBlock);
      const blueBlock = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.095, 0.24, 2, 0.02), blueMat);
      blueBlock.position.set(0.34, lbY + 0.01, lbZ);
      bodyPivot.add(blueBlock);

      const redSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#ff283c',
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
        })
      );
      redSprite.position.set(-0.38, lbY + 0.04, lbZ);
      redSprite.scale.set(2.3, 2.3, 1);
      bodyPivot.add(redSprite);

      const blueSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#2e7dff',
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
        })
      );
      blueSprite.position.set(0.38, lbY + 0.04, lbZ);
      blueSprite.scale.set(2.3, 2.3, 1);
      bodyPivot.add(blueSprite);

      policeLightbar = { redMat, blueMat, whiteMat, redSprite, blueSprite };
    }
  }

  // === SPINNING & STEERING WHEELS (attached directly to g so suspension never lifts tires!) ===
  const alloyMat = new THREE.MeshStandardMaterial({
    color: wheelDarkAlloy ? '#3e4652' : '#dce4ee',
    metalness: 0.78,
    roughness: wheelDarkAlloy ? 0.3 : 0.22,
    envMapIntensity: 1.4,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#c9232c', roughness: 0.32, metalness: 0.5 });
  const wheelGeo = new THREE.CylinderGeometry(wr, wr, wheelThick, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, wheelThick + 0.022, 16);
  rimGeo.rotateZ(Math.PI / 2);

  wheelZ.forEach((wz, idx) => {
    const isFront = idx === 1;
    for (const side of [-1, 1]) {
      const wx = side * (w * 0.48);
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(wx, wr, wz);
      g.add(wheelPivot);

      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, alloyMat);
      tire.add(rim);
      const spokeA = new THREE.Mesh(new THREE.BoxGeometry(wheelThick + 0.036, wr * 0.94, 0.055), trimMat);
      tire.add(spokeA);
      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(wheelThick + 0.036, 0.055, wr * 0.94), trimMat);
      tire.add(spokeB);
      wheelPivot.add(tire);

      if (showRedCalipers) {
        const caliper = new THREE.Mesh(new THREE.BoxGeometry(wheelThick * 0.5, wr * 0.36, wr * 0.24), caliperMat);
        caliper.position.set(side * -0.02, wr * 0.14, -wr * 0.28);
        wheelPivot.add(caliper);
      }

      wheelMeshes.push(tire);
      if (isFront) {
        frontWheelPivots.push(wheelPivot);
      }
    }
  });

  // === HEADLIGHT GROUND BEAM CONE ===
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    map: createHeadlightBeamTexture(),
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 9.6), headlightBeamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.04, len / 2 + 4.5);
  g.add(beam);

  // === HEADLIGHTS (+Z) & BRAKE-REACTIVE TAILLIGHTS (-Z) ===
  for (const lx of [-w * 0.34, w * 0.34]) {
    const hl = new THREE.Mesh(new RoundedBoxGeometry(lightFrontW, lightFrontH, 0.08, 2, 0.02), headMat);
    hl.position.set(lx, lightFrontY, len / 2 + 0.01);
    bodyPivot.add(hl);

    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#fff4c7',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      })
    );
    sp.position.set(lx, lightFrontY, len / 2 + 0.45);
    sp.scale.set(2.0, 2.0, 1);
    bodyPivot.add(sp);
    headlightSprites.push(sp);

    const tlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.16, 0.16) });
    taillightMats.push(tlMat);
    const tl = new THREE.Mesh(new RoundedBoxGeometry(lightRearW, lightRearH, 0.08, 2, 0.02), tlMat);
    tl.position.set(lx, lightRearY, -len / 2 - 0.01);
    bodyPivot.add(tl);
  }
  if (fullRearLightBar) {
    const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.14, 0.14) });
    taillightMats.push(barMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.045, 0.06), barMat);
    bar.position.set(0, lightRearY, -len / 2 - 0.012);
    bodyPivot.add(bar);
  }

  return {
    group: g,
    bodyPivot,
    frontWheelPivots,
    wheelMeshes,
    steeringWheelPivot,
    taillightMats,
    headlightBeamMat,
    headlightSprites,
    policeLightbar,
  };
}
