import * as THREE from 'three';
import { AABBCollider, Interactable, SurfaceType } from './types';
import {
  createGlowSpriteTexture,
  createOakFloorTexture,
  createPaintingTexture,
  createSignTexture,
} from './textures';
import { SoundEngine } from './audio';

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
  head: THREE.Mesh;
  armR: THREE.Mesh;
  posX: number;
  posZ: number;
  phase: number;
}

export interface ShopsCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onSitSeat: (eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number) => void;
  onSpeedBoost: (seconds: number, label: string, detail: string) => void;
}

const SHOP_H = 4.5;

export class ShopsBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly shopZones: ShopZoneBounds[] = [];
  public readonly emissiveMats: THREE.MeshStandardMaterial[] = [];

  private readonly doors: ShopDoorAnim[] = [];
  private readonly npcs: AnimatedNpc[] = [];
  private readonly arcadeScreens: THREE.MeshBasicMaterial[] = [];
  private cinemaScreenMat!: THREE.MeshBasicMaterial;
  private readonly pooledLight: THREE.PointLight;
  private arcadeHighScore = 14200;

  private readonly sound: SoundEngine;
  private readonly callbacks: ShopsCallbacks;

  constructor(sound: SoundEngine, callbacks: ShopsCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.pooledLight = new THREE.PointLight('#ffe4b5', 14, 22, 1.45);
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
    const doorHalf = 1.8; // 3.6m wide welcoming sliding glass entrance!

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

    // Warm Ceiling Light Strips + Additive Glow Sprites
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
          opacity: 0.42,
          depthWrite: false,
        })
      );
      sp.position.set(lx, SHOP_H - 0.55, lz);
      sp.scale.set(4.6, 4.6, 1);
      this.group.add(sp);
    }

    // Build 3 solid enclosed walls
    if (openFace !== 'north') this.addBox(minX, maxX, 0, SHOP_H, minZ, minZ + t, wallMat, true);
    if (openFace !== 'south') this.addBox(minX, maxX, 0, SHOP_H, maxZ - t, maxZ, wallMat, true);
    if (openFace !== 'west') this.addBox(minX, minX + t, 0, SHOP_H, minZ, maxZ, wallMat, true);
    if (openFace !== 'east') this.addBox(maxX - t, maxX, 0, SHOP_H, minZ, maxZ, wallMat, true);

    // Build open glass storefront wall + sliding doors + exterior awning & glowing neon sign!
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

        // Flanking low knee wall + transparent display glass windows
        if (dMin > minX + 0.2) {
          this.addBox(minX, dMin, 0, 0.55, zMin, zMax, trimMat, true);
          this.addBox(minX, dMin, 0.55, 3.25, zMin + 0.05, zMax - 0.05, glassMat, true);
        }
        if (maxX > dMax + 0.2) {
          this.addBox(dMax, maxX, 0, 0.55, zMin, zMax, trimMat, true);
          this.addBox(dMax, maxX, 0.55, 3.25, zMin + 0.05, zMax - 0.05, glassMat, true);
        }
        // Header transom above storefront
        this.addBox(minX, maxX, 3.25, SHOP_H, zMin, zMax, trimMat, true);

        // Sliding glass doors
        const leafGeo = new THREE.BoxGeometry(doorHalf, 3.2, 0.08);
        const doorL = new THREE.Mesh(leafGeo, glassMat);
        doorL.position.set(doorCenter - doorHalf / 2, 1.6, zWall - outDir * 0.08);
        this.group.add(doorL);

        const doorR = new THREE.Mesh(leafGeo, glassMat);
        doorR.position.set(doorCenter + doorHalf / 2, 1.6, zWall - outDir * 0.08);
        this.group.add(doorR);

        // Handles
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

        // Exterior Awning & Glowing Signboard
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

    const doorX =
      openFace === 'west' ? minX : openFace === 'east' ? maxX : doorCenter;
    const doorZ =
      openFace === 'north' ? minZ : openFace === 'south' ? maxZ : doorCenter;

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
    const g = new THREE.Group();
    g.position.set(x, 0.04, z);
    g.rotation.y = rotY;

    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
    const apronMat = new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.65 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.28), shirtMat);
    torso.position.y = 1.15;
    g.add(torso);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.3), apronMat);
    apron.position.y = 1.08;
    g.add(apron);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 14), skinMat);
    head.position.y = 1.72;
    g.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.8 })
    );
    hair.position.y = 1.76;
    g.add(hair);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), shirtMat);
    armL.position.set(-0.33, 1.12, 0.04);
    g.add(armL);

    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), shirtMat);
    armR.position.set(0.33, 1.15, 0.08);
    g.add(armR);

    this.group.add(g);
    this.npcs.push({ head, armR, posX: x, posZ: z, phase: this.npcs.length * 1.4 });
  }

  // =========================================================================
  // 1. AURELIA MART (24/7 Corner Market — West of The Grand Meridian Hotel!)
  // =========================================================================
  private buildAureliaMart(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#e3e8ee', roughness: 0.32 });
    this.createRoomShell({
      id: 'mart',
      name: 'AURELIA MART 24/7',
      kicker: 'MERIDIAN AVE • CORNER MARKET',
      subtitle: 'Fresh snacks, chilled drinks, and everyday city essentials',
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

    // Chilled Beverage Coolers along North back wall
    const coolerFrame = new THREE.MeshStandardMaterial({ color: '#27313d', roughness: 0.4 });
    const coolerGlow = new THREE.MeshStandardMaterial({
      color: '#a3e4ff',
      emissive: '#47b8e8',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    this.emissiveMats.push(coolerGlow);
    this.addBox(-59.5, -49.5, 0.04, 2.65, -5.6, -4.65, coolerFrame, true);
    this.addBox(-59.2, -49.8, 0.35, 2.4, -4.64, -4.58, coolerGlow, false);

    // Colorful stocked product aisles
    const shelfMat = new THREE.MeshStandardMaterial({ color: '#d8dde3', roughness: 0.5 });
    const itemColors = ['#e85848', '#f0b843', '#49a868', '#4287d6', '#c263c9', '#f28241'];
    for (const sx of [-57.2, -52.5]) {
      this.addBox(sx - 0.55, sx + 0.55, 0.04, 1.75, -1.8, 3.6, shelfMat, true);
      for (let row = 0; row < 3; row++) {
        for (let b = 0; b < 5; b++) {
          const item = new THREE.Mesh(
            new THREE.BoxGeometry(1.18, 0.26, 0.62),
            new THREE.MeshStandardMaterial({ color: itemColors[(row * 5 + b) % itemColors.length], roughness: 0.55 })
          );
          item.position.set(sx, 0.48 + row * 0.48, -1.1 + b * 1.0);
          this.group.add(item);
        }
      }
    }

    // Checkout Counter & Friendly Clerk on East side
    const counterMat = new THREE.MeshStandardMaterial({ color: '#225263', roughness: 0.45 });
    this.addBox(-47.8, -44.2, 0.04, 1.05, -0.5, 3.6, counterMat, true);
    this.addBox(-46.8, -45.6, 1.05, 1.48, 0.6, 1.4, new THREE.MeshStandardMaterial({ color: '#1b2029' }), false);
    this.addShopkeeper(-44.8, 1.6, -Math.PI / 2, '#2d7a73', '#163842', '#2b1e16', '#e3b38d');

    this.interactables.push({
      id: 'mart-drink',
      label: () => 'Grab a Sparkling Citrus Soda',
      position: new THREE.Vector3(-54.5, 1.4, -4.4),
      radius: 3.1,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onSpeedBoost(20, 'Aurelia Mart', 'Ice-cold sparkling yuzu soda! Refreshing burst of energy (+28% speed for 20s).');
      },
    });
    this.interactables.push({
      id: 'mart-clerk',
      label: () => 'Chat with Mart Clerk',
      position: new THREE.Vector3(-46.0, 1.4, 1.6),
      radius: 3.2,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Sam — Aurelia Mart', 'Welcome in! Staying at The Grand Meridian next door? Try our chilled sodas in the back cooler!');
      },
    });
  }

  // =========================================================================
  // 2. GALLERIA BOUTIQUE (Luxury City Fashion — East of Hotel!)
  // =========================================================================
  private buildGalleriaBoutique(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#ece3d5', roughness: 0.22 });
    this.createRoomShell({
      id: 'boutique',
      name: 'GALLERIA BOUTIQUE',
      kicker: 'MERIDIAN AVE • FASHION & DESIGN',
      subtitle: 'Curated Aurelia streetwear, accessories, and gallery pieces',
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

    const gold = new THREE.MeshStandardMaterial({ color: '#d8b062', metalness: 0.8, roughness: 0.25 });
    const podiumMat = new THREE.MeshStandardMaterial({ color: '#e5dccd', roughness: 0.35 });

    // Center illuminated display table & fashion mannequins
    this.addBox(49.5, 54.5, 0.04, 0.85, -1.0, 2.2, podiumMat, true);
    const jacketColors = ['#9c2c38', '#254266', '#d49d46'];
    [46.5, 52.0, 57.5].forEach((mx, idx) => {
      this.addBox(mx - 0.65, mx + 0.65, 0.04, 0.42, -4.8, -3.5, podiumMat, true);
      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.2, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: jacketColors[idx], roughness: 0.65 })
      );
      torso.position.set(mx, 1.32, -4.15);
      this.group.add(torso);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 8), gold);
      stand.position.set(mx, 0.72, -4.15);
      this.group.add(stand);
    });

    // Brass clothing racks along West & East walls
    for (const rx of [44.8, 59.2]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 6.2), gold);
      bar.position.set(rx, 1.85, 0.6);
      this.group.add(bar);
      for (let i = 0; i < 6; i++) {
        const coat = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.95, 0.52),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#39465c' : '#c98a5b', roughness: 0.75 })
        );
        coat.position.set(rx, 1.25, -2.0 + i * 1.0);
        this.group.add(coat);
      }
      this.colliders.push({ minX: rx - 0.35, maxX: rx + 0.35, minY: 0, maxY: 2.0, minZ: -2.6, maxZ: 3.8, active: true });
    }

    // Stylist Desk & NPC
    this.addBox(55.5, 59.5, 0.04, 1.05, -5.2, -3.9, new THREE.MeshStandardMaterial({ color: '#382a23', roughness: 0.4 }), true);
    this.addShopkeeper(57.5, -5.3, 0, '#1f232c', '#d8b062', '#523424', '#f0c6a4');

    this.interactables.push({
      id: 'boutique-browse',
      label: () => 'Browse Aurelia Autumn Collection',
      position: new THREE.Vector3(52.0, 1.2, 0.6),
      radius: 3.1,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onShowToast('Galleria Boutique', 'You try on a pair of gold-rimmed Aurelia sunglasses — looking sharp for a stroll by the harbor!');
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
      subtitle: 'Warm brioche, almond croissants, and fresh sourdough straight from the oven',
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

    // Curved Pastry Display Counter along South back wall
    const wood = new THREE.MeshStandardMaterial({ color: '#784e34', roughness: 0.6 });
    const glassCase = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
    });
    this.addBox(-57.5, -46.5, 0.04, 0.96, 39.2, 40.4, wood, true);
    this.addBox(-57.3, -46.7, 0.96, 1.48, 39.25, 40.25, glassCase, false);

    // Golden Croissants, Cakes & Sourdough Loaves inside display case!
    const pastryMat = new THREE.MeshStandardMaterial({ color: '#d99341', roughness: 0.65 });
    const cakeMat = new THREE.MeshStandardMaterial({ color: '#f2a7b8', roughness: 0.5 });
    for (let i = 0; i < 8; i++) {
      const px = -56.4 + i * 1.3;
      const item = new THREE.Mesh(
        i % 3 === 0 ? new THREE.CylinderGeometry(0.28, 0.28, 0.26, 12) : new THREE.SphereGeometry(0.22, 10, 8),
        i % 3 === 0 ? cakeMat : pastryMat
      );
      item.position.set(px, 1.15, 39.75);
      item.scale.y = i % 3 === 0 ? 1 : 0.65;
      this.group.add(item);
    }

    // Baker NPC behind counter
    this.addShopkeeper(-52.0, 41.1, Math.PI, '#f5f5f5', '#c96f4b', '#4d3324', '#ebc09b');

    // Warm brick oven on West wall
    this.addBox(-60.2, -58.6, 0.04, 2.3, 37.5, 41.2, new THREE.MeshStandardMaterial({ color: '#8f4432', roughness: 0.85 }), true);
    const ovenGlow = new THREE.MeshStandardMaterial({
      color: '#ff9642',
      emissive: '#ff6e1a',
      emissiveIntensity: 0.9,
    });
    this.emissiveMats.push(ovenGlow);
    this.addBox(-58.6, -58.52, 0.9, 1.6, 38.6, 40.1, ovenGlow, false);

    this.interactables.push({
      id: 'bakery-pastry',
      label: () => 'Order a Warm Almond Croissant',
      position: new THREE.Vector3(-52.0, 1.35, 39.6),
      radius: 3.2,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onSpeedBoost(22, 'Claire — Aurelia Bakery', 'Fresh out of the oven! Flaky almond croissant with dusted sugar — pure morning bliss!');
      },
    });
  }

  // =========================================================================
  // 4. LUNA COFFEE ROASTERS (South half of Building (-52, 44))
  // =========================================================================
  private buildLunaCoffee(): void {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createOakFloorTexture(4, 3),
      roughness: 0.6,
    });
    this.createRoomShell({
      id: 'coffee',
      name: 'LUNA COFFEE ROASTERS',
      kicker: 'ARTS & CAFE QUARTER • SPECIALTY CAFE',
      subtitle: 'Single-origin espresso, warm pour-overs, and quiet cafe booths',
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

    // Espresso Bar along West back wall
    const barWood = new THREE.MeshStandardMaterial({ color: '#5c3b27', roughness: 0.55 });
    const marble = new THREE.MeshStandardMaterial({ color: '#ede6da', roughness: 0.25 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#d2dae2', metalness: 0.85, roughness: 0.18 });
    this.addBox(-58.2, -56.6, 0.04, 1.05, 44.0, 51.2, barWood, true);
    this.addBox(-58.3, -56.5, 1.05, 1.15, 43.9, 51.3, marble, false);
    this.addBox(-57.8, -57.0, 1.15, 1.78, 46.8, 48.6, chrome, false);

    // Chalkboard Menu behind barista
    const menuSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.3),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('ESPRESSO • MATCHA • OAT LATTE', '#19211d', '#f5ebd6', '#e3a857', 512, 140),
      })
    );
    menuSign.position.set(-60.3, 2.65, 47.6);
    menuSign.rotation.y = Math.PI / 2;
    this.group.add(menuSign);

    this.addShopkeeper(-59.1, 47.6, Math.PI / 2, '#2d473d', '#4a3222', '#1c1816', '#d19973');

    // Cozy Indoor Cafe Tables & Chairs
    const chairMat = new THREE.MeshStandardMaterial({ color: '#c47b46', roughness: 0.8 });
    for (const [tx, tz] of [
      [-51.0, 44.8],
      [-51.0, 50.4],
      [-47.0, 50.4],
    ]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 14), marble);
      top.position.set(tx, 0.78, tz);
      this.group.add(top);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 0.78, 8), barWood);
      ped.position.set(tx, 0.39, tz);
      this.group.add(ped);
      this.colliders.push({ minX: tx - 0.65, maxX: tx + 0.65, minY: 0, maxY: 0.9, minZ: tz - 0.65, maxZ: tz + 0.65, active: true });

      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.56), chairMat);
      ch.position.set(tx + 0.95, 0.28, tz);
      this.group.add(ch);
    }

    this.interactables.push({
      id: 'luna-latte',
      label: () => 'Order a Signature Luna Oat Latte',
      position: new THREE.Vector3(-56.6, 1.35, 47.6),
      radius: 3.3,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onSpeedBoost(30, 'Maya — Luna Coffee', 'Velvety double-shot oat latte with cinnamon latte art! (+28% speed boost for 30s)');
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
      subtitle: 'Floor-to-ceiling bookshelves, rare jazz pressings, and listening booths',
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
    const bookColors = ['#9c3333', '#2e587d', '#c9973e', '#2d694b', '#6d447d', '#c26138'];

    // Three tall double-sided library bookshelves
    for (const bx of [-56.0, -51.5, -47.2]) {
      for (const bz of [62.0, 72.0]) {
        this.addBox(bx - 0.45, bx + 0.45, 0.04, 2.45, bz - 2.3, bz + 2.3, shelfWood, true);
        for (let r = 0; r < 4; r++) {
          const rowStrip = new THREE.Mesh(
            new THREE.BoxGeometry(0.98, 0.34, 4.2),
            new THREE.MeshStandardMaterial({
              color: bookColors[(Math.abs(Math.floor(bx + bz)) + r) % bookColors.length],
              roughness: 0.75,
            })
          );
          rowStrip.position.set(bx, 0.45 + r * 0.54, bz);
          this.group.add(rowStrip);
        }
      }
    }

    // Vinyl Listening Station & Turntable on West Wall!
    const crateWood = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.65 });
    this.addBox(-59.8, -58.2, 0.04, 1.0, 64.5, 69.5, crateWood, true);
    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18),
      new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.25, metalness: 0.5 })
    );
    turntable.position.set(-59.0, 1.05, 67.0);
    this.group.add(turntable);

    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.5),
      new THREE.MeshBasicMaterial({ map: createPaintingTexture(1) })
    );
    art.position.set(-60.3, 2.6, 67.0);
    art.rotation.y = Math.PI / 2;
    this.group.add(art);

    // Checkout Desk & Bookshop Owner
    this.addBox(-53.5, -49.5, 0.04, 1.02, 66.2, 67.8, shelfWood, true);
    this.addShopkeeper(-51.5, 68.4, Math.PI, '#5c3c2e', '#26374d', '#b8b2a8', '#e8be9c');

    this.interactables.push({
      id: 'books-vinyl',
      label: () => 'Spin Classic Aurelia Jazz Vinyl',
      position: new THREE.Vector3(-58.8, 1.2, 67.0),
      radius: 3.2,
      onInteract: () => {
        this.sound.playArcadeBleep(true);
        this.callbacks.onShowToast('Vinyl Listening Station', 'Warm saxophone and rhodes chords crackle smoothly from "Midnight on Meridian Ave (1964)".');
      },
    });
    this.interactables.push({
      id: 'books-owner',
      label: () => 'Chat with Bookshop Owner',
      position: new THREE.Vector3(-51.5, 1.35, 67.0),
      radius: 3.1,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onShowToast('Eleanor — Metro Books', 'Did you know The Grand Meridian was built in 1928? There is a lovely rooftop pool up on Floor 3!');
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
      subtitle: 'Velvet seats, buttered popcorn, and nightly indie screenings',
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

    // Popcorn Concession Counter (West side of lobby)
    const counterMat = new THREE.MeshStandardMaterial({ color: '#781d34', roughness: 0.55 });
    const brass = new THREE.MeshStandardMaterial({ color: '#e0b863', metalness: 0.75, roughness: 0.25 });
    this.addBox(44.4, 48.8, 0.04, 1.05, 39.2, 40.4, counterMat, true);
    // Glowing popcorn popper box
    const popperGlow = new THREE.MeshStandardMaterial({
      color: '#ffe985',
      emissive: '#ffbe3d',
      emissiveIntensity: 0.7,
    });
    this.emissiveMats.push(popperGlow);
    this.addBox(45.2, 46.2, 1.05, 1.9, 39.4, 40.2, popperGlow, false);
    this.addShopkeeper(46.8, 41.0, Math.PI, '#8a223a', '#1c1824', '#261a14', '#e3b48f');

    // Mini Screening Lounge on East half with Glowing Movie Screen + Velvet Seats!
    this.cinemaScreenMat = new THREE.MeshBasicMaterial({
      map: createPaintingTexture(0),
      color: '#ffffff',
    });
    const movieScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.75), this.cinemaScreenMat);
    movieScreen.position.set(55.4, 2.25, 41.88);
    movieScreen.rotation.y = Math.PI;
    this.group.add(movieScreen);
    this.addBox(52.3, 58.5, 0.78, 3.7, 41.9, 41.96, brass, false);

    // Row of 4 plush velvet theater seats facing the screen
    const seatMat = new THREE.MeshStandardMaterial({ color: '#9c213b', roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      const sx = 53.0 + i * 1.5;
      this.addBox(sx - 0.45, sx + 0.45, 0.04, 0.52, 37.8, 38.6, seatMat, true);
      this.addBox(sx - 0.45, sx + 0.45, 0.52, 1.15, 37.7, 37.92, seatMat, true);
    }

    this.interactables.push({
      id: 'cinema-popcorn',
      label: () => 'Grab Fresh Buttered Popcorn',
      position: new THREE.Vector3(46.6, 1.35, 39.6),
      radius: 3.1,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onShowToast('Starlight Cinema', 'Warm movie-theater popcorn in hand! Grab a velvet seat to catch "Midnight Over Aurelia".');
      },
    });
    this.interactables.push({
      id: 'cinema-seat',
      label: () => 'Watch "Midnight Over Aurelia"',
      position: new THREE.Vector3(54.5, 0.9, 38.2),
      radius: 2.8,
      onInteract: () => {
        this.callbacks.onSitSeat(
          new THREE.Vector3(54.5, 1.28, 38.3),
          new THREE.Vector3(54.5, 0.06, 36.6),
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
      subtitle: 'Glowing arcade cabinets, synth beats, and pixel high scores',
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

    const cabBodyMat = new THREE.MeshStandardMaterial({ color: '#221c38', roughness: 0.45 });
    const screenColors = ['#5ef2ff', '#ff5ec4', '#70ff8b', '#ffcf4d'];

    const addCabinet = (x: number, z: number, rotY: number, idx: number) => {
      const cab = new THREE.Group();
      cab.position.set(x, 0.04, z);
      cab.rotation.y = rotY;

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.9), cabBodyMat);
      body.position.y = 1.02;
      cab.add(body);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.55), cabBodyMat);
      deck.position.set(0, 1.0, 0.45);
      cab.add(deck);

      const scrMat = new THREE.MeshBasicMaterial({ color: screenColors[idx % screenColors.length] });
      this.arcadeScreens.push(scrMat);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.58), scrMat);
      scr.position.set(0, 1.44, 0.46);
      scr.rotation.x = -0.18;
      cab.add(scr);

      const marquee = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.24),
        new THREE.MeshBasicMaterial({ color: screenColors[(idx + 2) % screenColors.length] })
      );
      marquee.position.set(0, 1.9, 0.47);
      cab.add(marquee);

      this.group.add(cab);
      this.colliders.push({ minX: x - 0.6, maxX: x + 0.6, minY: 0, maxY: 2.1, minZ: z - 0.6, maxZ: z + 0.6, active: true });
    };

    // Row of 4 cabinets along North wall & 4 along South wall!
    for (let i = 0; i < 4; i++) {
      addCabinet(48.0 + i * 2.2, 43.5, 0, i);
      addCabinet(48.0 + i * 2.2, 51.7, Math.PI, i + 4);
    }

    // Prize & Token Counter along East wall
    const neonTrim = new THREE.MeshStandardMaterial({
      color: '#ff63c8',
      emissive: '#ff42b8',
      emissiveIntensity: 0.75,
    });
    this.emissiveMats.push(neonTrim);
    this.addBox(57.2, 58.4, 0.04, 1.05, 45.2, 50.0, cabBodyMat, true);
    this.addBox(57.16, 57.22, 0.95, 1.05, 45.2, 50.0, neonTrim, false);
    this.addShopkeeper(59.3, 47.6, -Math.PI / 2, '#2d1c54', '#5ef2ff', '#ff5ec4', '#ecc09d');

    this.interactables.push({
      id: 'arcade-play',
      label: () => 'Play Retro Arcade Machine',
      position: new THREE.Vector3(51.3, 1.35, 44.1),
      radius: 3.4,
      onInteract: () => {
        this.sound.playArcadeBleep(false);
        this.arcadeHighScore += 1250 + Math.floor(Math.random() * 1400);
        this.callbacks.onShowToast('NEON DRIFT 1988', `NEW HIGH SCORE: ${this.arcadeHighScore.toLocaleString()} PTS! The arcade cheers!`);
      },
    });
    this.interactables.push({
      id: 'arcade-clerk',
      label: () => 'Chat with Arcade Attendant',
      position: new THREE.Vector3(57.4, 1.35, 47.6),
      radius: 3.2,
      onInteract: () => {
        this.sound.playArcadeBleep(false);
        this.callbacks.onShowToast('Kai — Apex Arcade', `Free tokens all week! Current house record is ${this.arcadeHighScore.toLocaleString()} points — try any cabinet!`);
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
      subtitle: 'Steaming tonkotsu broth, cedar counter stools, and warm paper lanterns',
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

    // Long Cedar Ramen Bar on East side + Open Kitchen
    const cedar = new THREE.MeshStandardMaterial({ color: '#9c6c44', roughness: 0.5 });
    const stoolMat = new THREE.MeshStandardMaterial({ color: '#382218', roughness: 0.7 });
    this.addBox(54.2, 55.6, 0.04, 1.05, 61.5, 72.5, cedar, true);

    // Bar stools + Ceramic Ramen Bowls along counter
    const bowlMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.3 });
    const brothMat = new THREE.MeshStandardMaterial({ color: '#e6b865', emissive: '#a66d20', emissiveIntensity: 0.3 });
    for (let i = 0; i < 5; i++) {
      const sz = 63.0 + i * 2.0;
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.66, 12), stoolMat);
      stool.position.set(53.4, 0.36, sz);
      this.group.add(stool);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.16, 12), bowlMat);
      bowl.position.set(54.85, 1.13, sz);
      this.group.add(bowl);
      const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 12), brothMat);
      broth.position.set(54.85, 1.2, sz);
      this.group.add(broth);
    }

    // Glowing Red & Amber Paper Lanterns hanging from ceiling!
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#ff704d',
      emissive: '#ff4824',
      emissiveIntensity: 0.85,
      roughness: 0.6,
    });
    this.emissiveMats.push(lanternMat);
    for (const lz of [62.5, 67.0, 71.5]) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lanternMat);
      lantern.scale.y = 1.25;
      lantern.position.set(52.5, 3.45, lz);
      this.group.add(lantern);
    }

    // Chef NPC behind Ramen Bar
    this.addShopkeeper(57.2, 67.0, -Math.PI / 2, '#f5f2eb', '#8f2222', '#17171a', '#ebbf9a');

    // Cozy Booth Tables along North & South walls
    for (const bz of [60.2, 73.8]) {
      this.addBox(47.0, 50.4, 0.04, 0.82, bz - 0.7, bz + 0.7, cedar, true);
    }

    this.interactables.push({
      id: 'ramen-order',
      label: () => 'Order Steaming Tonkotsu Ramen',
      position: new THREE.Vector3(54.8, 1.35, 67.0),
      radius: 3.4,
      onInteract: () => {
        this.sound.playShopBell();
        this.callbacks.onSpeedBoost(30, 'Chef Kenji — Midnight Ramen', 'Rich 18-hour tonkotsu broth with soft-boiled egg & nori — warmest bowl in Aurelia!');
      },
    });
    this.interactables.push({
      id: 'ramen-seat',
      label: () => 'Sit at the Ramen Bar',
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
    nightFactor: number
  ): void {
    // 1. Automatic sliding glass doors for all 8 shops!
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const dist = Math.hypot(playerPos.x - d.centerX, playerPos.z - d.centerZ);
      const shouldOpen = playerPos.y < 3.4 && dist < 4.8;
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

    // 2. Friendly shopkeeper idle animation & wave when player steps inside
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      n.head.rotation.y = Math.sin(elapsed * 0.9 + n.phase) * 0.22;
      const dist = Math.hypot(playerPos.x - n.posX, playerPos.z - n.posZ);
      n.armR.rotation.z = dist < 5.5 && playerPos.y < 3 ? 2.45 + Math.sin(elapsed * 7.5 + n.phase) * 0.25 : 0;
    }

    // 3. Subtle lively glow on arcade screens & cinema screen
    for (let i = 0; i < this.arcadeScreens.length; i++) {
      const pulse = 0.8 + 0.2 * Math.sin(elapsed * 3.5 + i * 1.1);
      this.arcadeScreens[i].color.setHSL(((elapsed * 0.05 + i * 0.17) % 1), 0.85, 0.52 * pulse + 0.18);
    }
    const cinPulse = 0.88 + 0.12 * Math.sin(elapsed * 2.1);
    this.cinemaScreenMat.color.setRGB(cinPulse, cinPulse * 0.96, cinPulse * 0.92);

    // 4. Boost neon signs & coolers smoothly at sunset/night
    const emissiveBoost = THREE.MathUtils.lerp(0.55, 1.25, nightFactor);
    for (let i = 0; i < this.emissiveMats.length; i++) {
      this.emissiveMats[i].emissiveIntensity = emissiveBoost;
    }

    // 5. Move single pooled warm PointLight to whichever shop the player is closest to!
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
      this.pooledLight.intensity = 15;
    } else {
      this.pooledLight.intensity = 0;
    }
  }
}
