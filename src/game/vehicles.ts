import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider } from './types';
import {
  createGlowSpriteTexture,
  createHeadlightBeamTexture,
  createSoftShadowTexture,
} from './textures';

export type VehicleKind = 'sedan' | 'taxi' | 'coupe' | 'bus';
export type VehicleState = 'traffic' | 'parked' | 'driven';

export interface DrivableVehicle {
  id: string;
  displayName: string;
  kind: VehicleKind;
  color: string;
  state: VehicleState;
  group: THREE.Group;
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
  turnRate: number;
  heading: number;
  curSpeed: number;
  steerAngle: number;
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
let cachedPlateTex: THREE.CanvasTexture | null = null;

/** Glowing cockpit instrument cluster: tachometer, speedometer, gear readout & mini nav screen */
export function createCarDashboardTexture(): THREE.CanvasTexture {
  if (cachedDashTex) return cachedDashTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0c111b';
  ctx.fillRect(0, 0, 512, 128);

  // Subtle metallic trim border
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  // Helper to draw analog dial
  const drawDial = (cx: number, cy: number, r: number, label: string, color: string, fillFrac: number) => {
    ctx.fillStyle = '#111927';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Glowing arc ticks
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

    // Needle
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

  // Center gear badge
  ctx.fillStyle = '#141f30';
  ctx.beginPath();
  ctx.roundRect(142, 48, 18, 34, 4);
  ctx.fill();
  ctx.fillStyle = '#6be5a4';
  ctx.font = '700 16px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('D', 151, 71);

  // Right infotainment / nav map display
  ctx.fillStyle = '#0f2236';
  ctx.beginPath();
  ctx.roundRect(284, 18, 206, 92, 8);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Mini Aurelia grid lines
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
  // Route highlight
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
  turnRate: number;
  roofY: number;
}

export function getVehicleSpec(kind: VehicleKind): VehicleSpec {
  if (kind === 'coupe') {
    return {
      width: 1.98,
      length: 4.35,
      wheelRadius: 0.35,
      driverEyeLocal: new THREE.Vector3(0.44, 1.24, -0.34),
      chaseDist: 5.8,
      chaseHeight: 2.35,
      maxSpeed: 25,
      reverseSpeed: 9.5,
      accel: 14,
      turnRate: 2.15,
      roofY: 1.56,
    };
  }
  if (kind === 'bus') {
    return {
      width: 2.48,
      length: 8.8,
      wheelRadius: 0.44,
      driverEyeLocal: new THREE.Vector3(0.64, 2.08, 2.72),
      chaseDist: 10.2,
      chaseHeight: 3.9,
      maxSpeed: 15,
      reverseSpeed: 6.0,
      accel: 7.2,
      turnRate: 1.35,
      roofY: 2.88,
    };
  }
  return {
    width: 1.98,
    length: 4.42,
    wheelRadius: 0.36,
    driverEyeLocal: new THREE.Vector3(0.44, 1.32, -0.28),
    chaseDist: 6.2,
    chaseHeight: 2.55,
    maxSpeed: 21,
    reverseSpeed: 8.5,
    accel: 11.5,
    turnRate: 2.0,
    roofY: 1.66,
  };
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
  v.collider.maxY = v.kind === 'bus' ? 2.8 : 1.65;
}

export interface BuiltVehicleMesh {
  group: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Mesh[];
  steeringWheelPivot: THREE.Group;
  taillightMats: THREE.MeshBasicMaterial[];
  headlightBeamMat: THREE.MeshBasicMaterial;
  headlightSprites: THREE.Sprite[];
}

/**
 * Builds a high-craft drivable 3D vehicle with:
 * - Local axes: +Z front, -Z rear, +Y up, +X LEFT (US driver side)
 * - Open hollow cabin with slim A/B/C pillars & crystal-clear transparent glass
 * - Detailed cockpit interior (sculpted seats, glowing dash cluster, rotating steering wheel, shifter, mirror)
 * - Steering front wheel pivots & spinning alloy wheels
 */
export function createDrivableVehicleMesh(
  bodyHex: string,
  kind: VehicleKind
): BuiltVehicleMesh {
  const spec = getVehicleSpec(kind);
  const w = spec.width;
  const len = spec.length;
  const wr = spec.wheelRadius;
  const g = new THREE.Group();

  const frontWheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  const taillightMats: THREE.MeshBasicMaterial[] = [];
  const headlightSprites: THREE.Sprite[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: 0.22,
    metalness: 0.44,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.65, metalness: 0.2 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#22262f', roughness: 0.82 });
  const seatMat = new THREE.MeshStandardMaterial({
    color: kind === 'coupe' ? '#5e2329' : '#2f343f',
    roughness: 0.78,
  });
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
    color: '#d8dee6',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.92 });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.32, 1.05) });
  const glowTex = createGlowSpriteTexture();
  const dashMat = new THREE.MeshBasicMaterial({ map: createCarDashboardTexture() });

  // Soft grounded contact shadow underneath car
  const carShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.34, len * 1.15),
    new THREE.MeshBasicMaterial({
      map: createSoftShadowTexture(),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  carShadow.rotation.x = -Math.PI / 2;
  carShadow.position.y = 0.025;
  g.add(carShadow);

  const steeringWheelPivot = new THREE.Group();

  const buildSteeringWheel = (x: number, y: number, z: number, radius: number, tiltX: number) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.24, 10), trimMat);
    col.position.set(x, y - 0.05, z + 0.11);
    col.rotation.x = tiltX;
    g.add(col);

    steeringWheelPivot.position.set(x, y, z);
    steeringWheelPivot.rotation.x = tiltX - Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.115, 10, 26), trimMat);
    steeringWheelPivot.add(rim);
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
    g.add(steeringWheelPivot);
  };

  if (kind === 'bus') {
    // Open hollow transit bus cabin!
    const floor = new THREE.Mesh(new RoundedBoxGeometry(w, 0.56, len, 2, 0.06), bodyMat);
    floor.position.set(0, 0.62, 0);
    floor.castShadow = true;
    g.add(floor);

    // Front lower nose & rear engine bulkhead
    const frontApron = new THREE.Mesh(new RoundedBoxGeometry(w, 0.66, 0.28, 2, 0.05), bodyMat);
    frontApron.position.set(0, 1.08, len / 2 - 0.14);
    g.add(frontApron);
    const rearWall = new THREE.Mesh(new RoundedBoxGeometry(w, 2.02, 0.34, 2, 0.05), bodyMat);
    rearWall.position.set(0, 1.78, -len / 2 + 0.17);
    g.add(rearWall);

    // Lower side body panels up to window sill
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.72, len - 0.3, 2, 0.03), bodyMat);
      panel.position.set(side * (w / 2 - 0.07), 1.16, 0);
      g.add(panel);
      // Window pane strip
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.45, 1.16), glassMat);
      sideGlass.position.set(side * (w / 2 - 0.05), 2.08, 0.05);
      sideGlass.rotation.y = Math.PI / 2;
      g.add(sideGlass);
    }

    // Front panoramic transparent windshield
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, 1.32), glassMat);
    windshield.position.set(0, 2.06, len / 2 - 0.06);
    g.add(windshield);

    // Structural pillars connecting sill to roof
    const pillarZ = [-len / 2 + 0.25, -2.1, 0.2, 2.5, len / 2 - 0.12];
    for (const pz of pillarZ) {
      for (const side of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.32, 0.14), trimMat);
        pil.position.set(side * (w / 2 - 0.08), 2.08, pz);
        g.add(pil);
      }
    }

    // Rounded transit roof
    const roof = new THREE.Mesh(new RoundedBoxGeometry(w, 0.18, len, 3, 0.06), new THREE.MeshStandardMaterial({ color: '#e8edf2', roughness: 0.45 }));
    roof.position.set(0, 2.8, 0);
    roof.castShadow = true;
    g.add(roof);

    // Route marquee above windshield
    const marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.28),
      new THREE.MeshBasicMaterial({ color: '#ffcf5c' })
    );
    marquee.position.set(0, 2.66, len / 2 + 0.01);
    g.add(marquee);

    // Interior driver console & glowing dash
    const dash = new THREE.Mesh(new RoundedBoxGeometry(w - 0.35, 0.46, 0.65, 2, 0.05), interiorMat);
    dash.position.set(0, 1.24, len / 2 - 0.56);
    g.add(dash);
    const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), dashMat);
    gauge.position.set(0.55, 1.44, len / 2 - 0.88);
    gauge.rotation.y = Math.PI;
    gauge.rotation.x = 0.22;
    g.add(gauge);

    buildSteeringWheel(0.64, 1.56, len / 2 - 0.96, 0.24, 0.95);

    // Passenger bench seats along bus
    for (let sz = -3.0; sz <= 1.8; sz += 1.2) {
      for (const side of [-1, 1]) {
        const sBase = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.12, 0.54, 2, 0.03), seatMat);
        sBase.position.set(side * 0.72, 1.05, sz);
        g.add(sBase);
        const sBack = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.54, 0.1, 2, 0.03), seatMat);
        sBack.position.set(side * 0.72, 1.36, sz - 0.22);
        g.add(sBack);
      }
    }

    // Bumpers
    for (const bz of [-len / 2 - 0.04, len / 2 + 0.04]) {
      const bumper = new THREE.Mesh(new RoundedBoxGeometry(w + 0.06, 0.22, 0.16, 2, 0.04), chromeMat);
      bumper.position.set(0, 0.52, bz);
      g.add(bumper);
    }
  } else {
    // === OPEN-CABIN SEDAN / TAXI / GT COUPE ===
    const isCoupe = kind === 'coupe';
    const hoodTopY = isCoupe ? 0.86 : 0.92;
    const cabinFloorY = 0.36;
    const roofY = spec.roofY;
    const roofZ = isCoupe ? -0.22 : -0.14;
    const roofLen = isCoupe ? 1.86 : 2.18;

    // Underbody cabin floor pan
    const floorPan = new THREE.Mesh(new RoundedBoxGeometry(w - 0.08, 0.14, len - 0.12, 2, 0.03), trimMat);
    floorPan.position.set(0, cabinFloorY, 0);
    g.add(floorPan);

    // Sculpted Front Hood / Engine Bay (+Z)
    const hood = new THREE.Mesh(new RoundedBoxGeometry(w, hoodTopY - 0.28, 1.48, 4, 0.08), bodyMat);
    hood.position.set(0, (hoodTopY + 0.28) * 0.5, len / 2 - 0.74);
    hood.castShadow = true;
    g.add(hood);

    // Rear Trunk / Deck (-Z)
    const trunk = new THREE.Mesh(new RoundedBoxGeometry(w, hoodTopY - 0.24, 1.18, 4, 0.08), bodyMat);
    trunk.position.set(0, (hoodTopY + 0.32) * 0.5, -len / 2 + 0.59);
    trunk.castShadow = true;
    g.add(trunk);

    // Hollow Lower Side Doors (left & right sills — cabin center stays completely open!)
    const sideLen = len - 2.48;
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.56, sideLen, 3, 0.04), bodyMat);
      door.position.set(side * (w / 2 - 0.07), 0.64, -0.14);
      door.castShadow = true;
      g.add(door);

      // Door handle accent
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.22), chromeMat);
      handle.position.set(side * (w / 2 + 0.005), 0.80, -0.18);
      g.add(handle);

      // Side-view mirror on door shoulder
      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.08), trimMat);
      mirrorArm.position.set(side * (w / 2 + 0.04), 0.96, 0.54);
      g.add(mirrorArm);
      const mirrorCap = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.10, 0.14, 2, 0.03), bodyMat);
      mirrorCap.position.set(side * (w / 2 + 0.12), 0.99, 0.54);
      g.add(mirrorCap);
    }

    // Coupe sporty rear lip spoiler!
    if (isCoupe) {
      const spoiler = new THREE.Mesh(new RoundedBoxGeometry(w - 0.14, 0.06, 0.28, 2, 0.02), bodyMat);
      spoiler.position.set(0, hoodTopY + 0.11, -len / 2 + 0.18);
      spoiler.rotation.x = 0.14;
      g.add(spoiler);
      for (const sx of [-0.55, 0.55]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.14), trimMat);
        strut.position.set(sx, hoodTopY + 0.05, -len / 2 + 0.22);
        g.add(strut);
      }
    }

    // Slim Structural Pillars (A, B, C) connecting lower beltline to rounded roof
    const addPillar = (p0: THREE.Vector3, p1: THREE.Vector3, thickness = 0.068) => {
      const curve = new THREE.LineCurve3(p0, p1);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 1, thickness * 0.5, 6, false), trimMat);
      g.add(mesh);
    };

    const wx = w * 0.44;
    const tx = w * 0.40;
    const frontBaseZ = len / 2 - 1.38;
    const frontTopZ = roofZ + roofLen * 0.5 - 0.06;
    const rearBaseZ = -len / 2 + 1.08;
    const rearTopZ = roofZ - roofLen * 0.5 + 0.06;

    for (const side of [-1, 1]) {
      // A-pillar (windshield side)
      addPillar(
        new THREE.Vector3(side * wx, hoodTopY - 0.02, frontBaseZ),
        new THREE.Vector3(side * tx, roofY - 0.03, frontTopZ),
        0.068
      );
      // B-pillar (between front & rear doors)
      addPillar(
        new THREE.Vector3(side * wx, hoodTopY - 0.02, -0.22),
        new THREE.Vector3(side * tx, roofY - 0.03, -0.24),
        0.062
      );
      // C-pillar (rear window side)
      addPillar(
        new THREE.Vector3(side * wx, hoodTopY - 0.02, rearBaseZ),
        new THREE.Vector3(side * tx, roofY - 0.03, rearTopZ),
        0.082
      );
    }

    // Rounded Roof Panel
    const roof = new THREE.Mesh(
      new RoundedBoxGeometry(w * 0.84, 0.085, roofLen, 4, 0.035),
      bodyMat
    );
    roof.position.set(0, roofY, roofZ);
    roof.castShadow = true;
    g.add(roof);

    // Interior Dark Headliner under roof
    const headliner = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.78, roofLen - 0.14), interiorMat);
    headliner.position.set(0, roofY - 0.046, roofZ);
    headliner.rotation.x = Math.PI / 2;
    g.add(headliner);

    // Crystal-Clear Transparent Angled Front Windshield (matching A-pillar slope exactly!)
    const wsVec = new THREE.Vector3(0, roofY - hoodTopY, frontTopZ - frontBaseZ);
    const wsLen = Math.hypot(wsVec.y, wsVec.z);
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.80, wsLen), glassMat);
    windshield.position.set(0, (hoodTopY + roofY) * 0.5, (frontBaseZ + frontTopZ) * 0.5);
    windshield.rotation.x = Math.atan2(wsVec.z, wsVec.y);
    g.add(windshield);

    // Crystal-Clear Transparent Rear Window
    const rwVec = new THREE.Vector3(0, roofY - hoodTopY, rearBaseZ - rearTopZ);
    const rwLen = Math.hypot(rwVec.y, rwVec.z);
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.80, rwLen), glassMat);
    rearGlass.position.set(0, (hoodTopY + roofY) * 0.5, (rearBaseZ + rearTopZ) * 0.5);
    rearGlass.rotation.x = -Math.atan2(rwVec.z, rwVec.y);
    g.add(rearGlass);

    // Side window panes (subtle tint, open view!)
    for (const side of [-1, 1]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(roofLen - 0.1, roofY - hoodTopY - 0.08), glassMat);
      sideGlass.position.set(side * (w * 0.42), (hoodTopY + roofY) * 0.5, roofZ);
      sideGlass.rotation.y = Math.PI / 2;
      g.add(sideGlass);
    }

    // === DETAILED COCKPIT INTERIOR ===
    // Dashboard cowl & glowing instrument gauge cluster angled directly toward the driver!
    const dash = new THREE.Mesh(new RoundedBoxGeometry(w - 0.24, 0.34, 0.50, 3, 0.05), interiorMat);
    dash.position.set(0, hoodTopY - 0.04, frontBaseZ - 0.18);
    g.add(dash);

    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.27), dashMat);
    dashScreen.position.set(0.14, hoodTopY + 0.02, frontBaseZ - 0.445);
    dashScreen.rotation.y = Math.PI;
    dashScreen.rotation.x = -0.14;
    g.add(dashScreen);

    // Center console tunnel + chrome gear shifter
    const consoleTunnel = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.28, 1.35, 2, 0.04), interiorMat);
    consoleTunnel.position.set(0, 0.56, 0.12);
    g.add(consoleTunnel);
    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8), chromeMat);
    shifter.position.set(0, 0.77, 0.38);
    g.add(shifter);
    const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), trimMat);
    shiftKnob.position.set(0, 0.87, 0.38);
    g.add(shiftKnob);

    // Overhead Rearview Mirror
    const rvStem = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.09, 0.025), trimMat);
    rvStem.position.set(0, roofY - 0.08, frontTopZ - 0.08);
    g.add(rvStem);
    const rvMirror = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.068, 0.03, 2, 0.01), trimMat);
    rvMirror.position.set(0, roofY - 0.14, frontTopZ - 0.1);
    g.add(rvMirror);

    // Steering wheel clearly framed on US driver side (+X = LEFT!)
    buildSteeringWheel(0.44, hoodTopY + 0.10, frontBaseZ - 0.62, 0.175, 1.26);

    // Sculpted Front Bucket Seats + Headrests & Rear Bench
    for (const sx of [-0.44, 0.44]) {
      const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.14, 0.52, 3, 0.04), seatMat);
      cushion.position.set(sx, 0.56, -0.02);
      g.add(cushion);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.56, 0.12, 3, 0.04), seatMat);
      back.position.set(sx, 0.86, -0.26);
      back.rotation.x = -0.18;
      g.add(back);
      const hr = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.1, 3, 0.03), seatMat);
      hr.position.set(sx, 1.22, -0.32);
      g.add(hr);
    }
    if (!isCoupe) {
      const rCushion = new THREE.Mesh(new RoundedBoxGeometry(w - 0.34, 0.15, 0.52, 3, 0.04), seatMat);
      rCushion.position.set(0, 0.56, -0.78);
      g.add(rCushion);
      const rBack = new THREE.Mesh(new RoundedBoxGeometry(w - 0.34, 0.54, 0.13, 3, 0.04), seatMat);
      rBack.position.set(0, 0.85, -1.04);
      rBack.rotation.x = -0.16;
      g.add(rBack);
    }

    // Chrome Grille, Bumpers & License Plates
    const grille = new THREE.Mesh(new RoundedBoxGeometry(w * 0.46, 0.22, 0.08, 2, 0.02), chromeMat);
    grille.position.set(0, 0.58, len / 2 + 0.01);
    g.add(grille);
    for (const bz of [-len / 2 - 0.02, len / 2 + 0.02]) {
      const bumper = new THREE.Mesh(new RoundedBoxGeometry(w + 0.05, 0.16, 0.14, 2, 0.04), chromeMat);
      bumper.position.set(0, 0.42, bz);
      g.add(bumper);
    }
    const plateMat = new THREE.MeshBasicMaterial({ map: createLicensePlateTexture() });
    const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plateMat);
    plateF.position.set(0, 0.42, len / 2 + 0.095);
    g.add(plateF);
    const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plateMat);
    plateR.position.set(0, 0.58, -len / 2 - 0.012);
    plateR.rotation.y = Math.PI;
    g.add(plateR);

    // Glowing TAXI Rooftop Sign
    if (kind === 'taxi') {
      const tMat = new THREE.MeshBasicMaterial({ map: createTaxiSignTexture() });
      const signBox = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.22, 0.28, 2, 0.04), tMat);
      signBox.position.set(0, roofY + 0.14, roofZ + 0.08);
      g.add(signBox);
    }
  }

  // === SPINNING & STEERING WHEELS (Crisp Bright Alloy Rims) ===
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#dce4ee',
    metalness: 0.72,
    roughness: 0.24,
    envMapIntensity: 1.4,
  });
  const wheelGeo = new THREE.CylinderGeometry(wr, wr, 0.24, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, 0.262, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelZ = kind === 'bus' ? [-2.9, 2.9] : [-1.32, 1.32];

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
      const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.275, wr * 0.92, 0.055), trimMat);
      tire.add(spokeA);
      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.055, wr * 0.92), trimMat);
      tire.add(spokeB);
      wheelPivot.add(tire);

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
    const hl = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.16, 0.08, 2, 0.02), headMat);
    hl.position.set(lx, 0.68, len / 2 + 0.01);
    g.add(hl);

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
    sp.position.set(lx, 0.68, len / 2 + 0.45);
    sp.scale.set(2.0, 2.0, 1);
    g.add(sp);
    headlightSprites.push(sp);

    const tlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.16, 0.16) });
    taillightMats.push(tlMat);
    const tl = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.15, 0.08, 2, 0.02), tlMat);
    tl.position.set(lx, 0.68, -len / 2 - 0.01);
    g.add(tl);
  }

  return {
    group: g,
    frontWheelPivots,
    wheelMeshes,
    steeringWheelPivot,
    taillightMats,
    headlightBeamMat,
    headlightSprites,
  };
}
