import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable, SurfaceType } from './types';
import {
  createGlowSpriteTexture,
  createOakFloorTexture,
  createSignTexture,
} from './textures';
import { SoundEngine } from './audio';
import { createRealisticStandingPerson } from './humans';
import {
  addShopArchitecturalTrim,
  createArcadeScreenTexture,
  createBistroChair,
  createBookSpineRowTexture,
  createCashRegister,
  createDressMannequin,
  createIndoorPlant,
  createMenuBoardTexture,
  createMovieStillTexture,
  createPosterTexture,
  createTheaterSeat,
} from './shopDecor';
import { ClawMachineController, ClawPrizeInfo } from './clawMachine';

export type ShopId =
  | 'mart'
  | 'boutique'
  | 'bakery'
  | 'coffee'
  | 'books'
  | 'cinema'
  | 'arcade'
  | 'ramen';

export interface ShopZoneBounds {
  id: ShopId;
  name: string;
  kicker: string;
  subtitle: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorX: number;
  doorZ: number;
  lightColor: string;
  mapColor: string;
}

interface ShopDoorAnim {
  doorL: THREE.Mesh;
  doorR: THREE.Mesh;
  collider: AABBCollider;
  axis: 'x' | 'z';
  baseL: number;
  baseR: number;
  centerX: number;
  centerZ: number;
  openAmount: number;
  wasOpen: boolean;
}

interface AnimatedNpc {
  head: THREE.Object3D;
  armR: THREE.Object3D;
  posX: number;
  posZ: number;
  phase: number;
  shopIdx: number;
  waveTimer: number;
  talkTimer: number;
  wasNear: boolean;
  setAction?: (action: string) => void;
}

export interface ShopsCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onSitSeat: (eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number) => void;
  onSpeedBoost: (seconds: number, label: string, detail: string) => void;
  onPlayClawMachine: () => void;
  onClawPrizeWon: (prize: ClawPrizeInfo, totalWon: number, remaining: number) => void;
  onGiveItem: (itemId: string) => void;
}

const SHOP_H = 4.5;

export class ShopsBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly shopZones: ShopZoneBounds[] = [];
  public readonly emissiveMats: THREE.MeshStandardMaterial[] = [];
  public clawMachine!: ClawMachineController;

  private readonly doors: ShopDoorAnim[] = [];
  private readonly npcs: AnimatedNpc[] = [];
  private readonly arcadeScreens: THREE.MeshBasicMaterial[] = [];
  private readonly lanterns: THREE.Group[] = [];
  private readonly steamWisps: { sprite: THREE.Sprite; baseX: number; baseZ: number; phase: number }[] = [];
  private readonly pooledLight: THREE.PointLight;

  private cinemaScreenMat!: THREE.MeshBasicMaterial;
  private cinemaReelIdx = 0;
  private vinylPlatter!: THREE.Group;
  private vinylSpinning = true;
  private vinylTrackIdx = 0;
  private roasterDrum!: THREE.Mesh;
  private arcadeRacingHigh = 14200;
  private arcadeShooterHigh = 28500;

  private readonly sound: SoundEngine;
  private readonly callbacks: ShopsCallbacks;

  constructor(sound: SoundEngine, callbacks: ShopsCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.pooledLight = new THREE.PointLight('#ffe4b5', 16, 24, 1.4);
    this.pooledLight.position.set(-52, 3.6, 1);
    this.group.add(this.pooledLight);

    this.buildAureliaMart();
    this.buildGalleriaBoutique();
    this.buildAureliaBakery();
    this.buildLunaCoffee();
    this.buildMetroBooks();
    this.buildStarlightCinema();
    this.buildApexArcade();
    this.buildMidnightRamen();
  }

  private addBox(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    mat: THREE.Material,
    collide = true,
    surface: SurfaceType = 'marble'
  ): THREE.Mesh {
    const w = maxX - minX;
    const h = maxY - minY;
    const d = maxZ - minZ;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    if (collide) {
      this.colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface });
    }
    return mesh;
  }

  private addRoundedBox(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    mat: THREE.Material,
    radius = 0.04,
    collide = true,
    surface: SurfaceType = 'marble'
  ): THREE.Mesh {
    const w = maxX - minX;
    const h = maxY - minY;
    const d = maxZ - minZ;
    const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
    mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    if (collide) {
      this.colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface });
    }
    return mesh;
  }

  private createRoomShell(cfg: {
    id: ShopId;
    name: string;
    kicker: string;
    subtitle: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    openFace: 'north' | 'south' | 'east' | 'west';
    doorCenter: number;
    wallColor: string;
    trimColor: string;
    floorMat: THREE.Material;
    floorSurface: SurfaceType;
    ceilingColor: string;
    lightColor: string;
    signBg: string;
    signFg: string;
    signAccent: string;
    awningColor: string;
    mapColor: string;
  }): void {
    const { minX, maxX, minZ, maxZ, openFace, doorCenter } = cfg;
    const t = 0.24;
    const doorHalf = 1.8;

    const wallMat = new THREE.MeshStandardMaterial({
      color: cfg.wallColor,
      emissive: new THREE.Color(cfg.wallColor),
      emissiveIntensity: 0.16,
      roughness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: cfg.trimColor,
      roughness: 0.42,
      metalness: 0.35,
    });
    const ceilMat = new THREE.MeshStandardMaterial({
      color: cfg.ceilingColor,
      emissive: new THREE.Color(cfg.lightColor),
      emissiveIntensity: 0.14,
      roughness: 0.85,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#d4eefc',
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.1,
    });

    // Floor & Ceiling
    this.addBox(minX, maxX, -0.02, 0.04, minZ, maxZ, cfg.floorMat, true, cfg.floorSurface);
    this.addBox(minX, maxX, SHOP_H - 0.16, SHOP_H, minZ, maxZ, ceilMat, true, 'marble');

    // Ceiling Light Panels + Ambient Glow
    const glowTex = createGlowSpriteTexture();
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const lightStripMat = new THREE.MeshBasicMaterial({ color: cfg.lightColor });
    const stripOffsets =
      maxX - minX > maxZ - minZ
        ? [
            [cx - 3.6, cz],
            [cx + 3.6, cz],
          ]
        : [
            [cx, cz - 3.6],
            [cx, cz + 3.6],
          ];
    for (const [lx, lz] of stripOffsets) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.65), lightStripMat);
      panel.position.set(lx, SHOP_H - 0.2, lz);
      this.group.add(panel);

      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: cfg.lightColor,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      sp.position.set(lx, SHOP_H - 0.55, lz);
      sp.scale.set(4.6, 4.6, 1);
      this.group.add(sp);
    }

    // 3 Solid Enclosed Walls
    if (openFace !== 'north') this.addBox(minX, maxX, 0, SHOP_H, minZ, minZ + t, wallMat, true);
    if (openFace !== 'south') this.addBox(minX, maxX, 0, SHOP_H, maxZ - t, maxZ, wallMat, true);
    if (openFace !== 'west') this.addBox(minX, minX + t, 0, SHOP_H, minZ, maxZ, wallMat, true);
    if (openFace !== 'east') this.addBox(maxX - t, maxX, 0, SHOP_H, minZ, maxZ, wallMat, true);

    // Architectural trim, baseboards, crown molding, welcome mat & hanging pendant lamps!
    addShopArchitecturalTrim(this.group, {
      minX,
      maxX,
      minZ,
      maxZ,
      openFace,
      doorCenter,
      trimColor: cfg.trimColor,
      accentColor: cfg.signAccent,
      lightColor: cfg.lightColor,
      matColor: cfg.awningColor,
      shopHeight: SHOP_H,
    });

    // Open Glass Storefront Wall + Sliding Doors + Exterior Awning & Neon Sign
    const buildFrontFace = () => {
      const signTex = createSignTexture(cfg.name, cfg.signBg, cfg.signFg, cfg.signAccent, 512, 110);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: new THREE.Color(cfg.signFg),
        emissiveMap: signTex,
        emissiveIntensity: 0.72,
      });
      this.emissiveMats.push(signMat);

      const awningMat = new THREE.MeshStandardMaterial({ color: cfg.awningColor, roughness: 0.78 });

      if (openFace === 'north' || openFace === 'south') {
        const zWall = openFace === 'north' ? minZ : maxZ;
        const zIn = openFace === 'north' ? minZ + t : maxZ - t;
        const zMin = Math.min(zWall, zIn);
        const zMax = Math.max(zWall, zIn);
        const outDir = openFace === 'north' ? -1 : 1;

        const dMin = doorCenter - doorHalf;
        const dMax = doorCenter + doorHalf;

        if (dMin > minX + 0.2) {
          this.addBox(minX, dMin, 0, 0.55, zMin, zMax, trimMat, true);
          this.addBox(minX, dMin, 0.55, 3.25, zMin + 0.05, zMax - 0.05, glassMat, true);
        }
        if (maxX > dMax + 0.2) {
          this.addBox(dMax, maxX, 0, 0.55, zMin, zMax, trimMat, true);
          this.addBox(dMax, maxX, 0.55, 3.25, zMin + 0.05, zMax - 0.05, glassMat, true);
        }
        this.addBox(minX, maxX, 3.25, SHOP_H, zMin, zMax, trimMat, true);

        const leafGeo = new THREE.BoxGeometry(doorHalf, 3.2, 0.08);
        const doorL = new THREE.Mesh(leafGeo, glassMat);
        doorL.position.set(doorCenter - doorHalf / 2, 1.6, zWall - outDir * 0.08);
        this.group.add(doorL);

        const doorR = new THREE.Mesh(leafGeo, glassMat);
        doorR.position.set(doorCenter + doorHalf / 2, 1.6, zWall - outDir * 0.08);
        this.group.add(doorR);

        const handleMat = new THREE.MeshStandardMaterial({ color: cfg.signAccent, metalness: 0.7, roughness: 0.3 });
        const hL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.14), handleMat);
        hL.position.set(doorHalf / 2 - 0.15, -0.1, 0);
        doorL.add(hL);
        const hR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.14), handleMat);
        hR.position.set(-doorHalf / 2 + 0.15, -0.1, 0);
        doorR.add(hR);

        const col: AABBCollider = {
          id: `shop-door-${cfg.id}`,
          minX: dMin,
          maxX: dMax,
          minY: 0,
          maxY: 3.25,
          minZ: zMin - 0.06,
          maxZ: zMax + 0.06,
          active: true,
        };
        this.colliders.push(col);
        this.doors.push({
          doorL,
          doorR,
          collider: col,
          axis: 'x',
          baseL: doorCenter - doorHalf / 2,
          baseR: doorCenter + doorHalf / 2,
          centerX: doorCenter,
          centerZ: zWall,
          openAmount: 0,
          wasOpen: false,
        });

        const awning = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.2, 1.75), awningMat);
        awning.position.set(doorCenter, 3.45, zWall + outDir * 0.85);
        awning.rotation.x = outDir * 0.24;
        this.group.add(awning);

        const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.1), signMat);
        sign.position.set(doorCenter, 4.35, zWall + outDir * 0.18);
        sign.rotation.y = outDir === -1 ? Math.PI : 0;
        this.group.add(sign);
      } else {
        const xWall = openFace === 'west' ? minX : maxX;
        const xIn = openFace === 'west' ? minX + t : maxX - t;
        const xMin = Math.min(xWall, xIn);
        const xMax = Math.max(xWall, xIn);
        const outDir = openFace === 'west' ? -1 : 1;

        const dMin = doorCenter - doorHalf;
        const dMax = doorCenter + doorHalf;

        if (dMin > minZ + 0.2) {
          this.addBox(xMin, xMax, 0, 0.55, minZ, dMin, trimMat, true);
          this.addBox(xMin + 0.05, xMax - 0.05, 0.55, 3.25, minZ, dMin, glassMat, true);
        }
        if (maxZ > dMax + 0.2) {
          this.addBox(xMin, xMax, 0, 0.55, dMax, maxZ, trimMat, true);
          this.addBox(xMin + 0.05, xMax - 0.05, 0.55, 3.25, dMax, maxZ, glassMat, true);
        }
        this.addBox(xMin, xMax, 3.25, SHOP_H, minZ, maxZ, trimMat, true);

        const leafGeo = new THREE.BoxGeometry(0.08, 3.2, doorHalf);
        const doorL = new THREE.Mesh(leafGeo, glassMat);
        doorL.position.set(xWall - outDir * 0.08, 1.6, doorCenter - doorHalf / 2);
        this.group.add(doorL);

        const doorR = new THREE.Mesh(leafGeo, glassMat);
        doorR.position.set(xWall - outDir * 0.08, 1.6, doorCenter + doorHalf / 2);
        this.group.add(doorR);

        const handleMat = new THREE.MeshStandardMaterial({ color: cfg.signAccent, metalness: 0.7, roughness: 0.3 });
        const hL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.07), handleMat);
        hL.position.set(0, -0.1, doorHalf / 2 - 0.15);
        doorL.add(hL);
        const hR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.07), handleMat);
        hR.position.set(0, -0.1, -doorHalf / 2 + 0.15);
        doorR.add(hR);

        const col: AABBCollider = {
          id: `shop-door-${cfg.id}`,
          minX: xMin - 0.06,
          maxX: xMax + 0.06,
          minY: 0,
          maxY: 3.25,
          minZ: dMin,
          maxZ: dMax,
          active: true,
        };
        this.colliders.push(col);
        this.doors.push({
          doorL,
          doorR,
          collider: col,
          axis: 'z',
          baseL: doorCenter - doorHalf / 2,
          baseR: doorCenter + doorHalf / 2,
          centerX: xWall,
          centerZ: doorCenter,
          openAmount: 0,
          wasOpen: false,
        });

        const awning = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.2, 8.6), awningMat);
        awning.position.set(xWall + outDir * 0.85, 3.45, doorCenter);
        awning.rotation.z = -outDir * 0.24;
        this.group.add(awning);

        const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.1), signMat);
        sign.position.set(xWall + outDir * 0.18, 4.35, doorCenter);
        sign.rotation.y = outDir === 1 ? Math.PI / 2 : -Math.PI / 2;
        this.group.add(sign);
      }
    };

    buildFrontFace();

    const doorX = openFace === 'west' ? minX : openFace === 'east' ? maxX : doorCenter;
    const doorZ = openFace === 'north' ? minZ : openFace === 'south' ? maxZ : doorCenter;

    this.shopZones.push({
      id: cfg.id,
      name: cfg.name,
      kicker: cfg.kicker,
      subtitle: cfg.subtitle,
      minX,
      maxX,
      minZ,
      maxZ,
      doorX,
      doorZ,
      lightColor: cfg.lightColor,
      mapColor: cfg.mapColor,
    });
  }

  private addShopkeeper(
    x: number,
    z: number,
    rotY: number,
    shirtHex: string,
    apronHex: string,
    hairHex: string,
    skinHex: string
  ): void {
    const idx = this.npcs.length;
    const isFemale = idx % 2 === 1;
    const femaleHairStyles: ('long-wavy' | 'bob' | 'ponytail')[] = ['bob', 'ponytail', 'long-wavy'];
    const maleHairStyles: ('short-part' | 'cropped')[] = ['short-part', 'cropped'];

    const SHOPKEEPER_AVATARS = [
      'Male_Adult_08',       // Aurelia Mart
      'Business_Female_01',  // Galleria Boutique
      'Chef_Female_01',      // Aurelia Bakery
      'Female_Adult_01',     // Luna Coffee
      'Male_Adult_02',       // Metro Books
      'Business_Male_04',    // Starlight Cinema
      'Female_Party_01',     // Apex Arcade
      'Chef_Female_01',      // Midnight Ramen
    ];
    const shopkeeperId = SHOPKEEPER_AVATARS[idx % SHOPKEEPER_AVATARS.length];
    const isFemaleKeeper = shopkeeperId.includes('Female');

    const person = createRealisticStandingPerson({
      gender: isFemaleKeeper ? 'female' : 'male',
      skinHex,
      hairHex,
      hairStyle: isFemale
        ? femaleHairStyles[Math.floor(idx / 2) % femaleHairStyles.length]
        : maleHairStyles[Math.floor(idx / 2) % maleHairStyles.length],
      topHex: shirtHex,
      bottomHex: '#252b36',
      apronHex,
      accentHex: shirtHex,
      hasStubble: !isFemaleKeeper && idx % 4 === 0,
      highDetail: true,
      avatarId: shopkeeperId,
      idleClip: 'idle',
      priority: 2,
    });
    person.group.position.set(x, 0.04, z);
    person.group.rotation.y = rotY;
    this.group.add(person.group);
    this.npcs.push({
      head: person.head,
      armR: person.rightArm,
      posX: x,
      posZ: z,
      phase: idx * 1.4,
      shopIdx: idx,
      waveTimer: 0,
      talkTimer: 0,
      wasNear: false,
      setAction: person.setAction,
    });
  }

  private patronCount = 0;

  private addPatron(
    x: number,
    z: number,
    rotY: number,
    gender: 'male' | 'female',
    topHex: string,
    bottomHex: string,
    hairHex: string,
    skinHex: string,
    hasSkirt = false
  ): void {
    const PATRON_AVATARS = ['Female_Adult_05', 'Male_Adult_01', 'Male_Adult_12'];
    const PATRON_CLIPS = ['phone_text', 'drink', 'phone_talk'];
    const pIdx = this.patronCount++;
    const patronId = PATRON_AVATARS[pIdx % PATRON_AVATARS.length];
    const person = createRealisticStandingPerson({
      gender: patronId.includes('Female') ? 'female' : gender,
      skinHex,
      hairHex,
      hairStyle: gender === 'female' ? 'long-wavy' : 'short-part',
      topHex,
      bottomHex,
      hasSkirt,
      highDetail: false,
      avatarId: patronId,
      idleClip: PATRON_CLIPS[pIdx % PATRON_CLIPS.length],
      priority: 2,
    });
    person.group.position.set(x, 0.04, z);
    person.group.rotation.y = rotY;
    this.group.add(person.group);
  }

  // =========================================================================
  // 1. AURELIA MART (24/7 Corner Market — West of The Grand Meridian Hotel!)
  // =========================================================================
  private buildAureliaMart(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#e3e8ee', roughness: 0.30 });
    this.createRoomShell({
      id: 'mart',
      name: 'AURELIA MART 24/7',
      kicker: 'MERIDIAN AVE • CORNER MARKET',
      subtitle: 'Fresh produce, chilled drinks, slushies, and everyday essentials',
      minX: -60.6,
      maxX: -43.4,
      minZ: -6.0,
      maxZ: 8.0,
      openFace: 'south',
      doorCenter: -52.0,
      wallColor: '#e8eff5',
      trimColor: '#1f4e5f',
      floorMat,
      floorSurface: 'marble',
      ceilingColor: '#f5f8fc',
      lightColor: '#eaf7ff',
      signBg: '#0f2b38',
      signFg: '#7ff2c2',
      signAccent: '#f0c26b',
      awningColor: '#1a5e5c',
      mapColor: '#5ee8b7',
    });

    // Overhead Beverage Header Sign & Multi-door Glass Beverage Coolers
    const coolerFrame = new THREE.MeshStandardMaterial({ color: '#27313d', roughness: 0.38, metalness: 0.35 });
    const coolerGlow = new THREE.MeshStandardMaterial({
      color: '#a3e4ff',
      emissive: '#47b8e8',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    this.emissiveMats.push(coolerGlow);
    this.addRoundedBox(-59.5, -49.5, 0.04, 2.75, -5.65, -4.65, coolerFrame, 0.04, true);
    this.addBox(-59.2, -49.8, 0.38, 2.4, -4.64, -4.6, coolerGlow, false);

    // Individual cooler door dividers & stocked colorful bottles inside
    const bottleCols = ['#38bdf8', '#f97316', '#4ade80', '#facc15', '#f43f5e', '#a855f7'];
    for (let d = 0; d < 6; d++) {
      const dx = -59.2 + d * 1.56;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.08, 0.08), coolerFrame);
      bar.position.set(dx + 0.78, 1.39, -4.55);
      this.group.add(bar);
      for (let shelf = 0; shelf < 3; shelf++) {
        for (let b = 0; b < 3; b++) {
          const bottle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.075, 0.08, 0.28, 10),
            new THREE.MeshStandardMaterial({
              color: bottleCols[(d + shelf * 2 + b) % bottleCols.length],
              roughness: 0.25,
            })
          );
          bottle.position.set(dx + 0.22 + b * 0.44, 0.65 + shelf * 0.58, -4.52);
          this.group.add(bottle);
        }
      }
    }
    const coolerHeader = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 0.55),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('ICE COLD DRINKS • SPARKLING • JUICES', '#0f2b38', '#7ff2c2', '#f0c26b', 512, 64),
      })
    );
    coolerHeader.position.set(-54.5, 3.15, -5.68);
    this.group.add(coolerHeader);

    // Coffee & Twin Swirling Slushie Bar along West wall
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.4 });
    this.addRoundedBox(-60.2, -58.8, 0.04, 1.05, -2.0, 2.2, darkMetal, 0.04, true);
    const slushColors = ['#ff4d88', '#38bdf8'];
    slushColors.forEach((col, i) => {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.22, 0.62, 14),
        new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.12, transparent: true, opacity: 0.85 })
      );
      tank.position.set(-59.5, 1.4, -0.4 + i * 0.85);
      this.group.add(tank);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 14), darkMetal);
      lid.position.set(-59.5, 1.74, -0.4 + i * 0.85);
      this.group.add(lid);
    });
    const slushSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.62),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('NEON SLUSHIE BAR', '#181029', '#ff70a6', '#6cf5ff', 384, 72),
      })
    );
    slushSign.position.set(-60.3, 2.55, 0.1);
    slushSign.rotation.y = Math.PI / 2;
    this.group.add(slushSign);

    // Fresh Produce Fruit Crates in SW corner
    const woodMat = new THREE.MeshStandardMaterial({ color: '#8f613c', roughness: 0.75 });
    const fruitCols = ['#e63946', '#f77f00', '#fcbf49', '#52b788'];
    this.addRoundedBox(-58.8, -56.4, 0.04, 0.82, 3.8, 6.2, woodMat, 0.04, true);
    for (let f = 0; f < 4; f++) {
      const fx = -58.2 + (f % 2) * 1.1;
      const fz = 4.4 + Math.floor(f / 2) * 1.1;
      for (let p = 0; p < 5; p++) {
        const fruit = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 8),
          new THREE.MeshStandardMaterial({ color: fruitCols[f], roughness: 0.45 })
        );
        fruit.position.set(fx + ((p % 3) - 1) * 0.22, 0.96 + (p >= 3 ? 0.16 : 0), fz + (p >= 3 ? 0 : 0.16));
        this.group.add(fruit);
      }
    }

    // Shopping Basket Stack beside doorway
    const basketMat = new THREE.MeshStandardMaterial({ color: '#1a5e5c', roughness: 0.5 });
    for (let b = 0; b < 4; b++) {
      const bk = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.22, 0.34, 2, 0.03), basketMat);
      bk.position.set(-49.2, 0.16 + b * 0.14, 6.7);
      this.group.add(bk);
    }

    // Detailed Product Aisles with Price Strips & Varied Boxes
    const shelfMat = new THREE.MeshStandardMaterial({ color: '#dde3ea', roughness: 0.48 });
    const priceMat = new THREE.MeshBasicMaterial({ color: '#f0c26b' });
    const itemColors = ['#e85848', '#f0b843', '#49a868', '#4287d6', '#c263c9', '#f28241'];
    for (const sx of [-55.6, -51.4]) {
      this.addRoundedBox(sx - 0.55, sx + 0.55, 0.04, 1.82, -1.8, 3.6, shelfMat, 0.03, true);
      for (let row = 0; row < 3; row++) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.05, 5.42), priceMat);
        strip.position.set(sx, 0.34 + row * 0.5, 0.9);
        this.group.add(strip);
        for (let b = 0; b < 6; b++) {
          const item = new THREE.Mesh(
            new RoundedBoxGeometry(1.2, 0.28, 0.56, 2, 0.03),
            new THREE.MeshStandardMaterial({
              color: itemColors[(row * 6 + b + Math.abs(Math.floor(sx))) % itemColors.length],
              roughness: 0.52,
            })
          );
          item.position.set(sx, 0.50 + row * 0.5, -1.2 + b * 0.85);
          this.group.add(item);
        }
      }
    }

    // Rounded Checkout Counter, POS Cash Register, Candy Rack & Friendly Clerk
    const counterMat = new THREE.MeshStandardMaterial({ color: '#225263', roughness: 0.42 });
    this.addRoundedBox(-47.8, -44.2, 0.04, 1.05, -0.5, 3.6, counterMat, 0.05, true);
    const pos = createCashRegister();
    pos.position.set(-46.4, 1.05, 1.2);
    pos.rotation.y = -Math.PI / 2;
    this.group.add(pos);
    this.addShopkeeper(-44.8, 1.6, -Math.PI / 2, '#2d7a73', '#163842', '#2b1e16', '#e3b38d');

    // Wall ATM in SE corner
    this.addRoundedBox(-44.5, -43.7, 0.04, 1.95, 5.1, 6.1, darkMetal, 0.04, true);
    const atmScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.42),
      new THREE.MeshBasicMaterial({ color: '#5ce8a0' })
    );
    atmScreen.position.set(-44.52, 1.38, 5.6);
    atmScreen.rotation.y = -Math.PI / 2;
    this.group.add(atmScreen);

    // Extra browsing shopper NPC
    this.addPatron(-53.5, -2.6, Math.PI, 'female', '#d46b5a', '#2b3445', '#42271b', '#eab892');

    // Potted corner plant
    const plant = createIndoorPlant(0.95);
    plant.position.set(-44.6, 0.04, -4.7);
    this.group.add(plant);

    // 5 Interactions
    this.interactables.push({
      id: 'mart-drink',
      label: () => 'Grab a Sparkling Yuzu Soda',
      position: new THREE.Vector3(-54.5, 1.4, -4.4),
      radius: 3.1,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onSpeedBoost(20, 'Aurelia Mart', 'Ice-cold sparkling yuzu soda! Burst of energy (+28% speed for 20s).');
      },
    });
    let slushIdx = 0;
    const slushFlavors = ['Neon Berry Blast', 'Electric Blue Raspberry', 'Sunset Mango Citrus'];
    this.interactables.push({
      id: 'mart-slushie',
      label: () => 'Pour a Neon Slushie',
      position: new THREE.Vector3(-59.2, 1.4, 0.1),
      radius: 3.0,
      onInteract: () => {
        const flavor = slushFlavors[slushIdx % slushFlavors.length];
        slushIdx++;
        void flavor;
        this.callbacks.onGiveItem('neon-slushie');
      },
    });
    this.interactables.push({
      id: 'mart-produce',
      label: () => 'Buy Fresh Honeycrisp Apple',
      position: new THREE.Vector3(-57.6, 1.1, 5.0),
      radius: 2.9,
      onInteract: () => {
        this.callbacks.onGiveItem('honeycrisp-apple');
      },
    });
    this.interactables.push({
      id: 'mart-atm',
      label: () => 'Check Aurelia Bank ATM',
      position: new THREE.Vector3(-44.7, 1.35, 5.6),
      radius: 2.8,
      onInteract: () => {
        this.sound.playArcadeBleep(false);
        this.callbacks.onShowToast('Aurelia Bank ATM', 'VIP Suite Guest Balance: $4,250.00 • All shops & streetcars are complimentary this weekend!');
      },
    });
    let clerkIdx = 0;
    const clerkLines = [
      'Welcome in! Staying at The Grand Meridian next door? Try the cold yuzu sodas in the back cooler!',
      'We restock fresh slushies every hour — Electric Blue Raspberry is a local favorite.',
      'Need a ride? Hop in the red GT Coupe or Yellow Cab parked right outside on Meridian Ave!',
    ];
    this.interactables.push({
      id: 'mart-clerk',
      label: () => 'Chat with Sam (Clerk)',
      position: new THREE.Vector3(-46.0, 1.4, 1.6),
      radius: 3.2,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Sam — Aurelia Mart', clerkLines[clerkIdx % clerkLines.length]);
        clerkIdx++;
      },
    });
  }

  // =========================================================================
  // 2. GALLERIA BOUTIQUE (Luxury Fashion — East of Hotel!)
  // =========================================================================
  private buildGalleriaBoutique(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#ece3d5', roughness: 0.22 });
    this.createRoomShell({
      id: 'boutique',
      name: 'GALLERIA BOUTIQUE',
      kicker: 'MERIDIAN AVE • FASHION & DESIGN',
      subtitle: 'Curated Aurelia resort wear, sunglasses, fragrance, and leather goods',
      minX: 43.4,
      maxX: 60.6,
      minZ: -6.0,
      maxZ: 8.0,
      openFace: 'south',
      doorCenter: 52.0,
      wallColor: '#f3ede3',
      trimColor: '#2d2623',
      floorMat,
      floorSurface: 'marble',
      ceilingColor: '#faf6ef',
      lightColor: '#fff1d4',
      signBg: '#1c1715',
      signFg: '#ffe4b5',
      signAccent: '#d8b062',
      awningColor: '#3d2d29',
      mapColor: '#f2c97d',
    });

    const gold = new THREE.MeshStandardMaterial({ color: '#d8b062', metalness: 0.85, roughness: 0.22 });
    const podiumMat = new THREE.MeshStandardMaterial({ color: '#e5dccd', roughness: 0.35 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#5c2c35', roughness: 0.85 });

    // Plush cream woven area rug anchoring the center showroom
    const rug = new THREE.Mesh(
      new RoundedBoxGeometry(7.2, 0.03, 5.2, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: '#e0d3bf', roughness: 0.96 })
    );
    rug.position.set(52.0, 0.055, 0.6);
    this.group.add(rug);

    // Center glass luxury accessories vitrine (handbags, perfume, sunglasses!)
    this.addRoundedBox(49.6, 54.4, 0.04, 0.86, -0.7, 1.9, podiumMat, 0.04, true);
    const vitrineGlass = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.62, 2.3),
      new THREE.MeshPhysicalMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.24, roughness: 0.05 })
    );
    vitrineGlass.position.set(52.0, 1.18, 0.6);
    this.group.add(vitrineGlass);
    // Crisp gold corner trim framing the vitrine glass
    for (const vx of [49.7, 54.3]) {
      for (const vz of [-0.55, 1.75]) {
        const vp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.05), gold);
        vp.position.set(vx, 1.18, vz);
        this.group.add(vp);
      }
    }
    const vCap = new THREE.Mesh(new THREE.BoxGeometry(4.66, 0.035, 2.36), gold);
    vCap.position.set(52.0, 1.50, 0.6);
    this.group.add(vCap);
    // Perfume bottles & handbags inside vitrine
    const accCols = ['#e6b85c', '#c93c4f', '#2e597d', '#e8d2a6'];
    for (let i = 0; i < 4; i++) {
      const bag = new THREE.Mesh(
        new RoundedBoxGeometry(0.42, 0.34, 0.22, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: accCols[i], roughness: 0.45 })
      );
      bag.position.set(50.3 + i * 1.1, 1.04, 0.35);
      this.group.add(bag);
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 0.26, 12),
        new THREE.MeshPhysicalMaterial({ color: i % 2 === 0 ? '#ffd280' : '#ff9eb5', roughness: 0.1, clearcoat: 1.0 })
      );
      bottle.position.set(50.5 + i * 1.05, 0.99, 1.05);
      this.group.add(bottle);
    }

    // 3 Sculpted Dress-Form Mannequins on lit marble plinths (NO overlap with stylist desk!)
    const outfits: [string, string][] = [
      ['#9c2c38', '#232833'],
      ['#254266', '#e6dcd0'],
      ['#d49d46', '#332b26'],
    ];
    [46.8, 52.0, 57.2].forEach((mx, idx) => {
      this.addRoundedBox(mx - 0.68, mx + 0.68, 0.04, 0.38, -4.9, -3.5, podiumMat, 0.04, true);
      const man = createDressMannequin(outfits[idx][0], outfits[idx][1], gold);
      man.position.set(mx, 0.38, -4.2);
      this.group.add(man);
    });

    // Brass Clothing Racks along West & North-East walls (leaving East wall free for stylist desk!)
    const rackClothes = ['#39465c', '#c98a5b', '#e8ded0', '#70353f', '#2d5748'];
    for (let i = 0; i < 6; i++) {
      const coat = new THREE.Mesh(
        new RoundedBoxGeometry(0.32, 0.95, 0.48, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: rackClothes[i % rackClothes.length], roughness: 0.72 })
      );
      coat.position.set(44.8, 1.28, -1.6 + i * 0.96);
      this.group.add(coat);
    }
    const barW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 6.2), gold);
    barW.position.set(44.8, 1.85, 0.8);
    this.group.add(barW);
    this.colliders.push({ minX: 44.4, maxX: 45.2, minY: 0, maxY: 2.0, minZ: -2.2, maxZ: 3.9, active: true });

    // Arched Full-Length Dressing Room Mirror & Velvet Curtain (NW Corner)
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 2.35),
      new THREE.MeshPhysicalMaterial({ color: '#dce8f2', metalness: 0.96, roughness: 0.06, envMapIntensity: 1.8 })
    );
    mirror.position.set(43.82, 1.38, -4.2);
    mirror.rotation.y = Math.PI / 2;
    this.group.add(mirror);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.55, 1.5), gold);
    frame.position.set(43.76, 1.38, -4.2);
    this.group.add(frame);
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.75, 12), velvetMat);
    curtain.position.set(44.0, 1.4, -3.15);
    this.group.add(curtain);

    // Tufted Leather Seating Bench facing vitrine
    this.addRoundedBox(50.2, 53.8, 0.04, 0.48, 3.8, 4.75, new THREE.MeshStandardMaterial({ color: '#3b2c25', roughness: 0.5 }), 0.08, true);

    // Framed Fashion Lookbook Posters on back wall
    [49.4, 54.6].forEach((px, i) => {
      const p = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 2.2),
        new THREE.MeshBasicMaterial({
          map: createPosterTexture(i === 0 ? 'AUTUMN EDIT' : 'COASTAL SILK', 'AURELIA ATELIER', i === 0 ? '#5c2c35' : '#254266', '#f0c26b'),
        })
      );
      p.position.set(px, 2.45, -5.7);
      this.group.add(p);
    });

    // Stylist Desk relocated cleanly to East wall (Z = 2.6..5.8) — ZERO overlap with mannequin #3!
    this.addRoundedBox(57.2, 58.6, 0.04, 1.05, 2.6, 5.8, new THREE.MeshStandardMaterial({ color: '#382a23', roughness: 0.38 }), 0.04, true);
    const pos = createCashRegister();
    pos.position.set(57.9, 1.05, 4.2);
    pos.rotation.y = -Math.PI / 2;
    this.group.add(pos);
    this.addShopkeeper(59.3, 4.2, -Math.PI / 2, '#1f232c', '#d8b062', '#523424', '#f0c6a4');

    const plant = createIndoorPlant(1.0);
    plant.position.set(59.4, 0.04, 6.7);
    this.group.add(plant);

    // 4 Interactions
    this.interactables.push({
      id: 'boutique-browse',
      label: () => 'Buy Aurelia Gold Aviators',
      position: new THREE.Vector3(52.0, 1.2, 0.6),
      radius: 3.1,
      onInteract: () => {
        this.callbacks.onGiveItem('gold-aviators');
      },
    });
    this.interactables.push({
      id: 'boutique-mirror',
      label: () => 'Check Outfit in Full-Length Mirror',
      position: new THREE.Vector3(44.5, 1.4, -4.2),
      radius: 2.8,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Dressing Room', 'Looking effortlessly sharp in resort-ready tailoring!');
      },
    });
    this.interactables.push({
      id: 'boutique-perfume',
      label: () => 'Buy "Midnight Harbor" Perfume',
      position: new THREE.Vector3(50.8, 1.15, 1.4),
      radius: 2.7,
      onInteract: () => {
        this.callbacks.onGiveItem('midnight-perfume');
      },
    });
    this.interactables.push({
      id: 'boutique-stylist',
      label: () => 'Chat with Elena (Stylist)',
      position: new THREE.Vector3(57.3, 1.35, 4.2),
      radius: 3.2,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Elena — Galleria Boutique', 'Our pearl executive sedan is parked right out front — matches the Autumn Edit beautifully!');
      },
    });
  }

  // =========================================================================
  // 3. AURELIA BAKERY (North half of Building (-52, 44))
  // =========================================================================
  private buildAureliaBakery(): void {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createOakFloorTexture(3, 2),
      roughness: 0.55,
    });
    this.createRoomShell({
      id: 'bakery',
      name: 'AURELIA BAKERY',
      kicker: 'ARTS & CAFE QUARTER • ARTISAN PATISSERIE',
      subtitle: 'Warm brioche, almond croissants, macarons, and sourdough loaves',
      minX: -60.6,
      maxX: -43.4,
      minZ: 35.0,
      maxZ: 42.2,
      openFace: 'north',
      doorCenter: -52.0,
      wallColor: '#f6eadb',
      trimColor: '#8c4c35',
      floorMat,
      floorSurface: 'wood',
      ceilingColor: '#fbf3e7',
      lightColor: '#ffe3b3',
      signBg: '#241b17',
      signFg: '#ffe6c7',
      signAccent: '#f2b36b',
      awningColor: '#c96f4b',
      mapColor: '#f2a86b',
    });

    const wood = new THREE.MeshStandardMaterial({ color: '#784e34', roughness: 0.58 });
    const glassCase = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
    });

    // Rounded Patisserie Display Counter with tiered pastries, donuts, cakes & macarons
    this.addRoundedBox(-57.5, -46.8, 0.04, 0.96, 39.2, 40.4, wood, 0.05, true);
    this.addBox(-57.3, -47.0, 0.96, 1.48, 39.25, 40.25, glassCase, false);

    const pastryMat = new THREE.MeshStandardMaterial({ color: '#d99341', roughness: 0.62 });
    const cakeMat = new THREE.MeshStandardMaterial({ color: '#f2a7b8', roughness: 0.48 });
    const macCols = ['#f9a8d4', '#86efac', '#fde047', '#93c5fd', '#fca5a5'];
    for (let i = 0; i < 8; i++) {
      const px = -56.4 + i * 1.25;
      if (i < 5) {
        const item = new THREE.Mesh(
          i % 2 === 0 ? new THREE.CylinderGeometry(0.26, 0.26, 0.24, 14) : new THREE.SphereGeometry(0.22, 10, 8),
          i % 2 === 0 ? cakeMat : pastryMat
        );
        item.position.set(px, 1.13, 39.75);
        item.scale.y = i % 2 === 0 ? 1 : 0.62;
        this.group.add(item);
      } else {
        // Pastel macarons pyramid!
        for (let m = 0; m < 3; m++) {
          const mac = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12),
            new THREE.MeshStandardMaterial({ color: macCols[(i + m) % macCols.length], roughness: 0.45 })
          );
          mac.position.set(px - 0.15 + m * 0.18, 1.04 + (m === 1 ? 0.08 : 0), 39.75);
          this.group.add(mac);
        }
      }
    }
    const pos = createCashRegister();
    pos.position.set(-47.8, 0.96, 39.8);
    this.group.add(pos);

    // Chalkboard Patisserie Menu on South Back Wall
    const menu = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.85),
      new THREE.MeshBasicMaterial({
        map: createMenuBoardTexture(
          'FRESH FROM THE OVEN',
          [
            ['Almond Croissant', '$4.50'],
            ['Artisan Sourdough Loaf', '$7.00'],
            ['Parisian Macaron Box (6)', '$12.00'],
            ['Brioche Cinnamon Roll', '$4.75'],
          ],
          '#1e2421',
          '#f8eee0',
          '#f2b36b'
        ),
      })
    );
    menu.position.set(-52.0, 2.75, 41.9);
    menu.rotation.y = Math.PI;
    this.group.add(menu);

    // Baker NPC behind counter
    this.addShopkeeper(-52.0, 41.1, Math.PI, '#f5f5f5', '#c96f4b', '#4d3324', '#ebc09b');

    // Warm Brick Wood-Fired Oven on West wall + chimney + flour sacks
    const brickMat = new THREE.MeshStandardMaterial({ color: '#8f4432', roughness: 0.85 });
    this.addRoundedBox(-60.2, -58.6, 0.04, 2.35, 37.5, 41.2, brickMat, 0.14, true);
    this.addBox(-59.9, -58.9, 2.35, 4.35, 38.7, 40.0, brickMat, false);
    const ovenGlow = new THREE.MeshStandardMaterial({
      color: '#ff9642',
      emissive: '#ff6e1a',
      emissiveIntensity: 0.9,
    });
    this.emissiveMats.push(ovenGlow);
    this.addBox(-58.6, -58.52, 0.92, 1.62, 38.6, 40.1, ovenGlow, false);

    // Burlap Flour Sacks beside oven
    const sackMat = new THREE.MeshStandardMaterial({ color: '#c4ab82', roughness: 0.94 });
    for (let s = 0; s < 2; s++) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), sackMat);
      sack.scale.set(1.0, 1.25, 0.82);
      sack.position.set(-59.5 + s * 0.55, 0.36, 36.6);
      this.group.add(sack);
    }

    // East Wall Artisan Baguette Rack + Cozy Window Bistro Table!
    this.addRoundedBox(-44.6, -43.7, 0.04, 2.2, 38.2, 41.4, wood, 0.04, true);
    for (let b = 0; b < 5; b++) {
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 8), pastryMat);
      bag.rotation.z = 0.22;
      bag.position.set(-44.3, 1.25, 38.8 + b * 0.45);
      this.group.add(bag);
    }
    const marble = new THREE.MeshStandardMaterial({ color: '#f2ece3', roughness: 0.24 });
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 16), marble);
    tableTop.position.set(-46.8, 0.78, 36.8);
    this.group.add(tableTop);
    const tablePed = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.22, 0.78, 10), wood);
    tablePed.position.set(-46.8, 0.39, 36.8);
    this.group.add(tablePed);
    this.colliders.push({ minX: -47.4, maxX: -46.2, minY: 0, maxY: 0.9, minZ: 36.2, maxZ: 37.4, active: true });
    const ch = createBistroChair(wood, new THREE.MeshStandardMaterial({ color: '#c96f4b', roughness: 0.8 }));
    ch.position.set(-45.9, 0.04, 36.8);
    ch.rotation.y = -Math.PI / 2;
    this.group.add(ch);

    // 4 Interactions
    this.interactables.push({
      id: 'bakery-pastry',
      label: () => 'Order a Warm Almond Croissant',
      position: new THREE.Vector3(-52.0, 1.35, 39.6),
      radius: 3.2,
      onInteract: () => {
        this.callbacks.onGiveItem('almond-croissant');
      },
    });
    let macIdx = 0;
    const macBoxes = ['Rose & Pistachio', 'Salted Caramel & Vanilla', 'Lemon Yuzu & Lavender'];
    this.interactables.push({
      id: 'bakery-macarons',
      label: () => 'Buy Parisian Macaron Box',
      position: new THREE.Vector3(-49.2, 1.3, 39.6),
      radius: 2.8,
      onInteract: () => {
        const box = macBoxes[macIdx % macBoxes.length];
        macIdx++;
        void box;
        this.callbacks.onGiveItem('macaron-box');
      },
    });
    this.interactables.push({
      id: 'bakery-oven',
      label: () => 'Peek Into Wood-Fired Oven',
      position: new THREE.Vector3(-58.2, 1.3, 39.3),
      radius: 2.9,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Brick Hearth', 'Crackling oak embers at 475°F — crusty sourdough loaves blister to golden perfection inside.');
      },
    });
    this.interactables.push({
      id: 'bakery-seat',
      label: () => 'Sit at Window Bistro Table',
      position: new THREE.Vector3(-45.9, 0.9, 36.8),
      radius: 2.5,
      onInteract: () => {
        this.callbacks.onSitSeat(
          new THREE.Vector3(-45.9, 1.24, 36.8),
          new THREE.Vector3(-47.2, 0.06, 35.8),
          Math.PI / 2
        );
      },
    });
  }

  // =========================================================================
  // 4. LUNA COFFEE ROASTERS (South half of Building (-52, 44))
  // =========================================================================
  private buildLunaCoffee(): void {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createOakFloorTexture(4, 3),
      roughness: 0.58,
    });
    this.createRoomShell({
      id: 'coffee',
      name: 'LUNA COFFEE ROASTERS',
      kicker: 'ARTS & CAFE QUARTER • SPECIALTY CAFE',
      subtitle: 'Small-batch copper roasting, velvety espresso, and cozy lounge booths',
      minX: -60.6,
      maxX: -43.0,
      minZ: 42.6,
      maxZ: 52.6,
      openFace: 'east',
      doorCenter: 47.6,
      wallColor: '#382a24',
      trimColor: '#253d34',
      floorMat,
      floorSurface: 'wood',
      ceilingColor: '#2b201b',
      lightColor: '#ffd494',
      signBg: '#1d1512',
      signFg: '#ffdfa3',
      signAccent: '#e3a857',
      awningColor: '#305447',
      mapColor: '#e3a857',
    });

    const barWood = new THREE.MeshStandardMaterial({ color: '#5c3b27', roughness: 0.55 });
    const marble = new THREE.MeshStandardMaterial({ color: '#ede6da', roughness: 0.24 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#d2dae2', metalness: 0.85, roughness: 0.18 });
    const copper = new THREE.MeshStandardMaterial({ color: '#c87544', metalness: 0.82, roughness: 0.24 });

    // Espresso Bar along West back wall + dual-group machine + POS + pour-over kettles
    this.addRoundedBox(-58.2, -56.6, 0.04, 1.05, 44.0, 50.6, barWood, 0.04, true);
    this.addRoundedBox(-58.3, -56.5, 1.05, 1.15, 43.9, 50.7, marble, 0.03, false);
    this.addRoundedBox(-57.8, -57.0, 1.15, 1.78, 46.8, 48.6, chrome, 0.04, false);
    const pos = createCashRegister();
    pos.position.set(-57.4, 1.15, 45.4);
    pos.rotation.y = Math.PI / 2;
    this.group.add(pos);

    // Syrups & Bean Bag Shelf along West wall behind barista
    this.addRoundedBox(-60.3, -59.8, 1.4, 1.5, 44.4, 50.4, barWood, 0.02, false);
    const syrupCols = ['#a16207', '#713f12', '#15803d', '#991b1b', '#d97706'];
    for (let s = 0; s < 5; s++) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.065, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: syrupCols[s], roughness: 0.25 })
      );
      bottle.position.set(-60.05, 1.67, 45.0 + s * 0.42);
      this.group.add(bottle);
    }

    // Chalkboard Menu behind barista
    const menuSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 1.6),
      new THREE.MeshBasicMaterial({
        map: createMenuBoardTexture(
          'LUNA ROASTERS • MENU',
          [
            ['Double Espresso', '$3.75'],
            ['Honey Oat Latte', '$5.50'],
            ['Kyoto Matcha Whisk', '$5.25'],
            ['Single-Origin Pour-Over', '$6.00'],
          ],
          '#19211d',
          '#f5ebd6',
          '#e3a857'
        ),
      })
    );
    menuSign.position.set(-60.3, 2.75, 47.6);
    menuSign.rotation.y = Math.PI / 2;
    this.group.add(menuSign);

    this.addShopkeeper(-59.1, 47.6, Math.PI / 2, '#2d473d', '#4a3222', '#1c1816', '#d19973');

    // Animated Rotating Copper Coffee Bean Roaster (SW corner!)
    this.addRoundedBox(-59.2, -57.8, 0.04, 1.05, 50.8, 52.0, barWood, 0.04, true);
    this.roasterDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.85, 18), copper);
    this.roasterDrum.rotation.z = Math.PI / 2;
    this.roasterDrum.position.set(-58.5, 1.48, 51.4);
    this.group.add(this.roasterDrum);
    const hopper = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.44, 14), copper);
    hopper.rotation.x = Math.PI;
    hopper.position.set(-58.5, 2.08, 51.4);
    this.group.add(hopper);

    // Sculpted Indoor Cafe Tables with Real Bistro Chairs, Mugs & Laptop!
    const chairSeatMat = new THREE.MeshStandardMaterial({ color: '#c47b46', roughness: 0.78 });
    for (const [tx, tz] of [
      [-51.0, 44.8],
      [-51.0, 50.4],
      [-47.0, 50.4],
    ]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.07, 18), marble);
      top.position.set(tx, 0.78, tz);
      this.group.add(top);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 0.78, 10), barWood);
      ped.position.set(tx, 0.39, tz);
      this.group.add(ped);
      this.colliders.push({ minX: tx - 0.65, maxX: tx + 0.65, minY: 0, maxY: 0.9, minZ: tz - 0.65, maxZ: tz + 0.65, active: true });

      const ch = createBistroChair(barWood, chairSeatMat);
      ch.position.set(tx + 0.92, 0.04, tz);
      ch.rotation.y = -Math.PI / 2;
      this.group.add(ch);

      // Ceramic latte mug on table
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.055, 0.11, 12),
        new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.3 })
      );
      mug.position.set(tx + 0.2, 0.87, tz - 0.15);
      this.group.add(mug);
    }

    // Extra Cafe Customer NPC
    this.addPatron(-54.2, 46.2, -Math.PI / 2, 'male', '#324861', '#24272f', '#382419', '#e6b894');

    // Warm framed coffee origin posters on side walls
    const posterN = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.9),
      new THREE.MeshBasicMaterial({ map: createPosterTexture('ETHIOPIA', 'GUJI ROAST', '#4a2b1d', '#e3a857') })
    );
    posterN.position.set(-51.8, 2.35, 42.92);
    this.group.add(posterN);
    const posterS = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.9),
      new THREE.MeshBasicMaterial({ map: createPosterTexture('LUNA CAFE', 'EST. 2024', '#1d362c', '#e3a857') })
    );
    posterS.position.set(-51.8, 2.35, 52.28);
    posterS.rotation.y = Math.PI;
    this.group.add(posterS);

    const plant = createIndoorPlant(0.9);
    plant.position.set(-44.4, 0.04, 51.3);
    this.group.add(plant);

    // 4 Interactions
    this.interactables.push({
      id: 'luna-latte',
      label: () => 'Order a Signature Luna Oat Latte',
      position: new THREE.Vector3(-56.6, 1.35, 47.6),
      radius: 3.3,
      onInteract: () => {
        this.callbacks.onGiveItem('luna-latte');
      },
    });
    this.interactables.push({
      id: 'luna-roaster',
      label: () => 'Inspect Copper Bean Roaster',
      position: new THREE.Vector3(-57.6, 1.4, 51.2),
      radius: 2.8,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Small-Batch Roaster', 'Warm Ethiopian Guji beans tumbling at 392°F — notes of jasmine, honey & dark chocolate.');
      },
    });
    let playlistIdx = 0;
    const playlists = ['Rainy Meridian Lo-Fi', 'Sunday Bossa Nova', 'Late-Night Espresso Jazz'];
    this.interactables.push({
      id: 'luna-music',
      label: () => 'Switch Cafe Lo-Fi Playlist',
      position: new THREE.Vector3(-56.8, 1.25, 44.6),
      radius: 2.9,
      onInteract: () => {
        this.sound.playArcadeBleep(true);
        const pl = playlists[playlistIdx % playlists.length];
        playlistIdx++;
        this.callbacks.onShowToast('Cafe Speakers', `Now spinning: "${pl}" across Luna Coffee Roasters.`);
      },
    });
    this.interactables.push({
      id: 'luna-seat',
      label: () => 'Relax at Cafe Table',
      position: new THREE.Vector3(-50.0, 0.9, 44.8),
      radius: 2.5,
      onInteract: () => {
        this.callbacks.onSitSeat(
          new THREE.Vector3(-50.05, 1.25, 44.8),
          new THREE.Vector3(-49.2, 0.06, 46.2),
          Math.PI / 2
        );
      },
    });
  }

  // =========================================================================
  // 5. METRO BOOKS & VINYL (Ground floor of Building (-52, 67))
  // =========================================================================
  private buildMetroBooks(): void {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createOakFloorTexture(5, 5),
      roughness: 0.65,
    });
    this.createRoomShell({
      id: 'books',
      name: 'METRO BOOKS & VINYL',
      kicker: 'ARTS & CAFE QUARTER • BOOKSHOP & RECORDS',
      subtitle: 'Floor-to-ceiling spines, rare jazz pressings, and a cozy reading nook',
      minX: -60.6,
      maxX: -43.0,
      minZ: 57.9,
      maxZ: 76.1,
      openFace: 'east',
      doorCenter: 67.0,
      wallColor: '#293242',
      trimColor: '#4f3220',
      floorMat,
      floorSurface: 'wood',
      ceilingColor: '#252b36',
      lightColor: '#ffdfa8',
      signBg: '#142038',
      signFg: '#f5e9cf',
      signAccent: '#f0c26b',
      awningColor: '#8f2d38',
      mapColor: '#d9717c',
    });

    const shelfWood = new THREE.MeshStandardMaterial({ color: '#593722', roughness: 0.6 });
    const brass = new THREE.MeshStandardMaterial({ color: '#d8b062', metalness: 0.85, roughness: 0.25 });

    // Tall Double-Sided Library Bookcases with Detailed Spine Textures!
    for (const bx of [-56.0, -51.5, -47.2]) {
      for (const bz of [62.0, 72.0]) {
        this.addRoundedBox(bx - 0.45, bx + 0.45, 0.04, 2.48, bz - 2.3, bz + 2.3, shelfWood, 0.03, true);
        for (let r = 0; r < 4; r++) {
          const spineTex = createBookSpineRowTexture(Math.abs(Math.floor(bx + bz)) + r);
          const rowMat = new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.72 });
          const rowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 4.2), rowMat);
          rowStrip.position.set(bx, 0.44 + r * 0.56, bz);
          this.group.add(rowStrip);
        }
      }
    }

    // Leaning wooden library ladder against West shelves
    const lad = new THREE.Group();
    lad.position.set(-55.25, 0.04, 62.0);
    lad.rotation.z = 0.22;
    for (const lz of [-0.24, 0.24]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.55, 0.06), shelfWood);
      rail.position.set(0, 1.28, lz);
      lad.add(rail);
    }
    for (let st = 0; st < 7; st++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), brass);
      rung.position.set(0, 0.32 + st * 0.34, 0);
      lad.add(rung);
    }
    this.group.add(lad);

    // Featured "Staff Picks" Display Table right inside the entrance
    this.addRoundedBox(-47.0, -45.4, 0.04, 0.85, 65.8, 68.2, shelfWood, 0.04, true);
    const pickCols = ['#8f2d38', '#2a4d72', '#d49d46', '#286146'];
    for (let i = 0; i < 4; i++) {
      const book = new THREE.Mesh(
        new RoundedBoxGeometry(0.32, 0.08, 0.42, 2, 0.01),
        new THREE.MeshStandardMaterial({ color: pickCols[i], roughness: 0.55 })
      );
      book.position.set(-46.2, 0.89, 66.2 + i * 0.52);
      book.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.14;
      this.group.add(book);
    }

    // Expanded Vinyl Listening Station with Animated Spinning Turntable & Tonearm!
    const crateWood = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.65 });
    this.addRoundedBox(-59.8, -58.2, 0.04, 1.0, 64.5, 69.5, crateWood, 0.04, true);
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.08, 0.84, 2, 0.02), new THREE.MeshStandardMaterial({ color: '#262930', roughness: 0.35 }));
    plinth.position.set(-59.0, 1.04, 67.0);
    this.group.add(plinth);
    this.vinylPlatter = new THREE.Group();
    this.vinylPlatter.position.set(-59.0, 1.09, 67.0);
    const record = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.02, 24),
      new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.22, metalness: 0.55 })
    );
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16),
      new THREE.MeshBasicMaterial({ color: '#e6a84c' })
    );
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.025), new THREE.MeshBasicMaterial({ color: '#333b4a' }));
    this.vinylPlatter.add(record, label, stripe);
    this.group.add(this.vinylPlatter);

    // Colorful Album Art Posters framed on West wall
    [65.5, 67.0, 68.5].forEach((az, i) => {
      const p = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 1.5),
        new THREE.MeshBasicMaterial({
          map: createPosterTexture(
            ['BLUE NOTE', 'MERIDIAN 64', 'HARBOR JAZZ'][i],
            'VINYL LP',
            ['#1b355c', '#5c2635', '#204a42'][i],
            '#f0c26b'
          ),
        })
      );
      p.position.set(-60.3, 2.55, az);
      p.rotation.y = Math.PI / 2;
      this.group.add(p);
    });

    // Cozy Leather Reading Nook in NW Corner (Rug + Armchair + Brass Floor Lamp!)
    const nookRug = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.025, 2.8),
      new THREE.MeshStandardMaterial({ color: '#6b2630', roughness: 0.95 })
    );
    nookRug.position.set(-58.4, 0.055, 60.4);
    this.group.add(nookRug);
    const leather = new THREE.MeshStandardMaterial({ color: '#783f26', roughness: 0.48 });
    this.addRoundedBox(-59.3, -58.2, 0.04, 0.48, 59.8, 61.0, leather, 0.08, true);
    this.addRoundedBox(-59.4, -59.0, 0.48, 1.08, 59.8, 61.0, leather, 0.07, true);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.9, 8), brass);
    lampPole.position.set(-59.2, 0.98, 61.45);
    this.group.add(lampPole);
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.28, 14), new THREE.MeshBasicMaterial({ color: '#ffe6b0' }));
    lampShade.position.set(-59.2, 1.95, 61.45);
    this.group.add(lampShade);

    // Checkout Desk + POS + Bookshop Owner Eleanor
    this.addRoundedBox(-53.5, -49.5, 0.04, 1.02, 66.2, 67.8, shelfWood, 0.04, true);
    const pos = createCashRegister();
    pos.position.set(-52.4, 1.02, 67.0);
    this.group.add(pos);
    this.addShopkeeper(-51.5, 68.4, Math.PI, '#5c3c2e', '#26374d', '#b8b2a8', '#e8be9c');

    // 4 Interactions
    const tracks = ['Midnight on Meridian Ave (1964)', 'Velvet Harbor Trio', 'Sunset Brass Quintet'];
    this.interactables.push({
      id: 'books-vinyl',
      label: () => 'Spin / Switch Jazz Vinyl Record',
      position: new THREE.Vector3(-58.8, 1.2, 67.0),
      radius: 3.2,
      onInteract: () => {
        this.sound.playArcadeBleep(true);
        this.vinylSpinning = true;
        const name = tracks[this.vinylTrackIdx % tracks.length];
        this.vinylTrackIdx++;
        this.callbacks.onShowToast('Vinyl Turntable', `Needle drops onto "${name}" — warm saxophone fills the bookshop.`);
      },
    });
    let bookPickIdx = 0;
    const bookPickIds = ['book-architecture', 'book-noir', 'book-meridian', 'book-coffee'];
    this.interactables.push({
      id: 'books-picks',
      label: () => 'Buy Staff Pick Book',
      position: new THREE.Vector3(-46.2, 1.05, 67.0),
      radius: 2.8,
      onInteract: () => {
        const id = bookPickIds[bookPickIdx % bookPickIds.length];
        bookPickIdx++;
        this.callbacks.onGiveItem(id);
      },
    });
    this.interactables.push({
      id: 'books-buy-vinyl',
      label: () => 'Buy Vintage Jazz Vinyl LP',
      position: new THREE.Vector3(-58.8, 1.15, 65.2),
      radius: 2.9,
      onInteract: () => {
        this.callbacks.onGiveItem('jazz-vinyl');
      },
    });
    this.interactables.push({
      id: 'books-nook',
      label: () => 'Read in Leather Reading Nook',
      position: new THREE.Vector3(-58.3, 0.9, 60.4),
      radius: 2.6,
      onInteract: () => {
        this.callbacks.onSitSeat(
          new THREE.Vector3(-58.5, 1.18, 60.4),
          new THREE.Vector3(-57.4, 0.06, 61.6),
          -Math.PI / 2
        );
      },
    });
    let loreIdx = 0;
    const lore = [
      'Did you know The Grand Meridian was built in 1928? There is a lovely rooftop pool & hot tub up on Floor 3!',
      'Our rarest pressing is the 1964 "Midnight on Meridian Ave" — give it a spin on the turntable behind me.',
      'The harbor pier just south of the park is magical at Golden Sunset — press T anytime to see it!',
    ];
    this.interactables.push({
      id: 'books-owner',
      label: () => 'Chat with Eleanor (Owner)',
      position: new THREE.Vector3(-51.5, 1.35, 67.0),
      radius: 3.1,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Eleanor — Metro Books', lore[loreIdx % lore.length]);
        loreIdx++;
      },
    });
  }

  // =========================================================================
  // 6. STARLIGHT CINEMA (North half of Building (+52, 44))
  // =========================================================================
  private buildStarlightCinema(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#61192b', roughness: 0.9 });
    this.createRoomShell({
      id: 'cinema',
      name: 'STARLIGHT CINEMA',
      kicker: 'NEON MIDTOWN • CLASSIC THEATER',
      subtitle: 'Velvet seats, buttered popcorn, film posters, and switchable reels',
      minX: 43.4,
      maxX: 60.6,
      minZ: 35.0,
      maxZ: 42.2,
      openFace: 'north',
      doorCenter: 52.0,
      wallColor: '#23172b',
      trimColor: '#4f1b32',
      floorMat,
      floorSurface: 'carpet',
      ceilingColor: '#171021',
      lightColor: '#ffd485',
      signBg: '#1b1326',
      signFg: '#ffe58c',
      signAccent: '#ff70a6',
      awningColor: '#782040',
      mapColor: '#ff70a6',
    });

    const counterMat = new THREE.MeshStandardMaterial({ color: '#781d34', roughness: 0.55 });
    const brass = new THREE.MeshStandardMaterial({ color: '#e0b863', metalness: 0.8, roughness: 0.25 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#9c213b', roughness: 0.86 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#3b2420', roughness: 0.65 });

    // Concession Counter, Popcorn Popper, Candy Vitrine & POS
    this.addRoundedBox(44.4, 48.8, 0.04, 1.05, 39.2, 40.4, counterMat, 0.05, true);
    const popperGlow = new THREE.MeshStandardMaterial({
      color: '#ffe985',
      emissive: '#ffbe3d',
      emissiveIntensity: 0.7,
    });
    this.emissiveMats.push(popperGlow);
    this.addBox(45.1, 46.1, 1.05, 1.92, 39.4, 40.2, popperGlow, false);
    const pos = createCashRegister();
    pos.position.set(47.8, 1.05, 39.8);
    pos.rotation.y = Math.PI;
    this.group.add(pos);
    this.addShopkeeper(46.8, 41.0, Math.PI, '#8a223a', '#1c1824', '#261a14', '#e3b48f');

    // Velvet Rope Brass Stanchions guiding lobby queue
    [49.4, 50.6].forEach((sx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 0.96, 10), brass);
      post.position.set(sx, 0.5, 37.8);
      this.group.add(post);
    });
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.2, 8), velvetMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(50.0, 0.76, 37.8);
    this.group.add(rope);

    // Framed Movie Posters along West Lobby Wall
    [36.8, 38.6].forEach((pz, i) => {
      const poster = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 1.65),
        new THREE.MeshBasicMaterial({
          map: createPosterTexture(
            i === 0 ? 'HARBOR NOIR' : 'NEON 2099',
            'NOW SHOWING',
            i === 0 ? '#1b3545' : '#4a1959',
            '#ffd485'
          ),
        })
      );
      poster.position.set(43.7, 2.35, pz);
      poster.rotation.y = Math.PI / 2;
      this.group.add(poster);
    });

    // Giant Widescreen Movie Screen with Velvet Stage Curtains!
    this.cinemaScreenMat = new THREE.MeshBasicMaterial({
      map: createMovieStillTexture(0),
      color: '#ffffff',
    });
    const movieScreen = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.9), this.cinemaScreenMat);
    movieScreen.position.set(55.4, 2.25, 41.86);
    movieScreen.rotation.y = Math.PI;
    this.group.add(movieScreen);
    this.addBox(52.1, 58.7, 0.7, 3.8, 41.88, 41.95, brass, false);
    // Flanking plush theater drapes
    for (const cx of [52.0, 58.8]) {
      for (let f = 0; f < 3; f++) {
        const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.1, 10), velvetMat);
        fold.position.set(cx + (f - 1) * 0.26, 2.05, 41.68);
        this.group.add(fold);
      }
    }

    // Overhead Projector Booth Box casting subtle light beam
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(1.4, 4.2, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffe9b8',
        transparent: true,
        opacity: 0.06,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(55.4, 3.1, 39.2);
    this.group.add(beam);

    // Row of 5 Sculpted Plush Velvet Theater Seats with Armrests & Cupholders!
    for (let i = 0; i < 5; i++) {
      const sx = 52.6 + i * 1.4;
      const seat = createTheaterSeat(velvetMat, woodMat);
      seat.position.set(sx, 0.04, 38.0);
      this.group.add(seat);
      this.colliders.push({ minX: sx - 0.45, maxX: sx + 0.45, minY: 0, maxY: 0.9, minZ: 37.6, maxZ: 38.4, active: true });
    }

    // 4 Interactions
    this.interactables.push({
      id: 'cinema-popcorn',
      label: () => 'Grab Fresh Buttered Popcorn & Soda',
      position: new THREE.Vector3(46.6, 1.35, 39.6),
      radius: 3.1,
      onInteract: () => {
        this.callbacks.onGiveItem('cinema-popcorn');
      },
    });
    const reelNames = ['Midnight Over Aurelia', 'Harbor Noir (1954)', 'Neon Horizon 2099'];
    this.interactables.push({
      id: 'cinema-reel',
      label: () => 'Switch Screening Film Reel',
      position: new THREE.Vector3(52.1, 1.4, 39.8),
      radius: 3.2,
      onInteract: () => {
        this.sound.playSwitch();
        this.cinemaReelIdx = (this.cinemaReelIdx + 1) % 3;
        this.cinemaScreenMat.map = createMovieStillTexture(this.cinemaReelIdx as 0 | 1 | 2);
        this.cinemaScreenMat.needsUpdate = true;
        this.callbacks.onShowToast('Projection Booth', `Now screening: "${reelNames[this.cinemaReelIdx]}" on the big screen!`);
      },
    });
    this.interactables.push({
      id: 'cinema-posters',
      label: () => 'Inspect Framed Film Posters',
      position: new THREE.Vector3(44.2, 1.5, 37.7),
      radius: 2.9,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Starlight Marquee', 'Double feature tonight: "Harbor Noir (1954)" & the synth sci-fi classic "Neon Horizon 2099".');
      },
    });
    this.interactables.push({
      id: 'cinema-seat',
      label: () => 'Watch Movie in Velvet Seat',
      position: new THREE.Vector3(55.4, 0.9, 38.0),
      radius: 2.8,
      onInteract: () => {
        this.callbacks.onSitSeat(
          new THREE.Vector3(55.4, 1.24, 38.05),
          new THREE.Vector3(55.4, 0.06, 36.4),
          Math.PI
        );
      },
    });
  }

  // =========================================================================
  // 7. APEX ARCADE (South half of Building (+52, 44))
  // =========================================================================
  private buildApexArcade(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#17122b', roughness: 0.85 });
    this.createRoomShell({
      id: 'arcade',
      name: 'APEX ARCADE',
      kicker: 'NEON MIDTOWN • RETRO GAME HALL',
      subtitle: 'Pixel-art cabinets, plushie claw machine, prize bar & synth glow',
      minX: 43.0,
      maxX: 60.6,
      minZ: 42.6,
      maxZ: 52.6,
      openFace: 'west',
      doorCenter: 47.6,
      wallColor: '#181029',
      trimColor: '#2d1c54',
      floorMat,
      floorSurface: 'carpet',
      ceilingColor: '#120b21',
      lightColor: '#8cf2ff',
      signBg: '#180e29',
      signFg: '#6cf5ff',
      signAccent: '#ff63c8',
      awningColor: '#392263',
      mapColor: '#6cf5ff',
    });

    const cabBodyMat = new THREE.MeshStandardMaterial({ color: '#221c38', roughness: 0.42 });
    const joyMat = new THREE.MeshStandardMaterial({ color: '#ff3b5c', roughness: 0.25, metalness: 0.2 });
    const btnColors = ['#6cf5ff', '#ffcf4d', '#70ff8b'];

    // Neon Perimeter Accent Tubes along North & South walls
    const neonPink = new THREE.MeshStandardMaterial({ color: '#ff63c8', emissive: '#ff42b8', emissiveIntensity: 0.9 });
    const neonCyan = new THREE.MeshStandardMaterial({ color: '#6cf5ff', emissive: '#38e8ff', emissiveIntensity: 0.9 });
    this.emissiveMats.push(neonPink, neonCyan);
    this.addBox(44.2, 59.8, 3.6, 3.68, 42.9, 42.98, neonPink, false);
    this.addBox(44.2, 59.8, 3.6, 3.68, 52.22, 52.3, neonCyan, false);

    // 8 Detailed Pixel-Art Arcade Cabinets with 3D Joysticks, Buttons & Stools
    const addCabinet = (x: number, z: number, rotY: number, idx: number) => {
      const cab = new THREE.Group();
      cab.position.set(x, 0.04, z);
      cab.rotation.y = rotY;

      const body = new THREE.Mesh(new RoundedBoxGeometry(0.95, 2.08, 0.9, 2, 0.03), cabBodyMat);
      body.position.y = 1.04;
      cab.add(body);

      const deck = new THREE.Mesh(new RoundedBoxGeometry(0.96, 0.14, 0.56, 2, 0.02), cabBodyMat);
      deck.position.set(0, 1.0, 0.45);
      cab.add(deck);

      // 3D Ball-top Joystick & Arcade Buttons
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), new THREE.MeshStandardMaterial({ color: '#cfd6df', metalness: 0.8 }));
      stick.position.set(-0.24, 1.12, 0.48);
      cab.add(stick);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), joyMat);
      knob.position.set(-0.24, 1.18, 0.48);
      cab.add(knob);
      for (let b = 0; b < 3; b++) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.025, 10), new THREE.MeshBasicMaterial({ color: btnColors[b] }));
        btn.position.set(0.05 + b * 0.1, 1.08, 0.49 + (b % 2) * 0.06);
        cab.add(btn);
      }

      // Authentic Pixel-Art Game Screen!
      const scrMat = new THREE.MeshBasicMaterial({ map: createArcadeScreenTexture((idx % 4) as 0 | 1 | 2 | 3) });
      this.arcadeScreens.push(scrMat);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.58), scrMat);
      scr.position.set(0, 1.44, 0.462);
      scr.rotation.x = -0.14;
      cab.add(scr);

      const marquee = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.24),
        new THREE.MeshBasicMaterial({
          map: createSignTexture(['NEON DRIFT', 'STAR BLASTER', 'MAZE CHASER', 'CYBER FIGHT'][idx % 4], '#180e29', '#ffe58c', '#ff63c8', 256, 64),
        })
      );
      marquee.position.set(0, 1.9, 0.465);
      cab.add(marquee);

      this.group.add(cab);
      this.colliders.push({ minX: x - 0.55, maxX: x + 0.55, minY: 0, maxY: 2.1, minZ: z - 0.55, maxZ: z + 0.55, active: true });
    };

    for (let i = 0; i < 4; i++) {
      addCabinet(47.8 + i * 2.2, 43.5, 0, i);
      addCabinet(47.8 + i * 2.2, 51.7, Math.PI, i + 4);
    }

    // Center Illuminated Playable 3D Claw Machine!
    const clawX = 52.8;
    const clawZ = 47.6;
    this.clawMachine = new ClawMachineController(clawX, 0.04, clawZ, -Math.PI / 2, this.sound, {
      onPrizeWon: (prize, totalWon, remaining) =>
        this.callbacks.onClawPrizeWon(prize, totalWon, remaining),
      onToast: (speaker, text) => this.callbacks.onShowToast(speaker, text),
    });
    this.group.add(this.clawMachine.group);
    this.colliders.push(...this.clawMachine.colliders);

    // Illuminated Prize & Token Counter along East wall
    this.addRoundedBox(57.2, 58.4, 0.04, 1.05, 45.2, 50.0, cabBodyMat, 0.04, true);
    this.addBox(57.16, 57.22, 0.95, 1.05, 45.2, 50.0, neonPink, false);
    const freePlay = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.72),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('FREE PLAY • PRIZES', '#180e29', '#6cf5ff', '#ff63c8', 384, 72),
      })
    );
    freePlay.position.set(60.3, 3.25, 47.6);
    freePlay.rotation.y = -Math.PI / 2;
    this.group.add(freePlay);
    this.addShopkeeper(59.3, 47.6, -Math.PI / 2, '#2d1c54', '#5ef2ff', '#ff5ec4', '#ecc09d');

    // 4 Interactions
    this.interactables.push({
      id: 'arcade-play-race',
      label: () => 'Play "NEON DRIFT 1988"',
      position: new THREE.Vector3(47.8, 1.35, 44.1),
      radius: 2.9,
      onInteract: () => {
        this.sound.playArcadeBleep(false);
        this.arcadeRacingHigh += 1250 + Math.floor(Math.random() * 1400);
        this.callbacks.onShowToast('NEON DRIFT 1988', `NEW HIGH SCORE: ${this.arcadeRacingHigh.toLocaleString()} PTS! Sunset drift record smashed!`);
      },
    });
    this.interactables.push({
      id: 'arcade-play-shoot',
      label: () => 'Play "STAR BLASTER DX"',
      position: new THREE.Vector3(50.0, 1.35, 44.1),
      radius: 2.9,
      onInteract: () => {
        this.sound.playArcadeBleep(false);
        this.arcadeShooterHigh += 2400 + Math.floor(Math.random() * 2100);
        this.callbacks.onShowToast('STAR BLASTER DX', `BOSS CLEARED! Score: ${this.arcadeShooterHigh.toLocaleString()} PTS!`);
      },
    });
    this.interactables.push({
      id: 'arcade-claw',
      label: () => 'Play Claw Machine',
      position: new THREE.Vector3(clawX - 0.55, 1.35, clawZ),
      radius: 2.9,
      onInteract: () => {
        this.callbacks.onPlayClawMachine();
      },
    });
    this.interactables.push({
      id: 'arcade-clerk',
      label: () => 'Chat with Kai (Leaderboard)',
      position: new THREE.Vector3(57.4, 1.35, 47.6),
      radius: 3.2,
      onInteract: () => {
        this.sound.playArcadeBleep(false);
        this.callbacks.onShowToast(
          'Kai — Apex Arcade',
          `Records — Neon Drift: ${this.arcadeRacingHigh.toLocaleString()} • Star Blaster: ${this.arcadeShooterHigh.toLocaleString()} • Claw Prizes Won: ${this.clawMachine.getWonCount()}!`
        );
      },
    });
  }

  // =========================================================================
  // 8. MIDNIGHT RAMEN (Ground floor of Building (+52, 67))
  // =========================================================================
  private buildMidnightRamen(): void {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createOakFloorTexture(5, 5),
      roughness: 0.62,
    });
    this.createRoomShell({
      id: 'ramen',
      name: 'MIDNIGHT RAMEN',
      kicker: 'NEON MIDTOWN • NOODLE HOUSE',
      subtitle: 'Steaming tonkotsu broth, cedar counter stools, Noren drapes & glowing lanterns',
      minX: 43.0,
      maxX: 60.6,
      minZ: 57.9,
      maxZ: 76.1,
      openFace: 'west',
      doorCenter: 67.0,
      wallColor: '#36231c',
      trimColor: '#211613',
      floorMat,
      floorSurface: 'wood',
      ceilingColor: '#241814',
      lightColor: '#ffb86c',
      signBg: '#240d0e',
      signFg: '#ffb963',
      signAccent: '#ff5252',
      awningColor: '#992828',
      mapColor: '#ff7052',
    });

    const cedar = new THREE.MeshStandardMaterial({ color: '#9c6c44', roughness: 0.48 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#382218', roughness: 0.68 });
    const norenMat = new THREE.MeshStandardMaterial({ color: '#1b2d52', roughness: 0.85, side: THREE.DoubleSide });
    const glowTex = createGlowSpriteTexture();

    // Long Cedar Ramen Bar on East side
    this.addRoundedBox(54.2, 55.6, 0.04, 1.05, 61.5, 72.5, cedar, 0.04, true);

    // Indigo Noren Hanging Kitchen Curtains above the ramen bar (clear above menu!)
    for (let n = 0; n < 5; n++) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.54), norenMat);
      panel.position.set(55.4, 3.68, 63.0 + n * 2.0);
      panel.rotation.y = Math.PI / 2;
      this.group.add(panel);
    }

    // Wooden Menu Board on East wall behind Chef Kenji
    const menu = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.72),
      new THREE.MeshBasicMaterial({
        map: createMenuBoardTexture(
          'MIDNIGHT RAMEN • NOODLES',
          [
            ['18-Hour Tonkotsu Ramen', '$14.00'],
            ['Spicy Miso & Crispy Gyoza', '$16.50'],
            ['Black Garlic Chashu Bowl', '$15.50'],
            ['Roasted Hojicha Green Tea', '$3.50'],
          ],
          '#240d0e',
          '#ffecd2',
          '#ff7052'
        ),
      })
    );
    menu.position.set(60.3, 2.42, 67.0);
    menu.rotation.y = -Math.PI / 2;
    this.group.add(menu);

    // Simmering Stockpots behind counter with Animated Steam Wisps!
    const steel = new THREE.MeshStandardMaterial({ color: '#cfd6df', metalness: 0.85, roughness: 0.22 });
    this.addRoundedBox(58.4, 59.8, 0.04, 0.96, 63.8, 70.2, darkWood, 0.03, true);
    for (let p = 0; p < 2; p++) {
      const pz = 65.4 + p * 2.8;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 0.56, 16), steel);
      pot.position.set(59.0, 1.24, pz);
      this.group.add(pot);
      for (let s = 0; s < 3; s++) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: '#fff4e6',
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          })
        );
        sp.position.set(59.0, 1.6 + s * 0.4, pz);
        sp.scale.set(0.9, 0.9, 1);
        this.group.add(sp);
        this.steamWisps.push({ sprite: sp, baseX: 59.0, baseZ: pz, phase: p * 1.9 + s * 0.8 });
      }
    }

    // Bar Stools + Detailed Ceramic Ramen Bowls (egg, chashu, broth, chopsticks) + Sake Bottles
    const bowlMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.28 });
    const brothMat = new THREE.MeshStandardMaterial({ color: '#e6b865', emissive: '#a66d20', emissiveIntensity: 0.3 });
    const eggMat = new THREE.MeshStandardMaterial({ color: '#fff8e8', roughness: 0.5 });
    for (let i = 0; i < 5; i++) {
      const sz = 63.0 + i * 2.0;
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.66, 14), darkWood);
      stool.position.set(53.4, 0.36, sz);
      this.group.add(stool);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.16, 14), bowlMat);
      bowl.position.set(54.85, 1.13, sz);
      this.group.add(bowl);
      const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 14), brothMat);
      broth.position.set(54.85, 1.2, sz);
      this.group.add(broth);
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eggMat);
      egg.scale.set(1.0, 0.5, 1.2);
      egg.position.set(54.8, 1.23, sz + 0.06);
      this.group.add(egg);
    }
    const sake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.36, 10), new THREE.MeshStandardMaterial({ color: '#2b5e43', roughness: 0.25 }));
    sake.position.set(54.6, 1.24, 66.0);
    this.group.add(sake);

    // Gently Swaying Red & Amber Paper Lanterns hanging from ceiling cords
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#ff704d',
      emissive: '#ff4824',
      emissiveIntensity: 0.85,
      roughness: 0.6,
    });
    this.emissiveMats.push(lanternMat);
    for (const lz of [62.5, 67.0, 71.5]) {
      const lg = new THREE.Group();
      lg.position.set(53.8, SHOP_H - 0.2, lz);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 6), darkWood);
      cord.position.y = -0.36;
      lg.add(cord);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), lanternMat);
      orb.scale.y = 1.25;
      orb.position.y = -0.95;
      lg.add(orb);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, color: '#ff8a5c', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.35, depthWrite: false })
      );
      glow.position.y = -0.95;
      glow.scale.set(2.4, 2.4, 1);
      lg.add(glow);
      this.group.add(lg);
      this.lanterns.push(lg);
    }

    // Chef Kenji + Diner NPC
    this.addShopkeeper(57.2, 67.0, -Math.PI / 2, '#f5f2eb', '#8f2222', '#17171a', '#ebbf9a');
    this.addPatron(52.1, 68.1, Math.PI / 2, 'male', '#3e4a5e', '#232833', '#1c1816', '#e6b894');

    // Cushioned Izakaya Booth Tables along North & South walls
    for (const bz of [60.2, 73.8]) {
      this.addRoundedBox(47.0, 50.4, 0.04, 0.82, bz - 0.7, bz + 0.7, cedar, 0.04, true);
      const benchZ = bz < 67 ? bz - 1.35 : bz + 1.35;
      this.addRoundedBox(47.2, 50.2, 0.04, 0.48, benchZ - 0.32, benchZ + 0.32, new THREE.MeshStandardMaterial({ color: '#7a2222', roughness: 0.8 }), 0.04, true);
    }

    // Framed Woodblock Art on West flanks
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.9),
      new THREE.MeshBasicMaterial({ map: createPosterTexture('TOKYO NIGHT', 'RAMEN HOUSE', '#1c2d4a', '#ff7052') })
    );
    art.position.set(47.5, 2.35, 58.24);
    this.group.add(art);

    // 4 Interactions
    this.interactables.push({
      id: 'ramen-order',
      label: () => 'Order Steaming Tonkotsu Ramen',
      position: new THREE.Vector3(54.8, 1.35, 67.0),
      radius: 3.4,
      onInteract: () => {
        this.callbacks.onGiveItem('tonkotsu-ramen');
      },
    });
    this.interactables.push({
      id: 'ramen-miso',
      label: () => 'Try Spicy Miso & Crispy Gyoza',
      position: new THREE.Vector3(54.8, 1.35, 69.5),
      radius: 3.0,
      onInteract: () => {
        this.callbacks.onGiveItem('spicy-miso');
      },
    });
    this.interactables.push({
      id: 'ramen-tea',
      label: () => 'Pour Roasted Green Tea',
      position: new THREE.Vector3(54.6, 1.3, 66.0),
      radius: 2.6,
      onInteract: () => {
        this.callbacks.onGiveItem('roasted-tea');
      },
    });
    this.interactables.push({
      id: 'ramen-seat',
      label: () => 'Sit at the Cedar Ramen Bar',
      position: new THREE.Vector3(53.4, 0.85, 65.0),
      radius: 2.5,
      onInteract: () => {
        this.callbacks.onSitSeat(
          new THREE.Vector3(53.4, 1.32, 65.0),
          new THREE.Vector3(52.0, 0.06, 65.0),
          -Math.PI / 2
        );
      },
    });
  }

  public detectShopZone(pos: THREE.Vector3): ShopZoneBounds | null {
    if (pos.y > 4.2) return null;
    for (let i = 0; i < this.shopZones.length; i++) {
      const z = this.shopZones[i];
      if (pos.x >= z.minX && pos.x <= z.maxX && pos.z >= z.minZ && pos.z <= z.maxZ) {
        return z;
      }
    }
    return null;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    nightFactor: number,
    isDriving = false,
    isPlayingClaw = false
  ): void {
    // 1. Automatic sliding glass doors for all 8 shops (disabled while driving!)
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const dist = Math.hypot(playerPos.x - d.centerX, playerPos.z - d.centerZ);
      const shouldOpen = !isDriving && playerPos.y < 3.4 && dist < 4.8;
      if (shouldOpen && !d.wasOpen) {
        this.sound.playShopBell();
      }
      d.wasOpen = shouldOpen;
      d.openAmount = THREE.MathUtils.lerp(d.openAmount, shouldOpen ? 1 : 0, Math.min(1, dt * 7.2));
      const slide = d.openAmount * 1.68;

      if (d.axis === 'x') {
        d.doorL.position.x = d.baseL - slide;
        d.doorR.position.x = d.baseR + slide;
      } else {
        d.doorL.position.z = d.baseL - slide;
        d.doorR.position.z = d.baseR + slide;
      }
      d.collider.active = d.openAmount < 0.55;
    }

    // 2. Friendly shopkeeper wave/listen/talk/idle mocap state machine
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      n.head.rotation.y = Math.sin(elapsed * 0.9 + n.phase) * 0.22;
      const dist = Math.hypot(playerPos.x - n.posX, playerPos.z - n.posZ);
      const near = !isDriving && dist < 5.5 && playerPos.y < 3;
      if (near && !n.wasNear) {
        n.waveTimer = 2.2;
      }
      n.wasNear = near;
      if (!isDriving && dist < 2.6 && playerPos.y < 3 && n.talkTimer <= 0) {
        n.talkTimer = 3.6;
      }
      if (n.waveTimer > 0) n.waveTimer -= dt;
      if (n.talkTimer > 0) n.talkTimer -= dt;

      let act: string;
      if (n.talkTimer > 0) {
        act = 'talk';
      } else if (n.waveTimer > 0) {
        act = 'wave';
      } else if (near) {
        act = 'listen';
      } else {
        const idleCycle = ['idle_breathe', 'work_table', 'idle_look_around'];
        act = idleCycle[Math.floor((elapsed + n.phase * 3) / 10) % idleCycle.length];
      }
      n.setAction?.(act);
      const waving = act === 'wave';
      const targetArmZ = waving ? 2.4 + Math.sin(elapsed * 7.2 + n.phase) * 0.22 : 0;
      n.armR.rotation.z = THREE.MathUtils.lerp(n.armR.rotation.z, targetArmZ, Math.min(1, dt * 8));
    }

    // 3. Living interior animations: Vinyl platter, coffee roaster, swaying lanterns & ramen steam!
    if (this.vinylPlatter && this.vinylSpinning) {
      this.vinylPlatter.rotation.y += dt * 1.85;
    }
    if (this.roasterDrum) {
      this.roasterDrum.rotation.x += dt * 1.35;
    }
    for (let i = 0; i < this.lanterns.length; i++) {
      this.lanterns[i].rotation.z = Math.sin(elapsed * 1.4 + i * 1.1) * 0.04;
    }
    for (let i = 0; i < this.steamWisps.length; i++) {
      const st = this.steamWisps[i];
      const life = ((elapsed * 0.45 + st.phase) % 2.0) / 2.0;
      st.sprite.position.y = 1.55 + life * 1.15;
      st.sprite.position.x = st.baseX + Math.sin(elapsed * 1.2 + st.phase) * 0.14;
      st.sprite.position.z = st.baseZ + Math.cos(elapsed * 1.0 + st.phase) * 0.14;
      const sc = 0.65 + life * 0.7;
      st.sprite.scale.set(sc, sc, 1);
      (st.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.25;
    }

    // 4. Subtle glow pulse on arcade screens & cinema screen
    for (let i = 0; i < this.arcadeScreens.length; i++) {
      const p = 0.92 + 0.08 * Math.sin(elapsed * 4.2 + i * 1.3);
      this.arcadeScreens[i].color.setRGB(p, p, p);
    }
    const cinPulse = 0.92 + 0.08 * Math.sin(elapsed * 2.1);
    this.cinemaScreenMat.color.setRGB(cinPulse, cinPulse * 0.98, cinPulse * 0.95);

    // 5. Boost neon signs & coolers smoothly at sunset/night
    const emissiveBoost = THREE.MathUtils.lerp(0.55, 1.25, nightFactor);
    for (let i = 0; i < this.emissiveMats.length; i++) {
      this.emissiveMats[i].emissiveIntensity = emissiveBoost;
    }

    // 6. Move single pooled warm PointLight to closest shop
    let closestShop: ShopZoneBounds | null = null;
    let closestDist = 26;
    for (let i = 0; i < this.shopZones.length; i++) {
      const s = this.shopZones[i];
      const cx = (s.minX + s.maxX) / 2;
      const cz = (s.minZ + s.maxZ) / 2;
      const dist = Math.hypot(playerPos.x - cx, playerPos.z - cz);
      if (dist < closestDist) {
        closestDist = dist;
        closestShop = s;
      }
    }
    if (closestShop && playerPos.y < 5.5) {
      this.pooledLight.position.set(
        (closestShop.minX + closestShop.maxX) / 2,
        3.65,
        (closestShop.minZ + closestShop.maxZ) / 2
      );
      this.pooledLight.color.set(closestShop.lightColor);
      this.pooledLight.intensity = 16;
    } else {
      this.pooledLight.intensity = 0;
    }

    // 7. Idle claw machine neon & spring updates when player is not actively controlling it
    if (this.clawMachine && !isPlayingClaw) {
      this.clawMachine.update(dt, elapsed, { moveX: 0, moveZ: 0 }, false);
    }
  }
}
