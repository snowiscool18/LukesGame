import * as THREE from 'three';
import {
  AABBCollider,
  BuildingFootprint,
  Interactable,
  MinimapVehicle,
  SurfaceType,
} from './types';
import {
  createAsphaltTexture,
  createBarkTexture,
  createBuildingFacadeTextures,
  createGlowSpriteTexture,
  createGrassTexture,
  createNoiseBumpTexture,
  createSidewalkTexture,
  createSignTexture,
  createSoftShadowTexture,
  createWaterBoardwalkTexture,
} from './textures';
import {
  createRealisticWaterMaterial,
  updateWaterUniforms,
  WaterUniforms,
} from './water';
import { SoundEngine } from './audio';
import { ShopsBuilder } from './shops';
import { ClawPrizeInfo } from './clawMachine';
import { createRealisticStandingPerson } from './humans';
import {
  createDrivableVehicleMesh,
  DrivableVehicle,
  getVehicleSpec,
  updateParkedCarCollider,
  VehicleKind,
} from './vehicles';
import { buildRoadSigns, getRoadSpeedLimitAt } from './roadSigns';
import { PolicePrecinctBuilder } from './jail';

interface Pedestrian {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  waypoints: THREE.Vector2[];
  targetIdx: number;
  dir: 1 | -1;
  speed: number;
  walkClip: string;
  phase: number;
  laneOffset: number;
  swayAmp: number;
  swayFreq: number;
  pauseTimer: number;
  walkCooldown: number;
  isFreeWander: boolean;
  wanderBounds?: { minX: number; maxX: number; minZ: number; maxZ: number; avoidX?: number; avoidZ?: number; avoidR?: number };
  wanderTarget: THREE.Vector2;
  setAction?: (action: string) => void;
  setWalkSpeed?: (mps: number) => void;
}

interface FountainDrop {
  mesh: THREE.Mesh;
  angle: number;
  speed: number;
  t: number;
  life: number;
}

export interface CityCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onSitBench: (eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number) => void;
  onSpeedBoost: (seconds: number, label: string, detail: string) => void;
  onPlayClawMachine: () => void;
  onClawPrizeWon: (prize: ClawPrizeInfo, totalWon: number, remaining: number) => void;
  onGiveItem: (itemId: string) => void;
  onStartVentCrawl?: () => void;
  onCellGateUnlocked?: () => void;
  onPlayerHitByCar?: (
    damage: number,
    vehicleName: string,
    knockback: THREE.Vector3,
    intensity: number
  ) => void;
}

export class CityBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly buildingFootprints: BuildingFootprint[] = [];
  public readonly fountainCenter = new THREE.Vector3(0, 0, 55);
  public readonly shops: ShopsBuilder;
  public readonly precinct: PolicePrecinctBuilder;

  private readonly vehicles: DrivableVehicle[] = [];
  private readonly pedestrians: Pedestrian[] = [];
  private readonly ambientCitizens: {
    setAction?: (action: string) => void;
    cycle: string[];
    period: number;
    phase: number;
  }[] = [];
  private readonly fountainDrops: FountainDrop[] = [];
  private readonly buildingMats: THREE.MeshStandardMaterial[] = [];
  private readonly neonSignMats: THREE.MeshStandardMaterial[] = [];
  private readonly roadSignMats: THREE.MeshStandardMaterial[] = [];
  private readonly lampGlowSprites: THREE.Sprite[] = [];
  private readonly lampGroundPools: THREE.MeshBasicMaterial[] = [];
  private readonly headlightSprites: THREE.Sprite[] = [];
  private readonly headlightBeams: THREE.MeshBasicMaterial[] = [];
  private readonly beacons: THREE.MeshBasicMaterial[] = [];
  private readonly boats: { group: THREE.Group; baseZ: number; baseY: number; speed: number; phase: number }[] = [];
  private readonly trafficLights: {
    ewRed: THREE.MeshBasicMaterial;
    ewGreen: THREE.MeshBasicMaterial;
    nsRed: THREE.MeshBasicMaterial;
    nsGreen: THREE.MeshBasicMaterial;
  }[] = [];

  private bayWaterMesh!: THREE.Mesh;
  private bayWaterUniforms!: WaterUniforms;
  private readonly sound: SoundEngine;
  private readonly callbacks: CityCallbacks;

  constructor(scene: THREE.Scene, sound: SoundEngine, callbacks: CityCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.shops = new ShopsBuilder(sound, {
      onShowToast: callbacks.onShowToast,
      onSitSeat: callbacks.onSitBench,
      onSpeedBoost: callbacks.onSpeedBoost,
      onPlayClawMachine: callbacks.onPlayClawMachine,
      onClawPrizeWon: callbacks.onClawPrizeWon,
      onGiveItem: callbacks.onGiveItem,
    });

    this.precinct = new PolicePrecinctBuilder(sound, {
      onShowToast: callbacks.onShowToast,
      onStartVentCrawl: () => callbacks.onStartVentCrawl?.(),
      onCellGateUnlocked: () => callbacks.onCellGateUnlocked?.(),
    });

    this.buildGroundAndStreets();
    this.buildHotelPlazasAndTaxi();
    this.buildCentralPark();
    this.buildSkyscrapersAndStorefronts();
    this.buildHorizonSkyline();
    this.buildHarborfrontAndBay();
    this.buildStreetFurnitureAndLights();
    const roadSigns = buildRoadSigns(this.group, this.colliders);
    this.roadSignMats.push(...roadSigns.signMats);
    this.buildTraffic();
    this.buildPedestrians();

    this.group.add(this.shops.group);
    this.colliders.push(...this.shops.colliders);
    this.interactables.push(...this.shops.interactables);

    this.group.add(this.precinct.group);
    this.colliders.push(...this.precinct.colliders);
    this.interactables.push(...this.precinct.interactables);
    this.neonSignMats.push(...this.precinct.emissiveMats);

    scene.add(this.group);
  }

  public getRoadSpeedLimitAt(pos: THREE.Vector3): { limitMph: number; roadName: string } | null {
    return getRoadSpeedLimitAt(pos.x, pos.z);
  }

  private addSolid(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    surface: SurfaceType = 'marble'
  ): void {
    this.colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface });
  }

  private buildGroundAndStreets(): void {
    // Full city asphalt road bed at y = -0.12 with aggregate bump sheen
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: createAsphaltTexture(28, 28),
      bumpMap: createNoiseBumpTexture(0.5, 40, 40),
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.06,
      envMapIntensity: 0.65,
    });
    const roadBase = new THREE.Mesh(new THREE.PlaneGeometry(360, 290), asphaltMat);
    roadBase.rotation.x = -Math.PI / 2;
    roadBase.position.set(0, -0.12, 24);
    roadBase.receiveShadow = true;
    this.group.add(roadBase);

    // Sidewalk block slabs (raised 12cm above road to y = 0.0!) with concrete bump relief
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: createSidewalkTexture(6, 6),
      bumpMap: createNoiseBumpTexture(0.32, 16, 16),
      bumpScale: 0.02,
      roughness: 0.74,
      metalness: 0.03,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: '#a9a7a1',
      roughness: 0.82,
    });

    const colRanges: [number, number][] = [
      [-148, -100],
      [-86, -38],
      [-24, 24],
      [38, 86],
      [100, 148],
    ];
    const rowRanges: [number, number][] = [
      [-82, -34],
      [-20, 14],
      [28, 82],
      [96, 144],
    ];

    const addSidewalkStrip = (sx0: number, sx1: number, sz0: number, sz1: number) => {
      const sw = sx1 - sx0;
      const sd = sz1 - sz0;
      const stripMat = new THREE.MeshStandardMaterial({
        map: createSidewalkTexture(Math.max(0.5, sw / 8), Math.max(0.5, sd / 5.667)),
        bumpMap: createNoiseBumpTexture(0.32, Math.max(2, Math.round(sw / 3)), Math.max(2, Math.round(sd / 2.1))),
        bumpScale: 0.02,
        roughness: 0.74,
        metalness: 0.03,
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.14, sd), stripMat);
      strip.position.set((sx0 + sx1) / 2, -0.07, (sz0 + sz1) / 2);
      strip.receiveShadow = true;
      this.group.add(strip);
      this.addSolid(sx0, sx1, -0.14, 0.0, sz0, sz1, 'marble');
    };

    for (const [x0, x1] of colRanges) {
      for (const [z0, z1] of rowRanges) {
        const w = x1 - x0;
        const d = z1 - z0;

        if (x0 === -24 && x1 === 24 && z0 === -20 && z1 === 14) {
          // Leave clean cutout for The Grand Meridian Hotel lobby floor [-16, 16] x [-16, 10] at y = 0.0
          addSidewalkStrip(-24, 24, -20, -16);
          addSidewalkStrip(-24, 24, 10, 14);
          addSidewalkStrip(-24, -16, -16, 10);
          addSidewalkStrip(16, 24, -16, 10);
        } else {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), sidewalkMat);
          slab.position.set((x0 + x1) / 2, -0.07, (z0 + z1) / 2);
          slab.receiveShadow = true;
          this.group.add(slab);
          this.addSolid(x0, x1, -0.14, 0.0, z0, z1, 'marble');
        }

        // Raised granite curb coping framing inner city blocks
        if (x0 >= -86 && x1 <= 86 && z0 >= -20 && z1 <= 82) {
          const curbEdgeN = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.15, 0.24), curbMat);
          curbEdgeN.position.set((x0 + x1) / 2, -0.065, z0);
          this.group.add(curbEdgeN);
          const curbEdgeS = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.15, 0.24), curbMat);
          curbEdgeS.position.set((x0 + x1) / 2, -0.065, z1);
          this.group.add(curbEdgeS);
          const curbEdgeW = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, d), curbMat);
          curbEdgeW.position.set(x0, -0.065, (z0 + z1) / 2);
          this.group.add(curbEdgeW);
          const curbEdgeE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, d), curbMat);
          curbEdgeE.position.set(x1, -0.065, (z0 + z1) / 2);
          this.group.add(curbEdgeE);
        }
      }
    }

    // Road markings: double yellow centerlines & zebra crosswalks
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: '#e5b842' });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: '#eaecef' });

    const ewCenters = [-89, -27, 21, 89, 151];
    const nsCenters = [-93, -31, 31, 93];

    // East-West avenue centerlines
    for (const zc of ewCenters) {
      for (const [x0, x1] of colRanges) {
        const len = x1 - x0 - 4;
        for (const dz of [-0.18, 0.18]) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.14), yellowLineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set((x0 + x1) / 2, -0.108, zc + dz);
          this.group.add(line);
        }
      }
    }

    // North-South avenue centerlines
    for (const xc of nsCenters) {
      for (const [z0, z1] of rowRanges) {
        const len = z1 - z0 - 4;
        for (const dx of [-0.18, 0.18]) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, len), yellowLineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(xc + dx, -0.108, (z0 + z1) / 2);
          this.group.add(line);
        }
      }
    }

    // Zebra Crosswalks around Hotel & Central Park intersections
    const addCrosswalk = (cx: number, cz: number, horizontal: boolean) => {
      for (let i = -3; i <= 3; i++) {
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(horizontal ? 3.2 : 0.72, horizontal ? 0.72 : 3.2),
          whiteLineMat
        );
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(
          horizontal ? cx : cx + i * 1.45,
          -0.106,
          horizontal ? cz + i * 1.45 : cz
        );
        this.group.add(stripe);
      }
    };

    // Main hotel-to-park midblock crosswalk right outside The Grand Meridian!
    addCrosswalk(0, 21, true);
    // Intersection crosswalks
    for (const xc of [-31, 31]) {
      for (const zc of [21, 89, 151]) {
        addCrosswalk(xc - 8.5, zc, true);
        addCrosswalk(xc + 8.5, zc, true);
        addCrosswalk(xc, zc - 8.5, false);
        addCrosswalk(xc, zc + 8.5, false);
      }
    }
  }

  private spawnVehicle(opts: {
    id: string;
    displayName: string;
    kind: VehicleKind;
    color: string;
    isTaxi?: boolean;
    isPolice?: boolean;
    cargoLabel?: string;
    x: number;
    z: number;
    heading: number;
    state: 'parked' | 'traffic';
    axis?: 'x' | 'z';
    dir?: 1 | -1;
    laneCoord?: number;
    pos?: number;
    minPos?: number;
    maxPos?: number;
    cruiseSpeed?: number;
  }): DrivableVehicle {
    const spec = getVehicleSpec(opts.kind);
    const built = createDrivableVehicleMesh(opts.color, opts.kind, {
      isTaxi: opts.isTaxi,
      isPolice: opts.isPolice,
      cargoLabel: opts.cargoLabel,
    });
    built.group.position.set(opts.x, -0.12, opts.z);
    built.group.rotation.y = opts.heading;
    this.group.add(built.group);

    this.headlightBeams.push(built.headlightBeamMat);
    this.headlightSprites.push(...built.headlightSprites);

    const collider: AABBCollider = {
      id: `veh-${opts.id}`,
      minX: opts.x - 1,
      maxX: opts.x + 1,
      minY: -0.12,
      maxY: spec.roofY,
      minZ: opts.z - 1,
      maxZ: opts.z + 1,
      active: opts.state === 'parked',
      surface: 'asphalt',
    };

    const initSpeed = opts.state === 'traffic' ? (opts.cruiseSpeed ?? 10) : 0;
    const v: DrivableVehicle = {
      id: opts.id,
      displayName: opts.displayName,
      kind: opts.kind,
      color: opts.color,
      isTaxi: opts.isTaxi,
      isPolice: opts.isPolice,
      policeLightbar: built.policeLightbar,
      cargoLabel: opts.cargoLabel,
      state: opts.state,
      group: built.group,
      bodyPivot: built.bodyPivot,
      frontWheelPivots: built.frontWheelPivots,
      wheelMeshes: built.wheelMeshes,
      steeringWheelPivot: built.steeringWheelPivot,
      taillightMats: built.taillightMats,
      headlightBeamMat: built.headlightBeamMat,
      headlightSprites: built.headlightSprites,
      width: spec.width,
      length: spec.length,
      wheelRadius: spec.wheelRadius,
      driverEyeLocal: spec.driverEyeLocal.clone(),
      chaseDist: spec.chaseDist,
      chaseHeight: spec.chaseHeight,
      maxSpeed: opts.isPolice ? 29.0 : spec.maxSpeed,
      reverseSpeed: spec.reverseSpeed,
      accel: opts.isPolice ? 15.8 : spec.accel,
      brakeForce: opts.isPolice ? 27 : spec.brakeForce,
      wheelbase: spec.wheelbase,
      maxSteer: spec.maxSteer,
      turnRate: spec.turnRate,
      grip: opts.isPolice ? 8.8 : spec.grip,
      driftGrip: spec.driftGrip,
      mass: opts.isPolice ? 1.55 : spec.mass,
      rollScale: spec.rollScale,
      pitchScale: spec.pitchScale,
      suspStiffness: spec.suspStiffness,
      enginePitchScale: spec.enginePitchScale,
      heavyHorn: spec.heavyHorn,
      gears: spec.gears,
      heading: opts.heading,
      curSpeed: initSpeed,
      velX: Math.sin(opts.heading) * initSpeed,
      velZ: Math.cos(opts.heading) * initSpeed,
      yawRate: 0,
      steerAngle: 0,
      bodyPitch: 0,
      bodyRoll: 0,
      suspOffset: 0,
      suspVel: 0,
      driftIntensity: 0,
      gear: 1,
      rpm: 0.25,
      honkCooldown: 0,
      collider,
      axis: opts.axis,
      dir: opts.dir,
      laneCoord: opts.laneCoord,
      pos: opts.pos,
      minPos: opts.minPos,
      maxPos: opts.maxPos,
      cruiseSpeed: opts.cruiseSpeed,
    };

    if (opts.state === 'parked') {
      updateParkedCarCollider(v);
    }
    this.colliders.push(collider);
    this.vehicles.push(v);
    return v;
  }

  private buildHotelPlazasAndTaxi(): void {
    // 6 Curbside Drivable Showcase Vehicles covering all 5 vehicle types + Yellow Cab!
    this.spawnVehicle({
      id: 'parked-sports-red',
      displayName: 'Apex GT Supercar',
      kind: 'sports',
      color: '#d12638',
      x: -8.8,
      z: 15.35,
      heading: -Math.PI / 2,
      state: 'parked',
    });
    this.spawnVehicle({
      id: 'parked-taxi-402',
      displayName: 'Aurelia Yellow Cab #402',
      kind: 'sedan',
      isTaxi: true,
      color: '#f2be22',
      x: 8.8,
      z: 15.35,
      heading: Math.PI / 2,
      state: 'parked',
    });
    this.spawnVehicle({
      id: 'parked-bus-metro',
      displayName: 'Aurelia Metro Bus #4',
      kind: 'bus',
      color: '#2468a2',
      x: -15.5,
      z: 26.65,
      heading: Math.PI / 2,
      state: 'parked',
    });
    this.spawnVehicle({
      id: 'parked-pickup-cobalt',
      displayName: 'Titan 4x4 Pickup Truck',
      kind: 'pickup',
      color: '#29588f',
      x: -48.0,
      z: 15.3,
      heading: -Math.PI / 2,
      state: 'parked',
    });
    this.spawnVehicle({
      id: 'parked-boxtruck-express',
      displayName: 'Aurelia Express Box Truck',
      kind: 'box_truck',
      cargoLabel: 'AURELIA EXPRESS',
      color: '#eef2f6',
      x: 48.0,
      z: 15.25,
      heading: Math.PI / 2,
      state: 'parked',
    });
    this.spawnVehicle({
      id: 'parked-sedan-harbor',
      displayName: 'Meridian Executive Sedan',
      kind: 'sedan',
      color: '#e6ebf2',
      x: 16.0,
      z: 145.35,
      heading: -Math.PI / 2,
      state: 'parked',
    });
    this.spawnVehicle({
      id: 'parked-police-12',
      displayName: 'Aurelia PD Interceptor #12',
      kind: 'sedan',
      isPolice: true,
      color: '#121620',
      x: -46.5,
      z: 94.85,
      heading: Math.PI / 2,
      state: 'parked',
    });

    // Stylized Newsstand kiosk on West corner of hotel sidewalk
    const kioskMat = new THREE.MeshStandardMaterial({ color: '#1c463d', roughness: 0.6 });
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.5, 2.0), kioskMat);
    kiosk.position.set(-19.5, 1.25, 10.5);
    kiosk.castShadow = true;
    this.group.add(kiosk);
    this.addSolid(-21.1, -17.9, 0, 2.5, 9.5, 11.5);

    const kioskSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.58),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('AURELIA DAILY NEWS', '#132823', '#ffdf9a', '#f0c26b', 384, 80),
      })
    );
    kioskSign.position.set(-19.5, 2.15, 11.52);
    this.group.add(kioskSign);

    // Side garden hedges framing the hotel
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#2d6a3e', roughness: 0.85 });
    for (const sx of [-19.5, 19.5]) {
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 14), hedgeMat);
      hedge.position.set(sx, 0.42, -3);
      this.group.add(hedge);
      this.addSolid(sx - 1.1, sx + 1.1, 0, 0.85, -10, 4);
    }
  }

  private buildCentralPark(): void {
    // Lush park lawn (X ∈ [-20, 20], Z ∈ [32, 78])
    const grassMat = new THREE.MeshStandardMaterial({
      map: createGrassTexture(8, 8),
      bumpMap: createNoiseBumpTexture(0.55, 24, 24),
      bumpScale: 0.04,
      roughness: 0.96,
    });
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(40, 0.08, 46), grassMat);
    lawn.position.set(0, 0.04, 55);
    lawn.receiveShadow = true;
    this.group.add(lawn);
    this.addSolid(-20, 20, 0, 0.08, 32, 78, 'grass');

    // Stone cross walkways & central circular plaza
    const pathMat = new THREE.MeshStandardMaterial({ color: '#d7cfc2', roughness: 0.72 });
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 47), pathMat);
    pathNS.position.set(0, 0.05, 55);
    pathNS.receiveShadow = true;
    this.group.add(pathNS);

    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(41, 0.1, 4.6), pathMat);
    pathEW.position.set(0, 0.05, 55);
    pathEW.receiveShadow = true;
    this.group.add(pathEW);

    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.11, 28), pathMat);
    plaza.position.set(0, 0.055, 55);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // === MULTI-TIER ANIMATED CENTRAL FOUNTAIN ===
    const stone = new THREE.MeshStandardMaterial({ color: '#ddd7cc', roughness: 0.55 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#46c7dc',
      emissive: '#145a70',
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.18,
    });

    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.3, 0.78, 24), stone);
    basinOuter.position.set(0, 0.44, 55);
    basinOuter.castShadow = true;
    this.group.add(basinOuter);
    this.addSolid(-4.2, 4.2, 0, 0.9, 50.8, 59.2);

    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.65, 0.12, 24), waterMat);
    basinWater.position.set(0, 0.76, 55);
    this.group.add(basinWater);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 2.4, 16), stone);
    pedestal.position.set(0, 1.5, 55);
    this.group.add(pedestal);

    const tierBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 0.6, 0.55, 18), stone);
    tierBowl.position.set(0, 2.4, 55);
    this.group.add(tierBowl);

    const topSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 1.1, 14), stone);
    topSpire.position.set(0, 3.05, 55);
    this.group.add(topSpire);

    // Fountain water droplets
    const dropGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: '#d4f6ff',
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 52; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      this.group.add(m);
      this.fountainDrops.push({
        mesh: m,
        angle: (i / 52) * Math.PI * 2 + (i % 5) * 0.2,
        speed: 1.45 + (i % 4) * 0.35,
        t: (i / 52) * 1.3,
        life: 1.25 + (i % 3) * 0.15,
      });
    }

    // === PARK GAZEBO ===
    const gazX = -12.5;
    const gazZ = 67.5;
    const wood = new THREE.MeshStandardMaterial({ color: '#78553b', roughness: 0.7 });
    const gazDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.35, 8), wood);
    gazDeck.position.set(gazX, 0.22, gazZ);
    this.group.add(gazDeck);
    this.addSolid(gazX - 3.9, gazX + 3.9, 0, 0.38, gazZ - 3.9, gazZ + 3.9, 'wood');

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 8), stone);
      post.position.set(gazX + Math.cos(a) * 3.4, 1.9, gazZ + Math.sin(a) * 3.4);
      this.group.add(post);
    }
    const gazRoof = new THREE.Mesh(
      new THREE.ConeGeometry(4.8, 1.8, 8),
      new THREE.MeshStandardMaterial({ color: '#2b584d', roughness: 0.65 })
    );
    gazRoof.position.set(gazX, 4.35, gazZ);
    gazRoof.castShadow = true;
    this.group.add(gazRoof);

    // === INTERACTIVE PARK BENCHES ===
    const benchConfigs: [number, number, number][] = [
      [-6.8, 49.5, Math.PI * 0.25],
      [6.8, 49.5, -Math.PI * 0.25],
      [-6.8, 60.5, Math.PI * 0.75],
      [6.8, 60.5, -Math.PI * 0.75],
    ];
    benchConfigs.forEach(([bx, bz, rot], idx) => {
      const b = this.createBenchMesh();
      b.position.set(bx, 0.1, bz);
      b.rotation.y = rot;
      this.group.add(b);
      this.addSolid(bx - 0.9, bx + 0.9, 0, 0.85, bz - 0.9, bz + 0.9);

      // Add seated ambient citizens on right side of Bench #0 and #3 (left stays open for player!)
      if (idx === 0 || idx === 3) {
        const seated = createRealisticStandingPerson({
          gender: idx === 0 ? 'female' : 'male',
          skinHex: '#e6b894',
          hairHex: '#33241a',
          topHex: idx === 0 ? '#4d6f8a' : '#2f3d52',
          bottomHex: '#232833',
          avatarId: idx === 0 ? 'Female_Adult_02' : 'Business_Male_02',
          idleClip: 'sit_chair_idle',
          seatYOffset: -0.04,
          priority: 2,
        });
        seated.group.position.set(0.54, 0, 0.08);
        b.add(seated.group);
      }

      const forwardX = Math.sin(rot);
      const forwardZ = Math.cos(rot);
      this.interactables.push({
        id: `park-bench-${idx}`,
        label: () => 'Sit on Park Bench',
        position: new THREE.Vector3(bx, 0.75, bz),
        radius: 2.5,
        onInteract: () => {
          this.callbacks.onSitBench(
            new THREE.Vector3(bx, 1.32, bz),
            new THREE.Vector3(bx + forwardX * 1.45, 0.1, bz + forwardZ * 1.45),
            rot + Math.PI
          );
        },
      });
    });

    // === AMBIENT PLAZA SOCIAL CITIZENS (CHATTING PAIR + PHONE/COFFEE) ===
    const chatA = createRealisticStandingPerson({
      gender: 'female',
      skinHex: '#e8bc98',
      hairHex: '#3a2216',
      topHex: '#9c4b5c',
      bottomHex: '#242934',
      avatarId: 'Female_Party_02',
      idleClip: 'talk',
      disableLookAt: true,
      priority: 2,
    });
    chatA.group.position.set(-2.8, 0.1, 46.2);
    chatA.group.rotation.y = Math.PI * 0.44;
    this.group.add(chatA.group);
    this.ambientCitizens.push({
      setAction: chatA.setAction,
      cycle: ['talk', 'listen'],
      period: 7.5,
      phase: 0,
    });

    const chatB = createRealisticStandingPerson({
      gender: 'male',
      skinHex: '#d9a47c',
      hairHex: '#241c17',
      topHex: '#364d68',
      bottomHex: '#232833',
      avatarId: 'Male_Adult_04',
      idleClip: 'listen',
      disableLookAt: true,
      priority: 2,
    });
    chatB.group.position.set(-1.6, 0.1, 46.4);
    chatB.group.rotation.y = -Math.PI * 0.56;
    this.group.add(chatB.group);
    this.ambientCitizens.push({
      setAction: chatB.setAction,
      cycle: ['listen', 'talk'],
      period: 7.5,
      phase: 0,
    });

    const plazaPhone = createRealisticStandingPerson({
      gender: 'female',
      skinHex: '#ebbf9b',
      hairHex: '#2a1d15',
      topHex: '#2f3d4c',
      bottomHex: '#1f232c',
      avatarId: 'Business_Female_03',
      idleClip: 'phone_talk',
      priority: 2,
    });
    plazaPhone.group.position.set(4.4, 0.1, 46.5);
    plazaPhone.group.rotation.y = -0.35;
    this.group.add(plazaPhone.group);
    this.ambientCitizens.push({
      setAction: plazaPhone.setAction,
      cycle: ['phone_talk', 'drink', 'idle_look_around'],
      period: 9.5,
      phase: 1.5,
    });

    // === STYLIZED PARK TREES ===
    const treeCoords: [number, number, number][] = [
      [-15, 36, 1.2],
      [-8, 38, 1.0],
      [8, 38, 1.15],
      [15, 36, 1.3],
      [-16, 46, 1.1],
      [16, 46, 1.25],
      [-16, 60, 1.05],
      [15, 62, 1.2],
      [12, 72, 1.35],
      [5, 73, 1.0],
      [-5, 74, 1.15],
      [-15, 75, 1.1],
      [11, 45, 0.95],
      [-11, 44, 1.05],
    ];
    for (const [tx, tz, sc] of treeCoords) {
      this.addStylizedTree(tx, 0.08, tz, sc);
    }

    // Park Sign at North entrance facing The Grand Meridian
    const parkSignPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.2, 0.14),
      new THREE.MeshStandardMaterial({ color: '#262b33', metalness: 0.6 })
    );
    parkSignPost.position.set(3.4, 1.1, 31.4);
    this.group.add(parkSignPost);

    const parkSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.68),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('CENTRAL MERIDIAN PARK', '#17382b', '#f2f7ec', '#d8b062', 384, 96),
      })
    );
    parkSign.position.set(3.4, 2.1, 31.32);
    parkSign.rotation.y = Math.PI;
    this.group.add(parkSign);
  }

  private buildSkyscrapersAndStorefronts(): void {
    const palettes: { base: string; win: string; style: 'glass' | 'deco' | 'brick'; mapCol: string }[] = [
      { base: '#34475e', win: '#7eb2d6', style: 'glass', mapCol: '#435b78' },
      { base: '#c9b49a', win: '#6687a3', style: 'deco', mapCol: '#9e8e7a' },
      { base: '#2c3d4f', win: '#63b4c4', style: 'glass', mapCol: '#385269' },
      { base: '#9e5c4a', win: '#7e9cb0', style: 'brick', mapCol: '#8a594c' },
      { base: '#505b6b', win: '#95bdd4', style: 'glass', mapCol: '#566478' },
      { base: '#b8a995', win: '#5b768f', style: 'deco', mapCol: '#8c8173' },
      { base: '#3e5968', win: '#7fc2cc', style: 'glass', mapCol: '#456a7a' },
    ];

    const roofMat = new THREE.MeshStandardMaterial({ color: '#393f4a', roughness: 0.85 });
    const hvacMat = new THREE.MeshStandardMaterial({ color: '#78818e', roughness: 0.6, metalness: 0.3 });

    const createBuilding = (
      cx: number,
      cz: number,
      w: number,
      d: number,
      h: number,
      seed: number,
      setback = false,
      spire = false,
      baseY = 0
    ) => {
      const pal = palettes[seed % palettes.length];
      const pair = createBuildingFacadeTextures(pal.base, pal.win, seed, pal.style);
      const texRepX = Math.max(1, Math.round(w / 10));
      const texRepY = Math.max(1, Math.round((h - baseY) / 12));

      const mapClone = pair.map.clone();
      mapClone.needsUpdate = true;
      mapClone.repeat.set(texRepX, texRepY);

      const emClone = pair.emissiveMap.clone();
      emClone.needsUpdate = true;
      emClone.repeat.set(texRepX, texRepY);

      const roughClone = pair.roughnessMap.clone();
      roughClone.needsUpdate = true;
      roughClone.repeat.set(texRepX, texRepY);

      const bumpClone = pair.bumpMap.clone();
      bumpClone.needsUpdate = true;
      bumpClone.repeat.set(texRepX, texRepY);

      const sideMat = new THREE.MeshStandardMaterial({
        map: mapClone,
        emissive: new THREE.Color('#ffdf9e'),
        emissiveMap: emClone,
        emissiveIntensity: 0.1,
        roughnessMap: roughClone,
        roughness: 1.0, // modulated by roughnessMap (glossy glass 0.09 vs matte stone 0.85!)
        bumpMap: bumpClone,
        bumpScale: pal.style === 'glass' ? 0.06 : 0.11,
        metalness: pal.style === 'glass' ? 0.52 : 0.14,
        envMapIntensity: pal.style === 'glass' ? 1.55 : 0.9,
      });
      this.buildingMats.push(sideMat);

      const mats = [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat];
      const baseTop = setback ? h * 0.68 : h;
      const lowerH = Math.max(2, baseTop - baseY);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, d), mats);
      mesh.position.set(cx, baseY + lowerH / 2, cz);
      mesh.castShadow = h < 60;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      if (setback) {
        const upperH = h - baseTop;
        const uw = w * 0.68;
        const ud = d * 0.68;
        const upper = new THREE.Mesh(new THREE.BoxGeometry(uw, upperH, ud), mats);
        upper.position.set(cx, baseTop + upperH / 2, cz);
        this.group.add(upper);
      }

      if (spire) {
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(Math.min(w, d) * 0.26, 12, 4),
          new THREE.MeshStandardMaterial({ color: '#d8b062', metalness: 0.7, roughness: 0.3 })
        );
        crown.position.set(cx, h + 6, cz);
        crown.rotation.y = Math.PI / 4;
        this.group.add(crown);

        const needle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.35, 14, 8),
          hvacMat
        );
        needle.position.set(cx, h + 16, cz);
        this.group.add(needle);

        // Aviation blinking red beacon!
        const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff3636' });
        this.beacons.push(beaconMat);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconMat);
        beacon.position.set(cx, h + 23.2, cz);
        this.group.add(beacon);
      } else if (h > 30) {
        // Rooftop HVAC penthouse
        const mech = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.35, 2.8, d * 0.35),
          hvacMat
        );
        mech.position.set(cx + w * 0.1, h + 1.4, cz - d * 0.1);
        this.group.add(mech);
      }

      this.addSolid(cx - w / 2, cx + w / 2, baseY, h, cz - d / 2, cz + d / 2);
      this.buildingFootprints.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        color: pal.mapCol,
      });
    };

    // === ICONIC DOWNTOWN BLOCKS ===
    // Block (-1, 0): West of Hotel (Ground floor = Aurelia Mart 24/7!)
    createBuilding(-52, -3, 18, 22, 62, 1, true, true, 4.5);
    createBuilding(-73, -4, 17, 20, 44, 2, false, false);

    // Block (+1, 0): East of Hotel (Ground floor = Galleria Boutique!)
    createBuilding(52, -3, 18, 22, 56, 3, true, false, 4.5);
    createBuilding(73, -4, 17, 20, 68, 5, true, true);

    // Rear ground-floor structural cores behind Aurelia Mart & Galleria Boutique (Z ∈ [-14, -6])
    const coreMat = new THREE.MeshStandardMaterial({ color: '#525b68', roughness: 0.75 });
    for (const coreX of [-52, 52]) {
      const core = new THREE.Mesh(new THREE.BoxGeometry(18, 4.5, 8.1), coreMat);
      core.position.set(coreX, 2.25, -10.0);
      this.group.add(core);
      this.addSolid(coreX - 9, coreX + 9, 0, 4.5, -14.0, -5.95);
    }

    // Block (-1, +1): Arts & Cafe Quarter (Ground floors = Aurelia Bakery, Luna Coffee, Metro Books!)
    createBuilding(-52, 44, 18, 18, 28, 4, false, false, 4.5);
    createBuilding(-73, 44, 18, 18, 48, 0, true, false);
    createBuilding(-52, 67, 18, 19, 34, 6, false, false, 4.5);
    createBuilding(-73, 67, 18, 19, 58, 1, true, true);

    // Block (+1, +1): Neon Midtown & Arcade Plaza (Ground floors = Starlight Cinema, Apex Arcade, Midnight Ramen!)
    createBuilding(52, 44, 18, 18, 32, 2, false, false, 4.5);
    createBuilding(73, 44, 18, 18, 64, 0, true, true);
    createBuilding(52, 67, 18, 19, 42, 5, false, false, 4.5);
    createBuilding(73, 67, 18, 19, 52, 3, true, false);

    // Block (0, +2): South of Central Park — ICONIC AURELIA SPIRE (centerpiece view from your hotel bed!)
    createBuilding(-10, 118, 17, 28, 86, 1, true, true);
    createBuilding(11, 119, 17, 26, 62, 6, true, false);

    // Block (-1, +2) & (+1, +2): Waterfront Skyscrapers
    // Note: (-52, 118) is occupied by Aurelia Police Precinct 1 (X ∈ [-61,-43], Z ∈ [102,124])
    createBuilding(-73, 118, 17, 26, 38, 4, false, false);
    createBuilding(52, 118, 18, 26, 58, 2, true, true);
    createBuilding(73, 118, 17, 26, 40, 5, false, false);

    // Uptown Row (Z ∈ [-82, -34]) behind the hotel
    createBuilding(-10, -58, 18, 26, 54, 0, true, false);
    createBuilding(11, -58, 17, 26, 72, 1, true, true);
    createBuilding(-52, -58, 18, 26, 46, 3, false, false);
    createBuilding(-73, -58, 17, 26, 34, 4, false, false);
    createBuilding(52, -58, 18, 26, 50, 6, true, false);
    createBuilding(73, -58, 17, 26, 38, 2, false, false);

    // Outer West & East Avenues (X = ±124) framing the big city!
    const outerZ = [-58, -3, 45, 68, 118];
    outerZ.forEach((oz, idx) => {
      createBuilding(-116, oz, 19, 18, 36 + ((idx * 17) % 42), idx + 10, idx % 2 === 0, idx === 2);
      createBuilding(-136, oz, 16, 18, 28 + ((idx * 13) % 34), idx + 20, false, false);
      createBuilding(116, oz, 19, 18, 40 + ((idx * 19) % 44), idx + 30, idx % 2 === 1, idx === 1);
      createBuilding(136, oz, 16, 18, 30 + ((idx * 11) % 32), idx + 40, false, false);
    });

    // Outdoor Bistro Tables flanking Luna Coffee's walk-in entrance (clear of doorway Z ∈ [45.8, 49.4])
    const tableMat = new THREE.MeshStandardMaterial({ color: '#ebe6de', roughness: 0.5 });
    for (const tz of [43.6, 51.4]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 14), tableMat);
      t.position.set(-40.2, 0.78, tz);
      this.group.add(t);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 0.78, 8), tableMat);
      leg.position.set(-40.2, 0.39, tz);
      this.group.add(leg);
    }

    // Metro Subway Entrance Kiosk on East 1st Ave corner
    const metroGroup = new THREE.Group();
    metroGroup.position.set(41.5, 0, 31.5);
    const metroMat = new THREE.MeshStandardMaterial({ color: '#1b4a3e', metalness: 0.4, roughness: 0.5 });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.15, 4.6), metroMat);
    railL.position.set(-1.3, 0.58, 0);
    metroGroup.add(railL);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.15, 4.6), metroMat);
    railR.position.set(1.3, 0.58, 0);
    metroGroup.add(railR);
    const metroSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.72),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('M  MERIDIAN METRO', '#0e3628', '#8affc4', '#ffffff', 384, 96),
      })
    );
    metroSign.position.set(0, 2.55, -2.2);
    metroSign.rotation.y = Math.PI;
    metroGroup.add(metroSign);
    this.group.add(metroGroup);
    this.addSolid(40.1, 42.9, 0, 1.2, 29.2, 33.8);
  }

  private buildHorizonSkyline(): void {
    // Distant scenic skyscraper silhouettes around North, East, West horizon so city feels boundless!
    const distMat = new THREE.MeshStandardMaterial({
      color: '#2d3a4e',
      roughness: 0.9,
      metalness: 0.1,
    });
    for (let i = 0; i < 38; i++) {
      const side = i % 3; // 0 = West, 1 = East, 2 = North
      let x = 0;
      let z = 0;
      if (side === 0) {
        x = -195 - (i % 4) * 24;
        z = -140 + ((i * 29) % 300);
      } else if (side === 1) {
        x = 195 + (i % 4) * 24;
        z = -140 + ((i * 31) % 300);
      } else {
        x = -210 + ((i * 37) % 420);
        z = -145 - (i % 3) * 28;
      }
      const w = 18 + (i % 4) * 7;
      const d = 18 + ((i + 2) % 4) * 6;
      const h = 42 + ((i * 23) % 78);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), distMat);
      b.position.set(x, h / 2 - 0.1, z);
      this.group.add(b);
    }
  }

  private buildHarborfrontAndBay(): void {
    // Wooden Harborfront Promenade Boardwalk (Z ∈ [158, 168])
    const boardwalkMat = new THREE.MeshStandardMaterial({
      map: createWaterBoardwalkTexture(40, 3),
      roughness: 0.78,
    });
    const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(316, 0.2, 10), boardwalkMat);
    boardwalk.position.set(0, -0.04, 163);
    boardwalk.receiveShadow = true;
    this.group.add(boardwalk);
    this.addSolid(-158, 158, -0.14, 0.06, 158, 168, 'wood');

    // Harbor Pier jutting out over Aurelia Bay (X ∈ [-8, 8], Z ∈ [168, 188])
    const pier = new THREE.Mesh(new THREE.BoxGeometry(16, 0.24, 20), boardwalkMat);
    pier.position.set(0, -0.02, 178);
    pier.receiveShadow = true;
    this.group.add(pier);
    this.addSolid(-8, 8, -0.14, 0.1, 168, 188, 'wood');

    // Waterfront metal railings (leaving pier entrance open at X ∈ [-7.6, +7.6])
    const railMat = new THREE.MeshStandardMaterial({ color: '#26303d', metalness: 0.65, roughness: 0.35 });
    const railW = new THREE.Mesh(new THREE.BoxGeometry(150, 1.05, 0.16), railMat);
    railW.position.set(-83, 0.58, 167.8);
    this.group.add(railW);
    const railE = new THREE.Mesh(new THREE.BoxGeometry(150, 1.05, 0.16), railMat);
    railE.position.set(83, 0.58, 167.8);
    this.group.add(railE);

    // Pier Bollards & Overlook Sign
    const bollardGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.85, 10);
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#3b2c22', roughness: 0.8 });
    for (const pz of [170, 176, 182, 187]) {
      for (const px of [-7.5, 7.5]) {
        const b = new THREE.Mesh(bollardGeo, bollardMat);
        b.position.set(px, 0.48, pz);
        this.group.add(b);
      }
    }

    const pierArch = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 0.9),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('AURELIA HARBOR PIER', '#102233', '#b8ebff', '#f0c26b', 512, 96),
      })
    );
    pierArch.position.set(0, 3.2, 168.5);
    pierArch.rotation.y = Math.PI;
    this.group.add(pierArch);
    for (const px of [-3.1, 3.1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), railMat);
      p.position.set(px, 1.8, 168.5);
      this.group.add(p);
    }

    // Pier benches facing the open bay & skyline
    const pierBench = this.createBenchMesh();
    pierBench.position.set(-4.5, 0.1, 184);
    pierBench.rotation.y = Math.PI;
    this.group.add(pierBench);
    this.interactables.push({
      id: 'pier-bench',
      label: () => 'Watch the Skyline from Harbor Pier',
      position: new THREE.Vector3(-4.5, 0.8, 184),
      radius: 2.8,
      onInteract: () => {
        this.callbacks.onSitBench(
          new THREE.Vector3(-4.5, 1.35, 184),
          new THREE.Vector3(-4.5, 0.1, 182.2),
          0
        );
      },
    });

    // === REALISTIC SHIMMERING AURELIA BAY WATER ===
    const bayWater = createRealisticWaterMaterial({
      deepColor: '#0c3b5e',
      shallowColor: '#1f7ba3',
      foamEdge: 168.0,
      waveScale: 0.075,
      waveStrength: 0.24,
      caustics: 0.0,
    });
    this.bayWaterUniforms = bayWater.uniforms;
    this.bayWaterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(920, 420, 72, 42),
      bayWater.material
    );
    this.bayWaterMesh.rotation.x = -Math.PI / 2;
    this.bayWaterMesh.position.set(0, -1.15, 375);
    this.group.add(this.bayWaterMesh);

    // Sea wall under boardwalk
    const seawall = new THREE.Mesh(
      new THREE.BoxGeometry(320, 1.6, 1.2),
      new THREE.MeshStandardMaterial({ color: '#5b6068', roughness: 0.85 })
    );
    seawall.position.set(0, -0.85, 167.8);
    this.group.add(seawall);

    // Bobbing Sailboats & City Ferry gliding across the Bay!
    const boatConfigs = [
      { x: -38, z: 208, speed: 2.2, ferry: false },
      { x: 48, z: 224, speed: -1.8, ferry: false },
      { x: -10, z: 258, speed: 3.1, ferry: true },
      { x: 85, z: 196, speed: -1.4, ferry: false },
    ];
    boatConfigs.forEach((cfg, idx) => {
      const bg = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.ferry ? 13 : 5.2, cfg.ferry ? 2.0 : 1.1, cfg.ferry ? 4.4 : 2.1),
        new THREE.MeshStandardMaterial({ color: cfg.ferry ? '#eaeff5' : '#f2f4f8', roughness: 0.4 })
      );
      hull.position.y = 0.5;
      bg.add(hull);

      if (cfg.ferry) {
        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(8.5, 2.2, 3.6),
          new THREE.MeshStandardMaterial({ color: '#245d87', roughness: 0.35 })
        );
        cabin.position.y = 2.4;
        bg.add(cabin);
      } else {
        const mast = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.08, 6.2, 6),
          new THREE.MeshStandardMaterial({ color: '#e2e6eb' })
        );
        mast.position.y = 3.8;
        bg.add(mast);
        const sail = new THREE.Mesh(
          new THREE.ConeGeometry(2.1, 5.2, 3),
          new THREE.MeshStandardMaterial({ color: '#fff7e8', roughness: 0.8 })
        );
        sail.position.set(0.6, 3.9, 0);
        sail.scale.set(1, 1, 0.15);
        bg.add(sail);
      }

      bg.position.set(cfg.x, -1.1, cfg.z);
      this.group.add(bg);
      this.boats.push({ group: bg, baseZ: cfg.z, baseY: -1.1, speed: cfg.speed, phase: idx * 1.6 });
    });
  }

  private buildStreetFurnitureAndLights(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#232933', metalness: 0.65, roughness: 0.35 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffefc2' });
    const glowTex = createGlowSpriteTexture();

    const addStreetLamp = (x: number, z: number) => {
      // Decorative cast-iron base plinth
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 8), poleMat);
      base.position.set(x, 0.36, z);
      this.group.add(base);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.115, 5.5, 10), poleMat);
      pole.position.set(x, 2.95, z);
      this.group.add(pole);

      // Ornate top cap & glowing warm glass lantern globe
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.14, 0.18, 10), poleMat);
      collar.position.set(x, 5.56, z);
      this.group.add(collar);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bulbMat);
      globe.position.set(x, 5.82, z);
      this.group.add(globe);

      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.26, 10), poleMat);
      hood.position.set(x, 6.08, z);
      this.group.add(hood);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#ffd98c',
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      );
      halo.position.set(x, 5.82, z);
      halo.scale.set(5.2, 5.2, 1);
      this.group.add(halo);
      this.lampGlowSprites.push(halo);

      // Soft warm ground light pool fading in at dusk/night!
      const poolMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#ffd285',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.04,
        depthWrite: false,
      });
      this.lampGroundPools.push(poolMat);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.03, z);
      this.group.add(pool);
    };

    // Streetlamps lining Meridian Ave, Midtown Ave, Harborfront, and 1st Avenues
    for (const x of [-80, -45, -18, 18, 45, 80]) {
      addStreetLamp(x, 13.2);
      addStreetLamp(x, 28.8);
      addStreetLamp(x, 81.2);
      addStreetLamp(x, 159.2);
    }
    for (const z of [42, 68, 110, 132]) {
      addStreetLamp(-23.2, z);
      addStreetLamp(23.2, z);
      addStreetLamp(-38.8, z);
      addStreetLamp(38.8, z);
    }

    // Sidewalk trees along Meridian Avenue & Harbor Blvd (framing shop fronts)
    for (const tx of [-74, -62, 62, 74]) {
      this.addStylizedTree(tx, 0, 12.6, 0.9);
      this.addStylizedTree(tx, 0, 29.6, 0.9);
      this.addStylizedTree(tx, 0, 160.2, 0.95);
    }

    // Cycling Traffic Lights at key intersections around the Hotel & Central Park!
    const intersections: [number, number][] = [
      [-24.6, 14.6],
      [24.6, 27.4],
      [-24.6, 82.6],
      [24.6, 95.4],
    ];
    for (const [ix, iz] of intersections) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 8), poleMat);
      post.position.set(ix, 2.6, iz);
      this.group.add(post);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 1.35, 0.55),
        new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.6 })
      );
      box.position.set(ix, 4.9, iz);
      this.group.add(box);

      const ewRed = new THREE.MeshBasicMaterial({ color: '#ff3838' });
      const ewGreen = new THREE.MeshBasicMaterial({ color: '#1d4d2c' });
      const nsRed = new THREE.MeshBasicMaterial({ color: '#4d1919' });
      const nsGreen = new THREE.MeshBasicMaterial({ color: '#39f07a' });

      const lensGeo = new THREE.SphereGeometry(0.14, 8, 8);
      const l1 = new THREE.Mesh(lensGeo, ewRed);
      l1.position.set(ix + 0.28, 5.2, iz);
      this.group.add(l1);
      const l2 = new THREE.Mesh(lensGeo, ewGreen);
      l2.position.set(ix + 0.28, 4.65, iz);
      this.group.add(l2);
      const l3 = new THREE.Mesh(lensGeo, nsRed);
      l3.position.set(ix, 5.2, iz + 0.28);
      this.group.add(l3);
      const l4 = new THREE.Mesh(lensGeo, nsGreen);
      l4.position.set(ix, 4.65, iz + 0.28);
      this.group.add(l4);

      this.trafficLights.push({ ewRed, ewGreen, nsRed, nsGreen });
    }
  }

  private barkMatCache: THREE.MeshStandardMaterial | null = null;
  private leafBumpCache: THREE.CanvasTexture | null = null;

  private addStylizedTree(x: number, y: number, z: number, scale = 1): void {
    if (!this.barkMatCache) {
      this.barkMatCache = new THREE.MeshStandardMaterial({
        map: createBarkTexture(),
        bumpMap: createNoiseBumpTexture(0.55, 3, 6),
        bumpScale: 0.06,
        roughness: 0.94,
      });
    }
    if (!this.leafBumpCache) {
      this.leafBumpCache = createNoiseBumpTexture(0.6, 5, 5);
    }

    // Soft grounded contact shadow beneath tree canopy
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2 * scale, 5.2 * scale),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, y + 0.025, z);
    this.group.add(shadow);

    // Tapered textured bark trunk + root flare
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.36 * scale, 2.9 * scale, 9),
      this.barkMatCache
    );
    trunk.position.set(x, y + 1.45 * scale, z);
    trunk.castShadow = true;
    this.group.add(trunk);

    // Secondary angled wooden branches
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + x * 0.3;
      const br = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06 * scale, 0.12 * scale, 1.45 * scale, 6),
        this.barkMatCache
      );
      br.position.set(
        x + Math.cos(ang) * 0.42 * scale,
        y + 2.75 * scale,
        z + Math.sin(ang) * 0.42 * scale
      );
      br.rotation.z = -Math.cos(ang) * 0.58;
      br.rotation.x = Math.sin(ang) * 0.58;
      this.group.add(br);
    }

    // Lush 5-lobe multi-tone organic foliage canopy with leaf bump texture
    const baseShades = [
      ['#2b6434', '#387d3f', '#4e9649'],
      ['#2f6b3a', '#408543', '#5ba14e'],
      ['#366931', '#4b8039', '#679c46'],
    ];
    const palette = baseShades[Math.abs(Math.floor(x + z)) % baseShades.length];

    const lobes: [number, number, number, number, number][] = [
      [0, 3.85, 0, 1.65, 1],
      [0.95, 3.55, 0.55, 1.22, 0],
      [-0.9, 3.6, -0.5, 1.28, 0],
      [0.35, 4.75, -0.45, 1.18, 2],
      [-0.45, 4.45, 0.65, 1.05, 2],
    ];
    for (const [lx, ly, lz, lr, shadeIdx] of lobes) {
      const lMat = new THREE.MeshStandardMaterial({
        color: palette[shadeIdx],
        bumpMap: this.leafBumpCache,
        bumpScale: 0.08,
        roughness: 0.88,
      });
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(lr * scale, 1),
        lMat
      );
      puff.position.set(x + lx * scale, y + ly * scale, z + lz * scale);
      puff.scale.set(1.08, 0.82, 1.04);
      puff.castShadow = shadeIdx >= 1;
      this.group.add(puff);
    }

    this.addSolid(x - 0.4, x + 0.4, y, y + 2.6, z - 0.4, z + 0.4);
  }

  private createBenchMesh(): THREE.Group {
    const g = new THREE.Group();
    const slatMat = new THREE.MeshStandardMaterial({ color: '#875a38', roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#242930', metalness: 0.65, roughness: 0.4 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.62), slatMat);
    seat.position.y = 0.46;
    g.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.08), slatMat);
    back.position.set(0, 0.78, -0.26);
    back.rotation.x = -0.15;
    g.add(back);

    for (const lx of [-0.88, 0.88]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.56), ironMat);
      leg.position.set(lx, 0.23, 0);
      g.add(leg);
    }
    return g;
  }

  private buildTraffic(): void {
    const sportsColors = ['#d12638', '#e06424', '#edf1f7', '#1d7856', '#223663'];
    const pickupColors = ['#3b4656', '#2b6b4a', '#a32e2e', '#2b558c', '#b89c72'];
    const truckColors = ['#eef2f6', '#23456b', '#a82c2c', '#1f6b50'];
    const truckLabels = ['AURELIA EXPRESS', 'MERIDIAN LINENS', 'HARBOR FRESH'];
    const sedanColors = ['#e6eaef', '#2b558c', '#3c4352', '#7c2a3a'];
    const busColors = ['#2468a2', '#247a5b'];

    const spawnLane = (
      axis: 'x' | 'z',
      laneCoord: number,
      dir: 1 | -1,
      minPos: number,
      maxPos: number,
      count: number,
      seedOffset: number
    ) => {
      const spacing = (maxPos - minPos) / count;
      for (let i = 0; i < count; i++) {
        const idx = i + seedOffset;
        const slot = idx % 10;
        let kind: VehicleKind;
        let color: string;
        let displayName: string;
        let isTaxi = false;
        let cargoLabel: string | undefined;
        let cruiseSpeed: number;

        if (slot === 0) {
          kind = 'bus';
          color = busColors[idx % busColors.length];
          displayName = 'Aurelia Metro Bus';
          cruiseSpeed = 8.2;
        } else if (slot === 1 || slot === 6) {
          kind = 'sports';
          color = sportsColors[idx % sportsColors.length];
          displayName = 'Apex GT Supercar';
          cruiseSpeed = 12.8;
        } else if (slot === 2 || slot === 7) {
          kind = 'pickup';
          color = pickupColors[idx % pickupColors.length];
          displayName = 'Titan 4x4 Pickup';
          cruiseSpeed = 10.6;
        } else if (slot === 3 || slot === 8) {
          kind = 'box_truck';
          color = truckColors[idx % truckColors.length];
          cargoLabel = truckLabels[idx % truckLabels.length];
          displayName = 'Aurelia Delivery Truck';
          cruiseSpeed = 8.8;
        } else if (slot === 4) {
          kind = 'sedan';
          isTaxi = true;
          color = '#f2be22';
          displayName = 'Aurelia Yellow Cab';
          cruiseSpeed = 11.2;
        } else {
          kind = 'sedan';
          color = sedanColors[idx % sedanColors.length];
          displayName = 'Meridian City Sedan';
          cruiseSpeed = 11.2 + (idx % 3) * 0.8;
        }

        let pos = minPos + i * spacing + ((idx * 13) % 18);
        const crossCenters = axis === 'x' ? [-31, 31] : [21, 89, 151];
        for (const ic of crossCenters) {
          if (Math.abs(pos - ic) < 12.0) {
            pos = ic - dir * 15.5;
          }
        }
        if (pos < minPos) pos = minPos + 5;
        if (pos > maxPos) pos = maxPos - 5;
        const x = axis === 'x' ? pos : laneCoord;
        const z = axis === 'x' ? laneCoord : pos;
        const heading =
          axis === 'x' ? (dir === 1 ? Math.PI / 2 : -Math.PI / 2) : dir === 1 ? 0 : Math.PI;

        this.spawnVehicle({
          id: `traffic-${idx}-${i}`,
          displayName,
          kind,
          color,
          isTaxi,
          cargoLabel,
          x,
          z,
          heading,
          state: 'traffic',
          axis,
          dir,
          laneCoord,
          pos,
          minPos,
          maxPos,
          cruiseSpeed,
        });
      }
    };

    // East-West traffic shifted cleanly near centerlines for 3.05m curbside parking clearance
    spawnLane('x', 23.6, 1, -152, 152, 4, 1);
    spawnLane('x', 18.4, -1, -152, 152, 4, 5);
    spawnLane('x', 91.6, 1, -152, 152, 3, 9);
    spawnLane('x', 86.4, -1, -152, 152, 3, 13);
    spawnLane('x', 153.6, 1, -152, 152, 3, 17);
    spawnLane('x', 148.4, -1, -152, 152, 3, 21);
    spawnLane('x', -24.4, 1, -152, 152, 2, 25);

    // North-South traffic along West 1st Ave (X=-31) and East 1st Ave (X=+31)
    spawnLane('z', -33.6, 1, -98, 156, 4, 29);
    spawnLane('z', -28.4, -1, -98, 156, 3, 33);
    spawnLane('z', 28.4, 1, -98, 156, 4, 37);
    spawnLane('z', 33.6, -1, -98, 156, 3, 41);
  }

  private buildPedestrians(): void {
    const jacketColors = ['#b8464a', '#355f94', '#d49d3b', '#367559', '#6e458c', '#c8603f', '#323f54', '#dcd2be', '#2d596b', '#8f3f52'];
    const pantsColors = ['#242b38', '#333b4a', '#4a3d33', '#233240', '#2e2b29'];
    const skinTones = ['#f0c7a4', '#d9a47c', '#9e6b48', '#e6b894', '#c28860', '#7c5036'];
    const hairColors = ['#221915', '#472d1c', '#181414', '#b88b4a', '#693c24', '#382a23'];
    const femaleStyles: ('long-wavy' | 'bob' | 'ponytail' | 'bun')[] = ['long-wavy', 'bob', 'ponytail', 'bun'];
    const maleStyles: ('short-part' | 'cropped')[] = ['short-part', 'cropped'];
    const sleeveStyles: ('short' | 'rolled' | 'long')[] = ['short', 'rolled', 'long'];

    const routes: THREE.Vector2[][] = [
      // Meridian Ave North Sidewalk (passing right outside the hotel!)
      [new THREE.Vector2(-82, 11.8), new THREE.Vector2(82, 11.8)],
      // Meridian Ave South Sidewalk (along Central Park!)
      [new THREE.Vector2(80, 29.8), new THREE.Vector2(-80, 29.8)],
      // Central Park loop
      [
        new THREE.Vector2(-16, 36),
        new THREE.Vector2(16, 36),
        new THREE.Vector2(16, 74),
        new THREE.Vector2(-16, 74),
      ],
      // Central Park cross path
      [new THREE.Vector2(-18, 55), new THREE.Vector2(18, 55)],
      // Cafe & Arts sidewalk
      [new THREE.Vector2(-40, 32), new THREE.Vector2(-40, 78)],
      // Arcade & Ramen sidewalk
      [new THREE.Vector2(40, 78), new THREE.Vector2(40, 32)],
      // Harborfront Promenade stroll
      [new THREE.Vector2(-75, 162.5), new THREE.Vector2(75, 162.5)],
      // Pier walk
      [new THREE.Vector2(-2.5, 165), new THREE.Vector2(-2.5, 184), new THREE.Vector2(2.5, 184), new THREE.Vector2(2.5, 165)],
    ];

    const PEDESTRIAN_AVATARS = [
      'Female_Adult_01',
      'Male_Adult_01',
      'Female_Adult_02',
      'Male_Adult_02',
      'Female_Adult_05',
      'Male_Adult_04',
      'Female_Adult_08',
      'Male_Adult_06',
      'Female_Party_01',
      'Male_Adult_08',
      'Female_Party_02',
      'Male_Adult_12',
      'Business_Female_01',
      'Business_Male_02',
      'Business_Female_03',
      'Business_Male_04',
    ];

    const pickWanderPoint = (bounds: { minX: number; maxX: number; minZ: number; maxZ: number; avoidX?: number; avoidZ?: number; avoidR?: number }): THREE.Vector2 => {
      for (let attempt = 0; attempt < 16; attempt++) {
        const rx = bounds.minX + Math.random() * (bounds.maxX - bounds.minX);
        const rz = bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ);
        if (bounds.avoidX !== undefined && bounds.avoidZ !== undefined && bounds.avoidR !== undefined) {
          if (Math.hypot(rx - bounds.avoidX, rz - bounds.avoidZ) < bounds.avoidR) continue;
        }
        return new THREE.Vector2(rx, rz);
      }
      return new THREE.Vector2((bounds.minX + bounds.maxX) * 0.5, bounds.minZ + 2);
    };

    const parkWanderBounds = {
      minX: -19,
      maxX: 19,
      minZ: 34,
      maxZ: 74,
      avoidX: 0,
      avoidZ: 55,
      avoidR: 5.8,
    };
    const harborWanderBounds = {
      minX: -72,
      maxX: 72,
      minZ: 159.5,
      maxZ: 165.5,
    };

    for (let i = 0; i < 28; i++) {
      const routeIdx = i % routes.length;
      const route = routes[routeIdx];
      const avatarId = PEDESTRIAN_AVATARS[i % PEDESTRIAN_AVATARS.length];
      const isFemale = avatarId.includes('Female');
      const walkClip = i % 3 === 0 ? 'stroll' : 'walk';
      const speed = 1.08 + Math.random() * 0.58;
      const person = createRealisticStandingPerson({
        gender: isFemale ? 'female' : 'male',
        skinHex: skinTones[i % skinTones.length],
        hairHex: hairColors[(i * 5 + 1) % hairColors.length],
        hairStyle: isFemale
          ? femaleStyles[i % femaleStyles.length]
          : maleStyles[i % maleStyles.length],
        topHex: jacketColors[i % jacketColors.length],
        bottomHex: pantsColors[i % pantsColors.length],
        accentHex: i % 3 === 0 ? '#f0ebe0' : undefined,
        hasSkirt: isFemale && i % 4 === 0,
        hasStubble: !isFemale && i % 3 === 1,
        sleeveStyle: sleeveStyles[i % sleeveStyles.length],
        shoeStyle: i % 2 === 0 ? 'sneaker' : 'dress',
        sunglasses: i % 5 === 0 ? (isFemale ? 'cateye' : 'aviator') : 'none',
        heightScale: 0.96 + (i % 3) * 0.025,
        highDetail: false,
        avatarId,
        walkClip,
        priority: 2,
      });
      person.setWalkSpeed?.(speed);
      person.setAction?.(walkClip);

      // Central Park routes (indices 2, 3) and Harborfront Promenade (6) wander freely & diagonally!
      const isPark = routeIdx === 2 || routeIdx === 3;
      const isHarbor = routeIdx === 6;
      const isFreeWander = isPark || isHarbor;
      const wanderBounds = isPark ? parkWanderBounds : isHarbor ? harborWanderBounds : undefined;

      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const startIdx = Math.floor(Math.random() * route.length);
      const nextIdx = (startIdx + dir + route.length) % route.length;
      const frac = Math.random();
      const laneOffset = (Math.random() - 0.5) * 1.7;
      const swayAmp = 0.28 + Math.random() * 0.42;
      const swayFreq = 0.32 + Math.random() * 0.34;

      let startPt: THREE.Vector2;
      let wanderTarget: THREE.Vector2;
      if (isFreeWander && wanderBounds) {
        startPt = pickWanderPoint(wanderBounds);
        wanderTarget = pickWanderPoint(wanderBounds);
      } else {
        startPt = route[startIdx].clone().lerp(route[nextIdx], frac);
        const segX = route[nextIdx].x - route[startIdx].x;
        const segZ = route[nextIdx].y - route[startIdx].y;
        const segLen = Math.hypot(segX, segZ) || 1;
        startPt.x += (-segZ / segLen) * laneOffset;
        startPt.y += (segX / segLen) * laneOffset;
        wanderTarget = route[nextIdx].clone();
      }
      person.group.position.set(startPt.x, 0.04, startPt.y);
      person.group.rotation.y = Math.atan2(
        wanderTarget.x - startPt.x,
        wanderTarget.y - startPt.y
      );

      this.group.add(person.group);
      this.pedestrians.push({
        group: person.group,
        leftLeg: person.leftLeg,
        rightLeg: person.rightLeg,
        leftArm: person.leftArm,
        rightArm: person.rightArm,
        waypoints: route,
        targetIdx: nextIdx,
        dir,
        speed,
        walkClip,
        phase: Math.random() * Math.PI * 2,
        laneOffset,
        swayAmp,
        swayFreq,
        pauseTimer: 0,
        walkCooldown: 6 + Math.random() * 14,
        isFreeWander,
        wanderBounds,
        wanderTarget,
        setAction: person.setAction,
        setWalkSpeed: person.setWalkSpeed,
      });
    }
  }

  public getVehiclePositions(): MinimapVehicle[] {
    return this.vehicles.map((v) => ({
      x: v.group.position.x,
      z: v.group.position.z,
      isPolice: !!v.isPolice,
      color: v.isPolice
        ? '#3b82f6'
        : v.state === 'driven'
          ? '#6cf5ff'
          : v.state === 'parked'
            ? '#ffffff'
            : v.color === '#f2be22'
              ? '#f5c842'
              : '#9bb3cc',
    }));
  }

  public findNearestDrivableVehicle(
    camPos: THREE.Vector3,
    camDir: THREE.Vector3
  ): DrivableVehicle | null {
    if (camPos.y > 3.0) return null;
    let best: DrivableVehicle | null = null;
    let bestScore = Infinity;
    const toCar = new THREE.Vector3();

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state === 'driven' || v.state === 'police_chase') continue;
      const dist = Math.hypot(v.group.position.x - camPos.x, v.group.position.z - camPos.z);
      const maxRange =
        v.kind === 'bus' ? 5.8 : v.kind === 'box_truck' ? 5.0 : v.kind === 'pickup' ? 4.6 : 4.4;
      if (dist > maxRange) continue;

      toCar
        .set(v.group.position.x - camPos.x, v.group.position.y + 0.9 - camPos.y, v.group.position.z - camPos.z)
        .normalize();
      const dot = camDir.dot(toCar);
      if (dot < 0.05 && dist > 2.6) continue;

      const score = dist - dot * 1.4;
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  public takeControlOfVehicle(v: DrivableVehicle): void {
    v.state = 'driven';
    v.collider.active = false;
    v.steerAngle = 0;
    v.curSpeed = Math.abs(v.curSpeed) > 1 ? v.curSpeed * 0.35 : 0;
    v.velX = Math.sin(v.heading) * v.curSpeed;
    v.velZ = Math.cos(v.heading) * v.curSpeed;
    v.yawRate = 0;
    v.driftIntensity = 0;
    v.group.updateMatrixWorld(true);
  }

  public parkVehicle(v: DrivableVehicle): void {
    v.state = 'parked';
    v.curSpeed = 0;
    v.velX = 0;
    v.velZ = 0;
    v.yawRate = 0;
    v.steerAngle = 0;
    v.driftIntensity = 0;
    v.bodyPitch = 0;
    v.bodyRoll = 0;
    v.suspOffset = 0;
    v.suspVel = 0;
    v.gear = 1;
    v.rpm = 0.2;
    v.bodyPivot.rotation.set(0, 0, 0);
    v.bodyPivot.position.set(0, 0, 0);
    for (let i = 0; i < v.frontWheelPivots.length; i++) {
      v.frontWheelPivots[i].rotation.y = 0;
    }
    v.steeringWheelPivot.rotation.z = 0;
    for (let i = 0; i < v.taillightMats.length; i++) {
      v.taillightMats[i].color.setRGB(1.2, 0.16, 0.16);
    }
    v.collider.active = true;
    updateParkedCarCollider(v);
  }

  private carHitsWorld(
    cx: number,
    cz: number,
    heading: number,
    v: DrivableVehicle,
    allColliders: AABBCollider[]
  ): { hit: boolean; hitCar: DrivableVehicle | null } {
    // World bounds keep cars on the street grid & out of the bay/pier
    if (cx < -149.5 || cx > 149.5 || cz < -95 || cz > 164.0) {
      return { hit: true, hitCar: null };
    }

    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const rad = v.width * 0.44;
    // 3-point collision spine covers front, center & rear cleanly even on buses & box trucks
    const fracs = [-0.34, 0, 0.34];
    const pts: [number, number][] = fracs.map((f) => [
      cx + fwdX * (v.length * f),
      cz + fwdZ * (v.length * f),
    ]);

    // Keep cars out of the hotel lobby, Aurelia Police Precinct, and all 8 walk-in shop interiors
    for (const [px, pz] of pts) {
      if (px + rad > -16.2 && px - rad < 16.2 && pz + rad > -16.2 && pz - rad < 10.2) {
        return { hit: true, hitCar: null };
      }
      if (px + rad > -61.2 && px - rad < -42.8 && pz + rad > 101.8 && pz - rad < 124.2) {
        return { hit: true, hitCar: null };
      }
      for (let i = 0; i < this.shops.shopZones.length; i++) {
        const s = this.shops.shopZones[i];
        if (px + rad > s.minX && px - rad < s.maxX && pz + rad > s.minZ && pz - rad < s.maxZ) {
          return { hit: true, hitCar: null };
        }
      }
    }

    // Active tall solid colliders (buildings, trees, kiosks, fountain, parked cars)
    for (let i = 0; i < allColliders.length; i++) {
      const c = allColliders[i];
      if (!c.active || c.id === v.collider.id) continue;
      if (c.maxY <= 0.35 || c.minY >= 2.3) continue;
      for (const [px, pz] of pts) {
        if (px + rad > c.minX && px - rad < c.maxX && pz + rad > c.minZ && pz - rad < c.maxZ) {
          return { hit: true, hitCar: null };
        }
      }
    }

    // Circle-circle bump check against all other active vehicles
    for (let i = 0; i < this.vehicles.length; i++) {
      const other = this.vehicles[i];
      if (other === v) continue;
      const oFwdX = Math.sin(other.heading);
      const oFwdZ = Math.cos(other.heading);
      const oRad = other.width * 0.44;
      const oFracs = other.length > 5.0 ? [-0.34, 0, 0.34] : [-0.28, 0.28];
      for (const [px, pz] of pts) {
        for (let k = 0; k < oFracs.length; k++) {
          const ox = other.group.position.x + oFwdX * (other.length * oFracs[k]);
          const oz = other.group.position.z + oFwdZ * (other.length * oFracs[k]);
          if (Math.hypot(px - ox, pz - oz) < rad + oRad) {
            return { hit: true, hitCar: other };
          }
        }
      }
    }

    return { hit: false, hitCar: null };
  }

  public updateDrivenVehicle(
    v: DrivableVehicle,
    input: { throttle: number; steer: number; brake: boolean; boost: boolean },
    dt: number,
    allColliders: AABBCollider[]
  ): { impactSpeed: number } {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    if (v.honkCooldown > 0) v.honkCooldown -= safeDt;
    let wallImpactSpeed = 0;

    // 1. Decompose world velocity into vehicle-local forward & lateral components
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const rightX = -Math.cos(v.heading);
    const rightZ = Math.sin(v.heading);

    const prevFwd = v.velX * fwdX + v.velZ * fwdZ;
    let vFwd = prevFwd;
    let vLat = v.velX * rightX + v.velZ * rightZ;

    // 2. Torque curve, aero drag, braking & rolling resistance
    const topSpeed = input.boost ? v.maxSpeed * 1.18 : v.maxSpeed;
    const accelRate = input.boost ? v.accel * 1.24 : v.accel;
    const speedFrac = Math.min(1, Math.max(0, vFwd / topSpeed));
    const torqueMult = 1.26 - 0.68 * speedFrac * speedFrac;

    if (input.brake) {
      const decel = v.brakeForce * safeDt;
      if (Math.abs(vFwd) <= decel) vFwd = 0;
      else vFwd -= Math.sign(vFwd) * decel;
    } else if (input.throttle > 0) {
      if (vFwd < -0.15) vFwd = Math.min(0, vFwd + v.brakeForce * 1.1 * safeDt);
      else vFwd = Math.min(topSpeed, vFwd + accelRate * torqueMult * safeDt);
    } else if (input.throttle < 0) {
      if (vFwd > 0.2) vFwd = Math.max(0, vFwd - v.brakeForce * safeDt);
      else vFwd = Math.max(-v.reverseSpeed, vFwd - accelRate * 0.72 * safeDt);
    } else {
      const roll = 1.35 * safeDt;
      if (Math.abs(vFwd) <= roll) vFwd = 0;
      else vFwd -= Math.sign(vFwd) * roll;
    }

    // Subtle quadratic aerodynamic drag
    vFwd -= 0.0045 * vFwd * Math.abs(vFwd) * safeDt;
    if (Math.abs(vFwd) < 0.08 && input.throttle === 0) vFwd = 0;

    // 3. Speed-sensitive Ackermann wheelbase steering + drift kick
    const highSpeedLimit = THREE.MathUtils.lerp(
      v.maxSteer,
      v.maxSteer * 0.44,
      Math.min(1, Math.abs(vFwd) / 28)
    );
    const targetSteer = input.steer * highSpeedLimit;
    const steerLerpRate = input.steer === 0 ? 11.5 : 7.5;
    v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, targetSteer, Math.min(1, safeDt * steerLerpRate));

    const ackermannYaw = (vFwd / v.wheelbase) * Math.tan(v.steerAngle);
    const driftKick = input.brake && vFwd > 4.5 ? input.steer * 0.82 * Math.min(1, vFwd / 12) : 0;
    const maxYaw = v.turnRate * 1.25;
    const targetYawRate = THREE.MathUtils.clamp(ackermannYaw + driftKick, -maxYaw, maxYaw);
    v.yawRate = THREE.MathUtils.lerp(v.yawRate, targetYawRate, Math.min(1, safeDt * 12));
    const nextHeading = v.heading + v.yawRate * safeDt;

    // 4. Conserve world velocity across yaw rotation so turning induces real slip angle!
    const tmpVelX = fwdX * vFwd + rightX * vLat;
    const tmpVelZ = fwdZ * vFwd + rightZ * vLat;
    const nFwdX = Math.sin(nextHeading);
    const nFwdZ = Math.cos(nextHeading);
    const nRightX = -Math.cos(nextHeading);
    const nRightZ = Math.sin(nextHeading);

    vFwd = tmpVelX * nFwdX + tmpVelZ * nFwdZ;
    vLat = tmpVelX * nRightX + tmpVelZ * nRightZ;

    // Lateral tire grip & slip (handbrake lowers lateral grip for smooth drifts)
    const activeGrip = input.brake
      ? v.driftGrip
      : v.grip * THREE.MathUtils.lerp(1.0, 0.72, Math.min(1, Math.abs(vFwd) / 28));
    vLat *= Math.exp(-activeGrip * safeDt);
    if (Math.abs(vLat) < 0.02) vLat = 0;

    v.driftIntensity = THREE.MathUtils.clamp(
      Math.max(0, (Math.abs(vLat) - 0.8) / 3.8) +
        (input.brake && Math.abs(input.steer) > 0.2 && Math.abs(vFwd) > 6 ? 0.35 : 0),
      0,
      1
    );

    // 5. Recombine world velocity & resolve 3-point collision sliding
    let nextVelX = nFwdX * vFwd + nRightX * vLat;
    let nextVelZ = nFwdZ * vFwd + nRightZ * vLat;

    const curX = v.group.position.x;
    const curZ = v.group.position.z;
    const nextX = curX + nextVelX * safeDt;
    const nextZ = curZ + nextVelZ * safeDt;

    const fullHit = this.carHitsWorld(nextX, nextZ, nextHeading, v, allColliders);
    if (!fullHit.hit) {
      v.group.position.x = nextX;
      v.group.position.z = nextZ;
      v.heading = nextHeading;
    } else {
      const impactSpeed = Math.hypot(nextVelX, nextVelZ);
      wallImpactSpeed = impactSpeed;
      if (impactSpeed > 3.2) {
        this.sound.playCarBump(Math.min(1, impactSpeed / 14));
        v.bodyPitch = Math.min(0.085, v.bodyPitch + 0.035);
      }
      if (fullHit.hitCar && v.honkCooldown <= 0 && impactSpeed > 3) {
        this.sound.playHonk(v.heavyHorn);
        v.honkCooldown = 2.0;
      }
      const tryX = this.carHitsWorld(nextX, curZ, nextHeading, v, allColliders);
      const tryZ = this.carHitsWorld(curX, nextZ, nextHeading, v, allColliders);
      if (!tryX.hit) {
        v.group.position.x = nextX;
        nextVelZ = 0;
        nextVelX *= 0.74;
      } else if (!tryZ.hit) {
        v.group.position.z = nextZ;
        nextVelX = 0;
        nextVelZ *= 0.74;
      } else {
        nextVelX *= -0.18;
        nextVelZ *= -0.18;
        v.yawRate *= 0.2;
      }
    }

    v.velX = nextVelX;
    v.velZ = nextVelZ;
    v.curSpeed = v.velX * Math.sin(v.heading) + v.velZ * Math.cos(v.heading);

    // 6. Ground height transition & spring-damper curb bounce suspension
    let groundY = -0.12;
    const cx = v.group.position.x;
    const cz = v.group.position.z;
    for (let i = 0; i < allColliders.length; i++) {
      const c = allColliders[i];
      if (!c.active || c.maxY < -0.02 || c.maxY > 0.12) continue;
      if (cx > c.minX && cx < c.maxX && cz > c.minZ && cz < c.maxZ) {
        groundY = Math.max(groundY, c.maxY - 0.12);
      }
    }
    const prevGroundY = v.group.position.y;
    const heightDiff = groundY - prevGroundY;
    v.group.position.y = THREE.MathUtils.lerp(prevGroundY, groundY, Math.min(1, safeDt * 14));
    v.suspVel += heightDiff * v.suspStiffness * safeDt - v.suspOffset * v.suspStiffness * safeDt;
    v.suspVel *= Math.exp(-7.5 * safeDt);
    v.suspOffset = THREE.MathUtils.clamp(v.suspOffset + v.suspVel * safeDt, -0.09, 0.09);

    // Weight transfer pitch (nose UP squat on accel = -rotX, nose DOWN dive on brake = +rotX) & roll
    const longAccel = (v.curSpeed - prevFwd) / Math.max(safeDt, 0.008);
    const latG = v.curSpeed * v.yawRate;
    const targetPitch = THREE.MathUtils.clamp(-longAccel * v.pitchScale, -0.075, 0.085);
    const targetRoll = THREE.MathUtils.clamp(latG * v.rollScale, -0.11, 0.11);
    v.bodyPitch = THREE.MathUtils.lerp(v.bodyPitch, targetPitch, Math.min(1, safeDt * 9.5));
    v.bodyRoll = THREE.MathUtils.lerp(v.bodyRoll, targetRoll, Math.min(1, safeDt * 9.5));

    v.bodyPivot.rotation.set(v.bodyPitch, 0, v.bodyRoll);
    v.bodyPivot.position.y = v.suspOffset;
    v.group.rotation.y = v.heading;

    // 7. Automatic multi-gear & sawtooth RPM simulation
    const absSpd = Math.abs(v.curSpeed);
    if (v.curSpeed < -0.2) {
      v.gear = 0;
      v.rpm = THREE.MathUtils.clamp(0.22 + (absSpd / v.reverseSpeed) * 0.65, 0.2, 0.95);
    } else if (absSpd < 0.2 && input.throttle === 0) {
      v.gear = 1;
      v.rpm = 0.2;
    } else {
      const ratio = Math.min(0.999, absSpd / v.maxSpeed);
      const rawGear = 1 + Math.floor(ratio * v.gears);
      v.gear = Math.min(v.gears, Math.max(1, rawGear));
      const bandWidth = 1 / v.gears;
      const bandPos = (ratio - (v.gear - 1) * bandWidth) / bandWidth;
      v.rpm = THREE.MathUtils.clamp(0.28 + bandPos * 0.68 + (input.throttle > 0 ? 0.08 : 0), 0.2, 1.0);
    }

    // 8. Animate steering wheel, front steering wheels, and all 4 spinning wheels
    v.steeringWheelPivot.rotation.z = -v.steerAngle * 5.2;
    for (let i = 0; i < v.frontWheelPivots.length; i++) {
      v.frontWheelPivots[i].rotation.y = v.steerAngle;
    }
    const wheelDelta = (v.curSpeed / v.wheelRadius) * safeDt;
    for (let i = 0; i < v.wheelMeshes.length; i++) {
      v.wheelMeshes[i].rotation.x += wheelDelta;
    }

    // Brighten taillights when braking or reversing
    const braking = input.brake || input.throttle < 0;
    for (let i = 0; i < v.taillightMats.length; i++) {
      if (braking) v.taillightMats[i].color.setRGB(2.4, 0.22, 0.22);
      else v.taillightMats[i].color.setRGB(1.2, 0.16, 0.16);
    }

    v.group.updateMatrixWorld(true);
    return { impactSpeed: wallImpactSpeed };
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    nightFactor: number,
    isDriving = false,
    isPlayingClaw = false,
    isJailed = false
  ): void {
    // 1. Update Building Window Night Glow & Neon Storefronts
    const winEmissive = THREE.MathUtils.lerp(0.06, 1.18, nightFactor);
    for (let i = 0; i < this.buildingMats.length; i++) {
      this.buildingMats[i].emissiveIntensity = winEmissive;
    }
    const signEmissive = THREE.MathUtils.lerp(0.45, 1.25, nightFactor);
    for (let i = 0; i < this.neonSignMats.length; i++) {
      this.neonSignMats[i].emissiveIntensity = signEmissive;
    }
    const roadSignGlow = THREE.MathUtils.lerp(0.06, 0.34, nightFactor);
    for (let i = 0; i < this.roadSignMats.length; i++) {
      this.roadSignMats[i].emissiveIntensity = roadSignGlow;
    }
    const lampOpacity = THREE.MathUtils.lerp(0.1, 0.9, nightFactor);
    for (let i = 0; i < this.lampGlowSprites.length; i++) {
      (this.lampGlowSprites[i].material as THREE.SpriteMaterial).opacity = lampOpacity;
    }
    const poolOpacity = THREE.MathUtils.lerp(0.0, 0.42, nightFactor);
    for (let i = 0; i < this.lampGroundPools.length; i++) {
      this.lampGroundPools[i].opacity = poolOpacity;
    }
    const headOpacity = THREE.MathUtils.lerp(0.14, 0.85, nightFactor);
    for (let i = 0; i < this.headlightSprites.length; i++) {
      (this.headlightSprites[i].material as THREE.SpriteMaterial).opacity = headOpacity;
    }
    const beamOpacity = THREE.MathUtils.lerp(0.0, 0.45, nightFactor);
    for (let i = 0; i < this.headlightBeams.length; i++) {
      this.headlightBeams[i].opacity = beamOpacity;
    }

    // Blinking rooftop aviation beacons
    const blinkOn = Math.sin(elapsed * 3.2) > 0.2;
    for (let i = 0; i < this.beacons.length; i++) {
      this.beacons[i].color.set(blinkOn ? '#ff3636' : '#4a1010');
    }

    // 2. Traffic light phase cycling (20s cycle with 1.5s all-red clearance buffer)
    const cycle = elapsed % 20;
    const ewGreen = cycle < 8.5;
    const nsGreen = cycle >= 10.0 && cycle < 18.5;
    for (let i = 0; i < this.trafficLights.length; i++) {
      const tl = this.trafficLights[i];
      tl.ewGreen.color.set(ewGreen ? '#39f07a' : '#1d4d2c');
      tl.ewRed.color.set(ewGreen ? '#4d1919' : '#ff3838');
      tl.nsGreen.color.set(nsGreen ? '#39f07a' : '#1d4d2c');
      tl.nsRed.color.set(nsGreen ? '#4d1919' : '#ff3838');
    }

    // 3. Fountain water droplets arc animation
    for (let i = 0; i < this.fountainDrops.length; i++) {
      const d = this.fountainDrops[i];
      d.t += dt;
      if (d.t > d.life) d.t -= d.life;
      const u = d.t;
      const r = u * d.speed;
      const y = 3.55 + u * 2.5 - 3.6 * u * u;
      d.mesh.position.set(
        Math.cos(d.angle) * r,
        Math.max(0.82, y),
        55 + Math.sin(d.angle) * r
      );
    }

    // 4. Harbor Bay Water subtle shimmer + Bobbing Boats
    this.bayWaterMesh.position.y = -1.15 + Math.sin(elapsed * 1.1) * 0.08;
    for (let i = 0; i < this.boats.length; i++) {
      const b = this.boats[i];
      b.group.position.x += b.speed * dt;
      if (b.group.position.x > 175) b.group.position.x = -175;
      if (b.group.position.x < -175) b.group.position.x = 175;
      b.group.position.y = b.baseY + Math.sin(elapsed * 1.8 + b.phase) * 0.14;
      b.group.rotation.z = Math.sin(elapsed * 1.4 + b.phase) * 0.04;
    }

    // 5. Moving City Traffic (full non-overlapping spacing, red-light stopping, cross-traffic & player yield!)
    const safeDt = Math.min(dt, 0.05);
    const playerOnStreet = !isDriving && playerPos.y < 1.35;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state !== 'traffic' || !v.axis || !v.dir || v.pos === undefined || v.minPos === undefined || v.maxPos === undefined) {
        continue;
      }
      if (v.honkCooldown > 0) v.honkCooldown -= safeDt;

      let targetSpeed = v.cruiseSpeed ?? 10.5;
      let blockedHard = false;
      let brakingForPlayerOnly = false;
      let nearestClearGap = Infinity;
      let obstacleHonk = false;

      const vx = v.group.position.x;
      const vz = v.group.position.z;
      const myHalfAlong = v.length * 0.5;
      const myHalfLat = v.width * 0.5;

      // A) Brake & honk when walking player steps into the active lane (do NOT clamp nearestClearGap)
      if (playerOnStreet) {
        const lateral = v.axis === 'x' ? Math.abs(playerPos.z - vz) : Math.abs(playerPos.x - vx);
        const ahead = (v.axis === 'x' ? playerPos.x - vx : playerPos.z - vz) * v.dir;
        const bumperGap = ahead - myHalfAlong;
        if (lateral < myHalfLat + 0.65 && bumperGap > 0.2 && bumperGap < 5.6) {
          targetSpeed = 0;
          obstacleHonk = true;
          brakingForPlayerOnly = true;
        }
      }

      // B) Yield to ALL other vehicles (traffic, parked, AND player-driven!)
      for (let j = 0; j < this.vehicles.length; j++) {
        const other = this.vehicles[j];
        if (other === v) continue;
        const ox = other.group.position.x;
        const oz = other.group.position.z;
        const cosO = Math.abs(Math.cos(other.heading));
        const sinO = Math.abs(Math.sin(other.heading));
        const oHalfX = (other.length * sinO + other.width * cosO) * 0.5;
        const oHalfZ = (other.length * cosO + other.width * sinO) * 0.5;
        const otherHalfAlong = v.axis === 'x' ? oHalfX : oHalfZ;
        const otherHalfLat = v.axis === 'x' ? oHalfZ : oHalfX;

        const lateral = v.axis === 'x' ? Math.abs(oz - vz) : Math.abs(ox - vx);
        const centerAhead = (v.axis === 'x' ? ox - vx : oz - vz) * v.dir;
        if (centerAhead <= 0.1) continue;

        const bumperGap = centerAhead - (myHalfAlong + otherHalfAlong);
        if (lateral < myHalfLat + otherHalfLat + 0.25) {
          nearestClearGap = Math.min(nearestClearGap, bumperGap);
          const leadSpeed =
            other.state === 'traffic' && other.axis === v.axis && other.dir === v.dir ? other.curSpeed : 0;
          if (bumperGap <= 3.0) {
            targetSpeed = 0;
            blockedHard = true;
            if (other.state !== 'traffic') obstacleHonk = true;
          } else if (bumperGap < 14.5) {
            targetSpeed = Math.min(targetSpeed, Math.max(0, leadSpeed + (bumperGap - 3.2) * 0.95));
          }
        } else if (other.state === 'traffic' && other.axis !== v.axis && lateral < myHalfLat + otherHalfLat + 1.15) {
          // Cross-traffic intersection buffer
          if (bumperGap < 7.5 && bumperGap > -1.0) {
            targetSpeed = 0;
            blockedHard = true;
            nearestClearGap = Math.min(nearestClearGap, bumperGap);
          }
        }
      }

      // C) Obey Red Traffic Lights at signalized intersections
      const isRed = (v.axis === 'x' && !ewGreen) || (v.axis === 'z' && !nsGreen);
      if (isRed) {
        const interCenters = v.axis === 'x' ? [-31, 31] : [21, 89, 151];
        for (let k = 0; k < interCenters.length; k++) {
          const ic = interCenters[k];
          const curAxisPos = v.axis === 'x' ? vx : vz;
          const frontDist = (ic - v.dir * 10.4 - curAxisPos) * v.dir - myHalfAlong;
          if (frontDist > -0.5 && frontDist < 12.0) {
            if (frontDist <= 1.2) {
              targetSpeed = 0;
              blockedHard = true;
            } else {
              targetSpeed = Math.min(targetSpeed, frontDist * 1.1);
            }
          }
        }
      }

      // D) Asymmetric braking/acceleration + HARD non-penetration clamp
      if (targetSpeed < v.curSpeed) {
        const brakeDecel = brakingForPlayerOnly && !blockedHard ? 8.0 : 19.0;
        v.curSpeed = Math.max(targetSpeed, v.curSpeed - brakeDecel * safeDt);
      } else {
        v.curSpeed = Math.min(targetSpeed, v.curSpeed + 6.0 * safeDt);
      }

      let step = v.curSpeed * safeDt;
      if (nearestClearGap < Infinity) {
        const maxStep = Math.max(0, nearestClearGap - 1.45);
        if (step > maxStep) {
          step = maxStep;
          v.curSpeed = Math.min(v.curSpeed, maxStep / Math.max(safeDt, 0.001));
        }
      }

      v.pos += v.dir * step;

      // E) Safe wrap-around occupancy check so cars never teleport inside another car (incl. cross-street corners!)
      if ((v.dir === 1 && v.pos > v.maxPos) || (v.dir === -1 && v.pos < v.minPos)) {
        const wrapTarget = v.dir === 1 ? v.minPos : v.maxPos;
        let entryClear = true;
        for (let j = 0; j < this.vehicles.length; j++) {
          const o = this.vehicles[j];
          if (o === v) continue;
          const cosO = Math.abs(Math.cos(o.heading));
          const sinO = Math.abs(Math.sin(o.heading));
          const oHalfX = (o.length * sinO + o.width * cosO) * 0.5;
          const oHalfZ = (o.length * cosO + o.width * sinO) * 0.5;
          const oHalfAlong = v.axis === 'x' ? oHalfX : oHalfZ;
          const oHalfLat = v.axis === 'x' ? oHalfZ : oHalfX;
          const distAlong = v.axis === 'x' ? Math.abs(o.group.position.x - wrapTarget) : Math.abs(o.group.position.z - wrapTarget);
          const distLat = v.axis === 'x' ? Math.abs(o.group.position.z - vz) : Math.abs(o.group.position.x - vx);
          if (distAlong < myHalfAlong + oHalfAlong + 10.0 && distLat < myHalfLat + oHalfLat + 1.5) {
            entryClear = false;
            break;
          }
        }
        if (entryClear) {
          v.pos = wrapTarget;
        } else {
          v.pos = v.dir === 1 ? v.maxPos : v.minPos;
          v.curSpeed = 0;
          blockedHard = true;
        }
      }

      if (v.axis === 'x') {
        v.group.position.x = v.pos;
      } else {
        v.group.position.z = v.pos;
      }

      // Check car-vs-player impact (OBB footprint in lane axis)
      if (playerOnStreet) {
        const curVx = v.group.position.x;
        const curVz = v.group.position.z;
        const alongHit = (v.axis === 'x' ? playerPos.x - curVx : playerPos.z - curVz) * v.dir;
        const latSigned = v.axis === 'x' ? playerPos.z - curVz : playerPos.x - curVx;
        if (
          Math.abs(alongHit) < myHalfAlong + 0.34 &&
          Math.abs(latSigned) < myHalfLat + 0.34 &&
          Math.abs(v.curSpeed) > 1.8
        ) {
          const speedMph = Math.abs(v.curSpeed) * 2.237;
          const massMult =
            v.kind === 'bus' ? 1.45 : v.kind === 'box_truck' ? 1.35 : v.kind === 'pickup' ? 1.18 : 1.0;
          const damage = Math.min(85, Math.max(14, Math.round((speedMph * 1.15 + 6) * massMult)));
          const fwdPush = Math.min(6.5, Math.abs(v.curSpeed) * 0.48) * v.dir;
          const sideSign = latSigned === 0 ? (v.dir > 0 ? 1 : -1) : Math.sign(latSigned);
          const sidePush = sideSign * 6.2;
          const kb =
            v.axis === 'x'
              ? new THREE.Vector3(fwdPush, 3.8, sidePush)
              : new THREE.Vector3(sidePush, 3.8, fwdPush);
          v.curSpeed *= 0.22;
          if (v.honkCooldown <= 0) {
            this.sound.playHonk(v.heavyHorn);
            v.honkCooldown = 3.0;
          }
          this.callbacks.onPlayerHitByCar?.(damage, v.displayName, kb, Math.min(1, damage / 55));
        }
      }

      v.velX = Math.sin(v.heading) * v.curSpeed;
      v.velZ = Math.cos(v.heading) * v.curSpeed;

      // F) Brake taillight glow, light nose-dive pitch & gentle obstacle honk
      const braking = blockedHard || targetSpeed < v.curSpeed - 0.6 || v.curSpeed < 0.35;
      const targetTrafficPitch = braking && v.curSpeed > 0.5 ? 0.022 : 0;
      v.bodyPitch = THREE.MathUtils.lerp(v.bodyPitch, targetTrafficPitch, Math.min(1, safeDt * 7));
      v.bodyPivot.rotation.x = v.bodyPitch;

      for (let t = 0; t < v.taillightMats.length; t++) {
        if (braking) v.taillightMats[t].color.setRGB(2.4, 0.22, 0.22);
        else v.taillightMats[t].color.setRGB(1.2, 0.16, 0.16);
      }

      if (obstacleHonk && v.honkCooldown <= 0 && v.curSpeed > 2.5) {
        this.sound.playHonk(v.heavyHorn);
        v.honkCooldown = 4.5;
      }

      const wDelta = (v.curSpeed / v.wheelRadius) * safeDt;
      for (let w = 0; w < v.wheelMeshes.length; w++) {
        v.wheelMeshes[w].rotation.x += wDelta;
      }
    }

    // 6. Strolling Citizens / Pedestrians (organic wandering, curved weave, smooth turns & pauses)
    const pauseClips = ['idle_look_around', 'phone_text', 'idle_breathe'];
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];

      // Occasional natural pause to look around or check phone
      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
        if (p.pauseTimer <= 0) {
          p.setAction?.(p.walkClip);
          p.setWalkSpeed?.(p.speed);
          p.walkCooldown = 8 + Math.random() * 18;
        }
        continue;
      }

      p.walkCooldown -= dt;
      if (p.walkCooldown <= 0 && Math.random() < 0.08 * dt * 60) {
        p.pauseTimer = 1.6 + Math.random() * 3.2;
        p.setAction?.(pauseClips[Math.floor(Math.random() * pauseClips.length)]);
        continue;
      }

      const target = p.isFreeWander ? p.wanderTarget : p.waypoints[p.targetIdx];
      let tx = target.x;
      let tz = target.y;

      const rawDx = tx - p.group.position.x;
      const rawDz = tz - p.group.position.z;
      const rawDist = Math.hypot(rawDx, rawDz);

      if (rawDist < 1.35) {
        if (p.isFreeWander && p.wanderBounds) {
          const b = p.wanderBounds;
          for (let attempt = 0; attempt < 12; attempt++) {
            const rx = b.minX + Math.random() * (b.maxX - b.minX);
            const rz = b.minZ + Math.random() * (b.maxZ - b.minZ);
            if (b.avoidX !== undefined && b.avoidZ !== undefined && b.avoidR !== undefined) {
              if (Math.hypot(rx - b.avoidX, rz - b.avoidZ) < b.avoidR) continue;
            }
            p.wanderTarget.set(rx, rz);
            break;
          }
        } else {
          const len = p.waypoints.length;
          p.targetIdx = (p.targetIdx + p.dir + len) % len;
          // Slightly shift lane offset at each waypoint so nobody retraces the exact same line
          p.laneOffset = (Math.random() - 0.5) * 1.7;
        }
      }

      // Apply persistent lane offset + gentle organic dual-sine sway perpendicular to travel
      const baseLen = rawDist || 1;
      const nx = rawDx / baseLen;
      const nz = rawDz / baseLen;
      const perpX = -nz;
      const perpZ = nx;
      const weave =
        Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp +
        Math.sin(elapsed * p.swayFreq * 1.73 + p.phase * 2.1) * (p.swayAmp * 0.45);
      const offsetAmount = Math.max(-1.35, Math.min(1.35, p.laneOffset + weave));
      const fade = Math.min(1, rawDist / 3.5);
      tx += perpX * offsetAmount * fade;
      tz += perpZ * offsetAmount * fade;

      let steerX = tx - p.group.position.x;
      let steerZ = tz - p.group.position.z;

      // Soft repulsion from Central Park fountain so free-wanderers curve smoothly around it
      if (p.wanderBounds && p.wanderBounds.avoidX !== undefined && p.wanderBounds.avoidZ !== undefined && p.wanderBounds.avoidR !== undefined) {
        const fx = p.group.position.x - p.wanderBounds.avoidX;
        const fz = p.group.position.z - p.wanderBounds.avoidZ;
        const fDist = Math.hypot(fx, fz);
        const keepOut = p.wanderBounds.avoidR + 1.4;
        if (fDist > 0.01 && fDist < keepOut) {
          const push = ((keepOut - fDist) / keepOut) * 4.5;
          steerX += (fx / fDist) * push;
          steerZ += (fz / fDist) * push;
        }
      }

      const steerDist = Math.hypot(steerX, steerZ) || 1;
      const desiredYaw = Math.atan2(steerX, steerZ);
      let yawDiff = desiredYaw - p.group.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const turnRate = 3.2;
      p.group.rotation.y += Math.max(-turnRate * dt, Math.min(turnRate * dt, yawDiff));

      // Gentle human pace variation
      const paceMul = 0.88 + Math.sin(elapsed * 0.42 + p.phase) * 0.14;
      const step = p.speed * paceMul * dt;
      p.group.position.x += Math.sin(p.group.rotation.y) * step;
      p.group.position.z += Math.cos(p.group.rotation.y) * step;

      // Keep inside safe bounds for free-wanderers
      if (p.isFreeWander && p.wanderBounds) {
        const b = p.wanderBounds;
        p.group.position.x = Math.max(b.minX, Math.min(b.maxX, p.group.position.x));
        p.group.position.z = Math.max(b.minZ, Math.min(b.maxZ, p.group.position.z));
      } else if (steerDist < 0.1) {
        p.group.position.x += (steerX / steerDist) * step * 0.2;
      }

      const swing = Math.sin(elapsed * 5.2 * paceMul + p.phase) * 0.45;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.7;
      p.rightArm.rotation.x = swing * 0.7;
    }

    for (let i = 0; i < this.ambientCitizens.length; i++) {
      const c = this.ambientCitizens[i];
      const idx = Math.floor((elapsed + c.phase) / c.period) % c.cycle.length;
      c.setAction?.(c.cycle[idx]);
    }

    // 7. Walk-in Downtown Shops & Aurelia Police Precinct
    this.shops.update(dt, elapsed, playerPos, nightFactor, isDriving, isPlayingClaw);
    this.precinct.update(dt, elapsed, playerPos, nightFactor, isJailed);
  }

  public updateWater(
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizon: THREE.Color,
    zenith: THREE.Color,
    nightFactor: number
  ): void {
    if (this.bayWaterUniforms) {
      updateWaterUniforms(
        this.bayWaterUniforms,
        elapsed,
        sunDir,
        sunColor,
        horizon,
        zenith,
        nightFactor
      );
    }
  }
}
