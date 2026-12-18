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
  createHeadlightBeamTexture,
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

interface Vehicle {
  group: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  speed: number;
  curSpeed: number;
  color: string;
  honkCooldown: number;
}

interface Pedestrian {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  waypoints: THREE.Vector2[];
  targetIdx: number;
  speed: number;
  phase: number;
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
}

export class CityBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly buildingFootprints: BuildingFootprint[] = [];
  public readonly fountainCenter = new THREE.Vector3(0, 0, 55);
  public readonly shops: ShopsBuilder;

  private readonly vehicles: Vehicle[] = [];
  private readonly pedestrians: Pedestrian[] = [];
  private readonly fountainDrops: FountainDrop[] = [];
  private readonly buildingMats: THREE.MeshStandardMaterial[] = [];
  private readonly neonSignMats: THREE.MeshStandardMaterial[] = [];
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
    });

    this.buildGroundAndStreets();
    this.buildHotelPlazasAndTaxi();
    this.buildCentralPark();
    this.buildSkyscrapersAndStorefronts();
    this.buildHorizonSkyline();
    this.buildHarborfrontAndBay();
    this.buildStreetFurnitureAndLights();
    this.buildTraffic();
    this.buildPedestrians();

    this.group.add(this.shops.group);
    this.colliders.push(...this.shops.colliders);
    this.interactables.push(...this.shops.interactables);

    scene.add(this.group);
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

    for (const [x0, x1] of colRanges) {
      for (const [z0, z1] of rowRanges) {
        const w = x1 - x0;
        const d = z1 - z0;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), sidewalkMat);
        slab.position.set((x0 + x1) / 2, -0.07, (z0 + z1) / 2);
        slab.receiveShadow = true;
        this.group.add(slab);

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

        this.addSolid(x0, x1, -0.14, 0.0, z0, z1, 'marble');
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

  private buildHotelPlazasAndTaxi(): void {
    // Parked iconic yellow taxi right at the curb outside The Grand Meridian!
    const taxi = this.createCarMesh('#f2be22', true, 'taxi');
    taxi.position.set(8.8, -0.12, 15.6);
    taxi.rotation.y = Math.PI / 2;
    this.group.add(taxi);
    this.addSolid(6.5, 11.1, -0.12, 1.5, 14.5, 16.7, 'asphalt');

    const cabLines = [
      'Morning, boss! Beautiful day in Aurelia — Central Park is right across the avenue, and the Harbor Pier is straight south!',
      'Try pressing T if you want to see downtown light up at Sunset or Neon Night!',
      'Waiting on a fare from the penthouse, feel free to explore the whole city on foot!',
    ];
    let cabLineIdx = 0;
    this.interactables.push({
      id: 'parked-taxi',
      label: () => 'Chat with Waiting Cab Driver',
      position: new THREE.Vector3(8.8, 1.1, 15.6),
      radius: 3.4,
      onInteract: () => {
        this.sound.playHonk();
        this.callbacks.onShowToast('Aurelia Cab #402', cabLines[cabLineIdx % cabLines.length]);
        cabLineIdx++;
      },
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
    createBuilding(-52, 118, 18, 26, 52, 0, true, false);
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

  private createCarMesh(
    bodyHex: string,
    isTaxi: boolean,
    kind: 'sedan' | 'taxi' | 'bus'
  ): THREE.Group {
    const g = new THREE.Group();
    // Automotive clearcoat metallic paint reflecting live sky!
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyHex,
      roughness: 0.24,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#1b2838',
      roughness: 0.05,
      metalness: 0.2,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.65,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d8dee6',
      metalness: 0.95,
      roughness: 0.14,
      envMapIntensity: 1.5,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#181a1f', roughness: 0.92 });
    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.32, 1.05) });
    const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.18, 0.18) });
    const glowTex = createGlowSpriteTexture();

    const len = kind === 'bus' ? 8.8 : 4.35;
    const width = kind === 'bus' ? 2.45 : 1.96;

    // Grounded soft undercarriage contact shadow
    const carShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 1.38, len * 1.18),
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

    if (kind === 'bus') {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, 2.55, len), bodyMat);
      chassis.position.y = 1.65;
      chassis.castShadow = true;
      g.add(chassis);
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.95, len - 0.6), glassMat);
      winBand.position.y = 2.05;
      g.add(winBand);
      const bumperF = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.24, 0.18), chromeMat);
      bumperF.position.set(0, 0.56, len / 2 + 0.04);
      g.add(bumperF);
    } else {
      const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 0.68, len), bodyMat);
      lower.position.y = 0.68;
      lower.castShadow = true;
      g.add(lower);

      // Sloped windshield + tinted cabin greenhouse
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.64, len * 0.52), glassMat);
      cabin.position.set(0, 1.31, -0.15);
      g.add(cabin);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.08, len * 0.46), bodyMat);
      roof.position.set(0, 1.64, -0.15);
      g.add(roof);

      // Chrome front grille, front/rear bumpers & side mirrors
      const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.44, 0.24, 0.08), chromeMat);
      grille.position.set(0, 0.64, len / 2 + 0.02);
      g.add(grille);
      for (const bz of [-len / 2 - 0.02, len / 2 + 0.02]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.16, 0.14), chromeMat);
        bumper.position.set(0, 0.45, bz);
        g.add(bumper);
      }
      for (const mx of [-width * 0.52, width * 0.52]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.22), bodyMat);
        mirror.position.set(mx, 1.08, 0.62);
        g.add(mirror);
      }

      if (isTaxi) {
        const taxiSign = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.24, 0.3),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.2, 0.72) })
        );
        taxiSign.position.set(0, 1.8, -0.1);
        g.add(taxiSign);
      }
    }

    // Rubber tires + shiny silver alloy hubcaps
    const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 12);
    rimGeo.rotateZ(Math.PI / 2);
    const wheelZ = kind === 'bus' ? [-2.9, 2.9] : [-1.32, 1.32];
    for (const wz of wheelZ) {
      for (const wx of [-width * 0.48, width * 0.48]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.37, wz);
        g.add(w);
        const rim = new THREE.Mesh(rimGeo, chromeMat);
        rim.position.set(wx, 0.37, wz);
        g.add(rim);
      }
    }

    // Ground-projected headlight light cone at dusk/night!
    const beamMat = new THREE.MeshBasicMaterial({
      map: createHeadlightBeamTexture(),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    this.headlightBeams.push(beamMat);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 9.2), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.04, len / 2 + 4.4);
    g.add(beam);

    // Headlights (+Z front) & Taillights (-Z rear)
    for (const lx of [-width * 0.34, width * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headMat);
      hl.position.set(lx, 0.72, len / 2 + 0.02);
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
      sp.position.set(lx, 0.72, len / 2 + 0.45);
      sp.scale.set(2.0, 2.0, 1);
      g.add(sp);
      this.headlightSprites.push(sp);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), tailMat);
      tl.position.set(lx, 0.72, -len / 2 - 0.02);
      g.add(tl);
    }

    return g;
  }

  private buildTraffic(): void {
    const carColors = ['#f2be22', '#f2be22', '#2b558c', '#c93c3c', '#e6eaef', '#2f7a58', '#3c4352', '#d97a38'];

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
        const isBus = idx % 9 === 0;
        const color = isBus ? '#276ea8' : carColors[idx % carColors.length];
        const isTaxi = !isBus && color === '#f2be22';
        const kind = isBus ? 'bus' : isTaxi ? 'taxi' : 'sedan';
        const mesh = this.createCarMesh(color, isTaxi, kind);

        const pos = minPos + i * spacing + ((idx * 13) % 18);
        if (axis === 'x') {
          mesh.position.set(pos, -0.12, laneCoord);
          mesh.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          mesh.position.set(laneCoord, -0.12, pos);
          mesh.rotation.y = dir === 1 ? 0 : Math.PI;
        }
        this.group.add(mesh);

        this.vehicles.push({
          group: mesh,
          axis,
          dir,
          laneCoord,
          pos,
          minPos,
          maxPos,
          speed: (isBus ? 8.2 : 10.5 + (idx % 4) * 1.4),
          curSpeed: 10,
          color,
          honkCooldown: 0,
        });
      }
    };

    // East-West traffic along Meridian Ave (Z=21), Midtown Ave (Z=89), Harbor Blvd (Z=151), North St (Z=-27)
    spawnLane('x', 24.2, 1, -152, 152, 4, 1);
    spawnLane('x', 17.8, -1, -152, 152, 4, 5);
    spawnLane('x', 92.2, 1, -152, 152, 3, 9);
    spawnLane('x', 85.8, -1, -152, 152, 3, 13);
    spawnLane('x', 154.2, 1, -152, 152, 3, 17);
    spawnLane('x', 147.8, -1, -152, 152, 3, 21);
    spawnLane('x', -23.8, 1, -152, 152, 2, 25);

    // North-South traffic along West 1st Ave (X=-31) and East 1st Ave (X=+31)
    spawnLane('z', -34.2, 1, -98, 156, 4, 29);
    spawnLane('z', -27.8, -1, -98, 156, 3, 33);
    spawnLane('z', 27.8, 1, -98, 156, 4, 37);
    spawnLane('z', 34.2, -1, -98, 156, 3, 41);
  }

  private buildPedestrians(): void {
    const jacketColors = ['#c94c4c', '#3c6ba6', '#e0a943', '#3b8262', '#7c4c9c', '#d66b47', '#39465e', '#e3d9c6'];
    const pantsColors = ['#242b38', '#333b4a', '#4a3d33', '#233240'];
    const skinTones = ['#f0c7a4', '#d9a47c', '#9e6b48', '#e6b894'];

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

    for (let i = 0; i < 28; i++) {
      const route = routes[i % routes.length];
      const ped = new THREE.Group();

      const jacketMat = new THREE.MeshStandardMaterial({
        color: jacketColors[i % jacketColors.length],
        roughness: 0.8,
      });
      const pantsMat = new THREE.MeshStandardMaterial({
        color: pantsColors[i % pantsColors.length],
        roughness: 0.85,
      });
      const skinMat = new THREE.MeshStandardMaterial({
        color: skinTones[i % skinTones.length],
        roughness: 0.7,
      });

      const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.16);
      const leftLeg = new THREE.Mesh(legGeo, pantsMat);
      leftLeg.position.set(-0.11, 0.36, 0);
      ped.add(leftLeg);

      const rightLeg = new THREE.Mesh(legGeo, pantsMat);
      rightLeg.position.set(0.11, 0.36, 0);
      ped.add(rightLeg);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.24), jacketMat);
      torso.position.y = 1.02;
      torso.castShadow = true;
      ped.add(torso);

      const armGeo = new THREE.BoxGeometry(0.13, 0.56, 0.14);
      const leftArm = new THREE.Mesh(armGeo, jacketMat);
      leftArm.position.set(-0.29, 1.0, 0);
      ped.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, jacketMat);
      rightArm.position.set(0.29, 1.0, 0);
      ped.add(rightArm);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), skinMat);
      head.position.y = 1.52;
      ped.add(head);

      const startIdx = i % route.length;
      const nextIdx = (startIdx + 1) % route.length;
      const frac = ((i * 0.37) % 1);
      const startPt = route[startIdx].clone().lerp(route[nextIdx], frac);
      ped.position.set(startPt.x, 0.04, startPt.y);

      this.group.add(ped);
      this.pedestrians.push({
        group: ped,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        waypoints: route,
        targetIdx: nextIdx,
        speed: 1.35 + (i % 4) * 0.24,
        phase: i * 1.1,
      });
    }
  }

  public getVehiclePositions(): MinimapVehicle[] {
    return this.vehicles.map((v) => ({
      x: v.group.position.x,
      z: v.group.position.z,
      color: v.color === '#f2be22' ? '#f5c842' : '#9bb3cc',
    }));
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    nightFactor: number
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

    // 2. Traffic light phase cycling
    const phase = Math.floor(elapsed / 8) % 2;
    for (let i = 0; i < this.trafficLights.length; i++) {
      const tl = this.trafficLights[i];
      if (phase === 0) {
        tl.ewGreen.color.set('#39f07a');
        tl.ewRed.color.set('#4d1919');
        tl.nsGreen.color.set('#1d4d2c');
        tl.nsRed.color.set('#ff3838');
      } else {
        tl.ewGreen.color.set('#1d4d2c');
        tl.ewRed.color.set('#ff3838');
        tl.nsGreen.color.set('#39f07a');
        tl.nsRed.color.set('#4d1919');
      }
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

    // 5. Moving City Traffic with Player Crosswalk Yielding!
    const playerOnStreet = playerPos.y < 1.2;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.honkCooldown > 0) v.honkCooldown -= dt;

      let blocked = false;
      if (playerOnStreet) {
        const vx = v.group.position.x;
        const vz = v.group.position.z;
        if (v.axis === 'x') {
          const lateral = Math.abs(playerPos.z - vz);
          const ahead = (playerPos.x - vx) * v.dir;
          if (lateral < 2.6 && ahead > 1.2 && ahead < 10.5) {
            blocked = true;
          }
        } else {
          const lateral = Math.abs(playerPos.x - vx);
          const ahead = (playerPos.z - vz) * v.dir;
          if (lateral < 2.6 && ahead > 1.2 && ahead < 10.5) {
            blocked = true;
          }
        }
      }

      if (blocked && v.honkCooldown <= 0 && v.curSpeed > 2.5) {
        this.sound.playHonk();
        v.honkCooldown = 4.5;
      }

      const targetSpeed = blocked ? 0 : v.speed;
      v.curSpeed = THREE.MathUtils.lerp(v.curSpeed, targetSpeed, Math.min(1, dt * 6));
      v.pos += v.dir * v.curSpeed * dt;

      if (v.dir === 1 && v.pos > v.maxPos) v.pos = v.minPos;
      if (v.dir === -1 && v.pos < v.minPos) v.pos = v.maxPos;

      if (v.axis === 'x') {
        v.group.position.x = v.pos;
      } else {
        v.group.position.z = v.pos;
      }
    }

    // 6. Strolling Citizens / Pedestrians
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const target = p.waypoints[p.targetIdx];
      const dx = target.x - p.group.position.x;
      const dz = target.y - p.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.8) {
        p.targetIdx = (p.targetIdx + 1) % p.waypoints.length;
      } else {
        const step = p.speed * dt;
        p.group.position.x += (dx / dist) * step;
        p.group.position.z += (dz / dist) * step;
        p.group.rotation.y = Math.atan2(dx, dz);
      }

      const swing = Math.sin(elapsed * 5.2 + p.phase) * 0.45;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.7;
      p.rightArm.rotation.x = swing * 0.7;
    }

    // 7. Walk-in Downtown Shops (automatic sliding doors, NPCs, neon, pooled interior light)
    this.shops.update(dt, elapsed, playerPos, nightFactor);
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
