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
} from './textures';
import {
  createRealisticWaterMaterial,
  updateWaterUniforms,
  WaterUniforms,
} from './water';
import { SoundEngine } from './audio';

export const FLOOR_HEIGHT = 5.0;

export interface HotelCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onSleepInBed: () => void;
  onSitOnRooftop: (eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number) => void;
  onGrabCoffee: () => void;
}

export class HotelBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly ramps: RampCollider[] = [];
  public readonly interactables: Interactable[] = [];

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

  private curtainL!: THREE.Mesh;
  private curtainR!: THREE.Mesh;

  // Lobby automatic front doors
  private frontDoorL!: THREE.Mesh;
  private frontDoorR!: THREE.Mesh;
  private frontDoorCollider!: AABBCollider;
  private frontDoorOpen = 0;
  private frontDoorWasOpen = false;

  // Animated lobby concierge & rooftop pool
  private conciergeHead!: THREE.Mesh;
  private conciergeArmR!: THREE.Mesh;
  private rooftopPoolMesh!: THREE.Mesh;
  private poolWaterUniforms!: WaterUniforms;
  private marqueeGlowMats: THREE.MeshStandardMaterial[] = [];
  private rooftopStringSprites: THREE.Sprite[] = [];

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
    mat: THREE.Material,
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

    // Ceiling underside of Floor 1 (y = 4.65..4.95) matching slabs
    // North wing slab (excluding stairwell [10.5..15.7, -14.1..-4.0])
    this.addBox(-16, 10.5, 4.65, 5.0, -16, -4.0, ceilingMat, true, 'carpet');
    this.addBox(10.5, 16, 4.65, 5.0, -16, -14.0, ceilingMat, true, 'carpet');
    // Corridor slab (excluding elevator shaft [-15.5..-12.0, -3.6..0.0])
    this.addBox(-12.0, 16, 4.65, 5.0, -4.0, 0.5, hallCarpetMat, true, 'carpet');
    this.addBox(-16, -12.0, 4.65, 5.0, -4.0, -3.55, ceilingMat, true, 'carpet');
    this.addBox(-16, -12.0, 4.65, 5.0, -0.05, 0.5, ceilingMat, true, 'carpet');
    // South wing slabs: Suite 202, Suite 204 (oak + bathroom tile), Suite 206
    this.addBox(-16, -6.5, 4.65, 5.0, 0.5, 10, hallCarpetMat, true, 'carpet');
    this.addBox(-3.5, 6.5, 4.65, 5.0, 0.5, 10, oakMat, true, 'wood');
    this.addBox(-6.5, -3.5, 4.65, 5.0, 5.4, 10, oakMat, true, 'wood');
    this.addBox(-6.5, -3.5, 4.65, 5.0, 0.5, 5.4, bathTileMat, true, 'marble');
    this.addBox(6.5, 16, 4.65, 5.0, 0.5, 10, hallCarpetMat, true, 'carpet');

    // === FLOOR 3 ROOFTOP SLAB (y = 9.65..10.0) ===
    const roofDeckMat = new THREE.MeshStandardMaterial({
      color: '#c9bba7',
      roughness: 0.72,
    });
    // Exclude elevator shaft [-15.5..-12.0, -3.55..-0.05] and stairwell [10.5..15.7, -14.0..-4.0]
    this.addBox(-16, 10.5, 9.65, 10.0, -16, -4.0, roofDeckMat, true, 'marble');
    this.addBox(10.5, 16, 9.65, 10.0, -16, -14.0, roofDeckMat, true, 'marble');
    this.addBox(-12.0, 16, 9.65, 10.0, -4.0, 10, roofDeckMat, true, 'marble');
    this.addBox(-16, -12.0, 9.65, 10.0, -4.0, -3.55, roofDeckMat, true, 'marble');
    this.addBox(-16, -12.0, 9.65, 10.0, -0.05, 10, roofDeckMat, true, 'marble');

    // === OUTER EXTERIOR WALLS (Floors 1 & 2, y = 0..10) ===
    // North outer wall
    this.addBox(-16, 16, 0, 10, -16, -15.65, facadeStone, true, 'marble', true);
    // West outer wall
    this.addBox(-16, -15.65, 0, 10, -16, 10, facadeStone, true, 'marble', true);
    // East outer wall
    this.addBox(15.65, 16, 0, 10, -16, 10, facadeStone, true, 'marble', true);

    // South Facade — Floor 1 (Grand glass lobby front with wide central sliding doors [-2.6, +2.6])
    this.addBox(-16, -13.5, 0, 5.0, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(13.5, 16, 0, 5.0, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(-13.5, -2.6, 0, 4.65, 9.75, 9.95, glassMat, true, 'marble');
    this.addBox(2.6, 13.5, 0, 4.65, 9.75, 9.95, glassMat, true, 'marble');
    // Header lintel above lobby doors
    this.addBox(-16, 16, 4.2, 5.15, 9.6, 10.15, darkBronze, true, 'marble', true);

    // South Facade — Floor 2 (Panoramic window across Suite 204 [-6.5, +6.5] + framed corner suite windows!)
    this.addBox(-16, -13.5, 5.0, 10, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(-7.0, -6.3, 5.0, 10, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(6.3, 7.0, 5.0, 10, 9.65, 10, facadeStone, true, 'marble', true);
    this.addBox(13.5, 16, 5.0, 10, 9.65, 10, facadeStone, true, 'marble', true);
    // Low window sills & header trim
    this.addBox(-13.5, 13.5, 5.0, 5.55, 9.65, 10.05, facadeStone, true, 'marble');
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
    this.addBox(-5.6, 5.6, 4.15, 4.95, 10.0, 13.4, darkBronze, false, 'marble', true);
    this.addBox(-5.7, 5.7, 4.88, 5.04, 9.95, 13.5, brass, false);
    // Support brass columns at outer corners of canopy
    for (const cx of [-5.1, 5.1]) {
      this.addBox(cx - 0.16, cx + 0.16, 0, 4.2, 12.9, 13.22, brass, true);
    }

    // Glowing "THE GRAND MERIDIAN" Marquee Sign
    const marqueeTex = createSignTexture(
      'THE GRAND MERIDIAN',
      '#151924',
      '#fff5dc',
      '#f0c26b',
      768,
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
    const marqueeFront = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 1.35), marqueeMat);
    marqueeFront.position.set(0, 4.58, 13.44);
    this.group.add(marqueeFront);

    // Side signs on canopy
    const sideTex = createSignTexture('GRAND MERIDIAN', '#151924', '#fff5dc', '#f0c26b', 384, 128);
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      emissive: new THREE.Color('#ffda92'),
      emissiveMap: sideTex,
      emissiveIntensity: 0.5,
    });
    this.marqueeGlowMats.push(sideMat);
    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.78), sideMat);
    sideL.position.set(-5.62, 4.55, 11.7);
    sideL.rotation.y = -Math.PI / 2;
    this.group.add(sideL);

    const sideR = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.78), sideMat);
    sideR.position.set(5.62, 4.55, 11.7);
    sideR.rotation.y = Math.PI / 2;
    this.group.add(sideR);

    // Rooftop crown sign visible from the city streets
    const roofSignTex = createSignTexture('THE GRAND MERIDIAN', '#141926', '#ffe7a6', '#f0c26b', 768, 140);
    const roofSignMat = new THREE.MeshStandardMaterial({
      map: roofSignTex,
      emissive: new THREE.Color('#ffd37a'),
      emissiveMap: roofSignTex,
      emissiveIntensity: 0.7,
    });
    this.marqueeGlowMats.push(roofSignMat);
    const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 1.8), roofSignMat);
    roofSign.position.set(0, 12.1, 10.06);
    this.group.add(roofSign);
    this.addBox(-6.6, 6.6, 11.15, 13.05, 9.75, 10.02, darkBronze, false);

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

    // === FRIENDLY CONCIERGE NPC ===
    const conciergeGroup = new THREE.Group();
    conciergeGroup.position.set(0, 0, -12.35);
    const suitMat = new THREE.MeshStandardMaterial({ color: '#1b2336', roughness: 0.75 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.6 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e6b894', roughness: 0.6 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.3), suitMat);
    torso.position.y = 1.18;
    conciergeGroup.add(torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.32), shirtMat);
    vest.position.y = 1.2;
    conciergeGroup.add(vest);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.34), velvet);
    tie.position.y = 1.18;
    conciergeGroup.add(tie);

    this.conciergeHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 16), skinMat);
    this.conciergeHead.position.y = 1.78;
    conciergeGroup.add(this.conciergeHead);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 0.8 })
    );
    hair.position.y = 1.82;
    conciergeGroup.add(hair);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), suitMat);
    armL.position.set(-0.37, 1.12, 0.05);
    conciergeGroup.add(armL);

    this.conciergeArmR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), suitMat);
    this.conciergeArmR.position.set(0.37, 1.18, 0.1);
    conciergeGroup.add(this.conciergeArmR);

    this.group.add(conciergeGroup);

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
    this.addBox(13.05, 15.65, 0, 3.2, -4.15, -3.85, walnut, true);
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
    this.addBox(-6.65, -6.4, y0, yTop, 0.4, 9.75, creamWall, true);
    // East wall separating Suite 204 from Suite 206
    this.addBox(6.4, 6.65, y0, yTop, 0.4, 9.75, creamWall, true);

    // North wall of Suite 204 (Z = 0.5) with doorway gap at X ∈ [2.7, 4.1]
    this.addBox(-12.0, 2.7, y0, yTop, 0.35, 0.62, hallWall, true);
    this.addBox(4.1, 15.7, y0, yTop, 0.35, 0.62, hallWall, true);
    // Transom above Suite 204 door
    this.addBox(2.7, 4.1, y0 + 2.55, yTop, 0.35, 0.62, hallWall, true);
    // Warm cream inner lining on Suite 204 north wall
    this.addBox(-6.4, 2.7, y0, yTop, 0.62, 0.68, creamWall, false);
    this.addBox(4.1, 6.4, y0, yTop, 0.62, 0.68, creamWall, false);

    // North Corridor Wall (Z = -4.0) from X = -12.0 to X = +10.5 (leaving stairwell open at +10.5..+15.6!)
    this.addBox(-12.0, 10.5, y0, yTop, -4.2, -3.95, hallWall, true);
    // West Corridor Wall framing elevator shaft (X = -12.0, leaving opening Z ∈ [-2.7, -0.9])
    this.addBox(-12.18, -11.92, y0, yTop, -4.0, -2.7, hallWall, true);
    this.addBox(-12.18, -11.92, y0, yTop, -0.9, 0.5, hallWall, true);
    this.addBox(-12.18, -11.92, y0 + 2.75, yTop, -2.7, -0.9, hallWall, true);

    // === INTERACTIVE HINGED SUITE 204 DOOR ===
    this.suiteDoorPivot.position.set(2.72, y0, 0.52);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.5, 0.1), walnut);
    doorMesh.position.set(0.68, 1.25, 0);
    this.suiteDoorPivot.add(doorMesh);

    // Brass doorknob on both sides
    const knobGeo = new THREE.SphereGeometry(0.06, 10, 10);
    const knobIn = new THREE.Mesh(knobGeo, brass);
    knobIn.position.set(1.18, 1.08, 0.09);
    this.suiteDoorPivot.add(knobIn);
    const knobOut = new THREE.Mesh(knobGeo, brass);
    knobOut.position.set(1.18, 1.08, -0.09);
    this.suiteDoorPivot.add(knobOut);

    // Brass "204" room plaque on outside of door
    const plaqueTex = createSignTexture('204', '#261b14', '#ffe19c', '#d8b062', 160, 96);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.22),
      new THREE.MeshBasicMaterial({ map: plaqueTex })
    );
    plaque.position.set(0.68, 1.72, -0.06);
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

    // === EN-SUITE BATHROOM (X ∈ [-6.4, -3.5], Z ∈ [0.68, 5.4]) ===
    // Bathroom wall with open doorway Z ∈ [3.0, 4.4]
    this.addBox(-3.62, -3.42, y0, yTop, 0.68, 3.0, creamWall, true);
    this.addBox(-3.62, -3.42, y0, yTop, 4.4, 5.45, creamWall, true);
    this.addBox(-3.62, -3.42, y0 + 2.5, yTop, 3.0, 4.4, creamWall, true);
    this.addBox(-6.4, -3.42, y0, yTop, 5.3, 5.5, creamWall, true);

    // Bathroom Vanity, Mirror & Glass Shower
    this.addBox(-6.35, -5.55, y0, y0 + 0.88, 1.3, 3.0, walnut, true);
    this.addBox(-6.38, -5.5, y0 + 0.88, y0 + 0.94, 1.28, 3.02, whiteMat, false);
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.15),
      new THREE.MeshStandardMaterial({ color: '#b8d0de', metalness: 0.9, roughness: 0.08 })
    );
    mirror.position.set(-6.38, y0 + 1.72, 2.15);
    mirror.rotation.y = Math.PI / 2;
    this.group.add(mirror);
    // Shower glass divider
    const showerGlass = new THREE.MeshStandardMaterial({
      color: '#c9e8f5',
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
    });
    this.addBox(-6.35, -4.7, y0, y0 + 2.35, 3.7, 3.78, showerGlass, true);

    // === YOUR KING BED (Headboard against North wall, facing panoramic city window!) ===
    const duvetMat = new THREE.MeshStandardMaterial({
      map: createDuvetTexture(),
      roughness: 0.9,
    });
    const blanketMat = new THREE.MeshStandardMaterial({ color: '#2b475c', roughness: 0.88 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });

    // Plush area rug beneath the bed
    this.addBox(-2.8, 1.4, y0, y0 + 0.02, 1.2, 5.3, new THREE.MeshStandardMaterial({ color: '#39465c', roughness: 0.95 }), false);

    // Upholstered headboard & oak bed frame
    this.addBox(-2.05, 0.35, y0, y0 + 1.52, 0.72, 0.96, darkWood, true);
    this.addBox(-1.95, 0.25, y0 + 0.12, y0 + 0.44, 0.95, 3.45, darkWood, true);
    // Mattress + quilted duvet
    this.addBox(-1.9, 0.2, y0 + 0.44, y0 + 0.74, 0.98, 3.4, duvetMat, true);
    // Folded navy-teal accent throw blanket across foot of bed
    this.addBox(-1.93, 0.23, y0 + 0.46, y0 + 0.78, 2.55, 3.44, blanketMat, false);
    // Two plump pillows
    this.addBox(-1.75, -0.92, y0 + 0.74, y0 + 0.96, 1.04, 1.62, pillowMat, false);
    this.addBox(-0.78, 0.05, y0 + 0.74, y0 + 0.96, 1.04, 1.62, pillowMat, false);

    // Interactive "Sleep / Rest in Bed"
    this.interactables.push({
      id: 'suite-bed',
      label: () => 'Rest in Bed (Advance Time of Day)',
      position: new THREE.Vector3(-0.85, y0 + 0.85, 2.3),
      radius: 2.7,
      onInteract: () => {
        this.callbacks.onSleepInBed();
      },
    });

    // === NIGHTSTANDS, BEDSIDE LAMPS & DIGITAL ALARM CLOCK ===
    for (const nx of [-2.45, 0.75]) {
      this.addBox(nx - 0.32, nx + 0.32, y0, y0 + 0.62, 0.82, 1.42, walnut, true);
      // Brass lamp base + shade
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 0.38, 10), brass);
      stem.position.set(nx, y0 + 0.8, 1.12);
      this.group.add(stem);

      const shadeMat = new THREE.MeshStandardMaterial({
        color: '#fff1d1',
        emissive: new THREE.Color('#ffcf78'),
        emissiveIntensity: 0.95,
        roughness: 0.6,
      });
      this.lampShadeMats.push(shadeMat);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.26, 14), shadeMat);
      shade.position.set(nx, y0 + 1.04, 1.12);
      this.group.add(shade);
    }

    // Alarm clock on right nightstand
    this.addBox(0.48, 0.74, y0 + 0.62, y0 + 0.74, 1.24, 1.38, new THREE.MeshStandardMaterial({ color: '#14171d' }), false);

    // Warm Suite 204 Point Light
    this.suiteLight = new THREE.PointLight('#ffdca3', 13, 18, 1.45);
    this.suiteLight.position.set(0.6, y0 + 3.1, 4.5);
    this.group.add(this.suiteLight);

    // Interactive Bedside Lamp Switch
    this.interactables.push({
      id: 'suite-lamps',
      label: () => (this.lampsOn ? 'Turn Off Bedside Lamps' : 'Turn On Bedside Lamps'),
      position: new THREE.Vector3(0.75, y0 + 1.0, 1.12),
      radius: 2.5,
      onInteract: () => {
        this.lampsOn = !this.lampsOn;
        this.suiteLight.intensity = this.lampsOn ? 13 : 2.5;
        this.lampShadeMats.forEach((m) => (m.emissiveIntensity = this.lampsOn ? 0.95 : 0.05));
        this.sound.playSwitch();
      },
    });

    // === WORK DESK, LAPTOP, COFFEE MUG & ARMCHAIR ===
    // Desk along East Wall (X = 5.5..6.3, Z = 5.4..7.8)
    this.addBox(5.45, 6.32, y0 + 0.74, y0 + 0.82, 5.4, 7.85, walnut, true);
    this.addBox(5.5, 5.62, y0, y0 + 0.74, 5.45, 5.58, darkWood, false);
    this.addBox(5.5, 5.62, y0, y0 + 0.74, 7.68, 7.8, darkWood, false);
    this.addBox(6.18, 6.3, y0, y0 + 0.74, 5.45, 7.8, darkWood, false);

    // Laptop on desk
    const laptopBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.03, 0.5),
      new THREE.MeshStandardMaterial({ color: '#2b303a', metalness: 0.7, roughness: 0.25 })
    );
    laptopBase.position.set(5.85, y0 + 0.84, 6.5);
    this.group.add(laptopBase);
    const laptopScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.28, 0.48),
      new THREE.MeshBasicMaterial({ color: '#6cb8ff' })
    );
    laptopScreen.position.set(6.02, y0 + 0.98, 6.5);
    laptopScreen.rotation.z = -0.2;
    this.group.add(laptopScreen);

    // Cozy lounge armchair near the panoramic window!
    const chairMat = new THREE.MeshStandardMaterial({ color: '#c47b46', roughness: 0.85 });
    this.addBox(-5.2, -4.1, y0, y0 + 0.45, 7.2, 8.2, chairMat, true);
    this.addBox(-5.2, -4.1, y0 + 0.45, y0 + 1.02, 7.2, 7.45, chairMat, true);
    // Small side table beside window armchair
    const sideTable = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.58, 16), walnut);
    sideTable.position.set(-3.3, y0 + 0.29, 7.75);
    this.group.add(sideTable);

    // === FLATSCREEN TV ON EAST WALL ===
    this.addBox(5.92, 6.35, y0, y0 + 0.65, 2.2, 4.4, darkWood, true);
    this.addBox(6.28, 6.37, y0 + 1.15, y0 + 2.22, 2.45, 4.15, new THREE.MeshStandardMaterial({ color: '#111318' }), false);
    this.tvScreenMat = new THREE.MeshBasicMaterial({ color: '#0c1018' });
    const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.94), this.tvScreenMat);
    tvScreen.position.set(6.27, y0 + 1.68, 3.3);
    tvScreen.rotation.y = -Math.PI / 2;
    this.group.add(tvScreen);

    this.interactables.push({
      id: 'suite-tv',
      label: () => (this.tvOn ? 'Turn Off Suite TV' : 'Turn On Aurelia Weather TV'),
      position: new THREE.Vector3(6.1, y0 + 1.5, 3.3),
      radius: 3.1,
      onInteract: () => {
        this.tvOn = !this.tvOn;
        this.tvScreenMat.color.set(this.tvOn ? '#56b6e6' : '#0c1018');
        this.sound.playSwitch();
        if (this.tvOn) {
          this.callbacks.onShowToast('Aurelia News 4', 'Clear skies over Aurelia Bay today — ideal weather for a stroll through Central Park and Harbor Pier!');
        }
      },
    });

    // === FRAMED ARTWORK, CURTAINS & PLANT ===
    const art0 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.3),
      new THREE.MeshBasicMaterial({ map: createPaintingTexture(0) })
    );
    art0.position.set(-0.85, y0 + 2.45, 0.72);
    this.group.add(art0);
    this.addBox(-1.82, 0.12, y0 + 1.75, y0 + 3.15, 0.67, 0.71, brass, false);

    const art1 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.05),
      new THREE.MeshBasicMaterial({ map: createPaintingTexture(1) })
    );
    art1.position.set(-3.39, y0 + 2.15, 1.85);
    art1.rotation.y = Math.PI / 2;
    this.group.add(art1);
    this.addBox(-3.43, -3.4, y0 + 1.58, y0 + 2.72, 1.1, 2.6, brass, false);

    // Soft linen curtains framing panoramic window
    const curtainMat = new THREE.MeshStandardMaterial({
      color: '#f2eadc',
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    this.curtainL = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.85), curtainMat);
    this.curtainL.position.set(-5.6, y0 + 2.45, 9.52);
    this.group.add(this.curtainL);

    this.curtainR = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.85), curtainMat);
    this.curtainR.position.set(5.6, y0 + 2.45, 9.52);
    this.group.add(this.curtainR);

    this.addPottedPlant(5.6, y0, 8.75, 0.95);

    // === FLOOR 2 CORRIDOR DETAILS (Doors, Sconces, Clear Wayfinding Signs!) ===
    const decorDoors: [number, number, string, number][] = [
      [-9.2, 0.34, '202', Math.PI],
      [9.2, 0.34, '206', Math.PI],
      [-7.2, -3.94, '201', 0],
      [0.0, -3.94, '203', 0],
      [6.8, -3.94, '205', 0],
    ];
    for (const [dx, dz, num, rotY] of decorDoors) {
      const dm = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.45, 0.08), walnut);
      dm.position.set(dx, y0 + 1.22, dz);
      this.group.add(dm);
      const numMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.22),
        new THREE.MeshBasicMaterial({ map: createSignTexture(num, '#241a13', '#ffe19c', '#d8b062', 160, 96) })
      );
      numMesh.position.set(dx, y0 + 1.75, dz + (rotY === 0 ? 0.06 : -0.06));
      numMesh.rotation.y = rotY;
      this.group.add(numMesh);

      this.interactables.push({
        id: `door-${num}`,
        label: () => `Knock on Suite ${num}`,
        position: new THREE.Vector3(dx, y0 + 1.3, dz),
        radius: 2.3,
        onInteract: () => {
          this.sound.playDoor(false);
          this.callbacks.onShowToast(`Suite ${num}`, 'Do Not Disturb — a guest is resting inside.');
        },
      });
    }

    // Warm Corridor Wall Sconces + Corridor Point Lights
    const sconceMat = new THREE.MeshBasicMaterial({ color: '#ffebb8' });
    const glowTex = createGlowSpriteTexture();
    for (const sx of [-9.5, -3.5, 3.4, 9.2]) {
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.14), sconceMat);
      sconce.position.set(sx, y0 + 2.55, -3.88);
      this.group.add(sconce);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#ffd994',
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      halo.position.set(sx, y0 + 2.55, -3.72);
      halo.scale.set(1.6, 1.6, 1);
      this.group.add(halo);
    }

    const hallLight1 = new THREE.PointLight('#ffe0a8', 11, 20, 1.5);
    hallLight1.position.set(-5.0, y0 + 3.4, -1.7);
    this.group.add(hallLight1);

    const hallLight2 = new THREE.PointLight('#ffe0a8', 11, 20, 1.5);
    hallLight2.position.set(7.5, y0 + 3.4, -1.7);
    this.group.add(hallLight2);

    // Crystal-clear wayfinding sign right across from Suite 204 door!
    const wayfindTex = createSignTexture(
      '← ELEVATOR  |  STAIRS TO LOBBY & ROOFTOP →',
      '#141a28',
      '#ffe5a8',
      '#d8b062',
      640,
      96
    );
    const wayfind = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.66),
      new THREE.MeshBasicMaterial({ map: wayfindTex })
    );
    wayfind.position.set(3.4, y0 + 2.85, -3.9);
    this.group.add(wayfind);

    // Signs right at the Stairwell entrance on Floor 2
    const stairUpSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.46),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('↑ ROOFTOP LOUNGE', '#162030', '#89f0c0', '#d8b062', 320, 76),
      })
    );
    stairUpSign.position.set(11.8, y0 + 3.3, -4.05);
    this.group.add(stairUpSign);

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

    // Stairwell West enclosure wall (X = 10.45, Z ∈ [-15.7, -4.0]) separating stairwell from interior rooms
    this.addBox(10.35, 10.6, 0, 10.0, -15.7, -4.0, wallMat, true);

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
    this.addBox(10.5, 13.05, 10.0, 11.2, -4.15, -3.95, glassRail, true);
    this.addBox(10.45, 10.65, 10.0, 11.2, -14.1, -4.0, glassRail, true);
    this.addBox(10.5, 15.65, 10.0, 11.2, -14.2, -14.0, glassRail, true);
    // Brass top cap rail
    this.addBox(10.45, 13.1, 11.18, 11.26, -4.18, -3.92, railBrass, false);
    this.addBox(10.42, 10.68, 11.18, 11.26, -14.15, -3.95, railBrass, false);
  }

  private buildElevator(): void {
    const brass = new THREE.MeshStandardMaterial({ color: '#c99f4f', roughness: 0.25, metalness: 0.82 });
    const cabWood = new THREE.MeshStandardMaterial({ color: '#462c1c', roughness: 0.5 });
    const cabFloorMat = new THREE.MeshStandardMaterial({
      map: createMarbleTileTexture(2, 2),
      roughness: 0.22,
    });
    const shaftWallMat = new THREE.MeshStandardMaterial({ color: '#1b1f29', roughness: 0.85 });

    // Outer shaft walls spanning Floors 1..3 + Rooftop penthouse (y = 0..13.4)
    this.addBox(-15.65, -15.35, 0, 13.4, -3.65, 0.05, shaftWallMat, true);
    this.addBox(-15.5, -11.9, 0, 13.4, -3.75, -3.5, shaftWallMat, true);
    this.addBox(-15.5, -11.9, 0, 13.4, -0.1, 0.15, shaftWallMat, true);
    // Rooftop elevator penthouse enclosure top & east framing
    this.addBox(-15.65, -11.85, 13.25, 13.55, -3.75, 0.15, shaftWallMat, true);
    this.addBox(-12.15, -11.9, 10.0, 13.4, -3.7, -2.7, shaftWallMat, true);
    this.addBox(-12.15, -11.9, 10.0, 13.4, -0.9, 0.1, shaftWallMat, true);
    this.addBox(-12.15, -11.9, 12.75, 13.4, -2.7, -0.9, shaftWallMat, true);
    // Floor 1 east shaft framing
    this.addBox(-12.15, -11.9, 0, 4.65, -3.7, -2.7, shaftWallMat, true);
    this.addBox(-12.15, -11.9, 0, 4.65, -0.9, 0.1, shaftWallMat, true);
    this.addBox(-12.15, -11.9, 2.75, 4.65, -2.7, -0.9, shaftWallMat, true);

    // Shaft doors + call buttons on Floors 1, 2, 3
    for (let floor = 1; floor <= 3; floor++) {
      const fy = (floor - 1) * FLOOR_HEIGHT;
      const doorGeo = new THREE.BoxGeometry(0.08, 2.7, 0.9);
      const left = new THREE.Mesh(doorGeo, brass);
      left.position.set(-11.98, fy + 1.35, -2.25);
      this.group.add(left);

      const right = new THREE.Mesh(doorGeo, brass);
      right.position.set(-11.98, fy + 1.35, -1.35);
      this.group.add(right);

      const col: AABBCollider = {
        id: `shaft-door-${floor}`,
        minX: -12.18,
        maxX: -11.88,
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

    // === MOVING ELEVATOR CAB ===
    this.elevatorCabGroup.position.set(0, this.elevatorY, 0);

    // Cab floor, ceiling, walls
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.16, 3.35), cabFloorMat);
    cabFloor.position.set(-13.72, -0.06, -1.8);
    this.elevatorCabGroup.add(cabFloor);

    const cabCeiling = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.16, 3.35), cabWood);
    cabCeiling.position.set(-13.72, 3.1, -1.8);
    this.elevatorCabGroup.add(cabCeiling);

    const cabLightPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.8),
      new THREE.MeshBasicMaterial({ color: '#fff3d6' })
    );
    cabLightPanel.position.set(-13.72, 3.0, -1.8);
    cabLightPanel.rotation.x = Math.PI / 2;
    this.elevatorCabGroup.add(cabLightPanel);

    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.1, 3.35), cabWood);
    cabBack.position.set(-15.3, 1.55, -1.8);
    this.elevatorCabGroup.add(cabBack);

    const cabSideN = new THREE.Mesh(new THREE.BoxGeometry(3.25, 3.1, 0.1), cabWood);
    cabSideN.position.set(-13.72, 1.55, -3.45);
    this.elevatorCabGroup.add(cabSideN);

    const cabSideS = new THREE.Mesh(new THREE.BoxGeometry(3.25, 3.1, 0.1), cabWood);
    cabSideS.position.set(-13.72, 1.55, -0.15);
    this.elevatorCabGroup.add(cabSideS);

    // Brass handrail inside cab
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.8), brass);
    rail.position.set(-15.15, 1.0, -1.8);
    this.elevatorCabGroup.add(rail);

    // Cab doors
    const cabDoorGeo = new THREE.BoxGeometry(0.06, 2.7, 0.9);
    this.elevatorCabDoorL = new THREE.Mesh(cabDoorGeo, brass);
    this.elevatorCabDoorL.position.set(-12.12, 1.35, -2.25);
    this.elevatorCabGroup.add(this.elevatorCabDoorL);

    this.elevatorCabDoorR = new THREE.Mesh(cabDoorGeo, brass);
    this.elevatorCabDoorR.position.set(-12.12, 1.35, -1.35);
    this.elevatorCabGroup.add(this.elevatorCabDoorR);

    // Interior floor buttons plaque
    const panelTex = createSignTexture('1 LOBBY  •  2 SUITES  •  3 ROOF', '#151a26', '#ffe3a3', '#d8b062', 384, 96);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.32),
      new THREE.MeshBasicMaterial({ map: panelTex })
    );
    panel.position.set(-12.8, 1.45, -0.22);
    panel.rotation.y = Math.PI;
    this.elevatorCabGroup.add(panel);

    this.group.add(this.elevatorCabGroup);

    // Moving Floor Collider for the Elevator Cab
    this.elevatorCabFloorCol = {
      id: 'elevator-cab-floor',
      minX: -15.4,
      maxX: -12.0,
      minY: this.elevatorY - 0.3,
      maxY: this.elevatorY,
      minZ: -3.5,
      maxZ: -0.1,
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
    const glassParapet = new THREE.MeshPhysicalMaterial({
      color: '#c7e5f7',
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
    });
    const brass = new THREE.MeshStandardMaterial({ color: '#d8b062', roughness: 0.3, metalness: 0.8 });
    const deckWood = new THREE.MeshStandardMaterial({ color: '#7a573b', roughness: 0.72 });
    const cushion = new THREE.MeshStandardMaterial({ color: '#f2ece1', roughness: 0.85 });
    const umbrellaMat = new THREE.MeshStandardMaterial({ color: '#d96941', roughness: 0.75 });

    // Perimeter Glass Safety Parapets around entire rooftop (1.28m tall)
    this.addBox(-16, 16, y0, y0 + 1.28, -16, -15.78, glassParapet, true);
    this.addBox(-16, 16, y0, y0 + 1.28, 9.78, 10, glassParapet, true);
    this.addBox(-16, -15.78, y0, y0 + 1.28, -16, 10, glassParapet, true);
    this.addBox(15.78, 16, y0, y0 + 1.28, -16, 10, glassParapet, true);
    // Brass handrail cap along rooftop parapet
    this.addBox(-16, 16, y0 + 1.26, y0 + 1.34, -16, -15.75, brass, false);
    this.addBox(-16, 16, y0 + 1.26, y0 + 1.34, 9.75, 10, brass, false);
    this.addBox(-16, -15.75, y0 + 1.26, y0 + 1.34, -16, 10, brass, false);
    this.addBox(15.75, 16, y0 + 1.26, y0 + 1.34, -16, 10, brass, false);

    // === ROOFTOP PLUNGE POOL ===
    this.addBox(-8.2, 2.2, y0, y0 + 0.48, -13.6, -13.1, deckWood, true);
    this.addBox(-8.2, 2.2, y0, y0 + 0.48, -7.7, -7.2, deckWood, true);
    this.addBox(-8.2, -7.7, y0, y0 + 0.48, -13.1, -7.7, deckWood, true);
    this.addBox(1.7, 2.2, y0, y0 + 0.48, -13.1, -7.7, deckWood, true);

    const poolWater = createRealisticWaterMaterial({
      deepColor: '#0e6d87',
      shallowColor: '#28cfe0',
      waveScale: 0.72,
      waveStrength: 0.08,
      caustics: 0.42,
    });
    this.poolWaterUniforms = poolWater.uniforms;
    this.rooftopPoolMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(9.4, 5.4, 24, 16),
      poolWater.material
    );
    this.rooftopPoolMesh.rotation.x = -Math.PI / 2;
    this.rooftopPoolMesh.position.set(-3.0, y0 + 0.36, -10.4);
    this.group.add(this.rooftopPoolMesh);
    // Keep player from walking straight into the pool box
    this.colliders.push({
      minX: -7.8,
      maxX: 1.8,
      minY: y0,
      maxY: y0 + 1.1,
      minZ: -13.2,
      maxZ: -7.6,
      active: true,
    });

    // === SUN LOUNGERS & UMBRELLAS FACING THE CITY SKYLINE ===
    for (const lx of [-6.5, -2.5, 1.5, 5.5]) {
      this.addBox(lx - 0.5, lx + 0.5, y0, y0 + 0.4, 3.8, 5.8, deckWood, true);
      this.addBox(lx - 0.44, lx + 0.44, y0 + 0.4, y0 + 0.52, 3.9, 5.7, cushion, false);
    }

    // Interactive Skyline Lounge Chair
    this.interactables.push({
      id: 'rooftop-lounger',
      label: () => 'Relax on Rooftop Sky Lounger',
      position: new THREE.Vector3(-2.5, y0 + 0.65, 4.8),
      radius: 2.8,
      onInteract: () => {
        this.callbacks.onSitOnRooftop(
          new THREE.Vector3(-2.5, y0 + 1.32, 4.8),
          new THREE.Vector3(-2.5, y0, 3.0),
          Math.PI
        );
      },
    });

    // Stylish Patio Umbrellas
    for (const ux of [-4.5, 3.5]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), brass);
      pole.position.set(ux, y0 + 1.4, 4.6);
      this.group.add(pole);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.85, 0.65, 8), umbrellaMat);
      canopy.position.set(ux, y0 + 2.85, 4.6);
      this.group.add(canopy);
    }

    // Rooftop Sky Bar Counter
    this.addBox(-11.5, -8.8, y0, y0 + 1.08, 2.0, 6.2, deckWood, true);
    const barSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.7),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('SKY LOUNGE BAR', '#151b2a', '#ffe29c', '#f0c26b', 384, 96),
      })
    );
    barSign.position.set(-10.1, y0 + 2.4, 4.1);
    barSign.rotation.y = Math.PI / 2;
    this.group.add(barSign);

    // Warm Edison String Lights overhead
    const glowTex = createGlowSpriteTexture();
    const poleCoords = [
      [-11.5, -5.5],
      [7.5, -5.5],
      [-11.5, 7.8],
      [7.5, 7.8],
    ];
    for (const [px, pz] of poleCoords) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), brass);
      p.position.set(px, y0 + 1.7, pz);
      this.group.add(p);
    }
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const sx = THREE.MathUtils.lerp(-11.5, 7.5, t);
      const sag = Math.sin(t * Math.PI) * 0.45;
      for (const sz of [-5.5, 7.8]) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: '#ffd98c',
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
          })
        );
        sp.position.set(sx, y0 + 3.35 - sag, sz);
        sp.scale.set(0.95, 0.95, 1);
        this.group.add(sp);
        this.rooftopStringSprites.push(sp);
      }
    }

    // Potted rooftop palms
    for (const [px, pz] of [
      [-14.2, 8.2],
      [14.2, 8.2],
      [8.2, -13.5],
    ]) {
      this.addPottedPlant(px, y0, pz, 1.15);
    }
  }

  private addPottedPlant(x: number, y: number, z: number, scale = 1): void {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * scale, 0.24 * scale, 0.52 * scale, 10),
      new THREE.MeshStandardMaterial({ color: '#c48358', roughness: 0.78 })
    );
    pot.position.set(x, y + 0.26 * scale, z);
    this.group.add(pot);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#2e6f46', roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.24 * scale, 0.95 * scale, 5),
        leafMat
      );
      leaf.position.set(
        x + Math.cos(angle) * 0.22 * scale,
        y + 0.85 * scale,
        z + Math.sin(angle) * 0.22 * scale
      );
      leaf.rotation.z = -Math.cos(angle) * 0.55;
      leaf.rotation.x = Math.sin(angle) * 0.55;
      this.group.add(leaf);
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
    nightFactor: number
  ): void {
    // 1. Gentle curtain breeze in Suite 204
    const sway = Math.sin(elapsed * 1.4) * 0.05;
    this.curtainL.rotation.y = sway;
    this.curtainR.rotation.y = -sway;

    // 2. Concierge idle breathing & warm wave when player approaches reception
    this.conciergeHead.rotation.y = Math.sin(elapsed * 0.9) * 0.2;
    const distConcierge = Math.hypot(playerPos.x, playerPos.z + 10.5);
    const waving = playerPos.y < 2.5 && distConcierge < 7.5;
    this.conciergeArmR.rotation.z = waving ? 2.55 + Math.sin(elapsed * 8) * 0.25 : 0;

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

    const cabSlide = this.elevatorDoorsOpen * 0.85;
    this.elevatorCabDoorL.position.z = -2.25 - cabSlide;
    this.elevatorCabDoorR.position.z = -1.35 + cabSlide;

    // Update quick-ride interactable height
    const quickRide = this.interactables.find((i) => i.id === 'elevator-quick-ride');
    if (quickRide) quickRide.position.y = this.elevatorY + 1.3;

    for (const sd of this.elevatorShaftDoors) {
      const isAtThisFloor = !this.elevatorMoving && this.elevatorFloor === sd.floor;
      const openAmt = isAtThisFloor ? this.elevatorDoorsOpen : 0;
      sd.left.position.z = -2.25 - openAmt * 0.85;
      sd.right.position.z = -1.35 + openAmt * 0.85;
      sd.collider.active = openAmt < 0.65;
    }

    // 6. Nighttime glow intensity for hotel marquee & rooftop lights
    const glowBoost = THREE.MathUtils.lerp(0.45, 1.25, nightFactor);
    for (const m of this.marqueeGlowMats) {
      m.emissiveIntensity = glowBoost;
    }
    const stringOpacity = THREE.MathUtils.lerp(0.32, 0.92, nightFactor);
    for (const sp of this.rooftopStringSprites) {
      (sp.material as THREE.SpriteMaterial).opacity = stringOpacity;
    }
  }

  public updateWater(
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizon: THREE.Color,
    zenith: THREE.Color,
    nightFactor: number
  ): void {
    if (this.poolWaterUniforms) {
      updateWaterUniforms(this.poolWaterUniforms, elapsed, sunDir, sunColor, horizon, zenith, nightFactor);
    }
  }
}
