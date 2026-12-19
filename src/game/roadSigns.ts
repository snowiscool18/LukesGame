import * as THREE from 'three';
import { AABBCollider } from './types';

export interface SpeedLimitZone {
  roadName: string;
  axis: 'x' | 'z';
  center: number;
  halfWidth: number;
  limitMph: number;
}

export const SPEED_LIMIT_ZONES: ReadonlyArray<SpeedLimitZone> = [
  { roadName: 'Meridian Ave', axis: 'x', center: 21, halfWidth: 9.5, limitMph: 25 },
  { roadName: 'Midtown Blvd', axis: 'x', center: 89, halfWidth: 9.5, limitMph: 35 },
  { roadName: 'Harborfront Dr', axis: 'x', center: 151, halfWidth: 9.5, limitMph: 25 },
  { roadName: 'North Ring Blvd', axis: 'x', center: -27, halfWidth: 9.5, limitMph: 45 },
  { roadName: 'West 1st Ave', axis: 'z', center: -31, halfWidth: 9.5, limitMph: 30 },
  { roadName: 'East 1st Ave', axis: 'z', center: 31, halfWidth: 9.5, limitMph: 30 },
  { roadName: 'Outer West Ave', axis: 'z', center: -93, halfWidth: 9.5, limitMph: 40 },
  { roadName: 'Outer East Ave', axis: 'z', center: 93, halfWidth: 9.5, limitMph: 40 },
];

export function getRoadSpeedLimitAt(
  x: number,
  z: number
): { limitMph: number; roadName: string } | null {
  let best: SpeedLimitZone | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < SPEED_LIMIT_ZONES.length; i++) {
    const zone = SPEED_LIMIT_ZONES[i];
    const dist = Math.abs((zone.axis === 'x' ? z : x) - zone.center);
    if (dist > zone.halfWidth) continue;

    if (
      !best ||
      (Math.abs(dist - bestDist) <= 0.5
        ? zone.limitMph < best.limitMph
        : dist < bestDist)
    ) {
      best = zone;
      bestDist = dist;
    }
  }

  return best ? { limitMph: best.limitMph, roadName: best.roadName } : null;
}

const speedLimitTexCache = new Map<number, THREE.CanvasTexture>();
const streetBladeTexCache = new Map<string, THREE.CanvasTexture>();
let pedXingTexCache: THREE.CanvasTexture | null = null;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createSpeedLimitSignTexture(limitMph: number): THREE.CanvasTexture {
  const existing = speedLimitTexCache.get(limitMph);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  // White retro-reflective plate with subtle vertical metallic sheen
  const grad = ctx.createLinearGradient(0, 0, 0, 640);
  grad.addColorStop(0, '#fafbfd');
  grad.addColorStop(0.5, '#f5f7fa');
  grad.addColorStop(1, '#e8ecf2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  // Subtle brushed aluminum reflective micro-grain
  ctx.fillStyle = 'rgba(180, 190, 204, 0.08)';
  for (let y = 0; y < 640; y += 8) {
    ctx.fillRect(0, y, 512, 2);
  }

  // Thick black MUTCD R2-1 rounded border
  ctx.strokeStyle = '#14171c';
  ctx.lineWidth = 22;
  drawRoundedRect(ctx, 26, 26, 512 - 52, 640 - 52, 32);
  ctx.stroke();

  // Mounting bolts top & bottom
  ctx.fillStyle = '#8b94a0';
  for (const by of [56, 584]) {
    ctx.beginPath();
    ctx.arc(256, by, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#474f59';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Typography: SPEED / LIMIT / XX
  ctx.fillStyle = '#14171c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 92px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('SPEED', 256, 138);
  ctx.fillText('LIMIT', 256, 232);

  ctx.font = '900 282px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(String(limitMph), 256, 434);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  speedLimitTexCache.set(limitMph, tex);
  return tex;
}

export function createPedXingSignTexture(): THREE.CanvasTexture {
  if (pedXingTexCache) return pedXingTexCache;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Fluorescent amber-yellow diamond face
  ctx.fillStyle = '#f7c52b';
  ctx.fillRect(0, 0, 512, 512);

  // Thick black border inset along diamond edges
  ctx.strokeStyle = '#15181c';
  ctx.lineWidth = 22;
  drawRoundedRect(ctx, 26, 26, 460, 460, 28);
  ctx.stroke();

  // Rotate +45° in canvas space (CW) so the icon stands 100% upright
  // when the 3D diamond mesh is rotated +45° around Z (CCW)
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(Math.PI / 4);

  ctx.fillStyle = '#15181c';
  ctx.strokeStyle = '#15181c';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Head
  ctx.beginPath();
  ctx.arc(8, -96, 27, 0, Math.PI * 2);
  ctx.fill();

  // Torso
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.moveTo(4, -56);
  ctx.lineTo(-10, 22);
  ctx.stroke();

  // Front arm (swinging forward right)
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(6, -42);
  ctx.lineTo(44, -12);
  ctx.lineTo(74, 10);
  ctx.stroke();

  // Back arm (swinging back left)
  ctx.beginPath();
  ctx.moveTo(-2, -42);
  ctx.lineTo(-42, -16);
  ctx.lineTo(-60, 18);
  ctx.stroke();

  // Front leg (stepping right)
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(-8, 18);
  ctx.lineTo(30, 62);
  ctx.lineTo(48, 110);
  ctx.stroke();

  // Back leg (trailing left)
  ctx.beginPath();
  ctx.moveTo(-14, 18);
  ctx.lineTo(-46, 66);
  ctx.lineTo(-74, 108);
  ctx.stroke();

  // Crosswalk stripes beneath pedestrian
  for (const dx of [-96, -32, 32, 96]) {
    ctx.fillRect(dx - 20, 130, 40, 14);
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  pedXingTexCache = tex;
  return tex;
}

export function createStreetBladeTexture(streetName: string): THREE.CanvasTexture {
  const key = streetName.toUpperCase();
  const existing = streetBladeTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e6b42';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#f4f7f5';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, 10, 10, 492, 108, 16);
  ctx.stroke();

  ctx.fillStyle = '#f7faf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = key.length > 14 ? 46 : key.length > 12 ? 52 : 58;
  ctx.font = `800 ${fontSize}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(key, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  streetBladeTexCache.set(key, tex);
  return tex;
}

interface SignPlacement {
  x: number;
  z: number;
  rotY: number;
  kind: 'speed' | 'ped_xing';
  limitMph?: number;
  streetName?: string;
}

const SIGN_PLACEMENTS: ReadonlyArray<SignPlacement> = [
  // Meridian Ave (25 MPH)
  { x: 12.5, z: 13.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 25, streetName: 'MERIDIAN AVE' },
  { x: -11.5, z: 28.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 25, streetName: 'MERIDIAN AVE' },
  { x: -57.5, z: 13.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 25 },
  { x: -57.5, z: 28.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 25 },
  { x: 57.5, z: 13.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 25 },
  { x: 57.5, z: 28.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 25 },

  // Hotel Midblock Crosswalk (ped_xing)
  { x: 5.5, z: 13.45, rotY: Math.PI / 2, kind: 'ped_xing' },
  { x: -5.5, z: 28.55, rotY: -Math.PI / 2, kind: 'ped_xing' },

  // West 1st Ave (30 MPH)
  { x: -38.55, z: 55.2, rotY: Math.PI, kind: 'speed', limitMph: 30, streetName: 'WEST 1ST AVE' },
  { x: -23.45, z: 55.2, rotY: 0, kind: 'speed', limitMph: 30, streetName: 'WEST 1ST AVE' },
  { x: -38.55, z: 121.0, rotY: Math.PI, kind: 'speed', limitMph: 30 },
  { x: -23.45, z: 121.0, rotY: 0, kind: 'speed', limitMph: 30 },

  // East 1st Ave (30 MPH)
  { x: 23.45, z: 55.2, rotY: Math.PI, kind: 'speed', limitMph: 30, streetName: 'EAST 1ST AVE' },
  { x: 38.55, z: 55.2, rotY: 0, kind: 'speed', limitMph: 30, streetName: 'EAST 1ST AVE' },
  { x: 23.45, z: 121.0, rotY: Math.PI, kind: 'speed', limitMph: 30 },
  { x: 38.55, z: 121.0, rotY: 0, kind: 'speed', limitMph: 30 },

  // Midtown Blvd (35 MPH)
  { x: 11.0, z: 81.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 35, streetName: 'MIDTOWN BLVD' },
  { x: -11.0, z: 96.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 35, streetName: 'MIDTOWN BLVD' },
  { x: -55.0, z: 81.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 35 },
  { x: -55.0, z: 96.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 35 },
  { x: 55.0, z: 81.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 35 },
  { x: 55.0, z: 96.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 35 },

  // Harborfront Dr (25 MPH)
  { x: 10.5, z: 143.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 25, streetName: 'HARBORFRONT DR' },
  { x: -12.0, z: 158.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 25, streetName: 'HARBORFRONT DR' },
  { x: 54.0, z: 143.45, rotY: Math.PI / 2, kind: 'speed', limitMph: 25 },
  { x: 54.0, z: 158.55, rotY: -Math.PI / 2, kind: 'speed', limitMph: 25 },

  // North Ring Blvd (45 MPH)
  { x: 12.0, z: -34.55, rotY: Math.PI / 2, kind: 'speed', limitMph: 45, streetName: 'NORTH RING BLVD' },
  { x: -12.0, z: -19.45, rotY: -Math.PI / 2, kind: 'speed', limitMph: 45, streetName: 'NORTH RING BLVD' },
];

export function buildRoadSigns(
  parent: THREE.Group,
  colliders: AABBCollider[]
): { signMats: THREE.MeshStandardMaterial[]; count: number } {
  const signMats: THREE.MeshStandardMaterial[] = [];

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#9ba0a6', roughness: 0.9 });
  const steelPostMat = new THREE.MeshStandardMaterial({
    color: '#8e98a4',
    metalness: 0.72,
    roughness: 0.36,
  });
  const clampMat = new THREE.MeshStandardMaterial({
    color: '#5f6873',
    metalness: 0.78,
    roughness: 0.32,
  });
  const aluminumBackMat = new THREE.MeshStandardMaterial({
    color: '#adb5bd',
    metalness: 0.55,
    roughness: 0.42,
  });
  const greenBackMat = new THREE.MeshStandardMaterial({
    color: '#0e6b42',
    metalness: 0.12,
    roughness: 0.4,
  });

  const baseGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.14, 8);
  const postGeo = new THREE.BoxGeometry(0.068, 3.18, 0.056);
  const clampGeo = new THREE.BoxGeometry(0.12, 0.045, 0.072);
  const speedBackGeo = new THREE.BoxGeometry(0.8, 1.0, 0.022);
  const speedFaceGeo = new THREE.PlaneGeometry(0.8, 1.0);
  const pedBackGeo = new THREE.BoxGeometry(0.64, 0.64, 0.022);
  const pedFaceGeo = new THREE.PlaneGeometry(0.64, 0.64);
  const bladeBackGeo = new THREE.BoxGeometry(0.96, 0.24, 0.024);
  const bladeFaceGeo = new THREE.PlaneGeometry(0.94, 0.22);

  for (const placement of SIGN_PLACEMENTS) {
    const g = new THREE.Group();
    g.position.set(placement.x, 0, placement.z);
    g.rotation.y = placement.rotY;

    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    g.add(base);

    const post = new THREE.Mesh(postGeo, steelPostMat);
    post.position.y = 1.62;
    post.castShadow = true;
    g.add(post);

    for (const cy of [2.38, 2.88]) {
      const clamp = new THREE.Mesh(clampGeo, clampMat);
      clamp.position.set(0, cy, 0.012);
      g.add(clamp);
    }

    if (placement.kind === 'speed') {
      const limit = placement.limitMph ?? 25;
      const tex = createSpeedLimitSignTexture(limit);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 0.06,
        roughness: 0.34,
        metalness: 0.08,
      });
      signMats.push(faceMat);

      const plate = new THREE.Mesh(speedBackGeo, aluminumBackMat);
      plate.position.set(0, 2.66, 0.036);
      plate.castShadow = true;
      g.add(plate);

      const face = new THREE.Mesh(speedFaceGeo, faceMat);
      face.position.set(0, 2.66, 0.049);
      g.add(face);
    } else {
      const tex = createPedXingSignTexture();
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color('#ffda66'),
        emissiveMap: tex,
        emissiveIntensity: 0.08,
        roughness: 0.32,
        metalness: 0.06,
      });
      signMats.push(faceMat);

      const plate = new THREE.Mesh(pedBackGeo, aluminumBackMat);
      plate.position.set(0, 2.62, 0.036);
      plate.rotation.z = Math.PI / 4;
      plate.castShadow = true;
      g.add(plate);

      const face = new THREE.Mesh(pedFaceGeo, faceMat);
      face.position.set(0, 2.62, 0.049);
      face.rotation.z = Math.PI / 4;
      g.add(face);
    }

    if (placement.streetName) {
      const bladeTex = createStreetBladeTexture(placement.streetName);
      const bladeFaceMat = new THREE.MeshStandardMaterial({
        map: bladeTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: bladeTex,
        emissiveIntensity: 0.05,
        roughness: 0.36,
        metalness: 0.08,
      });
      signMats.push(bladeFaceMat);

      const bladeBack = new THREE.Mesh(bladeBackGeo, greenBackMat);
      bladeBack.position.set(0, 3.3, 0);
      bladeBack.castShadow = true;
      g.add(bladeBack);

      const bladeFront = new THREE.Mesh(bladeFaceGeo, bladeFaceMat);
      bladeFront.position.set(0, 3.3, 0.014);
      g.add(bladeFront);

      const bladeRear = new THREE.Mesh(bladeFaceGeo, bladeFaceMat);
      bladeRear.position.set(0, 3.3, -0.014);
      bladeRear.rotation.y = Math.PI;
      g.add(bladeRear);
    }

    parent.add(g);

    colliders.push({
      minX: placement.x - 0.09,
      maxX: placement.x + 0.09,
      minY: 0,
      maxY: 3.2,
      minZ: placement.z - 0.09,
      maxZ: placement.z + 0.09,
      active: true,
      surface: 'marble',
    });
  }

  return { signMats, count: SIGN_PLACEMENTS.length };
}
