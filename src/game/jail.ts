import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable, SurfaceType } from './types';
import { SoundEngine } from './audio';
import { createRealisticStandingPerson } from './humans';
import {
  createBuildingFacadeTextures,
  createGlowSpriteTexture,
  createSignTexture,
} from './textures';

export interface JailCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onStartVentCrawl: () => void;
  onCellGateUnlocked?: () => void;
}

interface AutoSlidingDoor {
  doorL: THREE.Mesh;
  doorR: THREE.Mesh;
  collider: AABBCollider;
  baseL: number;
  baseR: number;
  centerX: number;
  centerZ: number;
  openAmount: number;
  wasOpen: boolean;
}

function createCinderblockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5f656e';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const bh = 512 / rows;
  const bw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col <= cols; col++) {
      const shade = 126 + (((r * 31 + col * 17) & 7) - 3) * 4;
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
      ctx.fillRect(col * bw + offset + 3, r * bh + 3, bw - 6, bh - 6);

      // Subtle concrete speckle
      ctx.fillStyle = 'rgba(20,24,30,0.06)';
      for (let s = 0; s < 14; s++) {
        const sx = col * bw + offset + 6 + ((s * 37 + r * 13) % (bw - 12));
        const sy = r * bh + 6 + ((s * 19 + col * 29) % (bh - 12));
        ctx.fillRect(sx, sy, 3, 2);
      }
    }
  }

  // Lower baseboard grime band
  const grime = ctx.createLinearGradient(0, 380, 0, 512);
  grime.addColorStop(0, 'rgba(35,40,46,0)');
  grime.addColorStop(1, 'rgba(28,32,38,0.42)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 380, 512, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return tex;
}

function createTerrazzoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#bcc2c9';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(85,95,108,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);
  ctx.strokeRect(129, 1, 126, 126);
  ctx.strokeRect(1, 129, 126, 126);
  ctx.strokeRect(129, 129, 126, 126);
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const sz = 1.6 + rand() * 2.2;
    ctx.fillStyle = i % 3 === 0 ? '#8c949e' : i % 3 === 1 ? '#d8dde3' : '#586270';
    ctx.fillRect(x, y, sz, sz);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 7);
  return tex;
}

function createMugshotChartTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7edf3';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#14294f';
  ctx.fillRect(0, 0, 256, 62);
  ctx.fillStyle = '#f0c26b';
  ctx.font = '800 24px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA PD', 128, 30);
  ctx.fillStyle = '#e8eef5';
  ctx.font = '700 13px -apple-system, sans-serif';
  ctx.fillText('BOOKING HEIGHT CHART', 128, 50);

  const heights = [`6'6"`, `6'4"`, `6'2"`, `6'0"`, `5'10"`, `5'8"`, `5'6"`, `5'4"`, `5'2"`, `5'0"`];
  heights.forEach((label, idx) => {
    const y = 92 + idx * 40;
    ctx.strokeStyle = idx % 2 === 0 ? '#1b2638' : '#738296';
    ctx.lineWidth = idx % 2 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    ctx.fillStyle = '#1b2638';
    ctx.font = '800 16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, 12, y - 6);
    ctx.textAlign = 'right';
    ctx.fillText(label, 244, y - 6);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBayPosterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 190);
  sky.addColorStop(0, '#1f5ea8');
  sky.addColorStop(0.65, '#f0a66e');
  sky.addColorStop(1, '#f7d494');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 190);
  ctx.fillStyle = '#146285';
  ctx.fillRect(0, 190, 256, 130);
  ctx.fillStyle = '#fff6de';
  ctx.beginPath();
  ctx.arc(128, 178, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0e1d36';
  ctx.fillRect(28, 128, 22, 62);
  ctx.fillRect(58, 96, 26, 94);
  ctx.fillRect(172, 114, 24, 76);
  ctx.fillRect(202, 136, 28, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA BAY', 128, 248);
  ctx.font = '700 13px -apple-system, sans-serif';
  ctx.fillStyle = '#ffe59c';
  ctx.fillText('ESCAPE THE ORDINARY', 128, 276);
  ctx.strokeStyle = '#efe9dc';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 310);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChalkTallyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(235, 238, 242, 0.72)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let g = 0; g < 3; g++) {
    const ox = 24 + g * 74;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(ox + i * 11, 32 + (i % 2) * 3);
      ctx.lineTo(ox + i * 11 - 2, 86 - (i % 2) * 4);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(ox - 6, 72);
    ctx.lineTo(ox + 42, 42);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPrecinctCrestTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f203d';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#e2ba58';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 176);

  // Shield on left
  ctx.save();
  ctx.translate(82, 96);
  ctx.fillStyle = '#1b386b';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(40, -32);
  ctx.lineTo(34, 18);
  ctx.lineTo(0, 52);
  ctx.lineTo(-34, 18);
  ctx.lineTo(-40, -32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8bf55';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#f5cf6b';
  ctx.font = '900 28px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, -2);
  ctx.restore();

  ctx.fillStyle = '#f7e4b2';
  ctx.font = '900 34px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AURELIA POLICE DEPT', 140, 82);
  ctx.fillStyle = '#9ec5ff';
  ctx.font = '700 20px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('PRECINCT 1  •  PROTECT & SERVE', 142, 124);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PolicePrecinctBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly emissiveMats: THREE.MeshStandardMaterial[] = [];

  public readonly precinctBounds = {
    minX: -61.0,
    maxX: -43.0,
    minZ: 102.0,
    maxZ: 124.0,
  };
  public readonly cellSpawnPos = new THREE.Vector3(-57.3, 0.04, 121.0);
  public readonly cellSpawnYaw = 0; // faces North (-Z) toward iron bars
  public readonly ventCrawlStart = new THREE.Vector3(-59.75, 0.92, 119.6);
  public readonly ventCrawlEnd = new THREE.Vector3(-62.55, 0.92, 119.6);
  public readonly alleyExitPos = new THREE.Vector3(-62.75, 0.04, 119.6);
  public readonly alleyExitYaw = 0; // looking North toward Midtown Blvd!

  public hasLockpick = false;
  public hasVentTool = false;
  public cellGateUnlocked = false;
  public ventOpen = false;

  private readonly sound: SoundEngine;
  private readonly callbacks: JailCallbacks;
  private readonly autoDoors: AutoSlidingDoor[] = [];
  private readonly pooledLight: THREE.PointLight;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly globeMats: THREE.MeshBasicMaterial[] = [];
  private readonly officerHeads: {
    head: THREE.Object3D;
    baseX: number;
    baseZ: number;
    phase: number;
    role: 'sergeant' | 'guard';
    setAction?: (action: string) => void;
  }[] = [];

  private cellGateGroup!: THREE.Group;
  private cellGateCollider!: AABBCollider;
  private cellGateOpenAmount = 0;
  private cellLockLedMat!: THREE.MeshBasicMaterial;
  private switchLedMat!: THREE.MeshBasicMaterial;
  private lockpickMesh!: THREE.Mesh;
  private spoonMesh!: THREE.Mesh;
  private ventGrateGroup!: THREE.Group;
  private exteriorLouver!: THREE.Mesh;
  private ventGlowMat!: THREE.MeshBasicMaterial;
  private towerMat!: THREE.MeshStandardMaterial;

  constructor(sound: SoundEngine, callbacks: JailCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.pooledLight = new THREE.PointLight('#dde9ff', 1.4, 16, 1.5);
    this.pooledLight.position.set(-52, 3.8, 108);
    this.group.add(this.pooledLight);

    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#2b7fff' });

    this.buildShellAndTower();
    this.buildLobbyAndCellblock();
    this.buildHoldingCells();
    this.buildInteractables();
  }

  private addSolid(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    surface: SurfaceType = 'marble',
    id?: string
  ): AABBCollider {
    const col: AABBCollider = {
      id,
      minX,
      maxX,
      minY,
      maxY,
      minZ,
      maxZ,
      active: true,
      surface,
    };
    this.colliders.push(col);
    return col;
  }

  private buildShellAndTower(): void {
    const limestoneMat = new THREE.MeshStandardMaterial({
      color: '#cfd5dc',
      roughness: 0.72,
      metalness: 0.05,
    });
    const navyTrimMat = new THREE.MeshStandardMaterial({
      color: '#172b4f',
      roughness: 0.42,
      metalness: 0.35,
    });
    const blockTex = createCinderblockTexture();
    const cinderMat = new THREE.MeshStandardMaterial({
      map: blockTex,
      roughness: 0.88,
      metalness: 0.05,
    });
    const terrazzoMat = new THREE.MeshStandardMaterial({
      map: createTerrazzoTexture(),
      roughness: 0.38,
      metalness: 0.08,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#dfe3e8',
      roughness: 0.85,
    });

    // Terrazzo floor slab slightly above sidewalk (y = 0.02) for zero z-fighting!
    const floor = new THREE.Mesh(new THREE.BoxGeometry(17.92, 0.04, 21.92), terrazzoMat);
    floor.position.set(-52, 0.0, 113);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Interior ceiling at y = 4.42
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(17.92, 0.16, 21.92), ceilingMat);
    ceil.position.set(-52, 4.44, 113);
    this.group.add(ceil);

    // Exterior ground-floor walls (thickness 0.36m, height 4.5m)
    const addWall = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z0: number,
      z1: number,
      mat: THREE.Material,
      id?: string
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return this.addSolid(x0, x1, y0, y1, z0, z1, 'marble', id);
    };

    // East & South walls
    addWall(-43.36, -43.0, 0, 4.5, 102.0, 124.0, limestoneMat);
    addWall(-61.0, -43.0, 0, 4.5, 123.64, 124.0, cinderMat);

    // West wall with physical cutout for loose Cell #1 air vent (Z ∈ [118.95, 120.25], Y ∈ [0.1, 1.55])
    addWall(-61.0, -60.64, 0, 4.5, 102.0, 118.95, limestoneMat);
    addWall(-61.0, -60.64, 0, 4.5, 120.25, 124.0, limestoneMat);
    addWall(-61.0, -60.64, 1.55, 4.5, 118.95, 120.25, limestoneMat);
    addWall(-61.0, -60.64, 0, 0.25, 118.95, 120.25, cinderMat);
    // Cinderblock interior liner for Cell #1 (Z ∈ [118.0, 123.64]) around the vent opening
    // Continuous wall-space UVs keep brick courses & baseboard grime unbroken around the cutout
    const addLiner = (y0: number, y1: number, z0: number, z1: number) => {
      const geo = new THREE.BoxGeometry(0.02, y1 - y0, z1 - z0);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const yc = (y0 + y1) / 2;
      const zc = (z0 + z1) / 2;
      for (let i = 0; i < pos.count; i++) {
        const wy = yc + pos.getY(i);
        const wz = zc + pos.getZ(i);
        uv.setXY(i, (wz - 118.0) / 5.64, wy / 4.4);
      }
      uv.needsUpdate = true;
      const m = new THREE.Mesh(geo, cinderMat);
      m.position.set(-60.63, yc, zc);
      m.receiveShadow = true;
      this.group.add(m);
    };
    addLiner(0, 4.4, 118.0, 118.95);
    addLiner(0, 4.4, 120.25, 123.64);
    addLiner(1.55, 4.4, 118.95, 120.25);
    addLiner(0, 0.25, 118.95, 120.25);
    // Solid blocker inside vent mouth so you must press E to unscrew & crawl
    this.addSolid(-61.05, -60.6, 0, 1.55, 118.95, 120.25, 'marble', 'precinct-vent-blocker');

    // North facade (Z = 102.0..102.36) with grand sliding entrance doorway X ∈ [-53.6, -50.4]
    addWall(-61.0, -53.6, 0, 4.5, 102.0, 102.36, limestoneMat);
    addWall(-50.4, -43.0, 0, 4.5, 102.0, 102.36, limestoneMat);
    addWall(-53.6, -50.4, 3.05, 4.5, 102.0, 102.36, navyTrimMat);

    // Recessed dark-framed ground-floor windows flanking the portico
    const winFrameMat = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.4, metalness: 0.5 });
    const winGlassMat = new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      emissive: new THREE.Color('#6fb2f2'),
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.65,
    });
    this.emissiveMats.push(winGlassMat);
    for (const wx of [-58.2, -45.8]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.65, 0.1), winFrameMat);
      frame.position.set(wx, 2.05, 101.96);
      this.group.add(frame);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.96, 1.41), winGlassMat);
      pane.position.set(wx, 2.05, 101.905);
      pane.rotation.y = Math.PI;
      this.group.add(pane);
      const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.04), winFrameMat);
      mullionV.position.set(wx, 2.05, 101.90);
      this.group.add(mullionV);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.12, 0.2), limestoneMat);
      sill.position.set(wx, 1.2, 101.92);
      this.group.add(sill);
    }

    // Front glass sliding double doors
    const glassDoorMat = new THREE.MeshPhysicalMaterial({
      color: '#a3d1f0',
      transparent: true,
      opacity: 0.36,
      roughness: 0.1,
      metalness: 0.2,
    });
    const fDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.0, 0.08), glassDoorMat);
    fDoorL.position.set(-52.8, 1.5, 102.18);
    this.group.add(fDoorL);
    const fDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.0, 0.08), glassDoorMat);
    fDoorR.position.set(-51.2, 1.5, 102.18);
    this.group.add(fDoorR);
    const fDoorCol = this.addSolid(-53.6, -50.4, 0, 3.0, 102.1, 102.26, 'marble', 'precinct-front-door');
    this.autoDoors.push({
      doorL: fDoorL,
      doorR: fDoorR,
      collider: fDoorCol,
      baseL: -52.8,
      baseR: -51.2,
      centerX: -52.0,
      centerZ: 102.18,
      openAmount: 0,
      wasOpen: false,
    });

    // Grand civic stone portico canopy & blue marquee
    const canopy = new THREE.Mesh(new RoundedBoxGeometry(10.8, 0.52, 2.2, 2, 0.06), navyTrimMat);
    canopy.position.set(-52.0, 3.45, 101.05);
    canopy.castShadow = true;
    this.group.add(canopy);
    for (const px of [-56.6, -47.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.4, 12), limestoneMat);
      col.position.set(px, 1.7, 100.35);
      col.castShadow = true;
      this.group.add(col);
      this.addSolid(px - 0.3, px + 0.3, 0, 3.4, 100.05, 100.65);
    }

    const marqueeMat = new THREE.MeshStandardMaterial({
      map: createSignTexture('AURELIA POLICE DEPT • PRECINCT 1', '#0d2247', '#cfe6ff', '#e8bf55', 640, 112),
      emissive: new THREE.Color('#2d6cd6'),
      emissiveIntensity: 0.42,
      roughness: 0.3,
    });
    this.emissiveMats.push(marqueeMat);
    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.05), marqueeMat);
    marquee.position.set(-52.0, 4.18, 101.92);
    marquee.rotation.y = Math.PI;
    this.group.add(marquee);

    // Twin iconic illuminated blue precinct entrance globes on limestone pedestals
    const glowTex = createGlowSpriteTexture();
    for (const gx of [-54.45, -49.55]) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.25, 0.56), limestoneMat);
      ped.position.set(gx, 0.625, 101.55);
      ped.castShadow = true;
      this.group.add(ped);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.32, 10), navyTrimMat);
      neck.position.set(gx, 1.4, 101.55);
      this.group.add(neck);
      const gMat = new THREE.MeshBasicMaterial({ color: '#3b82f6' });
      this.globeMats.push(gMat);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), gMat);
      globe.position.set(gx, 1.72, 101.55);
      this.group.add(globe);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#3b82f6',
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      halo.position.set(gx, 1.72, 101.55);
      halo.scale.set(2.4, 2.4, 1);
      this.group.add(halo);
      this.addSolid(gx - 0.32, gx + 0.32, 0, 1.9, 101.23, 101.87);
    }

    // Upper Precinct HQ Tower (Y ∈ [4.5, 26.5]) with architectural windowed curtain wall
    const towerTex = createBuildingFacadeTextures('#253957', '#89b8e6', 7, 'glass');
    const cloneRepeat = (t: THREE.CanvasTexture) => {
      const c = t.clone();
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(2, 2);
      c.needsUpdate = true;
      return c;
    };
    this.towerMat = new THREE.MeshStandardMaterial({
      map: cloneRepeat(towerTex.map),
      emissive: new THREE.Color('#ffdf9e'),
      emissiveMap: cloneRepeat(towerTex.emissiveMap),
      emissiveIntensity: 0.14,
      roughnessMap: cloneRepeat(towerTex.roughnessMap),
      bumpMap: cloneRepeat(towerTex.bumpMap),
      bumpScale: 0.08,
      roughness: 1.0,
      metalness: 0.45,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#1f2836',
      roughness: 0.88,
      metalness: 0.15,
    });
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(18.0, 22.0, 22.0),
      [this.towerMat, this.towerMat, roofMat, roofMat, this.towerMat, this.towerMat]
    );
    tower.position.set(-52.0, 15.5, 113.0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    this.group.add(tower);
    this.addSolid(-61.0, -43.0, 4.5, 26.5, 102.0, 124.0);

    // Architectural stone band & cornice bands on upper HQ
    for (const by of [4.65, 12.0, 19.5, 26.4]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.55, 22.4), limestoneMat);
      band.position.set(-52.0, by, 113.0);
      this.group.add(band);
    }

    // Rooftop "AURELIA PD" illuminated sign + radio mast + blinking blue beacon
    const roofSignMat = new THREE.MeshStandardMaterial({
      map: createSignTexture('AURELIA PD', '#0c1f40', '#d8ecff', '#4b8eff', 512, 112),
      emissive: new THREE.Color('#3b82f6'),
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });
    this.emissiveMats.push(roofSignMat);
    const roofSignN = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.3), roofSignMat);
    roofSignN.position.set(-52.0, 28.1, 102.4);
    roofSignN.rotation.y = Math.PI;
    this.group.add(roofSignN);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 9.5, 8), navyTrimMat);
    mast.position.set(-52.0, 31.2, 113.0);
    this.group.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), this.beaconMat);
    beacon.position.set(-52.0, 36.1, 113.0);
    this.group.add(beacon);

    // Exterior West-Alley Ventilation Hood & Louver Grate at (-61.08, 0.85, 119.6)
    const hoodMat = new THREE.MeshStandardMaterial({ color: '#47505c', metalness: 0.65, roughness: 0.4 });
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 1.38), hoodMat);
    hood.position.set(-61.16, 1.24, 119.6);
    this.group.add(hood);
    this.exteriorLouver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 1.24), hoodMat);
    this.exteriorLouver.position.set(-61.08, 0.82, 119.6);
    this.group.add(this.exteriorLouver);
  }

  private buildLobbyAndCellblock(): void {
    const wallMat = new THREE.MeshStandardMaterial({ color: '#c4cbd4', roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1a2f52', roughness: 0.45 });
    const deskMat = new THREE.MeshStandardMaterial({ color: '#543c2b', roughness: 0.52 });
    const monitorMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    // Overhead caged interior LED strips (6 fixtures across lobby & cellblock)
    const ledMat = new THREE.MeshBasicMaterial({ color: '#e6f0ff' });
    for (const [lx, lz] of [
      [-56.5, 107.0],
      [-47.5, 107.0],
      [-56.5, 115.2],
      [-47.5, 115.2],
      [-57.3, 120.8],
      [-48.5, 120.8],
    ]) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.34), ledMat);
      fixture.position.set(lx, 4.3, lz);
      this.group.add(fixture);
    }

    // Lobby <-> Cellblock security wall at Z = 112.0 (doorway cutout X ∈ [-53.5, -50.5])
    const addDiv = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      this.addSolid(x0, x1, y0, y1, z0, z1);
    };
    addDiv(-60.64, -53.5, 0, 4.4, 111.82, 112.18, wallMat);
    addDiv(-50.5, -43.36, 0, 4.4, 111.82, 112.18, wallMat);
    addDiv(-53.5, -50.5, 2.95, 4.4, 111.82, 112.18, trimMat);

    // Automatic steel security door
    const secMat = new THREE.MeshStandardMaterial({ color: '#394659', metalness: 0.55, roughness: 0.38 });
    const sDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.92, 0.12), secMat);
    sDoorL.position.set(-52.75, 1.46, 112.0);
    this.group.add(sDoorL);
    const sDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.92, 0.12), secMat);
    sDoorR.position.set(-51.25, 1.46, 112.0);
    this.group.add(sDoorR);
    const sDoorCol = this.addSolid(-53.5, -50.5, 0, 2.92, 111.9, 112.1, 'marble', 'precinct-sec-door');
    this.autoDoors.push({
      doorL: sDoorL,
      doorR: sDoorR,
      collider: sDoorCol,
      baseL: -52.75,
      baseR: -51.25,
      centerX: -52.0,
      centerZ: 112.0,
      openAmount: 0,
      wasOpen: false,
    });

    // Overhead glowing red "CELL BLOCK A" sign facing lobby
    const cbSignMat = new THREE.MeshBasicMaterial({
      map: createSignTexture('CELL BLOCK A  •  AUTHORIZED ONLY', '#2a0e14', '#ff99a8', '#e84855', 448, 72),
    });
    const cbSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.52), cbSignMat);
    cbSign.position.set(-52.0, 3.48, 111.78);
    cbSign.rotation.y = Math.PI;
    this.group.add(cbSign);

    // Booking Desk on East side of lobby (X = -46.5, Z = 107.2)
    const desk = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1.04, 4.4, 2, 0.04), deskMat);
    desk.position.set(-46.5, 0.52, 107.2);
    desk.castShadow = true;
    desk.receiveShadow = true;
    this.group.add(desk);
    this.addSolid(-47.8, -45.2, 0, 1.04, 105.0, 109.4);

    // Desk monitor, radio & coffee mug
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.62), trimMat);
    mon.position.set(-46.4, 1.28, 106.8);
    this.group.add(mon);
    const monScr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.34), monitorMat);
    monScr.position.set(-46.34, 1.28, 106.8);
    monScr.rotation.y = Math.PI / 2;
    this.group.add(monScr);

    const files = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.48), new THREE.MeshStandardMaterial({ color: '#d9c89e' }));
    files.position.set(-46.8, 1.09, 108.0);
    this.group.add(files);

    // Wall crest behind booking desk
    const crest = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.65),
      new THREE.MeshBasicMaterial({ map: createPrecinctCrestTexture() })
    );
    crest.position.set(-43.4, 2.55, 107.2);
    crest.rotation.y = -Math.PI / 2;
    this.group.add(crest);

    // Mugshot corner on West side of lobby
    const chart = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 2.55),
      new THREE.MeshBasicMaterial({ map: createMugshotChartTexture() })
    );
    chart.position.set(-60.6, 1.38, 106.8);
    chart.rotation.y = Math.PI / 2;
    this.group.add(chart);
    const bench = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.48, 0.62, 2, 0.04), deskMat);
    bench.position.set(-56.8, 0.24, 110.2);
    this.group.add(bench);
    this.addSolid(-58.0, -55.6, 0, 0.48, 109.9, 110.5);

    // Desk Sergeant NPC behind booking desk
    const sergeant = createRealisticStandingPerson({
      gender: 'male',
      skinHex: '#c9936d',
      hairHex: '#2c221b',
      eyeHex: '#2e3c4f',
      hairStyle: 'cropped',
      topHex: '#16233b',
      bottomHex: '#10192b',
      accentHex: '#e2ba58',
      hasStubble: true,
      sleeveStyle: 'short',
      shoeStyle: 'dress',
      highDetail: true,
      avatarId: 'Police_Male_03',
      idleClip: 'idle_look_around',
      priority: 1,
    });
    sergeant.group.position.set(-44.6, 0.02, 107.2);
    sergeant.group.rotation.y = -Math.PI / 2;
    this.group.add(sergeant.group);
    this.officerHeads.push({
      head: sergeant.head,
      baseX: -44.6,
      baseZ: 107.2,
      phase: 0.4,
      role: 'sergeant',
      setAction: sergeant.setAction,
    });

    // Cell Block Guard Console & Master Unlock Switch (X = -47.2, Z = 114.6)
    const consoleBox = new THREE.Mesh(new RoundedBoxGeometry(1.8, 1.15, 0.9, 2, 0.04), trimMat);
    consoleBox.position.set(-47.2, 0.58, 114.6);
    consoleBox.castShadow = true;
    this.group.add(consoleBox);
    this.addSolid(-48.1, -46.3, 0, 1.15, 114.15, 115.05);

    this.switchLedMat = new THREE.MeshBasicMaterial({ color: '#ff3b4e' });
    const switchLed = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), this.switchLedMat);
    switchLed.position.set(-47.2, 1.24, 114.6);
    this.group.add(switchLed);

    // Cell Block Guard NPC
    const guard = createRealisticStandingPerson({
      gender: 'male',
      skinHex: '#ebd0b3',
      hairHex: '#3c2519',
      eyeHex: '#365269',
      hairStyle: 'cropped',
      topHex: '#16233b',
      bottomHex: '#10192b',
      accentHex: '#e2ba58',
      sleeveStyle: 'long',
      shoeStyle: 'dress',
      highDetail: true,
      avatarId: 'Police_Male_07',
      idleClip: 'idle_look_around',
      priority: 1,
    });
    guard.group.position.set(-45.5, 0.02, 114.6);
    guard.group.rotation.y = -Math.PI / 2;
    this.group.add(guard.group);
    this.officerHeads.push({
      head: guard.head,
      baseX: -45.5,
      baseZ: 114.6,
      phase: 1.9,
      role: 'guard',
      setAction: guard.setAction,
    });
  }

  private buildHoldingCells(): void {
    const cinderMat = new THREE.MeshStandardMaterial({
      map: createCinderblockTexture(),
      roughness: 0.9,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#20262e',
      metalness: 0.78,
      roughness: 0.34,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#b8c2cc',
      metalness: 0.85,
      roughness: 0.28,
    });

    // Concrete divider between Cell #1 & Cell #2
    const midWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.4, 5.64), cinderMat);
    midWall.position.set(-54.0, 2.2, 120.82);
    midWall.castShadow = true;
    midWall.receiveShadow = true;
    this.group.add(midWall);
    this.addSolid(-54.18, -53.82, 0, 4.4, 118.0, 123.64);

    // Top lintel beam above both cells' iron bars (Y = 2.85..4.4)
    const header = new THREE.Mesh(new THREE.BoxGeometry(17.28, 1.55, 0.36), cinderMat);
    header.position.set(-52.0, 3.62, 118.0);
    this.group.add(header);
    this.addSolid(-60.64, -43.36, 2.85, 4.4, 117.82, 118.18);

    // === CELL #1 (Player's Lockup: X ∈ [-60.64, -54.18], Z ∈ [118.0, 123.64]) ===
    // Fixed iron bars: X ∈ [-60.64, -56.6]
    const barRailBot = new THREE.Mesh(new THREE.BoxGeometry(4.04, 0.14, 0.12), ironMat);
    barRailBot.position.set(-58.62, 0.08, 118.0);
    this.group.add(barRailBot);
    const barRailTop = new THREE.Mesh(new THREE.BoxGeometry(4.04, 0.14, 0.12), ironMat);
    barRailTop.position.set(-58.62, 2.78, 118.0);
    this.group.add(barRailTop);
    for (let x = -60.45; x <= -56.65; x += 0.24) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.8, 8), ironMat);
      bar.position.set(x, 1.4, 118.0);
      bar.castShadow = true;
      this.group.add(bar);
    }
    this.addSolid(-60.64, -56.6, 0, 2.85, 117.85, 118.15, 'marble', 'cell1-fixed-bars');

    // Sliding Iron Gate: X ∈ [-56.6, -54.18] (slides -2.15m left when unlocked!)
    this.cellGateGroup = new THREE.Group();
    const gateBot = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 0.14), ironMat);
    gateBot.position.set(-55.39, 0.09, 118.0);
    this.cellGateGroup.add(gateBot);
    const gateMid = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.1, 0.14), ironMat);
    gateMid.position.set(-55.39, 1.25, 118.0);
    this.cellGateGroup.add(gateMid);
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 0.14), ironMat);
    gateTop.position.set(-55.39, 2.78, 118.0);
    this.cellGateGroup.add(gateTop);
    for (let i = 0; i < 10; i++) {
      const bx = -56.5 + i * 0.24;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.76, 8), ironMat);
      bar.position.set(bx, 1.42, 118.0);
      bar.castShadow = true;
      this.cellGateGroup.add(bar);
    }
    // Lock housing + status LED
    const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.2), ironMat);
    lockBox.position.set(-56.45, 1.25, 118.02);
    this.cellGateGroup.add(lockBox);
    this.cellLockLedMat = new THREE.MeshBasicMaterial({ color: '#ff3b4e' });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), this.cellLockLedMat);
    led.position.set(-56.45, 1.36, 118.14);
    this.cellGateGroup.add(led);
    this.group.add(this.cellGateGroup);
    this.cellGateCollider = this.addSolid(-56.6, -54.18, 0, 2.85, 117.85, 118.15, 'marble', 'cell1-gate');

    // Cell #1 Wall-mounted Steel Bunk Cot (West-South corner)
    const cotFrame = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.1, 2.15, 2, 0.02), steelMat);
    cotFrame.position.set(-59.95, 0.52, 122.25);
    this.group.add(cotFrame);
    for (const lz of [121.3, 123.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), ironMat);
      leg.position.set(-59.48, 0.25, lz);
      this.group.add(leg);
    }
    const mattress = new THREE.Mesh(
      new RoundedBoxGeometry(1.06, 0.13, 2.02, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: '#8f9aa6', roughness: 0.92 })
    );
    mattress.position.set(-59.95, 0.62, 122.25);
    this.group.add(mattress);
    const blanket = new THREE.Mesh(
      new RoundedBoxGeometry(1.08, 0.09, 1.25, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#465363', roughness: 0.95 })
    );
    blanket.position.set(-59.95, 0.69, 121.82);
    this.group.add(blanket);
    const pillow = new THREE.Mesh(
      new RoundedBoxGeometry(0.76, 0.12, 0.44, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: '#d8dce0', roughness: 0.88 })
    );
    pillow.position.set(-59.95, 0.72, 122.98);
    this.group.add(pillow);
    this.addSolid(-60.6, -59.35, 0, 0.78, 121.15, 123.35);

    // Glinting hidden silver bent lockpick peeking out under the pillow edge!
    const glintMat = new THREE.MeshStandardMaterial({
      color: '#f5f8ff',
      metalness: 0.95,
      roughness: 0.15,
      emissive: new THREE.Color('#ffd87a'),
      emissiveIntensity: 0.65,
    });
    this.lockpickMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.032), glintMat);
    this.lockpickMesh.position.set(-59.44, 0.7, 122.88);
    this.lockpickMesh.rotation.y = 0.45;
    this.group.add(this.lockpickMesh);

    // Cell #1 Stainless Steel Toilet + Sink Unit (East-South corner)
    const toiletBase = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.96, 1.15, 2, 0.05), steelMat);
    toiletBase.position.set(-55.05, 0.48, 122.95);
    toiletBase.castShadow = true;
    this.group.add(toiletBase);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.42, 14), steelMat);
    bowl.position.set(-55.05, 0.25, 122.25);
    this.group.add(bowl);
    const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 16), steelMat);
    bowlRim.rotation.x = Math.PI / 2;
    bowlRim.position.set(-55.05, 0.47, 122.25);
    this.group.add(bowlRim);
    const sinkBasin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.12, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: '#45515e', roughness: 0.3, metalness: 0.7 })
    );
    sinkBasin.position.set(-55.05, 0.95, 122.72);
    this.group.add(sinkBasin);
    this.addSolid(-55.55, -54.55, 0, 1.0, 122.05, 123.58);

    // Glinting Metal Spoon / Screwdriver Tool on top back shelf of toilet/sink unit!
    this.spoonMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.05), glintMat);
    this.spoonMesh.position.set(-55.05, 1.01, 123.22);
    this.spoonMesh.rotation.y = -0.32;
    this.group.add(this.spoonMesh);

    // Chalk tally marks & peeling "AURELIA BAY" poster beside loose west air vent
    const tally = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.7),
      new THREE.MeshBasicMaterial({ map: createChalkTallyTexture(), transparent: true })
    );
    tally.position.set(-58.2, 1.78, 123.6);
    tally.rotation.y = Math.PI;
    this.group.add(tally);

    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.25),
      new THREE.MeshBasicMaterial({ map: createBayPosterTexture() })
    );
    poster.position.set(-60.59, 2.28, 119.6);
    poster.rotation.y = Math.PI / 2;
    poster.rotation.z = -0.05;
    this.group.add(poster);

    // High barred clerestory window on back wall
    const winGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.75),
      new THREE.MeshBasicMaterial({ color: '#9ed2ff' })
    );
    winGlow.position.set(-57.3, 3.22, 123.59);
    winGlow.rotation.y = Math.PI;
    this.group.add(winGlow);
    for (let bx = -58.3; bx <= -56.3; bx += 0.4) {
      const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.78, 6), ironMat);
      wb.position.set(bx, 3.22, 123.52);
      this.group.add(wb);
    }

    // === LOOSE WEST-WALL AIR VENT (Escape Route #2 at X=-60.62, Y=0.90, Z=119.6) ===
    const ductSleeveMat = new THREE.MeshStandardMaterial({
      color: '#5e6875',
      metalness: 0.55,
      roughness: 0.44,
    });
    const ductTop = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.07, 1.32), ductSleeveMat);
    ductTop.position.set(-60.82, 1.515, 119.6);
    this.group.add(ductTop);
    const ductBot = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.06, 1.32), ductSleeveMat);
    ductBot.position.set(-60.82, 0.28, 119.6);
    this.group.add(ductBot);
    const ductNorth = new THREE.Mesh(new THREE.BoxGeometry(0.40, 1.30, 0.05), ductSleeveMat);
    ductNorth.position.set(-60.82, 0.90, 118.965);
    this.group.add(ductNorth);
    const ductSouth = new THREE.Mesh(new THREE.BoxGeometry(0.40, 1.30, 0.05), ductSleeveMat);
    ductSouth.position.set(-60.82, 0.90, 120.235);
    this.group.add(ductSouth);

    // Daylight / alley light shining cleanly through far end of hollow air duct (east of exterior hood at X=-61.00)
    this.ventGlowMat = new THREE.MeshBasicMaterial({ color: '#8cc8ff' });
    const ventBack = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.18), this.ventGlowMat);
    ventBack.position.set(-60.99, 0.90, 119.6);
    ventBack.rotation.y = Math.PI / 2;
    this.group.add(ventBack);

    // Removable brushed-steel slatted metal grate with open frame & 4 bolts
    const grateFrameMat = new THREE.MeshStandardMaterial({
      color: '#6d7785',
      metalness: 0.65,
      roughness: 0.38,
    });
    const grateSlatMat = new THREE.MeshStandardMaterial({
      color: '#a3aebd',
      metalness: 0.68,
      roughness: 0.32,
    });
    this.ventGrateGroup = new THREE.Group();
    const gTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 1.32), grateFrameMat);
    gTop.position.set(0, 0.62, 0);
    this.ventGrateGroup.add(gTop);
    const gBot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 1.32), grateFrameMat);
    gBot.position.set(0, -0.62, 0);
    this.ventGrateGroup.add(gBot);
    const gLeft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.16, 0.08), grateFrameMat);
    gLeft.position.set(0, 0, -0.62);
    this.ventGrateGroup.add(gLeft);
    const gRight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.16, 0.08), grateFrameMat);
    gRight.position.set(0, 0, 0.62);
    this.ventGrateGroup.add(gRight);
    for (let sy = -0.44; sy <= 0.44; sy += 0.175) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 1.16), grateSlatMat);
      slat.position.set(0.015, sy, 0);
      slat.rotation.z = 0.25;
      this.ventGrateGroup.add(slat);
    }
    for (const by of [-0.61, 0.61]) {
      for (const bz of [-0.61, 0.61]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.055, 6), grateSlatMat);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(0.045, by, bz);
        this.ventGrateGroup.add(bolt);
      }
    }
    this.ventGrateGroup.position.set(-60.58, 0.90, 119.6);
    this.group.add(this.ventGrateGroup);

    // === CELL #2 (Neighboring static holding cell for precinct depth) ===
    const c2RailBot = new THREE.Mesh(new THREE.BoxGeometry(10.46, 0.14, 0.12), ironMat);
    c2RailBot.position.set(-48.59, 0.08, 118.0);
    this.group.add(c2RailBot);
    const c2RailTop = new THREE.Mesh(new THREE.BoxGeometry(10.46, 0.14, 0.12), ironMat);
    c2RailTop.position.set(-48.59, 2.78, 118.0);
    this.group.add(c2RailTop);
    for (let x = -53.65; x <= -43.55; x += 0.28) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.78, 6), ironMat);
      bar.position.set(x, 1.4, 118.0);
      this.group.add(bar);
    }
    this.addSolid(-53.82, -43.36, 0, 2.85, 117.85, 118.15);

    const cot2 = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.52, 0.95, 2, 0.04), steelMat);
    cot2.position.set(-45.5, 0.26, 122.7);
    this.group.add(cot2);
    this.addSolid(-46.5, -44.5, 0, 0.52, 122.2, 123.2);
  }

  private buildInteractables(): void {
    // 1. Pillow Lockpick (Route 1)
    this.interactables.push({
      id: 'jail-pillow-lockpick',
      label: () => 'Grab Hidden Lockpick (Under Pillow)',
      position: new THREE.Vector3(-59.44, 0.85, 122.88),
      radius: 2.8,
      enabled: () => !this.hasLockpick,
      onInteract: () => {
        this.hasLockpick = true;
        this.lockpickMesh.visible = false;
        this.sound.playItemPickup();
        this.callbacks.onShowToast(
          'Found Hidden Lockpick!',
          'You slipped a bent hairpin from under the pillow! Try picking the Cell Gate lock on the north bars.'
        );
      },
    });

    // 2. Sink Metal Spoon / Screwdriver Tool (Route 2)
    this.interactables.push({
      id: 'jail-sink-spoon',
      label: () => (this.hasVentTool ? 'Flush Prison Toilet' : 'Grab Metal Spoon Tool (Behind Sink)'),
      position: new THREE.Vector3(-55.05, 1.05, 122.95),
      radius: 2.8,
      onInteract: () => {
        if (!this.hasVentTool) {
          this.hasVentTool = true;
          this.spoonMesh.visible = false;
          this.sound.playItemPickup();
          this.callbacks.onShowToast(
            'Found Metal Spoon Tool!',
            'The handle is filed flat like a screwdriver! Check the loose air vent under the poster on the west wall.'
          );
        } else {
          this.sound.playToiletFlush();
          this.callbacks.onShowToast('Holding Cell #1', 'Clang... the stainless prison toilet flushes loudly.');
        }
      },
    });

    // 3. Cell #1 Sliding Gate Lock (Route 1)
    this.interactables.push({
      id: 'jail-cell-lock',
      label: () => (this.hasLockpick ? 'Pick Cell Gate Lock' : 'Inspect Cell Gate Lock (Locked)'),
      position: new THREE.Vector3(-56.45, 1.25, 118.18),
      radius: 2.8,
      enabled: () => !this.cellGateUnlocked,
      onInteract: () => {
        if (!this.hasLockpick) {
          this.sound.playDoor(false);
          this.callbacks.onShowToast(
            'Locked Steel Gate',
            'Locked tight! Search under the bunk pillow for a lockpick — or find a tool behind the sink for the west air vent.'
          );
          return;
        }
        this.unlockCellGate(true);
      },
    });

    // 4. West-Wall Loose Air Vent (Route 2)
    this.interactables.push({
      id: 'jail-wall-vent',
      label: () =>
        this.ventOpen
          ? 'Crawl Through Air Vent to Alley'
          : this.hasVentTool
            ? 'Unscrew Loose Air Vent Grate'
            : 'Rattle Loose Air Vent Grate',
      position: new THREE.Vector3(-60.35, 0.9, 119.6),
      radius: 2.8,
      onInteract: () => {
        if (this.ventOpen) {
          this.callbacks.onStartVentCrawl();
          return;
        }
        if (!this.hasVentTool) {
          this.sound.playDoor(false);
          this.callbacks.onShowToast(
            'Loose Air Vent',
            'Four rusted bolts hold the grate! Grab the metal spoon behind the sink to unscrew them.'
          );
          return;
        }
        this.openWallVent();
      },
    });

    // 5. Hallway Master Switch
    this.interactables.push({
      id: 'precinct-master-switch',
      label: () => (this.cellGateUnlocked ? 'Lock Holding Cell #1' : 'Unlock Holding Cell #1'),
      position: new THREE.Vector3(-47.2, 1.25, 114.6),
      radius: 2.8,
      onInteract: () => {
        if (this.cellGateUnlocked) {
          this.lockCellGate();
          this.callbacks.onShowToast('Control Console', 'Holding Cell #1 gate sealed.');
        } else {
          this.unlockCellGate(false);
          this.callbacks.onShowToast('Control Console', 'Holding Cell #1 gate released!');
        }
      },
    });

    // 6. Front Desk Sergeant NPC
    this.interactables.push({
      id: 'precinct-sergeant',
      label: () => 'Talk to Desk Sergeant',
      position: new THREE.Vector3(-45.4, 1.4, 107.2),
      radius: 3.4,
      onInteract: () => {
        this.callbacks.onShowToast(
          'Sgt. Miller — Aurelia PD',
          'Watch those speed limit signs on Meridian Ave! Our cruisers have radar and will PIT-ram speeders straight to Cell Block A.'
        );
      },
    });
  }

  public unlockCellGate(fromLockpick = false): void {
    this.cellGateUnlocked = true;
    this.cellGateCollider.active = false;
    this.cellLockLedMat.color.set('#34d399');
    this.switchLedMat.color.set('#34d399');
    this.sound.playLockpickClick(true);
    this.callbacks.onCellGateUnlocked?.();
    if (fromLockpick) {
      this.callbacks.onShowToast(
        'CLICK! Cell Unlocked!',
        'The iron gate slid open! Slip out through Cell Block A and the front precinct doors to escape!'
      );
    }
  }

  public lockCellGate(): void {
    this.cellGateUnlocked = false;
    this.cellGateCollider.active = true;
    this.cellLockLedMat.color.set('#ff3b4e');
    this.switchLedMat.color.set('#ff3b4e');
    this.sound.playJailSlam();
  }

  public openWallVent(): void {
    if (this.ventOpen) return;
    this.ventOpen = true;
    // Drop grate tilted onto the concrete floor beside the opening
    this.ventGrateGroup.position.set(-59.95, 0.08, 119.6);
    this.ventGrateGroup.rotation.set(0, 0.25, -Math.PI / 2 + 0.08);
    // Swing exterior alley louver cleanly outward west into the alley
    this.exteriorLouver.position.set(-61.70, 0.85, 120.07);
    this.exteriorLouver.rotation.y = Math.PI * 0.42;
    this.sound.playVentUnscrew();
    this.callbacks.onShowToast(
      'Vent Grate Removed!',
      'Fresh alley air rushes in! Press E on the open air vent again to crawl outside and escape!'
    );
  }

  public resetForArrest(): void {
    this.hasLockpick = false;
    this.hasVentTool = false;
    this.cellGateUnlocked = false;
    this.cellGateOpenAmount = 0;
    this.cellGateGroup.position.x = 0;
    this.cellGateCollider.active = true;
    this.cellLockLedMat.color.set('#ff3b4e');
    this.switchLedMat.color.set('#ff3b4e');
    this.lockpickMesh.visible = true;
    this.spoonMesh.visible = true;

    this.ventOpen = false;
    this.ventGrateGroup.position.set(-60.58, 0.90, 119.6);
    this.ventGrateGroup.rotation.set(0, 0, 0);
    this.exteriorLouver.position.set(-61.08, 0.82, 119.6);
    this.exteriorLouver.rotation.set(0, 0, 0);
  }

  public isInsidePrecinct(pos: THREE.Vector3): boolean {
    return (
      pos.x >= this.precinctBounds.minX &&
      pos.x <= this.precinctBounds.maxX &&
      pos.z >= this.precinctBounds.minZ &&
      pos.z <= this.precinctBounds.maxZ &&
      pos.y < 4.5
    );
  }

  public isInsideCell1(pos: THREE.Vector3): boolean {
    return pos.x >= -60.64 && pos.x <= -54.0 && pos.z >= 118.0 && pos.z <= 123.64 && pos.y < 4.5;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    nightFactor: number,
    isJailed: boolean
  ): void {
    // 1. Exterior tower & blue beacon animation
    this.towerMat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 0.72, nightFactor);
    const blueFlash = Math.sin(elapsed * 4.2) > 0;
    this.beaconMat.color.set(blueFlash ? '#3b82f6' : '#0f2859');
    for (const gm of this.globeMats) {
      gm.color.set(blueFlash || nightFactor > 0.3 ? '#3b82f6' : '#2563eb');
    }
    this.ventGlowMat.color.set(nightFactor > 0.5 ? '#263a66' : '#8fd0ff');

    // 2. Subtle pulsing glint on hidden escape items inside Cell #1
    const glint = 0.55 + Math.sin(elapsed * 4.5) * 0.35;
    if (this.lockpickMesh.visible) {
      (this.lockpickMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = glint;
    }
    if (this.spoonMesh.visible) {
      (this.spoonMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = glint;
    }

    // 3. Slide Cell #1 iron gate smoothly open/closed
    const gateTarget = this.cellGateUnlocked ? 1 : 0;
    this.cellGateOpenAmount = THREE.MathUtils.lerp(this.cellGateOpenAmount, gateTarget, Math.min(1, dt * 4.8));
    this.cellGateGroup.position.x = -this.cellGateOpenAmount * 2.15;

    // 4. Automatic sliding lobby & security doors
    for (const d of this.autoDoors) {
      const dist = Math.hypot(playerPos.x - d.centerX, playerPos.z - d.centerZ);
      const shouldOpen = dist < 3.4 && playerPos.y < 3.5;
      if (shouldOpen !== d.wasOpen) {
        d.wasOpen = shouldOpen;
        d.collider.active = !shouldOpen;
        if (shouldOpen) this.sound.playDoor(true);
      }
      d.openAmount = THREE.MathUtils.lerp(d.openAmount, shouldOpen ? 1 : 0, Math.min(1, dt * 6));
      d.doorL.position.x = d.baseL - d.openAmount * 1.4;
      d.doorR.position.x = d.baseR + d.openAmount * 1.4;
    }

    // 5. Officer head tracking & dispatch/coffee/desk mocap cycles
    for (const o of this.officerHeads) {
      const dx = playerPos.x - o.baseX;
      const dz = playerPos.z - o.baseZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 10) {
        o.head.rotation.y = THREE.MathUtils.clamp(Math.sin(elapsed * 1.4 + o.phase) * 0.2, -0.35, 0.35);
      } else {
        o.head.rotation.y = Math.sin(elapsed * 0.6 + o.phase) * 0.14;
      }

      if (o.role === 'sergeant') {
        if (this.isInsidePrecinct(playerPos) && dist < 4.2) {
          o.setAction?.('talk');
        } else {
          const sCycle = ['work_table', 'phone_talk', 'idle_look_around'];
          o.setAction?.(sCycle[Math.floor((elapsed + o.phase * 2) / 9) % sCycle.length]);
        }
      } else {
        const gCycle = ['idle_look_around', 'drink', 'phone_talk'];
        o.setAction?.(gCycle[Math.floor((elapsed + o.phase * 2) / 10) % gCycle.length]);
      }
    }

    // 6. Keep single pooled interior PointLight tracking player inside precinct
    if (this.isInsidePrecinct(playerPos)) {
      this.pooledLight.visible = true;
      if (this.isInsideCell1(playerPos)) {
        this.pooledLight.position.set(-57.3, 3.6, 120.8);
        this.pooledLight.color.set(isJailed ? '#ffe2c2' : '#d8e6ff');
        this.pooledLight.intensity = 1.6;
      } else if (playerPos.z > 112) {
        this.pooledLight.position.set(-52.0, 3.7, 115.0);
        this.pooledLight.color.set('#d8e6ff');
        this.pooledLight.intensity = 1.4;
      } else {
        this.pooledLight.position.set(-52.0, 3.7, 107.0);
        this.pooledLight.color.set('#eef4ff');
        this.pooledLight.intensity = 1.5;
      }
    } else {
      this.pooledLight.visible = false;
    }
  }
}
