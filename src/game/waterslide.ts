import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SoundEngine } from './audio';
import { createSignTexture } from './textures';
import { AABBCollider, Interactable, RampCollider } from './types';

export type SlideRidePhase = 'idle' | 'launch' | 'sliding' | 'airborne' | 'splashdown';
export type SlideCamMode = 'first' | 'chase';

export interface SlideRideInput {
  lean: number;
  tuck: boolean;
}

export interface SlideHudState {
  active: boolean;
  phase: SlideRidePhase;
  camMode: SlideCamMode;
  speedMph: number;
  progressPct: number;
  underwaterAlpha: number;
  statusText: string;
}

export interface WaterslideCallbacks {
  onStartRide: () => void;
  onSplashdown: (peakMph: number) => void;
  onFinishRide: () => void;
  onShowToast: (speaker: string, text: string) => void;
}

interface SplashDrop {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface FoamRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);
const HELIX_X = -12.3;
const HELIX_Z = -12.6;
const HELIX_R = 2.38;
const INNER_R = 0.6;
const OUTER_R = 0.665;
const ARC_HALF = (110 * Math.PI) / 180; // 220° deep protective U-trough
const TOWER_MIN_X = -15.0;
const TOWER_MAX_X = -12.4;
const TOWER_MIN_Z = -8.6;
const TOWER_MAX_Z = -5.4;
const TOP_H = 8.5;
const POOL_WATER_OFFSET = 0.38;
const EXIT_WATER_X = -5.85;
const EXIT_WATER_Z = -10.4;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createGelcoatTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Base glossy turquoise fiberglass
  ctx.fillStyle = '#12b6cc';
  ctx.fillRect(0, 0, 256, 512);

  // Longitudinal lighter aqua center channel & outer highlights
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#0c8fa3');
  grad.addColorStop(0.18, '#3de3f2');
  grad.addColorStop(0.5, '#19c9de');
  grad.addColorStop(0.82, '#3de3f2');
  grad.addColorStop(1.0, '#0c8fa3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Vibrant coral-orange racing stripes along inner shoulders
  ctx.fillStyle = '#ff6b57';
  ctx.fillRect(28, 0, 14, 512);
  ctx.fillRect(214, 0, 14, 512);

  // Alternating crisp white & soft aqua fiberglass section seams
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = 'rgba(10, 88, 104, 0.25)';
    ctx.fillRect(0, y + 6, 256, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 9);
  tex.anisotropy = 4;
  return tex;
}

function createRushingWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = 'rgba(72, 232, 248, 0.52)';
  ctx.fillRect(0, 0, 256, 512);

  // Fast whitewater foam streaks
  for (let i = 0; i < 64; i++) {
    const x = (i * 41) % 244;
    const y = (i * 79) % 480;
    const len = 36 + (i % 4) * 24;
    const w = 3 + (i % 3) * 3;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(205, 252, 255, 0.55)';
    ctx.fillRect(x, y, w, len);
  }

  // Translucent chevron flow ripples
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 4;
  for (let y = 32; y < 512; y += 96) {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(128, y + 30);
    ctx.lineTo(232, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  return tex;
}

function createTubeStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff6454' : '#ffffff';
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class WaterslideController {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly ramps: RampCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;

  private readonly y0: number;
  private readonly sound: SoundEngine;
  private readonly callbacks: WaterslideCallbacks;

  private readonly waterFlowTex: THREE.CanvasTexture;
  private readonly waterfallTex: THREE.CanvasTexture;
  private readonly exitFoamRings: THREE.Mesh[] = [];
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly rideTubeGroup = new THREE.Group();
  private readonly splashDrops: SplashDrop[] = [];
  private readonly foamRings: FoamRing[] = [];

  // Ride physics state
  private phase: SlideRidePhase = 'idle';
  private camMode: SlideCamMode = 'first';
  private s = 0;
  private speed = 0;
  private peakSpeed = 0;
  private lateral = 0;
  private phaseTimer = 0;
  private underwaterAlpha = 0;
  private airbornePos = new THREE.Vector3();
  private airborneVel = new THREE.Vector3();
  private splashStartPos = new THREE.Vector3();
  private splashVelX = 0;
  private splashVelZ = 0;
  private splashElapsed = 0;
  private currentRiderPos = new THREE.Vector3();
  private currentBankAngle = 0;

  constructor(y0: number, sound: SoundEngine, callbacks: WaterslideCallbacks) {
    this.y0 = y0;
    this.sound = sound;
    this.callbacks = callbacks;

    this.waterFlowTex = createRushingWaterTexture();
    this.waterfallTex = createRushingWaterTexture();
    this.waterfallTex.repeat.set(1, 2);

    this.beaconMat = new THREE.MeshStandardMaterial({
      color: '#4eff9f',
      emissive: '#14e070',
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });

    // === 1. BUILD SMOOTH 2-TURN HELIX + POOL PLUNGE CURVE ===
    const pts: THREE.Vector3[] = [
      // Launch mouth emerging North out of the Sky Launch Deck
      new THREE.Vector3(-13.4, y0 + TOP_H + 0.02, -8.65),
      new THREE.Vector3(-13.22, y0 + 8.42, -9.45),
      new THREE.Vector3(-12.78, y0 + 8.28, -10.04),
      new THREE.Vector3(HELIX_X, y0 + 8.2, HELIX_Z + HELIX_R), // (-12.3, y0+8.20, -10.22) heading East!
    ];

    // 2 Full 360° Corkscrew Turns (θ from +π/2 down by -4π to -7π/2, descending 6.84m)
    const helixSteps = 24;
    for (let i = 1; i <= helixSteps; i++) {
      const u = i / helixSteps;
      const theta = Math.PI / 2 - u * Math.PI * 4;
      const x = HELIX_X + HELIX_R * Math.cos(theta);
      const z = HELIX_Z + HELIX_R * Math.sin(theta);
      const y = y0 + 8.2 - u * 6.84;
      pts.push(new THREE.Vector3(x, y, z));
    }

    // Final turbo straightaway passing cleanly above West pool coping (-8.48, y0+0.52) into pool!
    pts.push(
      new THREE.Vector3(-11.0, y0 + 1.24, -10.26),
      new THREE.Vector3(-9.6, y0 + 1.08, -10.33),
      new THREE.Vector3(-8.4, y0 + 0.99, -10.38),
      new THREE.Vector3(-7.4, y0 + 0.96, -10.4),
      new THREE.Vector3(-6.8, y0 + 0.96, -10.4)
    );

    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.totalLength = this.curve.getLength();

    this.buildLoftedFlume();
    this.buildTowerAndStairs();
    this.buildStructuralSupports();
    this.buildExitWaterfallAndFoam();
    this.buildRideTube();
    this.buildSplashParticles();
    this.registerInteractables();
  }

  public getBankAngleAt(s: number): number {
    // Bank smoothly inward (+0.44 rad ≈ 25°) across both helix turns (s ≈ 0.08..0.85)
    const enter = smoothstep(0.05, 0.14, s);
    const exit = 1 - smoothstep(0.8, 0.9, s);
    return 0.44 * enter * exit;
  }

  public getFrameAt(
    s: number,
    outPos = new THREE.Vector3(),
    outT = new THREE.Vector3(),
    outBankRight = new THREE.Vector3(),
    outBankUp = new THREE.Vector3()
  ): { bank: number } {
    const clamped = THREE.MathUtils.clamp(s, 0, 1);
    this.curve.getPointAt(clamped, outPos);
    this.curve.getTangentAt(clamped, outT).normalize();
    const side0 = new THREE.Vector3().crossVectors(outT, UP);
    if (side0.lengthSq() < 0.0001) {
      side0.set(1, 0, 0);
    } else {
      side0.normalize();
    }
    const up0 = new THREE.Vector3().crossVectors(side0, outT).normalize();
    const bank = this.getBankAngleAt(clamped);
    const cb = Math.cos(bank);
    const sb = Math.sin(bank);
    outBankRight.set(
      side0.x * cb + up0.x * sb,
      side0.y * cb + up0.y * sb,
      side0.z * cb + up0.z * sb
    ).normalize();
    outBankUp.set(
      up0.x * cb - side0.x * sb,
      up0.y * cb - side0.y * sb,
      up0.z * cb - side0.z * sb
    ).normalize();
    return { bank };
  }

  private buildLoftedFlume(): void {
    const lengthSteps = 220;
    const arcSteps = 18;

    const gelcoatMat = new THREE.MeshPhysicalMaterial({
      map: createGelcoatTexture(),
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.25,
    });
    const whiteTrimMat = new THREE.MeshPhysicalMaterial({
      color: '#f5f8fc',
      roughness: 0.24,
      clearcoat: 0.65,
    });

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const bR = new THREE.Vector3();
    const bU = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const radial = new THREE.Vector3();

    const rowVerts = arcSteps + 1;
    const pushShell = (radius: number, flipWinding: boolean) => {
      const baseVertex = positions.length / 3;
      for (let i = 0; i <= lengthSteps; i++) {
        const s = i / lengthSteps;
        this.getFrameAt(s, p, T, bR, bU);
        // Curve points lie on the inner bottom surface (φ = 0)
        origin.copy(p).addScaledVector(bU, INNER_R);

        // Flare the exit lip slightly wider over the final 6%
        const flare = smoothstep(0.92, 1.0, s) * 0.12;
        const r = radius + flare;

        for (let j = 0; j <= arcSteps; j++) {
          const vFrac = j / arcSteps;
          const phi = THREE.MathUtils.lerp(-ARC_HALF, ARC_HALF, vFrac);
          radial.copy(bR).multiplyScalar(Math.sin(phi)).addScaledVector(bU, -Math.cos(phi));
          positions.push(
            origin.x + radial.x * r,
            origin.y + radial.y * r,
            origin.z + radial.z * r
          );
          uvs.push(vFrac, s);
        }
      }

      for (let i = 0; i < lengthSteps; i++) {
        for (let j = 0; j < arcSteps; j++) {
          const v00 = baseVertex + i * rowVerts + j;
          const v01 = v00 + 1;
          const v10 = baseVertex + (i + 1) * rowVerts + j;
          const v11 = v10 + 1;
          if (flipWinding) {
            // Inner wall facing inward toward rider/sky
            indices.push(v00, v11, v10, v00, v01, v11);
          } else {
            // Outer wall facing outward
            indices.push(v00, v10, v11, v00, v11, v01);
          }
        }
      }
    };

    pushShell(OUTER_R, false);
    pushShell(INNER_R, true);

    const flumeGeo = new THREE.BufferGeometry();
    flumeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    flumeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    flumeGeo.setIndex(indices);
    flumeGeo.computeVertexNormals();

    const flumeMesh = new THREE.Mesh(flumeGeo, gelcoatMat);
    flumeMesh.castShadow = true;
    flumeMesh.receiveShadow = true;
    this.group.add(flumeMesh);

    // Thick rolled white top edge rails capping left & right trough lips
    for (const sideSign of [-1, 1]) {
      const lipPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 60; i++) {
        const s = i / 60;
        this.getFrameAt(s, p, T, bR, bU);
        const flare = smoothstep(0.92, 1.0, s) * 0.12;
        const rMid = (INNER_R + OUTER_R) * 0.5 + flare;
        const phi = sideSign * ARC_HALF;
        radial.copy(bR).multiplyScalar(Math.sin(phi)).addScaledVector(bU, -Math.cos(phi));
        lipPts.push(
          p.clone().addScaledVector(bU, INNER_R).addScaledVector(radial, rMid)
        );
      }
      const lipCurve = new THREE.CatmullRomCurve3(lipPts);
      const lipMesh = new THREE.Mesh(
        new THREE.TubeGeometry(lipCurve, 120, 0.042, 8, false),
        whiteTrimMat
      );
      lipMesh.castShadow = true;
      this.group.add(lipMesh);
    }

    // Animated rushing water film ribbon spanning bottom 108° of inner trough
    const wPos: number[] = [];
    const wUv: number[] = [];
    const wIdx: number[] = [];
    const wSteps = 140;
    const wArc = 8;
    const wHalf = (54 * Math.PI) / 180;
    for (let i = 0; i <= wSteps; i++) {
      const s = i / wSteps;
      this.getFrameAt(s, p, T, bR, bU);
      origin.copy(p).addScaledVector(bU, INNER_R);
      const rWater = INNER_R - 0.018 + smoothstep(0.92, 1.0, s) * 0.1;
      for (let j = 0; j <= wArc; j++) {
        const vFrac = j / wArc;
        const phi = THREE.MathUtils.lerp(-wHalf, wHalf, vFrac);
        radial.copy(bR).multiplyScalar(Math.sin(phi)).addScaledVector(bU, -Math.cos(phi));
        wPos.push(
          origin.x + radial.x * rWater,
          origin.y + radial.y * rWater,
          origin.z + radial.z * rWater
        );
        wUv.push(vFrac, s);
      }
    }
    const wRow = wArc + 1;
    for (let i = 0; i < wSteps; i++) {
      for (let j = 0; j < wArc; j++) {
        const v00 = i * wRow + j;
        const v01 = v00 + 1;
        const v10 = (i + 1) * wRow + j;
        const v11 = v10 + 1;
        wIdx.push(v00, v11, v10, v00, v01, v11);
      }
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    wGeo.setIndex(wIdx);
    wGeo.computeVertexNormals();

    const waterMat = new THREE.MeshBasicMaterial({
      map: this.waterFlowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const waterRibbon = new THREE.Mesh(wGeo, waterMat);
    waterRibbon.renderOrder = 3;
    this.group.add(waterRibbon);

    // 5 Glowing Resort Speed-Ring Arches spanning over the trough along both spiral turns
    const archMatCyan = new THREE.MeshStandardMaterial({
      color: '#63f5ff',
      emissive: '#1bd8f0',
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.86,
      roughness: 0.14,
    });
    const archMatCoral = new THREE.MeshStandardMaterial({
      color: '#ff7d66',
      emissive: '#ff4838',
      emissiveIntensity: 0.82,
      transparent: true,
      opacity: 0.86,
      roughness: 0.14,
    });

    [0.18, 0.34, 0.5, 0.66, 0.82].forEach((s, idx) => {
      this.getFrameAt(s, p, T, bR, bU);
      const archPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) {
        const phi = THREE.MathUtils.lerp(-ARC_HALF, ARC_HALF, k / 12);
        // Arch rises cleanly over top of the open U-trough
        const rad = 0.78;
        archPts.push(
          p
            .clone()
            .addScaledVector(bU, INNER_R + 0.18)
            .addScaledVector(bR, Math.sin(phi) * rad)
            .addScaledVector(bU, Math.cos(phi) * rad)
        );
      }
      const archCurve = new THREE.CatmullRomCurve3(archPts);
      const arch = new THREE.Mesh(
        new THREE.TubeGeometry(archCurve, 20, 0.048, 8, false),
        idx % 2 === 0 ? archMatCyan : archMatCoral
      );
      this.group.add(arch);
    });
  }

  private buildTowerAndStairs(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#344152',
      metalness: 0.78,
      roughness: 0.3,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e0e6ee',
      metalness: 0.92,
      roughness: 0.16,
    });
    const teakMat = new THREE.MeshStandardMaterial({
      color: '#a87549',
      roughness: 0.62,
    });
    const travertineMat = new THREE.MeshStandardMaterial({
      color: '#efe7d8',
      roughness: 0.44,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#cbe8fa',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      depthWrite: false,
    });

    const addSolidBox = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      mat: THREE.Material,
      collide = true
    ) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ),
        mat
      );
      m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      if (collide) {
        this.colliders.push({
          minX,
          maxX,
          minY,
          maxY,
          minZ,
          maxZ,
          active: true,
          surface: 'wood',
        });
      }
    };

    // 4 Grounded Structural Corner Columns rising from rooftop y0 to shade pergola roof (y0 + 10.9)
    const cols: Array<[number, number]> = [
      [TOWER_MIN_X, TOWER_MIN_Z],
      [TOWER_MAX_X, TOWER_MIN_Z],
      [TOWER_MIN_X, TOWER_MAX_Z],
      [TOWER_MAX_X, TOWER_MAX_Z],
    ];
    for (const [cx, cz] of cols) {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 12), travertineMat);
      plinth.position.set(cx, this.y0 + 0.07, cz);
      this.group.add(plinth);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, TOP_H + 2.4, 12), steelMat);
      post.position.set(cx, this.y0 + (TOP_H + 2.4) * 0.5, cz);
      post.castShadow = true;
      this.group.add(post);
    }

    // Diagonal cross-braces on outer West & South tower sides
    const addBrace = (a: THREE.Vector3, b: THREE.Vector3) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, dir.length(), 6), chromeMat);
      brace.position.addVectors(a, b).multiplyScalar(0.5);
      brace.quaternion.setFromUnitVectors(UP, dir.normalize());
      this.group.add(brace);
    };
    for (let lvl = 0; lvl < 3; lvl++) {
      const ya = this.y0 + lvl * 2.8;
      const yb = ya + 2.8;
      addBrace(new THREE.Vector3(TOWER_MIN_X, ya, TOWER_MIN_Z), new THREE.Vector3(TOWER_MIN_X, yb, TOWER_MAX_Z));
      addBrace(new THREE.Vector3(TOWER_MIN_X, ya, TOWER_MAX_Z), new THREE.Vector3(TOWER_MIN_X, yb, TOWER_MIN_Z));
    }

    // === 3 WALKABLE NORTH↔SOUTH SWITCHBACK FLIGHTS (y0 → +2.83 → +5.67 → +8.50) ===
    const h1 = this.y0 + TOP_H / 3;
    const h2 = this.y0 + (TOP_H * 2) / 3;
    const hTop = this.y0 + TOP_H;

    // Landings (thin 0.16m slabs so vertical clearance stays generous)
    addSolidBox(TOWER_MIN_X, TOWER_MAX_X, h1 - 0.16, h1, -8.6, -7.8, teakMat); // North Landing 1
    addSolidBox(TOWER_MIN_X, TOWER_MAX_X, h2 - 0.16, h2, -6.2, -5.4, teakMat); // South Landing 2
    addSolidBox(TOWER_MIN_X, TOWER_MAX_X, hTop - 0.18, hTop, -8.6, -7.2, teakMat); // Top Sky Launch Deck

    const buildFlightZ = (
      minX: number,
      maxX: number,
      zStart: number,
      zEnd: number,
      yStart: number,
      yEnd: number
    ) => {
      const steps = 12;
      const dz = (zEnd - zStart) / steps;
      const dy = (yEnd - yStart) / steps;
      const stepW = maxX - minX;
      for (let i = 0; i < steps; i++) {
        const sz = zStart + dz * (i + 0.5);
        const sy = yStart + dy * (i + 0.5);
        const tread = new THREE.Mesh(
          new THREE.BoxGeometry(stepW, 0.08, Math.abs(dz) + 0.04),
          teakMat
        );
        tread.position.set((minX + maxX) * 0.5, sy - 0.04, sz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        this.group.add(tread);
      }
      // Side stringer rails & handrails
      for (const sx of [minX + 0.03, maxX - 0.03]) {
        const bot = new THREE.Vector3(sx, yStart, zStart);
        const top = new THREE.Vector3(sx, yEnd, zEnd);
        const stringerDir = new THREE.Vector3().subVectors(top, bot);
        const sMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, stringerDir.length(), 8),
          steelMat
        );
        sMesh.position.addVectors(bot, top).multiplyScalar(0.5);
        sMesh.quaternion.setFromUnitVectors(UP, stringerDir.clone().normalize());
        this.group.add(sMesh);

        const railBot = bot.clone().add(new THREE.Vector3(0, 0.92, 0));
        const railTop = top.clone().add(new THREE.Vector3(0, 0.92, 0));
        const rMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, stringerDir.length(), 8),
          chromeMat
        );
        rMesh.position.addVectors(railBot, railTop).multiplyScalar(0.5);
        rMesh.quaternion.setFromUnitVectors(UP, stringerDir.clone().normalize());
        this.group.add(rMesh);
      }

      const zMin = Math.min(zStart, zEnd);
      const zMax = Math.max(zStart, zEnd);
      this.ramps.push({
        minX,
        maxX,
        minZ: zMin,
        maxZ: zMax,
        yAtMinZ: zStart < zEnd ? yStart : yEnd,
        yAtMaxZ: zStart < zEnd ? yEnd : yStart,
        active: true,
        surface: 'wood',
      });
    };

    // Flight 1: East lane going North (y0 → h1)
    buildFlightZ(-13.6, -12.48, -6.1, -7.8, this.y0, h1);
    // Flight 2: West lane going South (h1 → h2)
    buildFlightZ(-14.92, -13.8, -7.8, -6.2, h1, h2);
    // Flight 3: East lane going North (h2 → hTop)
    buildFlightZ(-13.6, -12.48, -6.2, -7.25, h2, hTop);

    // Top Launch Deck clear glass safety guardrails (open at slide mouth X ∈ [-14.0, -12.8] on North edge!)
    addSolidBox(TOWER_MIN_X, TOWER_MIN_X + 0.08, hTop, hTop + 1.15, -8.6, -7.2, glassMat, true);
    addSolidBox(TOWER_MAX_X - 0.08, TOWER_MAX_X, hTop, hTop + 1.15, -8.6, -7.2, glassMat, true);
    addSolidBox(TOWER_MIN_X, -13.65, hTop, hTop + 1.15, -7.28, -7.2, glassMat, true);
    addSolidBox(TOWER_MIN_X, -14.05, hTop, hTop + 1.15, -8.6, -8.52, glassMat, true);
    addSolidBox(-12.75, TOWER_MAX_X, hTop, hTop + 1.15, -8.6, -8.52, glassMat, true);

    // Tropical slatted teak shade pergola roof over launch deck (y0 + 10.9)
    addSolidBox(TOWER_MIN_X - 0.25, TOWER_MAX_X + 0.25, hTop + 2.35, hTop + 2.5, TOWER_MIN_Z - 0.25, TOWER_MAX_Z + 0.25, steelMat, false);
    for (let i = 0; i < 8; i++) {
      const sz = TOWER_MIN_Z - 0.1 + i * 0.44;
      addSolidBox(TOWER_MIN_X - 0.18, TOWER_MAX_X + 0.18, hTop + 2.5, hTop + 2.6, sz, sz + 0.16, teakMat, false);
    }

    // Stainless water-curtain spray bar pouring into top slide mouth + green GO! signal beacon
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.35, 10), chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(-13.4, hTop + 1.35, -8.68);
    this.group.add(bar);
    for (const sx of [-13.92, -12.88]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.35, 8), chromeMat);
      st.position.set(sx, hTop + 0.68, -8.68);
      this.group.add(st);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), this.beaconMat);
    beacon.position.set(-12.88, hTop + 1.56, -8.68);
    this.group.add(beacon);

    // Overhead illuminated sky sign facing South-East toward rooftop pool deck
    const topSignTex = createSignTexture('MERIDIAN PLUNGE', '#0d2633', '#69f7ff', '#ff705c', 512, 112);
    const topSignBack = new THREE.Mesh(new RoundedBoxGeometry(2.65, 0.62, 0.08, 2, 0.02), steelMat);
    topSignBack.position.set(-13.7, hTop + 2.15, TOWER_MAX_Z + 0.16);
    this.group.add(topSignBack);
    const topSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.54),
      new THREE.MeshBasicMaterial({ map: topSignTex })
    );
    topSign.position.set(-13.7, hTop + 2.15, TOWER_MAX_Z + 0.21);
    this.group.add(topSign);
    // Also mirror on East face so it reads clearly right from the hot tub & pool!
    const eastSignBack = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.62, 2.75, 2, 0.02), steelMat);
    eastSignBack.position.set(TOWER_MAX_X + 0.16, hTop + 2.15, -7.0);
    this.group.add(eastSignBack);
    const eastSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.62, 0.56),
      new THREE.MeshBasicMaterial({ map: topSignTex })
    );
    eastSign.position.set(TOWER_MAX_X + 0.21, hTop + 2.15, -7.0);
    eastSign.rotation.y = Math.PI / 2;
    this.group.add(eastSign);

    // Ground-level Welcome Arch Sign at South-East tower entry
    const welcomeTex = createSignTexture('GIANT WATERSLIDE', '#0d2633', '#ffe39c', '#3de3f2', 512, 112);
    const wFrame = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.58, 2.35, 2, 0.02), steelMat);
    wFrame.position.set(TOWER_MAX_X + 0.12, this.y0 + 2.75, -6.9);
    this.group.add(wFrame);
    const wSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.48),
      new THREE.MeshBasicMaterial({ map: welcomeTex })
    );
    wSign.position.set(TOWER_MAX_X + 0.17, this.y0 + 2.75, -6.9);
    wSign.rotation.y = Math.PI / 2;
    this.group.add(wSign);
  }

  private buildStructuralSupports(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#2f3d4f',
      metalness: 0.8,
      roughness: 0.3,
    });
    const travertineMat = new THREE.MeshStandardMaterial({
      color: '#efe7d8',
      roughness: 0.44,
    });

    // Central giant helix support mast at (-12.3, y0..y0+8.35, -12.6)
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.22, 16), travertineMat);
    plinth.position.set(HELIX_X, this.y0 + 0.11, HELIX_Z);
    this.group.add(plinth);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 8.45, 18), steelMat);
    mast.position.set(HELIX_X, this.y0 + 4.22, HELIX_Z);
    mast.castShadow = true;
    this.group.add(mast);

    this.colliders.push({
      id: 'waterslide-mast-plinth',
      minX: HELIX_X - 0.52,
      maxX: HELIX_X + 0.52,
      minY: this.y0,
      maxY: this.y0 + 8.5,
      minZ: HELIX_Z - 0.52,
      maxZ: HELIX_Z + 0.52,
      active: true,
      surface: 'marble',
    });

    // Cantilevered radial steel arms tying the central mast strictly underneath outer flume belly!
    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const bR = new THREE.Vector3();
    const bU = new THREE.Vector3();
    for (let k = 0; k < 12; k++) {
      const s = THREE.MathUtils.lerp(0.11, 0.84, k / 11);
      this.getFrameAt(s, p, T, bR, bU);
      const attach = p.clone().addScaledVector(bU, -0.18);
      const hub = new THREE.Vector3(HELIX_X, attach.y - 0.34, HELIX_Z);
      const dir = new THREE.Vector3().subVectors(attach, hub);
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.082, dir.length(), 10),
        steelMat
      );
      arm.position.addVectors(hub, attach).multiplyScalar(0.5);
      arm.quaternion.setFromUnitVectors(UP, dir.normalize());
      arm.castShadow = true;
      this.group.add(arm);
    }

    // Grounded support pier under launch bridge & under East straightaway (cleanly West of pool coping!)
    const addPier = (x: number, z: number, topY: number, collide = false) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 12), travertineMat);
      foot.position.set(x, this.y0 + 0.07, z);
      this.group.add(foot);
      const h = Math.max(0.2, topY - this.y0 - 0.08);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, h, 12), steelMat);
      post.position.set(x, this.y0 + 0.08 + h * 0.5, z);
      post.castShadow = true;
      this.group.add(post);
      if (collide) {
        this.colliders.push({
          minX: x - 0.28,
          maxX: x + 0.28,
          minY: this.y0,
          maxY: topY,
          minZ: z - 0.28,
          maxZ: z + 0.28,
          active: true,
          surface: 'marble',
        });
      }
    };
    addPier(-12.95, -9.6, this.y0 + 8.15, true);
    addPier(-9.35, -10.35, this.y0 + 0.9, true);
  }

  private buildExitWaterfallAndFoam(): void {
    // Curved translucent waterfall sheet arcing cleanly from lip (-6.8, y0+0.96, -10.4) into pool surface!
    const fallCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.88, this.y0 + 0.96, -10.4),
      new THREE.Vector3(-6.35, this.y0 + 0.88, -10.4),
      new THREE.Vector3(-5.98, this.y0 + 0.64, -10.4),
      new THREE.Vector3(EXIT_WATER_X, this.y0 + POOL_WATER_OFFSET, EXIT_WATER_Z),
    ]);
    const wPos: number[] = [];
    const wUv: number[] = [];
    const wIdx: number[] = [];
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = fallCurve.getPointAt(t);
      const halfW = 0.48 + t * 0.14;
      wPos.push(pt.x, pt.y, pt.z - halfW, pt.x, pt.y, pt.z + halfW);
      wUv.push(0, t, 1, t);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      wIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const fallGeo = new THREE.BufferGeometry();
    fallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    fallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    fallGeo.setIndex(wIdx);
    fallGeo.computeVertexNormals();

    const fallMesh = new THREE.Mesh(
      fallGeo,
      new THREE.MeshBasicMaterial({
        map: this.waterfallTex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    fallMesh.renderOrder = 4;
    this.group.add(fallMesh);

    // 2 Constantly pulsing white splash foam rings right where waterfall hits pool!
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.72, 24),
        new THREE.MeshBasicMaterial({
          color: '#edfcff',
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(EXIT_WATER_X + 0.12, this.y0 + POOL_WATER_OFFSET + 0.025, EXIT_WATER_Z);
      ring.renderOrder = 4;
      this.group.add(ring);
      this.exitFoamRings.push(ring);
    }
  }

  private buildRideTube(): void {
    const tubeMat = new THREE.MeshPhysicalMaterial({
      map: createTubeStripeTexture(),
      roughness: 0.22,
      clearcoat: 0.75,
    });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.145, 16, 28), tubeMat);
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 0.15;
    torus.castShadow = true;
    this.rideTubeGroup.add(torus);

    const handleMat = new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.65 });
    for (const s of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 8, 14, Math.PI), handleMat);
      handle.position.set(s * 0.44, 0.28, 0);
      handle.rotation.z = s * -0.4;
      this.rideTubeGroup.add(handle);
    }

    this.rideTubeGroup.visible = false;
    this.group.add(this.rideTubeGroup);
  }

  private buildSplashParticles(): void {
    const dropGeo = new THREE.SphereGeometry(0.075, 8, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: '#ecfdff',
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      this.group.add(m);
      this.splashDrops.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, active: false });
    }

    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#f2feff',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.58, 28), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      ring.renderOrder = 5;
      this.group.add(ring);
      this.foamRings.push({ mesh: ring, mat, life: 0, maxLife: 1.4, active: false });
    }
  }

  private triggerSplashBurst(x: number, z: number): void {
    const waterY = this.y0 + POOL_WATER_OFFSET + 0.06;
    for (let i = 0; i < this.splashDrops.length; i++) {
      const d = this.splashDrops[i];
      const angle = (i / this.splashDrops.length) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.6 + Math.random() * 3.1;
      d.vx = Math.cos(angle) * spd;
      d.vz = Math.sin(angle) * spd;
      d.vy = 2.6 + Math.random() * 2.8;
      d.life = 0;
      d.maxLife = 0.85 + Math.random() * 0.55;
      d.active = true;
      d.mesh.position.set(x, waterY, z);
      const sc = 0.75 + Math.random() * 1.1;
      d.mesh.scale.set(sc, sc, sc);
      d.mesh.visible = true;
    }

    this.foamRings.forEach((r, idx) => {
      r.active = true;
      r.life = -idx * 0.16;
      r.maxLife = 1.35 + idx * 0.2;
      r.mesh.position.set(x, this.y0 + POOL_WATER_OFFSET + 0.03 + idx * 0.008, z);
      r.mesh.scale.set(0.4, 0.4, 1);
      r.mesh.visible = true;
      r.mat.opacity = 0.82;
    });
  }

  private registerInteractables(): void {
    this.interactables.push({
      id: 'waterslide-base',
      label: () => 'Ride Giant Waterslide (Quick Climb)',
      position: new THREE.Vector3(-11.8, this.y0 + 1.35, -6.5),
      radius: 3.3,
      onInteract: () => this.callbacks.onStartRide(),
    });
    this.interactables.push({
      id: 'waterslide-top',
      label: () => 'Drop In & Ride Waterslide!',
      position: new THREE.Vector3(-13.4, this.y0 + TOP_H + 1.25, -8.2),
      radius: 2.9,
      onInteract: () => this.callbacks.onStartRide(),
    });
  }

  public startRide(): void {
    this.phase = 'launch';
    this.s = 0;
    this.speed = 3.2;
    this.peakSpeed = 3.2;
    this.lateral = 0;
    this.phaseTimer = 0.55;
    this.underwaterAlpha = 0;
    this.currentBankAngle = 0;
    this.rideTubeGroup.visible = true;
    const p = new THREE.Vector3();
    this.curve.getPointAt(0, p);
    this.currentRiderPos.copy(p);
    this.rideTubeGroup.position.copy(p);
  }

  public stopRide(): void {
    this.phase = 'idle';
    this.underwaterAlpha = 0;
    this.rideTubeGroup.visible = false;
    this.sound.updateSlideRide(false, 0);
  }

  public cycleCamera(): SlideCamMode {
    this.camMode = this.camMode === 'first' ? 'chase' : 'first';
    return this.camMode;
  }

  public setCameraMode(mode: SlideCamMode): void {
    this.camMode = mode;
  }

  public getPhase(): SlideRidePhase {
    return this.phase;
  }

  public getRiderPosition(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.currentRiderPos);
  }

  public getExitPose(): { pos: THREE.Vector3; yaw: number } {
    return {
      pos: new THREE.Vector3(-0.3, this.y0, -6.1),
      yaw: 0.72,
    };
  }

  public getHudState(): SlideHudState {
    let statusText = 'Hold W/Shift to tuck & boost!';
    if (this.phase === 'launch') statusText = 'Dropping in!';
    else if (this.phase === 'sliding') statusText = 'Carve walls with A / D • Hold W/Shift!';
    else if (this.phase === 'airborne') statusText = 'AIRTIME!! Brace for splashdown!';
    else if (this.phase === 'splashdown') statusText = 'SPLASHDOWN in the Rooftop Sky Pool!';

    const prog =
      this.phase === 'airborne' || this.phase === 'splashdown'
        ? 100
        : Math.round(THREE.MathUtils.clamp(this.s, 0, 1) * 100);

    return {
      active: this.phase !== 'idle',
      phase: this.phase,
      camMode: this.camMode,
      speedMph: Math.round(this.speed * 2.237),
      progressPct: prog,
      underwaterAlpha: this.underwaterAlpha,
      statusText,
    };
  }

  public update(dt: number, elapsed: number, input: SlideRideInput, riding: boolean): void {
    const safeDt = Math.max(0, Math.min(dt, 0.05));

    // Always animate flowing water textures, pulsing exit foam rings & beacon
    this.waterFlowTex.offset.y -= safeDt * 2.8;
    this.waterfallTex.offset.y -= safeDt * 2.4;
    this.beaconMat.emissiveIntensity = 0.85 + Math.sin(elapsed * 5.2) * 0.4;

    this.exitFoamRings.forEach((ring, idx) => {
      const cycle = ((elapsed * 0.85 + idx * 0.5) % 1);
      const sc = 0.55 + cycle * 1.45;
      ring.scale.set(sc, sc, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.58;
    });

    // Update splashdown water droplets & foam rings even after ride finishes
    for (const d of this.splashDrops) {
      if (!d.active) continue;
      d.life += safeDt;
      if (d.life >= d.maxLife) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 11.5 * safeDt;
      d.mesh.position.x += d.vx * safeDt;
      d.mesh.position.y += d.vy * safeDt;
      d.mesh.position.z += d.vz * safeDt;
      if (d.mesh.position.y < this.y0 + POOL_WATER_OFFSET) {
        d.active = false;
        d.mesh.visible = false;
      }
    }

    for (const r of this.foamRings) {
      if (!r.active) continue;
      r.life += safeDt;
      if (r.life < 0) {
        r.mesh.visible = false;
        continue;
      }
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      const t = r.life / r.maxLife;
      const sc = 0.5 + t * 3.4;
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = (1 - t) * 0.78;
    }

    if (!riding || this.phase === 'idle') {
      return;
    }

    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const bR = new THREE.Vector3();
    const bU = new THREE.Vector3();

    if (this.phase === 'launch') {
      this.phaseTimer -= safeDt;
      const u = 1 - Math.max(0, this.phaseTimer / 0.55);
      this.s = u * 0.035;
      this.speed = THREE.MathUtils.lerp(3.0, 6.8, u);
      this.peakSpeed = Math.max(this.peakSpeed, this.speed);
      this.updateTubeTransform(p, T, bR, bU);
      this.sound.updateSlideRide(true, 0.25);
      if (this.phaseTimer <= 0) {
        this.phase = 'sliding';
      }
    } else if (this.phase === 'sliding') {
      this.curve.getTangentAt(THREE.MathUtils.clamp(this.s, 0, 1), T).normalize();
      const slopeAccel = Math.max(2.2, -T.y * 15.5) * (input.tuck ? 1.24 : 1.0);
      const drag = 0.038 * this.speed * this.speed;
      this.speed = THREE.MathUtils.clamp(
        this.speed + (slopeAccel - drag) * safeDt,
        6.5,
        input.tuck ? 14.5 : 12.2
      );
      this.peakSpeed = Math.max(this.peakSpeed, this.speed);
      this.s += (this.speed * safeDt) / this.totalLength;

      // Interactive wall carving + gentle centrifugal push on spiral curves
      const curvePush = this.getBankAngleAt(this.s) > 0.12 ? 0.07 : 0;
      const targetLat = THREE.MathUtils.clamp(input.lean * 0.3 + curvePush, -0.32, 0.32);
      this.lateral = THREE.MathUtils.lerp(this.lateral, targetLat, Math.min(1, safeDt * 7.5));

      this.sound.updateSlideRide(true, (this.speed - 5) / 9);

      if (this.s >= 1.0) {
        this.s = 1.0;
        const exitPt = this.curve.getPointAt(1.0);
        const exitTan = this.curve.getTangentAt(1.0).normalize();
        this.airbornePos.copy(exitPt).add(new THREE.Vector3(0, 0.12, 0));
        this.airborneVel
          .copy(exitTan)
          .multiplyScalar(Math.min(9.4, this.speed * 0.72))
          .add(new THREE.Vector3(0, 1.35, 0));
        this.phase = 'airborne';
        this.sound.updateSlideRide(true, 0.2);
      } else {
        this.updateTubeTransform(p, T, bR, bU);
      }
    } else if (this.phase === 'airborne') {
      this.airborneVel.y -= 13.5 * safeDt;
      this.airbornePos.addScaledVector(this.airborneVel, safeDt);
      // Keep max-boost riders cleanly inside the swimming pool East edge (+1.8 max)
      this.airbornePos.x = Math.min(0.8, this.airbornePos.x);
      this.currentRiderPos.copy(this.airbornePos);
      this.rideTubeGroup.position.copy(this.airbornePos);
      this.rideTubeGroup.rotation.set(-0.18, Math.atan2(this.airborneVel.x, this.airborneVel.z), 0);
      this.currentBankAngle = THREE.MathUtils.lerp(this.currentBankAngle, 0, Math.min(1, safeDt * 8));

      if (this.airbornePos.y <= this.y0 + POOL_WATER_OFFSET + 0.04) {
        this.airbornePos.y = this.y0 + POOL_WATER_OFFSET + 0.04;
        this.splashStartPos.copy(this.airbornePos);
        this.splashVelX = this.airborneVel.x * 0.45;
        this.splashVelZ = this.airborneVel.z * 0.45;
        this.splashElapsed = 0;
        this.phaseTimer = 1.65;
        this.phase = 'splashdown';
        this.triggerSplashBurst(this.airbornePos.x, this.airbornePos.z);
        this.sound.playWaterSplash();
        this.sound.updateSlideRide(false, 0);
        this.callbacks.onSplashdown(Math.round(this.peakSpeed * 2.237));
      }
    } else if (this.phase === 'splashdown') {
      this.splashElapsed += safeDt;
      this.phaseTimer -= safeDt;
      const dragDecay = Math.exp(-4.2 * safeDt);
      this.splashVelX *= dragDecay;
      this.splashVelZ *= dragDecay;
      this.splashStartPos.x = THREE.MathUtils.clamp(
        this.splashStartPos.x + this.splashVelX * safeDt,
        -7.2,
        1.1
      );
      this.splashStartPos.z = THREE.MathUtils.clamp(
        this.splashStartPos.z + this.splashVelZ * safeDt,
        -12.4,
        -8.4
      );
      this.speed *= Math.exp(-3.5 * safeDt);

      let waterY = this.y0 + POOL_WATER_OFFSET + 0.1;
      if (this.splashElapsed < 0.55) {
        const dip = Math.sin((this.splashElapsed / 0.55) * Math.PI);
        waterY -= dip * 0.52;
        this.underwaterAlpha = dip * 0.85;
      } else {
        waterY = this.y0 + POOL_WATER_OFFSET + 0.1 + Math.sin(this.splashElapsed * 6) * 0.05;
        this.underwaterAlpha = THREE.MathUtils.lerp(this.underwaterAlpha, 0, Math.min(1, safeDt * 10));
      }

      this.currentRiderPos.set(this.splashStartPos.x, waterY, this.splashStartPos.z);
      this.rideTubeGroup.position.set(
        this.splashStartPos.x,
        this.y0 + POOL_WATER_OFFSET + 0.02 + Math.sin(this.splashElapsed * 5.5) * 0.03,
        this.splashStartPos.z
      );
      this.rideTubeGroup.rotation.set(0, 0.35, Math.sin(this.splashElapsed * 4) * 0.04);
      this.currentBankAngle = 0;

      if (this.phaseTimer <= 0) {
        this.phase = 'idle';
        this.underwaterAlpha = 0;
        this.rideTubeGroup.visible = false;
        this.callbacks.onFinishRide();
      }
    }
  }

  private updateTubeTransform(
    p: THREE.Vector3,
    T: THREE.Vector3,
    bR: THREE.Vector3,
    bU: THREE.Vector3
  ): void {
    const { bank } = this.getFrameAt(this.s, p, T, bR, bU);
    this.currentBankAngle = bank;
    const climbY = this.lateral * this.lateral * 0.52;
    this.currentRiderPos
      .copy(p)
      .addScaledVector(bR, this.lateral)
      .addScaledVector(bU, climbY + 0.05);

    this.rideTubeGroup.position.copy(this.currentRiderPos);
    // Orient tube smoothly along flume basis
    const mat = new THREE.Matrix4().makeBasis(bR, bU, T);
    this.rideTubeGroup.quaternion.setFromRotationMatrix(mat);
  }

  public getCameraPose(
    outPos: THREE.Vector3,
    outLookAt: THREE.Vector3
  ): { roll: number } {
    if (this.phase === 'airborne') {
      if (this.camMode === 'chase') {
        outPos.copy(this.airbornePos).add(new THREE.Vector3(-2.6, 1.45, 2.2));
        outLookAt.copy(this.airbornePos).add(new THREE.Vector3(0.8, -0.25, 0));
        return { roll: 0 };
      }
      outPos.copy(this.airbornePos).add(new THREE.Vector3(0, 0.72, 0));
      outLookAt.copy(this.airbornePos).addScaledVector(this.airborneVel, 0.35);
      return { roll: 0 };
    }

    if (this.phase === 'splashdown') {
      if (this.camMode === 'chase') {
        outPos.set(
          this.currentRiderPos.x - 2.6,
          Math.max(this.y0 + 1.35, this.y0 + 1.8),
          this.currentRiderPos.z + 2.8
        );
        outLookAt.copy(this.currentRiderPos);
        return { roll: 0 };
      }
      outPos.set(this.currentRiderPos.x, this.currentRiderPos.y + 0.45, this.currentRiderPos.z);
      outLookAt.set(this.currentRiderPos.x + 2.8, this.y0 + POOL_WATER_OFFSET + 0.55, this.currentRiderPos.z);
      return { roll: 0 };
    }

    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const bR = new THREE.Vector3();
    const bU = new THREE.Vector3();
    this.getFrameAt(this.s, p, T, bR, bU);

    if (this.camMode === 'chase') {
      const sBack = Math.max(0, this.s - 0.085);
      const bp = new THREE.Vector3();
      const bT = new THREE.Vector3();
      const bbR = new THREE.Vector3();
      const bbU = new THREE.Vector3();
      this.getFrameAt(sBack, bp, bT, bbR, bbU);
      outPos.copy(bp).addScaledVector(bbU, 1.48).addScaledVector(bT, -0.5);
      outPos.y = Math.max(this.y0 + 1.0, outPos.y);
      outLookAt.copy(this.currentRiderPos).addScaledVector(T, 1.25);
      return { roll: 0 };
    }

    // 1st-person exhilarating seated POV inside banked trough!
    const aheadS = Math.min(1, this.s + 0.055);
    const aheadPt = this.curve.getPointAt(aheadS);
    outPos.copy(this.currentRiderPos).addScaledVector(bU, 0.78);
    outLookAt.copy(aheadPt).addScaledVector(bU, 0.36);
    const roll = this.currentBankAngle * 0.62 - this.lateral * 0.55;
    return { roll };
  }
}
