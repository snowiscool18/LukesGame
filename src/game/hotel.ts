import * as THREE from 'three';
import { AABBCollider, Interactable, RampCollider, SurfaceType } from './types';
import {
  createBathroomTileTexture,
  createDuvetTexture,
  createGlowSpriteTexture,
  createHallwayCarpetTexture,
  createMarbleTileTexture,
  createNoiseBumpTexture,
  createOakFloorTexture,
  createPaintingTexture,
  createSignTexture,
  createStoneFacadeTexture,
  createWalnutTexture,
} from './textures';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildRoundedSuite204Furniture } from './suiteFurniture';
import { buildLuxuryRooftopLounge, RooftopResult } from './rooftopLounge';
import { WaterslideController } from './waterslide';
import { buildFloor2Hallway } from './floor2Hallway';
import { createRealisticStandingPerson } from './humans';
import { SoundEngine } from './audio';

export const FLOOR_HEIGHT = 5.0;

export interface HotelCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onSleepInBed: () => void;
  onSitOnRooftop: (eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number) => void;
  onGrabCoffee: () => void;
  onStartWaterslide: () => void;
  onWaterslideSplashdown: (peakMph: number) => void;
  onWaterslideFinish: () => void;
  onGiveItem: (itemId: string) => void;
}

export class HotelBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly ramps: RampCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public waterslide!: WaterslideController;

  // Elevator state
  public elevatorFloor = 2; // Starts on Floor 2 ready outside your suite
  public elevatorTargetFloor = 2;
  public elevatorY = FLOOR_HEIGHT;
  public elevatorMoving = false;
  private elevatorDoorsOpen = 0; // 0 = closed, 1 = open
  private elevatorDoorTarget = 0;
  private elevatorCabGroup = new THREE.Group();
  private elevatorCabFloorCol!: AABBCollider;
  private elevatorCabDoorL!: THREE.Mesh;
  private elevatorCabDoorR!: THREE.Mesh;
  private elevatorShaftDoors: {
    floor: number;
    left: THREE.Mesh;
    right: THREE.Mesh;
    collider: AABBCollider;
  }[] = [];
  private elevatorIndicatorMats: THREE.MeshBasicMaterial[] = [];

  // Suite 204 interactive props
  private suiteDoorPivot = new THREE.Group();
  private suiteDoorOpen = false;
  private suiteDoorAngle = 0;
  private suiteDoorCollider!: AABBCollider;

  private lampsOn = true;
  private suiteLight!: THREE.PointLight;
  private lampShadeMats: THREE.MeshStandardMaterial[] = [];

  private tvOn = false;
  private tvScreenMat!: THREE.MeshBasicMaterial;

  private curtainL!: THREE.Group;
  private curtainR!: THREE.Group;

  // Lobby automatic front doors
  private frontDoorL!: THREE.Mesh;
  private frontDoorR!: THREE.Mesh;
  private frontDoorCollider!: AABBCollider;
  private frontDoorOpen = 0;
  private frontDoorWasOpen = false;

  // Animated lobby concierge & rooftop pool
  private conciergeHead!: THREE.Object3D;
  private conciergeArmR!: THREE.Object3D;
  private conciergeSetAction?: (action: string) => void;
  private conciergeTalkTimer = 0;
  private conciergeWaveTimer = 0;
  private conciergeWasNear = false;
  private rooftop!: RooftopResult;
  private marqueeGlowMats: THREE.MeshStandardMaterial[] = [];
  private updateSuiteFurniture!: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
  public setSuiteShowerRunning!: (on: boolean) => void;

  private readonly sound: SoundEngine;
  private readonly callbacks: HotelCallbacks;

  constructor(scene: THREE.Scene, sound: SoundEngine, callbacks: HotelCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.buildShellAndFloors();
    this.buildLobby();
    this.buildFloor2AndSuite204();
    this.buildStaircase();
    this.buildElevator();
    this.buildRooftopLounge();

    scene.add(this.group);
  }

  private addBox(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    mat: THREE.Material | THREE.Material[],
    collide = true,
    surface: SurfaceType = 'marble',
    castShadow = false,
    receiveShadow = true
  ): { mesh: THREE.Mesh; collider?: AABBCollider } {
    const w = maxX - minX;
    const h = maxY - minY;
    const d = maxZ - minZ;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    this.group.add(mesh);

    let collider: AABBCollider | undefined;
    if (collide) {
      collider = { minX, maxX, minY, maxY, minZ, maxZ, active: true, surface };
      this.colliders.push(collider);
    }
    return { mesh, collider };
  }

  private buildShellAndFloors(): void {
    const stoneTex = createStoneFacadeTexture(6, 2);
    const facadeStone = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.72,
      metalness: 0.04,
    });
    const darkBronze = new THREE.MeshStandardMaterial({
      color: '#2c2622',
      roughness: 0.28,
      metalness: 0.85,
      envMapIntensity: 1.25,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: '#d8af5b',
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.4,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#f2ece1',
      roughness: 0.88,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#cce7f7',
      transparent: true,
      opacity: 0.24,
      roughness: 0.05,
      metalness: 0.1,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
    });

    // === FLOOR 1 SLAB (Grand Lobby Polished Clearcoat Marble) ===
    const marbleBump = createNoiseBumpTexture(0.18, 8, 8);
    const lobbyMarbleMat = new THREE.MeshPhysicalMaterial({
      map: createMarbleTileTexture(9, 7),
      bumpMap: marbleBump,
      bumpScale: 0.012,
      roughness: 0.18,
      metalness: 0.06,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
    });
    this.addBox(-16, 16, -0.3, 0.0, -16, 10, lobbyMarbleMat, true, 'marble', false, true);

    // === FLOOR 2 SLABS (Leave clean openings for Elevator Shaft [-15.5,-12][-3.6,0] and Stairwell [10.5,15.7][-14.1,-4.0]) ===
    const hallCarpetMat = new THREE.MeshStandardMaterial({
      map: createHallwayCarpetTexture(8, 2),
      bumpMap: createNoiseBumpTexture(0.45, 16, 4),
      bumpScale: 0.025,
      roughness: 0.94,
    });
    const oakMat = new THREE.MeshStandardMaterial({
      map: createOakFloorTexture(4, 3),
      bumpMap: createNoiseBumpTexture(0.26, 8, 6),
      bumpScale: 0.018,
      roughness: 0.42,
      metalness: 0.04,
      envMapIntensity: 0.85,
    });
    const bathTileMat = new THREE.MeshPhysicalMaterial({
      map: createBathroomTileTexture(3, 3),
      roughness: 0.2,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
    });

    // Per-face material so Floor 1/2 ceilings show seamless cream plaster instead of upside-down carpet/wood/tile
    const slabMat = (topMat: THREE.Material): THREE.Material[] => [
      ceilingMat,
      ceilingMat,
      topMat,
      ceilingMat,
      ceilingMat,
      ceilingMat,
    ];

    // Ceiling underside of Floor 1 (y = 4.65..4.95) matching slabs
    // North wing slab (excluding stairwell [10.35..15.66, -14.0..-4.0])
    this.addBox(-15.66, 10.35, 4.65, 5.0, -15.66, -4.0, ceilingMat, true, 'carpet');
    this.addBox(10.6, 15.66, 4.65, 5.0, -15.66, -14.0, ceilingMat, true, 'carpet');
    // Corridor slab (excluding elevator shaft [-15.65..-12.0, -3.75..0.15])
    this.addBox(-12.0, 15.66, 4.65, 5.0, -4.0, 0.5, slabMat(hallCarpetMat), true, 'carpet');
    this.addBox(-15.66, -12.0, 4.65, 5.0, -4.0, -3.75, ceilingMat, true, 'carpet');
    this.addBox(-15.66, -12.0, 4.65, 5.0, 0.15, 0.5, ceilingMat, true, 'carpet');
    // South wing slabs: Suite 202, Suite 204 (oak + bathroom tile), Suite 206
    this.addBox(-15.66, -6.5, 4.65, 5.0, 0.5, 9.66, slabMat(hallCarpetMat), true, 'carpet');
    this.addBox(-3.5, 6.5, 4.65, 5.0, 0.5, 9.66, slabMat(oakMat), true, 'wood');
    this.addBox(-6.5, -3.5, 4.65, 5.0, 5.4, 9.66, slabMat(oakMat), true, 'wood');
    this.addBox(-6.5, -3.5, 4.65, 5.0, 0.5, 5.4, slabMat(bathTileMat), true, 'marble');
    this.addBox(6.5, 15.66, 4.65, 5.0, 0.5, 9.66, slabMat(hallCarpetMat), true, 'carpet');

    // === FLOOR 3 ROOFTOP SLAB (y = 9.65..10.0) ===
    const roofDeckMat = new THREE.MeshStandardMaterial({
      color: '#c9bba7',
      roughness: 0.72,
    });
    // Exclude elevator shaft [-15.65..-12.0, -3.75..0.15] and stairwell [10.35..15.65, -14.0..-4.0]
    this.addBox(-15.65, 10.35, 9.65, 10.0, -15.65, -4.0, slabMat(roofDeckMat), true, 'marble');
    this.addBox(10.6, 15.65, 9.65, 10.0, -15.65, -14.0, slabMat(roofDeckMat), true, 'marble');
    this.addBox(-12.0, 15.65, 9.65, 10.0, -4.0, 9.65, slabMat(roofDeckMat), true, 'marble');
    this.addBox(-15.65, -12.0, 9.65, 10.0, -4.0, -3.75, slabMat(roofDeckMat), true, 'marble');
    this.addBox(-15.65, -12.0, 9.65, 10.0, 0.15, 9.65, slabMat(roofDeckMat), true, 'marble');

    // === OUTER EXTERIOR WALLS (Floors 1 & 2, y = 0..10) ===
    // North outer wall (butts cleanly between West & East outer walls)
    this.addBox(-15.65, 15.65, 0, 10, -16, -15.65, facadeStone, true, 'marble', true);
    // West outer wall
    this.addBox(-16, -15.65, 0, 10, -16, 10, facadeStone, true, 'marble', true);
    // East outer wall
    this.addBox(15.65, 16, 0, 10, -16, 10, facadeStone, true, 'marble', true);

    // South Facade — Floor 1 (Grand glass lobby front with wide central sliding doors [-2.6, +2.6])
    this.addBox(-15.65, -13.5, 0, 4.2, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(13.5, 15.65, 0, 4.2, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(-13.5, -2.6, 0, 4.65, 9.75, 9.95, glassMat, true, 'marble');
    this.addBox(2.6, 13.5, 0, 4.65, 9.75, 9.95, glassMat, true, 'marble');
    // Header lintel above lobby doors (wraps corners cleanly by 6cm so it never z-fights side walls)
    this.addBox(-16.06, 16.06, 4.2, 5.15, 9.6, 10.15, darkBronze, true, 'marble', true);

    // South Facade — Floor 2 (Panoramic window across Suite 204 [-6.5, +6.5] + framed corner suite windows!)
    this.addBox(-15.65, -13.5, 5.15, 10, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(-7.0, -6.3, 5.55, 9.35, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(6.3, 7.0, 5.55, 9.35, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(13.5, 15.65, 5.15, 10, 9.65, 10, facadeStone, true, 'marble', true);
    // Low window sills & header trim
    this.addBox(-13.5, 13.5, 5.15, 5.55, 9.65, 10.05, facadeStone, true, 'marble');
    this.addBox(-13.5, 13.5, 9.35, 10.15, 9.6, 10.2, darkBronze, true, 'marble');
    // Panoramic clear glass across Floor 2 South wall
    this.addBox(-13.5, -7.0, 5.55, 9.35, 9.78, 9.92, glassMat, true, 'marble');
    this.addBox(-6.3, 6.3, 5.55, 9.35, 9.78, 9.92, glassMat, true, 'marble');
    this.addBox(7.0, 13.5, 5.55, 9.35, 9.78, 9.92, glassMat, true, 'marble');
    // Slender vertical window mullions in Suite 204
    for (const mx of [-2.1, 2.1]) {
      this.addBox(mx - 0.06, mx + 0.06, 5.55, 9.35, 9.72, 9.98, darkBronze, false);
    }

    // Art-Deco vertical brass accent pilasters on exterior front
    for (const px of [-15.2, -6.65, 6.65, 15.2]) {
      this.addBox(px - 0.22, px + 0.22, 0, 11.4, 9.92, 10.28, brass, false);
    }

    // === ICONIC HOTEL ENTRANCE MARQUEE CANOPY ===
    // Tall dark-bronze fascia framed by stepped brass crown & soffit molding (zero sign clipping)
    this.addBox(-5.6, 5.6, 4.12, 5.26, 10.0, 13.4, darkBronze, false, 'marble', true);
    // Stepped brass crown molding strictly above fascia
    this.addBox(-5.74, 5.74, 5.26, 5.38, 9.96, 13.54, brass, false);
    this.addBox(-5.64, 5.64, 5.38, 5.45, 10.0, 13.44, brass, false);
    // Bottom brass soffit perimeter molding strictly below fascia (3 non-overlapping bars)
    this.addBox(-5.68, 5.68, 4.04, 4.12, 13.32, 13.48, brass, false);
    this.addBox(-5.68, -5.52, 4.04, 4.12, 9.98, 13.32, brass, false);
    this.addBox(5.52, 5.68, 4.04, 4.12, 9.98, 13.32, brass, false);

    // Support columns at outer corners of canopy with base plinth, brass shaft, and capital
    for (const cx of [-5.1, 5.1]) {
      this.addBox(cx - 0.23, cx + 0.23, 0, 0.24, 12.83, 13.29, darkBronze, true);
      this.addBox(cx - 0.16, cx + 0.16, 0.24, 3.98, 12.9, 13.22, brass, true);
      this.addBox(cx - 0.23, cx + 0.23, 3.98, 4.12, 12.83, 13.29, brass, false);
    }

    // Warm recessed under-canopy soffit downlights
    const soffitBulbMat = new THREE.MeshBasicMaterial({ color: '#fff2d4' });
    const soffitBezelGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.008, 16);
    const soffitBulbGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.014, 16);
    for (const lx of [-3.6, -1.2, 1.2, 3.6]) {
      const bezel = new THREE.Mesh(soffitBezelGeo, brass);
      bezel.position.set(lx, 4.116, 11.7);
      this.group.add(bezel);
      const bulb = new THREE.Mesh(soffitBulbGeo, soffitBulbMat);
      bulb.position.set(lx, 4.112, 11.7);
      this.group.add(bulb);
    }
    const canopyLight = new THREE.PointLight('#ffdfaa', 7, 11, 1.5);
    canopyLight.position.set(0, 3.85, 11.7);
    this.group.add(canopyLight);

    // Glowing "THE GRAND MERIDIAN" Front Marquee Sign (framed cleanly inside fascia, exact 1:1 ratio)
    this.addBox(-3.98, 3.98, 4.17, 5.21, 13.4, 13.425, brass, false);
    const marqueeTex = createSignTexture(
      'THE GRAND MERIDIAN',
      '#151924',
      '#fff5dc',
      '#f0c26b',
      1300,
      160,
      'LUXURY HOTEL & SUITES • AURELIA'
    );
    const marqueeMat = new THREE.MeshStandardMaterial({
      map: marqueeTex,
      emissive: new THREE.Color('#ffda92'),
      emissiveMap: marqueeTex,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    this.marqueeGlowMats.push(marqueeMat);
    const marqueeFront = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 0.96), marqueeMat);
    marqueeFront.position.set(0, 4.69, 13.432);
    this.group.add(marqueeFront);

    // Art-Deco horizontal brass wing bars flanking front marquee sign
    for (const barY of [4.44, 4.69, 4.94]) {
      this.addBox(-5.38, -4.16, barY - 0.03, barY + 0.03, 13.4, 13.435, brass, false);
      this.addBox(4.16, 5.38, barY - 0.03, barY + 0.03, 13.4, 13.435, brass, false);
    }

    // Side signs on canopy (brass bezels + exact 1:1 aspect ratio)
    this.addBox(-5.625, -5.6, 4.18, 5.2, 10.22, 13.18, brass, false);
    this.addBox(5.6, 5.625, 4.18, 5.2, 10.22, 13.18, brass, false);
    const sideTex = createSignTexture('GRAND MERIDIAN', '#151924', '#fff5dc', '#f0c26b', 512, 166);
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      emissive: new THREE.Color('#ffda92'),
      emissiveMap: sideTex,
      emissiveIntensity: 0.5,
    });
    this.marqueeGlowMats.push(sideMat);
    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(2.84, 0.92), sideMat);
    sideL.position.set(-5.632, 4.69, 11.7);
    sideL.rotation.y = -Math.PI / 2;
    this.group.add(sideL);

    const sideR = new THREE.Mesh(new THREE.PlaneGeometry(2.84, 0.92), sideMat);
    sideR.position.set(5.632, 4.69, 11.7);
    sideR.rotation.y = Math.PI / 2;
    this.group.add(sideR);

    // Rooftop crown sign visible from the city streets (exact 1:1 aspect ratio)
    const roofSignTex = createSignTexture('THE GRAND MERIDIAN', '#141926', '#ffe7a6', '#f0c26b', 1152, 160);
    const roofSignMat = new THREE.MeshStandardMaterial({
      map: roofSignTex,
      emissive: new THREE.Color('#ffd37a'),
      emissiveMap: roofSignTex,
      emissiveIntensity: 0.7,
    });
    this.marqueeGlowMats.push(roofSignMat);
    const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 1.8), roofSignMat);
    roofSign.position.set(0, 12.1, 10.07);
    this.group.add(roofSign);
    this.addBox(-6.6, 6.6, 11.15, 13.05, 9.74, 10.04, darkBronze, false);

    // Red-and-gold hotel welcome runner extending onto the sidewalk
    const runnerMat = new THREE.MeshStandardMaterial({ color: '#7e1f2d', roughness: 0.88 });
    this.addBox(-2.2, 2.2, 0.0, 0.03, 5.0, 13.8, runnerMat, false);
    this.addBox(-2.32, -2.2, 0.0, 0.035, 5.0, 13.8, brass, false);
    this.addBox(2.2, 2.32, 0.0, 0.035, 5.0, 13.8, brass, false);
  }

  private buildLobby(): void {
    const walnut = new THREE.MeshStandardMaterial({ color: '#4c3221', roughness: 0.55 });
    const brass = new THREE.MeshStandardMaterial({ color: '#d8b062', roughness: 0.28, metalness: 0.8 });
    const marbleTop = new THREE.MeshStandardMaterial({ color: '#f1ebe0', roughness: 0.2 });
    const velvet = new THREE.MeshStandardMaterial({ color: '#1d4f43', roughness: 0.82 });
    const glassDoorMat = new THREE.MeshPhysicalMaterial({
      color: '#c7e7fa',
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.12,
    });

    // === AUTOMATIC SLIDING GLASS FRONT DOORS (Z = +9.85, X ∈ [-2.6, +2.6]) ===
    const doorGeo = new THREE.BoxGeometry(2.6, 4.15, 0.1);
    this.frontDoorL = new THREE.Mesh(doorGeo, glassDoorMat);
    this.frontDoorL.position.set(-1.3, 2.08, 9.85);
    this.group.add(this.frontDoorL);

    this.frontDoorR = new THREE.Mesh(doorGeo, glassDoorMat);
    this.frontDoorR.position.set(1.3, 2.08, 9.85);
    this.group.add(this.frontDoorR);

    // Brass handles on sliding glass doors
    const handleGeo = new THREE.BoxGeometry(0.08, 1.3, 0.16);
    const hL = new THREE.Mesh(handleGeo, brass);
    hL.position.set(1.12, -0.2, 0);
    this.frontDoorL.add(hL);
    const hR = new THREE.Mesh(handleGeo, brass);
    hR.position.set(-1.12, -0.2, 0);
    this.frontDoorR.add(hR);

    this.frontDoorCollider = {
      id: 'front-doors',
      minX: -2.6,
      maxX: 2.6,
      minY: 0,
      maxY: 4.2,
      minZ: 9.65,
      maxZ: 10.05,
      active: true,
    };
    this.colliders.push(this.frontDoorCollider);

    // Interior "EXIT TO AURELIA CITY" glowing sign right above front doors
    const exitSignTex = createSignTexture(
      'EXIT TO MERIDIAN AVENUE & CITY',
      '#15202b',
      '#7ef5b4',
      '#f0c26b',
      512,
      96
    );
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 0.72),
      new THREE.MeshBasicMaterial({ map: exitSignTex })
    );
    exitSign.position.set(0, 4.28, 9.56);
    exitSign.rotation.y = Math.PI;
    this.group.add(exitSign);

    // === RECEPTION DESK (North-Central Lobby) ===
    this.addBox(-4.6, 4.6, 0, 1.12, -11.6, -10.4, walnut, true);
    this.addBox(-4.75, 4.75, 1.12, 1.24, -11.75, -10.25, marbleTop, false);
    this.addBox(-4.6, 4.6, 0.04, 0.16, -10.38, -10.32, brass, false);
    // Reception backdrop wall & illuminated sign
    this.addBox(-5.2, 5.2, 0, 4.6, -15.65, -14.8, walnut, true);
    const recTex = createSignTexture('RECEPTION', '#1a2030', '#ffe3a3', '#d8b062', 512, 128);
    const recSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.88),
      new THREE.MeshBasicMaterial({ map: recTex })
    );
    recSign.position.set(0, 3.25, -14.76);
    this.group.add(recSign);

    // Brass service bell on counter
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.1, 14), brass);
    bell.position.set(1.4, 1.29, -10.65);
    this.group.add(bell);

    // === FRIENDLY REALISTIC CONCIERGE NPC (Arthur) ===
    const concierge = createRealisticStandingPerson({
      gender: 'male',
      skinHex: '#e6b894',
      hairHex: '#2b2019',
      eyeHex: '#43586b',
      hairStyle: 'short-part',
      topHex: '#1b2336',
      bottomHex: '#181e2c',
      accentHex: '#8a2232',
      isTuxedo: true,
      hasStubble: false,
      heightScale: 1.04,
      highDetail: true,
      avatarId: 'Business_Male_01',
      idleClip: 'idle',
      priority: 1,
    });
    concierge.group.position.set(0, 0, -12.35);
    this.conciergeHead = concierge.head;
    this.conciergeArmR = concierge.rightArm;
    this.conciergeSetAction = concierge.setAction;
    this.group.add(concierge.group);

    const tips = [
      'Good day! Step right through the glass front doors to explore Meridian Avenue and Central Park right across the street.',
      'Have you visited our Rooftop Sky Lounge yet? Take the brass elevator or grand stairs up to Floor 3 for panoramic skyline views!',
      'Walk south past Central Park and you will reach the Harborfront Pier — gorgeous at Golden Sunset or Neon Night (press T anytime!).',
      'Feeling tired? You can head back up to Suite 204 anytime and rest in your bed to advance the day.',
    ];
    let tipIndex = 0;
    this.interactables.push({
      id: 'concierge',
      label: () => 'Talk to Hotel Concierge',
      position: new THREE.Vector3(0, 1.4, -10.4),
      radius: 3.4,
      onInteract: () => {
        this.sound.playElevatorDing();
        this.conciergeTalkTimer = 4.6;
        this.callbacks.onShowToast('Arthur — Concierge', tips[tipIndex % tips.length]);
        tipIndex++;
      },
    });

    // === GRAND CRYSTAL CHANDELIER & LOBBY LIGHT ===
    const chandGroup = new THREE.Group();
    chandGroup.position.set(0, 4.45, -1.5);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 10), brass);
    rod.position.y = -0.35;
    chandGroup.add(rod);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 10, 28), brass);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = -0.75;
    chandGroup.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 10, 24), brass);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = -1.1;
    chandGroup.add(ring2);

    const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff2cc' });
    const glowTex = createGlowSpriteTexture();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bulbMat);
      bulb.position.set(Math.cos(a) * 1.35, -0.68, Math.sin(a) * 1.35);
      chandGroup.add(bulb);
    }
    const chandGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ffdf9e',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    chandGlow.position.set(0, -0.9, 0);
    chandGlow.scale.set(4.5, 4.5, 1);
    chandGroup.add(chandGlow);
    this.group.add(chandGroup);

    const lobbyLight = new THREE.PointLight('#ffdfb0', 22, 30, 1.4);
    lobbyLight.position.set(0, 3.6, -1.5);
    this.group.add(lobbyLight);

    // === LOBBY LOUNGE SEATING (West Side) ===
    this.addBox(-9.5, -5.5, 0, 0.48, 2.2, 3.3, velvet, true);
    this.addBox(-9.5, -5.5, 0.48, 1.05, 2.2, 2.48, velvet, true);
    this.addBox(-9.5, -5.5, 0, 0.48, 6.2, 7.3, velvet, true);
    this.addBox(-9.5, -5.5, 0.48, 1.05, 7.02, 7.3, velvet, true);
    this.addBox(-8.6, -6.4, 0, 0.46, 4.2, 5.4, marbleTop, true);
    this.addBox(-11.2, -9.8, 0, 0.1, 1.8, 7.8, new THREE.MeshStandardMaterial({ color: '#6b2934', roughness: 0.9 }), false);

    // === MERIDIAN ESPRESSO BAR (East Side) ===
    this.addBox(5.8, 10.2, 0, 1.05, 3.5, 4.7, walnut, true);
    this.addBox(5.7, 10.3, 1.05, 1.15, 3.4, 4.8, marbleTop, false);
    // Espresso machine
    const chrome = new THREE.MeshStandardMaterial({ color: '#d5dde5', metalness: 0.85, roughness: 0.18 });
    this.addBox(7.2, 8.4, 1.15, 1.75, 3.7, 4.3, chrome, false);
    const cafeSignTex = createSignTexture('MERIDIAN ESPRESSO', '#211815', '#ffdca2', '#d8b062', 384, 96);
    const cafeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.72),
      new THREE.MeshBasicMaterial({ map: cafeSignTex })
    );
    cafeSign.position.set(8.0, 2.9, 3.55);
    cafeSign.rotation.y = Math.PI;
    this.group.add(cafeSign);

    this.interactables.push({
      id: 'lobby-espresso',
      label: () => 'Grab a Fresh Espresso (Speed Boost)',
      position: new THREE.Vector3(7.8, 1.3, 4.4),
      radius: 3.1,
      onInteract: () => {
        this.sound.playSwitch();
        this.callbacks.onGrabCoffee();
      },
    });

    // === GRAND MARBLE COLUMNS & POTTED PALMS ===
    const colGeo = new THREE.CylinderGeometry(0.42, 0.46, 4.65, 16);
    const colMat = new THREE.MeshStandardMaterial({ color: '#ebe4d6', roughness: 0.35 });
    for (const [cx, cz] of [
      [-6.5, -5.2],
      [6.5, -5.2],
      [-11.5, 6.5],
      [11.5, 6.5],
    ]) {
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(cx, 2.32, cz);
      this.group.add(col);
      this.colliders.push({
        minX: cx - 0.48,
        maxX: cx + 0.48,
        minY: 0,
        maxY: 4.65,
        minZ: cz - 0.48,
        maxZ: cz + 0.48,
        active: true,
      });
    }

    // Potted lobby palms
    for (const [px, pz] of [
      [-4.2, 8.2],
      [4.2, 8.2],
      [-10.4, -7.2],
      [8.8, -7.2],
    ]) {
      this.addPottedPlant(px, 0, pz, 1.15);
    }

    // Lobby wall signs pointing to Elevator & Stairs
    const lobbyElevSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.56),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('← ELEVATOR (FLOORS 1–3)', '#151c2b', '#ffdf9b', '#d8b062', 384, 84),
      })
    );
    lobbyElevSign.position.set(-10.2, 3.2, -3.6);
    lobbyElevSign.rotation.y = Math.PI / 4;
    this.group.add(lobbyElevSign);

    const lobbyStairSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.56),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('GRAND STAIRS →', '#151c2b', '#ffdf9b', '#d8b062', 384, 84),
      })
    );
    lobbyStairSign.position.set(9.4, 3.2, -4.1);
    this.group.add(lobbyStairSign);

    // Under-stairs decorative wall on Floor 1 East lane so you naturally enter West lane going up
    this.addBox(13.12, 15.65, 0, 3.2, -4.15, -3.85, walnut, true);
  }

  private buildFloor2AndSuite204(): void {
    const y0 = FLOOR_HEIGHT; // 5.0
    const yTop = FLOOR_HEIGHT * 2 - 0.35; // 9.65

    const creamWall = new THREE.MeshStandardMaterial({ color: '#ece4d5', roughness: 0.85 });
    const hallWall = new THREE.MeshStandardMaterial({ color: '#2b3246', roughness: 0.78 });
    const walnut = new THREE.MeshStandardMaterial({ color: '#5b3c26', roughness: 0.52 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#382519', roughness: 0.5 });
    const brass = new THREE.MeshStandardMaterial({ color: '#d8b062', roughness: 0.28, metalness: 0.8 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.7 });

    // === SUITE 204 PARTITION WALLS ===
    // West wall separating Suite 204 from Suite 202
    this.addBox(-6.65, -6.4, y0, yTop, 0.62, 9.65, creamWall, true);
    // East wall separating Suite 204 from Suite 206
    this.addBox(6.4, 6.65, y0, yTop, 0.62, 9.65, creamWall, true);

    // North wall of Suite 204 (Z = 0.5) with doorway gap at X ∈ [2.7, 4.1]
    this.addBox(-11.92, 2.7, y0, yTop, 0.35, 0.62, hallWall, true);
    this.addBox(4.1, 15.65, y0, yTop, 0.35, 0.62, hallWall, true);
    // Transom above Suite 204 door
    this.addBox(2.7, 4.1, y0 + 2.55, yTop, 0.35, 0.62, hallWall, true);
    // Warm cream inner lining on Suite 204 north wall
    this.addBox(-6.4, 2.7, y0, yTop, 0.62, 0.68, creamWall, false);
    this.addBox(4.1, 6.4, y0, yTop, 0.62, 0.68, creamWall, false);

    // North Corridor Wall (Z = -4.0) from X = -11.92 to X = +10.35 (leaving stairwell open at +10.5..+15.6!)
    this.addBox(-11.92, 10.35, y0, yTop, -4.2, -3.95, hallWall, true);
    // West Corridor Wall framing elevator shaft (X ∈ [-12.04, -11.92], leaving opening Z ∈ [-2.7, -0.9] and 4cm clear of shaft doors)
    this.addBox(-12.04, -11.92, y0, yTop, -4.0, -2.7, hallWall, true);
    this.addBox(-12.04, -11.92, y0, yTop, -0.9, 0.5, hallWall, true);
    this.addBox(-12.04, -11.92, y0 + 2.75, yTop, -2.7, -0.9, hallWall, true);

    // === INTERACTIVE HINGED SUITE 204 DOOR (Beveled moldings + lever handle) ===
    this.suiteDoorPivot.position.set(2.72, y0, 0.52);
    const doorMesh = new THREE.Mesh(new RoundedBoxGeometry(1.36, 2.5, 0.1, 3, 0.025), walnut);
    doorMesh.position.set(0.68, 1.25, 0);
    this.suiteDoorPivot.add(doorMesh);

    // Recessed molded door trim frames on both interior and exterior hallway faces
    for (const [py, ph] of [
      [0.68, 0.85],
      [1.76, 0.96],
    ]) {
      const panelIn = new THREE.Mesh(new RoundedBoxGeometry(0.92, ph, 0.03, 2, 0.012), darkWood);
      panelIn.position.set(0.68, py, 0.048);
      this.suiteDoorPivot.add(panelIn);
      const panelOut = new THREE.Mesh(new RoundedBoxGeometry(0.92, ph, 0.03, 2, 0.012), darkWood);
      panelOut.position.set(0.68, py, -0.048);
      this.suiteDoorPivot.add(panelOut);
    }

    // Brushed-brass bottom kickplates on both sides
    for (const kz of [0.053, -0.053]) {
      const kick = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.19, 0.008), brass);
      kick.position.set(0.68, 0.1, kz);
      this.suiteDoorPivot.add(kick);
    }

    // Brass lever door handles on both sides
    for (const sideZ of [0.09, -0.09]) {
      const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 14), brass);
      rose.rotation.x = Math.PI / 2;
      rose.position.set(1.18, 1.08, sideZ * 0.72);
      this.suiteDoorPivot.add(rose);
      const lever = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.028, 0.03, 2, 0.01), brass);
      lever.position.set(1.13, 1.08, sideZ);
      this.suiteDoorPivot.add(lever);
    }

    // Exterior dark-glass RFID electronic keycard lock bezel + emerald LED above handle
    const rfidBezel = new THREE.Mesh(
      new RoundedBoxGeometry(0.056, 0.082, 0.016, 2, 0.008),
      new THREE.MeshPhysicalMaterial({ color: '#11161e', roughness: 0.1, metalness: 0.4, clearcoat: 1.0 })
    );
    rfidBezel.position.set(1.18, 1.21, -0.06);
    this.suiteDoorPivot.add(rfidBezel);
    const rfidLed = new THREE.Mesh(
      new THREE.CircleGeometry(0.0055, 10),
      new THREE.MeshBasicMaterial({ color: '#58f2a2' })
    );
    rfidLed.position.set(1.18, 1.23, -0.069);
    rfidLed.rotation.y = Math.PI;
    this.suiteDoorPivot.add(rfidLed);

    // Exterior brass optical peephole (proud of panelOut outer face at -0.063)
    const peep = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.012, 16), brass);
    peep.rotation.x = Math.PI / 2;
    peep.position.set(0.68, 1.54, -0.067);
    this.suiteDoorPivot.add(peep);
    const peepLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.01, 14),
      new THREE.MeshBasicMaterial({ color: '#0d1118' })
    );
    peepLens.position.set(0.68, 1.54, -0.074);
    peepLens.rotation.y = Math.PI;
    this.suiteDoorPivot.add(peepLens);

    // Brass-backed "204" room plaque on outside of door
    const plaqueBacking = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.25, 0.014, 2, 0.01), brass);
    plaqueBacking.position.set(0.68, 1.82, -0.069);
    this.suiteDoorPivot.add(plaqueBacking);
    const plaqueTex = createSignTexture('204', '#261b14', '#ffe19c', '#d8b062', 160, 96);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.21),
      new THREE.MeshBasicMaterial({ map: plaqueTex })
    );
    plaque.position.set(0.68, 1.82, -0.078);
    plaque.rotation.y = Math.PI;
    this.suiteDoorPivot.add(plaque);

    this.group.add(this.suiteDoorPivot);

    this.suiteDoorCollider = {
      id: 'suite-204-door',
      minX: 2.7,
      maxX: 4.1,
      minY: y0,
      maxY: y0 + 2.55,
      minZ: 0.35,
      maxZ: 0.65,
      active: true,
    };
    this.colliders.push(this.suiteDoorCollider);

    this.interactables.push({
      id: 'suite-204-door',
      label: () => (this.suiteDoorOpen ? 'Close Suite 204 Door' : 'Open Suite 204 Door'),
      position: new THREE.Vector3(3.4, y0 + 1.3, 0.5),
      radius: 2.8,
      onInteract: () => {
        this.suiteDoorOpen = !this.suiteDoorOpen;
        this.suiteDoorCollider.active = !this.suiteDoorOpen;
        this.sound.playDoor(this.suiteDoorOpen);
      },
    });

    // === EN-SUITE BATHROOM PARTITIONS (X ∈ [-6.4, -3.5], Z ∈ [0.68, 5.4]) ===
    this.addBox(-3.62, -3.42, y0, yTop, 0.68, 3.0, creamWall, true);
    this.addBox(-3.62, -3.42, y0, yTop, 4.4, 5.3, creamWall, true);
    this.addBox(-3.62, -3.42, y0 + 2.5, yTop, 3.0, 4.4, creamWall, true);
    this.addBox(-6.4, -3.42, y0, yTop, 5.3, 5.5, creamWall, true);

    // === SCULPTED ROUNDED LUXURY FURNITURE & WALK-IN SHOWER FOR SUITE 204 ===
    const suiteFurn = buildRoundedSuite204Furniture(this.group, y0, this.sound, {
      onSleepInBed: () => this.callbacks.onSleepInBed(),
      onShowToast: (speaker, text) => this.callbacks.onShowToast(speaker, text),
      onToggleLamps: () => {
        this.lampsOn = !this.lampsOn;
        return this.lampsOn;
      },
      onToggleTv: () => {
        this.tvOn = !this.tvOn;
        return this.tvOn;
      },
    });
    this.colliders.push(...suiteFurn.colliders);
    this.interactables.push(...suiteFurn.interactables);
    this.lampShadeMats.push(...suiteFurn.lampShadeMats);
    this.tvScreenMat = suiteFurn.tvScreenMat;
    this.curtainL = suiteFurn.curtainL;
    this.curtainR = suiteFurn.curtainR;
    this.suiteLight = suiteFurn.suiteLight;
    this.updateSuiteFurniture = suiteFurn.update;
    this.setSuiteShowerRunning = suiteFurn.setShowerRunning;

    // Suppress unused whiteMat warning
    void whiteMat;

    this.addPottedPlant(5.6, y0, 8.75, 0.95);

    // === GRAND FLOOR 2 ART-DECO HALLWAY ===
    const hallway = buildFloor2Hallway(this.group, y0, this.sound, (speaker, text) =>
      this.callbacks.onShowToast(speaker, text)
    );
    this.colliders.push(...hallway.colliders);
    this.interactables.push(...hallway.interactables);

    // Signs right at the Stairwell entrance on Floor 2 (with matching beveled brass frames!)
    const stairUpFrame = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.56, 0.04, 2, 0.015), brass);
    stairUpFrame.position.set(11.8, y0 + 3.3, -4.08);
    this.group.add(stairUpFrame);
    const stairUpSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.46),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('↑ ROOFTOP LOUNGE', '#162030', '#89f0c0', '#d8b062', 320, 76),
      })
    );
    stairUpSign.position.set(11.8, y0 + 3.3, -4.05);
    this.group.add(stairUpSign);

    const stairDownFrame = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.56, 0.04, 2, 0.015), brass);
    stairDownFrame.position.set(14.3, y0 + 3.3, -4.08);
    this.group.add(stairDownFrame);
    const stairDownSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.46),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('↓ LOBBY & STREET', '#162030', '#ffe39c', '#d8b062', 320, 76),
      })
    );
    stairDownSign.position.set(14.3, y0 + 3.3, -4.05);
    this.group.add(stairDownSign);
  }

  private buildStaircase(): void {
    const stepMarble = new THREE.MeshStandardMaterial({ color: '#ded6c8', roughness: 0.4 });
    const railBrass = new THREE.MeshStandardMaterial({ color: '#d8b062', roughness: 0.28, metalness: 0.8 });
    const glassRail = new THREE.MeshPhysicalMaterial({
      color: '#c8e4f5',
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
    });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e5ddd0', roughness: 0.82 });

    // Stairwell West enclosure wall (X = 10.45, Z ∈ [-15.65, -4.0]) separating stairwell from interior rooms
    this.addBox(10.35, 10.6, 0, 10.0, -15.65, -4.0, wallMat, true);

    // Helper to build a visual flight of steps + silky smooth RampCollider
    const buildFlight = (
      minX: number,
      maxX: number,
      zStart: number,
      zEnd: number,
      yStart: number,
      yEnd: number
    ) => {
      const steps = 16;
      const dz = (zEnd - zStart) / steps;
      const dy = (yEnd - yStart) / steps;
      const stepW = maxX - minX;
      const stepD = Math.abs(dz) + 0.04;
      const stepH = Math.abs(dy) + 0.08;

      for (let i = 0; i < steps; i++) {
        const sz = zStart + dz * (i + 0.5);
        const sy = yStart + dy * (i + 0.5);
        const m = new THREE.Mesh(new THREE.BoxGeometry(stepW, stepH, stepD), stepMarble);
        m.position.set((minX + maxX) / 2, sy - stepH * 0.35, sz);
        m.receiveShadow = true;
        this.group.add(m);
      }

      const zMin = Math.min(zStart, zEnd);
      const zMax = Math.max(zStart, zEnd);
      const yAtMinZ = zStart < zEnd ? yStart : yEnd;
      const yAtMaxZ = zStart < zEnd ? yEnd : yStart;

      this.ramps.push({
        minX,
        maxX,
        minZ: zMin,
        maxZ: zMax,
        yAtMinZ,
        yAtMaxZ,
        active: true,
        surface: 'marble',
      });
    };

    // === LEVEL 1 (0.0) -> MID-LANDING 1 (2.5) -> LEVEL 2 (5.0) ===
    buildFlight(10.62, 12.96, -4.0, -10.5, 0.0, 2.5);
    this.addBox(10.6, 15.65, 2.25, 2.5, -14.1, -10.5, stepMarble, true, 'marble');
    buildFlight(13.14, 15.6, -10.5, -4.0, 2.5, 5.0);

    // === LEVEL 2 (5.0) -> MID-LANDING 2 (7.5) -> LEVEL 3 ROOFTOP (10.0) ===
    buildFlight(10.62, 12.96, -4.0, -10.5, 5.0, 7.5);
    this.addBox(10.6, 15.65, 7.25, 7.5, -14.1, -10.5, stepMarble, true, 'marble');
    buildFlight(13.14, 15.6, -10.5, -4.0, 7.5, 10.0);

    // Center divider balustrade between West & East stair flights so player never slips sideways
    this.addBox(12.98, 13.12, 0, 10.85, -10.5, -4.0, railBrass, true);

    // Stairwell ambient lights on mid-landings
    const stairLight = new THREE.PointLight('#ffdfaa', 12, 18, 1.5);
    stairLight.position.set(13.1, 8.8, -11.5);
    this.group.add(stairLight);

    // Floor 3 Rooftop Stairwell safety glass railing guarding the West opening & sides
    this.addBox(10.45, 10.65, 10.0, 11.18, -14.2, -3.95, glassRail, true);
    this.addBox(10.65, 13.05, 10.0, 11.18, -4.15, -3.95, glassRail, true);
    this.addBox(10.65, 15.65, 10.0, 11.18, -14.2, -14.0, glassRail, true);
    // Brass top cap rails (non-overlapping corners)
    this.addBox(10.42, 10.68, 11.18, 11.26, -14.23, -3.92, railBrass, false);
    this.addBox(10.68, 13.1, 11.18, 11.26, -4.18, -3.92, railBrass, false);
    this.addBox(10.68, 15.65, 11.18, 11.26, -14.23, -13.97, railBrass, false);
  }

  private buildElevator(): void {
    const brass = new THREE.MeshStandardMaterial({ color: '#c99f4f', roughness: 0.25, metalness: 0.82 });
    const darkBronzeCab = new THREE.MeshStandardMaterial({ color: '#2c2622', roughness: 0.3, metalness: 0.82 });
    const cabWood = new THREE.MeshStandardMaterial({
      map: createWalnutTexture(2, 2),
      bumpMap: createNoiseBumpTexture(0.2, 6, 6),
      bumpScale: 0.012,
      roughness: 0.44,
    });
    const cabMirrorMat = new THREE.MeshStandardMaterial({
      color: '#d2e4ee',
      roughness: 0.08,
      metalness: 0.72,
      emissive: new THREE.Color('#7a90a0'),
      emissiveIntensity: 0.34,
    });
    const cabFloorMat = new THREE.MeshStandardMaterial({
      map: createMarbleTileTexture(2, 2),
      roughness: 0.22,
    });
    const shaftWallMat = new THREE.MeshStandardMaterial({ color: '#1b1f29', roughness: 0.85 });

    // Outer shaft walls spanning Floors 1..3 + Rooftop penthouse (y = 0..13.25)
    this.addBox(-15.65, -15.35, 0, 13.25, -3.75, 0.15, shaftWallMat, true);
    this.addBox(-15.35, -11.9, 0, 13.25, -3.75, -3.5, shaftWallMat, true);
    this.addBox(-15.35, -11.9, 0, 13.25, -0.1, 0.15, shaftWallMat, true);
    // Rooftop elevator penthouse enclosure top & east framing (X ∈ [-12.04, -11.9], 4cm clear of shaft doors)
    this.addBox(-15.68, -11.85, 13.25, 13.55, -3.78, 0.18, shaftWallMat, true);
    this.addBox(-12.04, -11.9, 10.0, 13.25, -3.5, -2.7, shaftWallMat, true);
    this.addBox(-12.04, -11.9, 10.0, 13.25, -0.9, -0.1, shaftWallMat, true);
    this.addBox(-12.04, -11.9, 12.75, 13.25, -2.7, -0.9, shaftWallMat, true);
    // Floor 1 east shaft framing (X ∈ [-12.04, -11.9], 4cm clear of shaft doors)
    this.addBox(-12.04, -11.9, 0, 4.65, -3.5, -2.7, shaftWallMat, true);
    this.addBox(-12.04, -11.9, 0, 4.65, -0.9, -0.1, shaftWallMat, true);
    this.addBox(-12.04, -11.9, 2.75, 4.65, -2.7, -0.9, shaftWallMat, true);

    // Shaft doors (track X ∈ [-12.14, -12.08]) + landing thresholds + jamb reveals + call buttons
    for (let floor = 1; floor <= 3; floor++) {
      const fy = (floor - 1) * FLOOR_HEIGHT;
      const doorGeo = new THREE.BoxGeometry(0.06, 2.7, 0.9);
      const left = new THREE.Mesh(doorGeo, brass);
      left.position.set(-12.11, fy + 1.35, -2.25);
      this.group.add(left);

      const right = new THREE.Mesh(doorGeo, brass);
      right.position.set(-12.11, fy + 1.35, -1.35);
      this.group.add(right);

      // Dark-bronze grooved landing threshold plate (strictly above slab top to avoid coplanar overlap)
      const threshold = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.016, 1.8),
        darkBronzeCab
      );
      threshold.position.set(-12.03, fy + 0.01, -1.8);
      this.group.add(threshold);

      // Thin brushed-brass doorway reveal trim lining the jambs & header on Floors 1..3
      const jambGeo = new THREE.BoxGeometry(0.14, 2.702, 0.016);
      for (const jz of [-2.692, -0.908]) {
        const jamb = new THREE.Mesh(jambGeo, brass);
        jamb.position.set(-11.97, fy + 1.369, jz);
        this.group.add(jamb);
      }
      const headerReveal = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.016, 1.768),
        brass
      );
      headerReveal.position.set(-11.97, fy + 2.712, -1.8);
      this.group.add(headerReveal);

      const col: AABBCollider = {
        id: `shaft-door-${floor}`,
        minX: -12.22,
        maxX: -11.9,
        minY: fy,
        maxY: fy + 2.8,
        minZ: -2.7,
        maxZ: -0.9,
        active: true,
      };
      this.colliders.push(col);
      this.elevatorShaftDoors.push({ floor, left, right, collider: col });

      // Floor indicator header above elevator
      const indMat = new THREE.MeshBasicMaterial({
        map: createSignTexture(`ELEVATOR • FLOOR ${floor}`, '#141926', '#ffe099', '#d8b062', 320, 76),
      });
      this.elevatorIndicatorMats.push(indMat);
      const ind = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.4), indMat);
      ind.position.set(-11.87, fy + 3.05, -1.8);
      ind.rotation.y = Math.PI / 2;
      this.group.add(ind);

      // Brass Call Button Plate
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.34, 0.18),
        new THREE.MeshStandardMaterial({ color: '#f0c26b', emissive: '#a0721c', emissiveIntensity: 0.4 })
      );
      btn.position.set(-11.88, fy + 1.28, -0.52);
      this.group.add(btn);

      this.interactables.push({
        id: `call-elevator-${floor}`,
        label: () =>
          this.elevatorFloor === floor && !this.elevatorMoving && this.elevatorDoorsOpen > 0.6
            ? 'Elevator Ready — Step Inside'
            : `Call Elevator to Floor ${floor}`,
        position: new THREE.Vector3(-11.75, fy + 1.3, -0.55),
        radius: 2.9,
        onInteract: () => this.callElevatorTo(floor),
      });
    }

    // === MOVING ELEVATOR CAB (Strictly non-overlapping shell + dedicated door pocket track) ===
    this.elevatorCabGroup.position.set(0, this.elevatorY, 0);

    // Cab floor (X ∈ [-15.35, -12.16], Y ∈ [-0.14, 0.02], Z ∈ [-3.46, -0.14])
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(3.19, 0.16, 3.32), cabFloorMat);
    cabFloor.position.set(-13.755, -0.06, -1.8);
    this.elevatorCabGroup.add(cabFloor);

    // Cab ceiling (X ∈ [-15.35, -12.26], Y ∈ [3.02, 3.16], Z ∈ [-3.46, -0.14])
    const cabCeiling = new THREE.Mesh(new THREE.BoxGeometry(3.09, 0.14, 3.32), cabWood);
    cabCeiling.position.set(-13.805, 3.09, -1.8);
    this.elevatorCabGroup.add(cabCeiling);

    // Recessed glowing ceiling light panel with brass perimeter molding + warm interior light
    const cabLightPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({ color: '#fff3d6' })
    );
    cabLightPanel.position.set(-13.8, 3.012, -1.8);
    cabLightPanel.rotation.x = Math.PI / 2;
    this.elevatorCabGroup.add(cabLightPanel);

    const ceilTrimNSGeo = new THREE.BoxGeometry(1.83, 0.018, 0.04);
    for (const tz of [-2.695, -0.905]) {
      const m = new THREE.Mesh(ceilTrimNSGeo, brass);
      m.position.set(-13.8, 3.005, tz);
      this.elevatorCabGroup.add(m);
    }
    const ceilTrimEWGeo = new THREE.BoxGeometry(0.04, 0.018, 1.75);
    for (const tx of [-14.695, -12.905]) {
      const m = new THREE.Mesh(ceilTrimEWGeo, brass);
      m.position.set(tx, 3.005, -1.8);
      this.elevatorCabGroup.add(m);
    }
    const cabLight = new THREE.PointLight('#ffe8be', 6.5, 9, 1.6);
    cabLight.position.set(-13.75, 2.75, -1.8);
    this.elevatorCabGroup.add(cabLight);

    // Cab back (West) wall (X ∈ [-15.35, -15.25], Y ∈ [0.02, 3.02])
    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.0, 3.32), cabWood);
    cabBack.position.set(-15.3, 1.52, -1.8);
    this.elevatorCabGroup.add(cabBack);

    // Cab side walls (X ∈ [-15.25, -12.26], strictly between back and front door pocket)
    const cabSideN = new THREE.Mesh(new THREE.BoxGeometry(2.99, 3.0, 0.08), cabWood);
    cabSideN.position.set(-13.755, 1.52, -3.42);
    this.elevatorCabGroup.add(cabSideN);

    const cabSideS = new THREE.Mesh(new THREE.BoxGeometry(2.99, 3.0, 0.08), cabWood);
    cabSideS.position.set(-13.755, 1.52, -0.18);
    this.elevatorCabGroup.add(cabSideS);

    // Cab front (East) return panels & header transom (X ∈ [-12.34, -12.26]) shielding sliding door pockets
    const cabFrontN = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, 0.68), cabWood);
    cabFrontN.position.set(-12.3, 1.52, -3.04);
    this.elevatorCabGroup.add(cabFrontN);

    const cabFrontS = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, 0.68), cabWood);
    cabFrontS.position.set(-12.3, 1.52, -0.56);
    this.elevatorCabGroup.add(cabFrontS);

    const cabFrontHeader = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 1.8), cabWood);
    cabFrontHeader.position.set(-12.3, 2.87, -1.8);
    this.elevatorCabGroup.add(cabFrontHeader);

    // Brushed-brass inner doorway jamb trim & floor sill bar
    for (const tz of [-2.73, -0.87]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.016, 2.7, 0.06), brass);
      trim.position.set(-12.348, 1.37, tz);
      this.elevatorCabGroup.add(trim);
    }
    const lintelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.06, 1.92), brass);
    lintelTrim.position.set(-12.348, 2.75, -1.8);
    this.elevatorCabGroup.add(lintelTrim);

    const sillBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 1.8), brass);
    sillBar.position.set(-12.24, 0.024, -1.8);
    this.elevatorCabGroup.add(sillBar);

    // Brass kickplates along bottom of interior cab walls (proud by 1cm)
    const kickBack = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 3.16), brass);
    kickBack.position.set(-15.242, 0.1, -1.8);
    this.elevatorCabGroup.add(kickBack);
    for (const kz of [-3.372, -0.228]) {
      const kickSide = new THREE.Mesh(new THREE.BoxGeometry(2.89, 0.16, 0.012), brass);
      kickSide.position.set(-13.79, 0.1, kz);
      this.elevatorCabGroup.add(kickSide);
    }
    for (const kz of [-3.04, -0.56]) {
      const kickFront = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.62), brass);
      kickFront.position.set(-12.348, 0.1, kz);
      this.elevatorCabGroup.add(kickFront);
    }

    // Bright brass-framed rear wall mirror on cabBack
    const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.014, 1.4, 1.93), brass);
    mirrorFrame.position.set(-15.241, 1.92, -1.8);
    this.elevatorCabGroup.add(mirrorFrame);
    const mirrorPane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.32), cabMirrorMat);
    mirrorPane.position.set(-15.232, 1.92, -1.8);
    mirrorPane.rotation.y = Math.PI / 2;
    this.elevatorCabGroup.add(mirrorPane);

    // Continuous brushed-brass handrails along Back, North & South walls with wall brackets
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 2.9), brass);
    railBack.position.set(-15.16, 1.0, -1.8);
    this.elevatorCabGroup.add(railBack);
    for (const bz of [-3.0, -1.8, -0.6]) {
      const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 10), brass);
      bracket.rotation.z = Math.PI / 2;
      bracket.position.set(-15.205, 1.0, bz);
      this.elevatorCabGroup.add(bracket);
    }
    for (const [rz, wallZ] of [
      [-3.29, -3.335],
      [-0.31, -0.265],
    ]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.045, 0.045), brass);
      sideRail.position.set(-13.81, 1.0, rz);
      this.elevatorCabGroup.add(sideRail);
      for (const bx of [-14.8, -13.8, -12.8]) {
        const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 10), brass);
        bracket.rotation.x = Math.PI / 2;
        bracket.position.set(bx, 1.0, wallZ);
        this.elevatorCabGroup.add(bracket);
      }
    }

    // Illuminated brass Car Operating Panel (COP) on cabFrontS facing -X into the cab
    const copBezel = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.74, 0.26), brass);
    copBezel.position.set(-12.348, 1.3, -0.56);
    this.elevatorCabGroup.add(copBezel);
    const copPlate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.7, 0.22), darkBronzeCab);
    copPlate.position.set(-12.361, 1.3, -0.56);
    this.elevatorCabGroup.add(copPlate);
    const copLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.06, 0.16),
      new THREE.MeshBasicMaterial({ color: '#ffcf70' })
    );
    copLed.position.set(-12.368, 1.56, -0.56);
    this.elevatorCabGroup.add(copLed);
    const copRingGeo = new THREE.TorusGeometry(0.032, 0.006, 8, 16);
    const copBtnGeo = new THREE.CircleGeometry(0.025, 16);
    const copBtnGlowMat = new THREE.MeshBasicMaterial({ color: '#ffeab8' });
    for (const by of [1.15, 1.28, 1.41]) {
      const ring = new THREE.Mesh(copRingGeo, brass);
      ring.position.set(-12.368, by, -0.56);
      ring.rotation.y = -Math.PI / 2;
      this.elevatorCabGroup.add(ring);
      const disc = new THREE.Mesh(copBtnGeo, copBtnGlowMat);
      disc.position.set(-12.371, by, -0.56);
      disc.rotation.y = -Math.PI / 2;
      this.elevatorCabGroup.add(disc);
    }

    // Cab doors in dedicated pocket track (X ∈ [-12.24, -12.18], 2cm behind return walls, 4cm behind shaft doors)
    const cabDoorGeo = new THREE.BoxGeometry(0.06, 2.7, 0.9);
    this.elevatorCabDoorL = new THREE.Mesh(cabDoorGeo, brass);
    this.elevatorCabDoorL.position.set(-12.21, 1.37, -2.25);
    this.elevatorCabGroup.add(this.elevatorCabDoorL);

    this.elevatorCabDoorR = new THREE.Mesh(cabDoorGeo, brass);
    this.elevatorCabDoorR.position.set(-12.21, 1.37, -1.35);
    this.elevatorCabGroup.add(this.elevatorCabDoorR);

    // Interior floor buttons plaque mounted cleanly on brass backing on cabSideS
    const panelBack = new THREE.Mesh(new THREE.BoxGeometry(1.21, 0.37, 0.012), brass);
    panelBack.position.set(-13.2, 1.56, -0.228);
    this.elevatorCabGroup.add(panelBack);
    const panelTex = createSignTexture('1 LOBBY  •  2 SUITES  •  3 ROOF', '#151a26', '#ffe3a3', '#d8b062', 384, 96);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.32),
      new THREE.MeshBasicMaterial({ map: panelTex })
    );
    panel.position.set(-13.2, 1.56, -0.24);
    panel.rotation.y = Math.PI;
    this.elevatorCabGroup.add(panel);

    this.group.add(this.elevatorCabGroup);

    // Moving Floor Collider for the Elevator Cab
    this.elevatorCabFloorCol = {
      id: 'elevator-cab-floor',
      minX: -15.35,
      maxX: -12.0,
      minY: this.elevatorY - 0.3,
      maxY: this.elevatorY,
      minZ: -3.45,
      maxZ: -0.15,
      active: true,
      surface: 'marble',
    };
    this.colliders.push(this.elevatorCabFloorCol);

    // Quick interact inside cab: pressing E sends you to Lobby if on 2/3, or Floor 2 if in Lobby
    this.interactables.push({
      id: 'elevator-quick-ride',
      label: () =>
        this.elevatorFloor === 1
          ? 'Ride Elevator to Floor 2 (Suite 204)'
          : 'Ride Elevator to Floor 1 (Lobby & City)',
      position: new THREE.Vector3(-13.6, this.elevatorY + 1.3, -1.8),
      radius: 2.3,
      enabled: () => !this.elevatorMoving,
      onInteract: () => {
        const target = this.elevatorFloor === 1 ? 2 : 1;
        this.sendElevatorTo(target);
      },
    });
  }

  private buildRooftopLounge(): void {
    const y0 = FLOOR_HEIGHT * 2; // 10.0

    this.rooftop = buildLuxuryRooftopLounge(this.group, y0, this.sound, {
      onSit: (eyePos, returnPos, yaw, message) => {
        this.callbacks.onSitOnRooftop(eyePos, returnPos, yaw);
        this.callbacks.onShowToast('Sky Lounge', message);
      },
      onShowToast: (speaker, text) => this.callbacks.onShowToast(speaker, text),
      onStartWaterslide: () => this.callbacks.onStartWaterslide(),
      onWaterslideSplashdown: (peakMph) => this.callbacks.onWaterslideSplashdown(peakMph),
      onWaterslideFinish: () => this.callbacks.onWaterslideFinish(),
      onGiveItem: (itemId) => this.callbacks.onGiveItem(itemId),
    });
    this.colliders.push(...this.rooftop.colliders);
    this.ramps.push(...this.rooftop.ramps);
    this.interactables.push(...this.rooftop.interactables);
    this.waterslide = this.rooftop.waterslide;

    // Potted rooftop palms framing the deck corners (NW palm clear of waterslide column!)
    for (const [px, pz] of [
      [-14.2, 8.2],
      [14.2, 8.2],
      [8.4, -13.6],
      [-14.6, -4.7],
    ]) {
      this.addPottedPlant(px, y0, pz, 1.15);
    }
  }

  private addPottedPlant(x: number, y: number, z: number, scale = 1): void {
    const potGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.22 * scale, 0.0),
        new THREE.Vector2(0.32 * scale, 0.22 * scale),
        new THREE.Vector2(0.34 * scale, 0.42 * scale),
        new THREE.Vector2(0.28 * scale, 0.56 * scale),
        new THREE.Vector2(0.30 * scale, 0.58 * scale),
      ],
      20
    );
    const pot = new THREE.Mesh(
      potGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#c98862',
        roughness: 0.45,
        clearcoat: 0.35,
      })
    );
    pot.position.set(x, y, z);
    this.group.add(pot);

    // Rich dark soil bed
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26 * scale, 0.26 * scale, 0.04 * scale, 16),
      new THREE.MeshStandardMaterial({ color: '#3b2c22', roughness: 0.95 })
    );
    soil.position.set(x, y + 0.54 * scale, z);
    this.group.add(soil);

    // Graceful arching stems with rounded botanical leaf blades
    const stemMat = new THREE.MeshStandardMaterial({ color: '#2b5e39', roughness: 0.75 });
    const leafColors = ['#2f7042', '#3c854c', '#4f9c56'];
    const leafCount = 9;
    for (let i = 0; i < leafCount; i++) {
      const angle = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.2;
      const spread = (0.34 + (i % 3) * 0.14) * scale;
      const height = (0.95 + (i % 3) * 0.26) * scale;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, y + 0.55 * scale, z),
        new THREE.Vector3(
          x + Math.cos(angle) * spread * 0.45,
          y + height * 0.88,
          z + Math.sin(angle) * spread * 0.45
        ),
        new THREE.Vector3(
          x + Math.cos(angle) * spread,
          y + height,
          z + Math.sin(angle) * spread
        ),
      ]);
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.016 * scale, 6, false), stemMat));

      const blade = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 * scale, 10, 8),
        new THREE.MeshStandardMaterial({
          color: leafColors[i % leafColors.length],
          roughness: 0.58,
        })
      );
      blade.scale.set(1.65, 0.14, 0.95);
      blade.position.set(
        x + Math.cos(angle) * spread * 1.15,
        y + height - 0.02 * scale,
        z + Math.sin(angle) * spread * 1.15
      );
      blade.rotation.y = -angle;
      blade.rotation.z = -0.32;
      this.group.add(blade);
    }
  }

  public isPlayerInElevator(playerPos: THREE.Vector3): boolean {
    return (
      playerPos.x >= -15.3 &&
      playerPos.x <= -12.05 &&
      playerPos.z >= -3.45 &&
      playerPos.z <= -0.15 &&
      Math.abs(playerPos.y - this.elevatorY) < 1.2
    );
  }

  public callElevatorTo(floor: number): void {
    if (floor < 1 || floor > 3) return;
    if (this.elevatorFloor === floor && !this.elevatorMoving) {
      this.elevatorDoorTarget = 1;
      this.sound.playElevatorDing();
      return;
    }
    this.sendElevatorTo(floor);
  }

  public sendElevatorTo(floor: number): void {
    if (floor < 1 || floor > 3) return;
    if (this.elevatorTargetFloor === floor && this.elevatorMoving) return;
    if (this.elevatorFloor === floor && !this.elevatorMoving) {
      this.elevatorDoorTarget = 1;
      this.sound.playElevatorDing();
      return;
    }
    this.elevatorTargetFloor = floor;
    this.elevatorDoorTarget = 0;
    this.elevatorMoving = true;
    this.sound.playSwitch();
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    nightFactor: number,
    isRidingSlide = false
  ): void {
    // 1. Gentle curtain breeze in Suite 204
    const sway = Math.sin(elapsed * 1.4) * 0.05;
    this.curtainL.rotation.y = sway;
    this.curtainR.rotation.y = -sway;

    // 2. Concierge rich mocap cycle: greet wave, listen, talk on interact, desk work/look/breathe
    this.conciergeHead.rotation.y = Math.sin(elapsed * 0.9) * 0.2;
    const distConcierge = Math.hypot(playerPos.x, playerPos.z + 10.5);
    const nearConcierge = playerPos.y < 2.5 && distConcierge < 7.5;
    if (nearConcierge && !this.conciergeWasNear) {
      this.conciergeWaveTimer = 2.3;
    }
    this.conciergeWasNear = nearConcierge;
    if (this.conciergeTalkTimer > 0) this.conciergeTalkTimer -= dt;
    if (this.conciergeWaveTimer > 0) this.conciergeWaveTimer -= dt;

    let conciergeAction: string;
    if (this.conciergeTalkTimer > 0) {
      conciergeAction = 'talk';
    } else if (this.conciergeWaveTimer > 0) {
      conciergeAction = 'wave';
    } else if (playerPos.y < 2.5 && distConcierge < 4.8) {
      conciergeAction = 'listen';
    } else {
      const idleCycle = ['work_table', 'idle_look_around', 'idle_breathe'];
      conciergeAction = idleCycle[Math.floor(elapsed / 11) % idleCycle.length];
    }
    this.conciergeSetAction?.(conciergeAction);
    const waving = conciergeAction === 'wave';
    const targetWaveZ = waving ? 2.45 + Math.sin(elapsed * 7.5) * 0.22 : 0;
    this.conciergeArmR.rotation.z = THREE.MathUtils.lerp(
      this.conciergeArmR.rotation.z,
      targetWaveZ,
      Math.min(1, dt * 8)
    );

    // 3. Suite 204 Hinged Door animation
    const targetDoorAngle = this.suiteDoorOpen ? Math.PI * 0.56 : 0;
    this.suiteDoorAngle = THREE.MathUtils.lerp(
      this.suiteDoorAngle,
      targetDoorAngle,
      Math.min(1, dt * 8)
    );
    this.suiteDoorPivot.rotation.y = -this.suiteDoorAngle;

    // 4. Automatic Lobby Sliding Glass Front Doors!
    const distFront = Math.hypot(playerPos.x, playerPos.z - 9.85);
    const shouldOpenFront = playerPos.y < 3.2 && distFront < 5.4;
    if (shouldOpenFront && !this.frontDoorWasOpen) {
      this.sound.playAutoDoor();
    }
    this.frontDoorWasOpen = shouldOpenFront;
    this.frontDoorOpen = THREE.MathUtils.lerp(
      this.frontDoorOpen,
      shouldOpenFront ? 1 : 0,
      Math.min(1, dt * 6.5)
    );
    const slideOffset = this.frontDoorOpen * 2.35;
    this.frontDoorL.position.x = -1.3 - slideOffset;
    this.frontDoorR.position.x = 1.3 + slideOffset;
    this.frontDoorCollider.active = this.frontDoorOpen < 0.55;

    // 5. Elevator Movement & Door Mechanics
    const wasInCab = this.isPlayerInElevator(playerPos);
    const prevElevY = this.elevatorY;

    if (this.elevatorMoving) {
      // Wait for doors to close before moving
      this.elevatorDoorsOpen = Math.max(0, this.elevatorDoorsOpen - dt * 2.4);
      if (this.elevatorDoorsOpen <= 0.02) {
        const targetY = (this.elevatorTargetFloor - 1) * FLOOR_HEIGHT;
        const diff = targetY - this.elevatorY;
        const maxStep = 3.6 * dt;
        if (Math.abs(diff) <= maxStep) {
          this.elevatorY = targetY;
          this.elevatorFloor = this.elevatorTargetFloor;
          this.elevatorMoving = false;
          this.elevatorDoorTarget = 1;
          this.sound.playElevatorDing();
        } else {
          this.elevatorY += Math.sign(diff) * maxStep;
        }
      }
    } else {
      // Smoothly open/close doors when stopped
      const distToShaft = Math.hypot(playerPos.x + 11.8, playerPos.z + 1.8);
      const onSameFloor = Math.abs(playerPos.y - this.elevatorY) < 1.3;
      if (onSameFloor && (distToShaft < 3.4 || wasInCab)) {
        this.elevatorDoorTarget = 1;
      }
      this.elevatorDoorsOpen = THREE.MathUtils.lerp(
        this.elevatorDoorsOpen,
        this.elevatorDoorTarget,
        Math.min(1, dt * 5.2)
      );
    }

    // Carry player smoothly if standing inside moving cab!
    const deltaY = this.elevatorY - prevElevY;
    if (wasInCab && Math.abs(deltaY) > 0.0001) {
      playerPos.y += deltaY;
    }

    // Update elevator meshes, floor collider & safety shaft doors
    this.elevatorCabGroup.position.y = this.elevatorY;
    this.elevatorCabFloorCol.minY = this.elevatorY - 0.3;
    this.elevatorCabFloorCol.maxY = this.elevatorY;

    // Telescoping pocket-safe door slide keeps leaves strictly inside Z ∈ [-3.46, -0.14]
    const applyPocketSlide = (left: THREE.Mesh, right: THREE.Mesh, openAmt: number) => {
      const leafScale = 1 - openAmt * (1 - 0.76 / 0.9);
      const halfW = 0.45 * leafScale;
      left.scale.z = leafScale;
      right.scale.z = leafScale;
      left.position.z = -1.8 - openAmt * 0.9 - halfW;
      right.position.z = -1.8 + openAmt * 0.9 + halfW;
    };
    applyPocketSlide(this.elevatorCabDoorL, this.elevatorCabDoorR, this.elevatorDoorsOpen);

    // Update quick-ride interactable height
    const quickRide = this.interactables.find((i) => i.id === 'elevator-quick-ride');
    if (quickRide) quickRide.position.y = this.elevatorY + 1.3;

    for (const sd of this.elevatorShaftDoors) {
      const isAtThisFloor = !this.elevatorMoving && this.elevatorFloor === sd.floor;
      const openAmt = isAtThisFloor ? this.elevatorDoorsOpen : 0;
      applyPocketSlide(sd.left, sd.right, openAmt);
      sd.collider.active = openAmt < 0.65;
    }

    // 6. Nighttime glow intensity for hotel marquee & rooftop lounge updates
    const glowBoost = THREE.MathUtils.lerp(0.45, 1.25, nightFactor);
    for (const m of this.marqueeGlowMats) {
      m.emissiveIntensity = glowBoost;
    }
    this.updateSuiteFurniture(dt, elapsed, playerPos);
    this.rooftop.update(dt, elapsed, playerPos, nightFactor, isRidingSlide);
  }

  public updateWater(
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizon: THREE.Color,
    zenith: THREE.Color,
    nightFactor: number
  ): void {
    this.rooftop.updateWater(elapsed, sunDir, sunColor, horizon, zenith, nightFactor);
  }
}
