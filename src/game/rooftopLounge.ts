import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable, RampCollider } from './types';
import {
  createGlowSpriteTexture,
  createOakFloorTexture,
  createSignTexture,
} from './textures';
import {
  createRealisticWaterMaterial,
  updateWaterUniforms,
  WaterUniforms,
} from './water';
import { SoundEngine } from './audio';
import {
  createRealisticHotTubGuest,
  createRealisticStandingPerson,
  createRealisticSunbather,
  createRealisticSwimmer,
  StandingPersonHandle,
  SunbatherConfig,
  SunbatherHandle,
  type SwimwearVariant,
} from './humans';
import { getShuffledSwimwearVariants } from './rocketbox';
import { WaterslideController } from './waterslide';

export interface RooftopResult {
  colliders: AABBCollider[];
  ramps: RampCollider[];
  interactables: Interactable[];
  stringSprites: THREE.Sprite[];
  waterslide: WaterslideController;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    nightFactor: number,
    isRidingSlide?: boolean
  ) => void;
  updateWater: (
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizon: THREE.Color,
    zenith: THREE.Color,
    nightFactor: number
  ) => void;
}

export interface RooftopCallbacks {
  onSit: (eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number, message: string) => void;
  onShowToast: (speaker: string, text: string) => void;
  onStartWaterslide: () => void;
  onWaterslideSplashdown: (peakMph: number) => void;
  onWaterslideFinish: () => void;
  onGiveItem: (itemId: string) => void;
}

export function buildLuxuryRooftopLounge(
  parent: THREE.Group,
  y0: number,
  sound: SoundEngine,
  callbacks: RooftopCallbacks
): RooftopResult {
  const g = new THREE.Group();
  parent.add(g);

  const colliders: AABBCollider[] = [];
  const ramps: RampCollider[] = [];
  const interactables: Interactable[] = [];
  const stringSprites: THREE.Sprite[] = [];
  const curtainGroups: THREE.Group[] = [];
  const steamParticles: { sprite: THREE.Sprite; baseX: number; baseZ: number; phase: number; speed: number; radius: number }[] = [];
  const bubbleMeshes: { mesh: THREE.Mesh; angle: number; dist: number; phase: number }[] = [];
  const fireSprites: { sprite: THREE.Sprite; phase: number; baseScale: number }[] = [];
  const sunbathers: SunbatherHandle[] = [];
  let bartender!: StandingPersonHandle;
  let bartenderTalkTimer = 0;
  let bartenderWaveTimer = 0;
  let bartenderWasNear = false;

  const addCol = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) => {
    colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface: 'wood' });
  };

  // === MATERIALS ===
  const teakMat = new THREE.MeshStandardMaterial({
    map: createOakFloorTexture(5, 4),
    color: '#c99c72',
    roughness: 0.62,
  });
  const darkTeakMat = new THREE.MeshStandardMaterial({
    color: '#6b492e',
    roughness: 0.58,
  });
  const travertineMat = new THREE.MeshPhysicalMaterial({
    color: '#efe7d8',
    roughness: 0.42,
    clearcoat: 0.2,
    envMapIntensity: 0.9,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#dab360',
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e0e6ed',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.88 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#d46642', roughness: 0.78 });
  const linenMat = new THREE.MeshStandardMaterial({ color: '#f2ebde', roughness: 0.92, side: THREE.DoubleSide });
  const glassParapet = new THREE.MeshPhysicalMaterial({
    color: '#cbe8fa',
    transparent: true,
    opacity: 0.26,
    roughness: 0.06,
    clearcoat: 1.0,
    envMapIntensity: 1.4,
  });
  const glowTex = createGlowSpriteTexture();

  // === PERIMETER GLASS SAFETY PARAPETS & BRASS HANDRAIL ===
  const addParapet = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w, 1.28, d), glassParapet);
    glass.position.set((minX + maxX) / 2, y0 + 0.64, (minZ + maxZ) / 2);
    g.add(glass);
    addCol(minX, maxX, y0, y0 + 1.28, minZ, maxZ);

    const isEW = w >= d;
    const rw = w + 0.04;
    const rd = isEW ? d + 0.04 : d - 0.04;
    const rail = new THREE.Mesh(
      new RoundedBoxGeometry(rw, 0.075, rd, 2, 0.02),
      brassMat
    );
    rail.position.set((minX + maxX) / 2, y0 + 1.3, (minZ + maxZ) / 2);
    g.add(rail);
  };
  addParapet(-16, 16, -16, -15.78);
  addParapet(-16, 16, 9.78, 10);
  addParapet(-16, -15.78, -15.78, 9.78);
  addParapet(15.78, 16, -15.78, 9.78);

  // Subtle warm teak sun-deck planks inlay around pool & loungers
  const poolDeck = new THREE.Mesh(
    new RoundedBoxGeometry(20.6, 0.04, 20.6, 2, 0.015),
    teakMat
  );
  poolDeck.position.set(-1.2, y0 + 0.02, -3.5);
  poolDeck.receiveShadow = true;
  g.add(poolDeck);

  // === 1. LUXURY SWIMMING POOL (Beveled Travertine Coping, Ladder, Floating Ring, GLSL Water) ===
  const poolX = -3.0;
  const poolZ = -10.4;
  const poolW = 9.6;
  const poolD = 5.4;

  // Rounded travertine marble coping surround walls
  const addCoping = (cx: number, cz: number, w: number, d: number) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, 0.52, d, 4, 0.06), travertineMat);
    m.position.set(cx, y0 + 0.26, cz);
    m.receiveShadow = true;
    g.add(m);
    addCol(cx - w / 2, cx + w / 2, y0, y0 + 0.55, cz - d / 2, cz + d / 2);
  };
  addCoping(poolX, poolZ - poolD / 2 - 0.34, poolW + 1.36, 0.68);
  addCoping(poolX, poolZ + poolD / 2 + 0.34, poolW + 1.36, 0.68);
  addCoping(poolX - poolW / 2 - 0.34, poolZ, 0.68, poolD);
  addCoping(poolX + poolW / 2 + 0.34, poolZ, 0.68, poolD);

  // Interior turquoise tiled rim liner visible right above water line
  const tileMat = new THREE.MeshStandardMaterial({
    color: '#1b89a6',
    emissive: new THREE.Color('#0c4f63'),
    emissiveIntensity: 0.35,
    roughness: 0.22,
  });
  const innerRimN = new THREE.Mesh(new THREE.BoxGeometry(poolW, 0.14, 0.06), tileMat);
  innerRimN.position.set(poolX, y0 + 0.42, poolZ - poolD / 2 + 0.03);
  g.add(innerRimN);
  const innerRimS = new THREE.Mesh(new THREE.BoxGeometry(poolW, 0.14, 0.06), tileMat);
  innerRimS.position.set(poolX, y0 + 0.42, poolZ + poolD / 2 - 0.03);
  g.add(innerRimS);

  // GLSL Animated Shimmering Pool Water
  const poolWater = createRealisticWaterMaterial({
    deepColor: '#0c6c8a',
    shallowColor: '#32d8ea',
    waveScale: 0.72,
    waveStrength: 0.09,
    caustics: 0.5,
  });
  const poolWaterUniforms: WaterUniforms = poolWater.uniforms;
  const poolMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(poolW, poolD, 28, 18),
    poolWater.material
  );
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.set(poolX, y0 + 0.38, poolZ);
  g.add(poolMesh);

  // Keep player out of deep pool interior
  addCol(poolX - poolW / 2, poolX + poolW / 2, y0, y0 + 0.9, poolZ - poolD / 2, poolZ + poolD / 2);

  // Curved stainless pool ladder handrails on South edge
  for (const lx of [poolX + 2.8, poolX + 3.4]) {
    const ladderCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lx, y0 + 0.42, poolZ + poolD / 2 + 0.36),
      new THREE.Vector3(lx, y0 + 1.02, poolZ + poolD / 2 + 0.32),
      new THREE.Vector3(lx, y0 + 1.12, poolZ + poolD / 2 + 0.02),
      new THREE.Vector3(lx, y0 + 0.92, poolZ + poolD / 2 - 0.28),
      new THREE.Vector3(lx, y0 + 0.32, poolZ + poolD / 2 - 0.3),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(ladderCurve, 18, 0.028, 10, false), chromeMat));
  }

  // Cheerful floating coral pool ring gently bobbing!
  const floatRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.14, 14, 24),
    new THREE.MeshPhysicalMaterial({ color: '#ff7066', roughness: 0.28, clearcoat: 0.65 })
  );
  floatRing.rotation.x = Math.PI / 2;
  floatRing.position.set(poolX + 2.4, y0 + 0.42, poolZ - 1.35);
  g.add(floatRing);

  // === 2. BRAND-NEW LUXURY STEAMING HOT TUB / JACUZZI ===
  const htX = 5.9;
  const htZ = -10.4;
  const htR = 2.35;

  // Slatted round teakwood hot tub skirt base (open-ended so water stays visible inside!)
  const htSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(htR + 0.18, htR + 0.24, 0.84, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: '#6b492e', roughness: 0.58, side: THREE.DoubleSide })
  );
  htSkirt.position.set(htX, y0 + 0.42, htZ);
  htSkirt.castShadow = true;
  htSkirt.receiveShadow = true;
  g.add(htSkirt);

  // Curved brass accent bands encircling the hot tub
  for (const by of [0.18, 0.72]) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(htR + 0.2, 0.028, 8, 36),
      brassMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(htX, y0 + by, htZ);
    g.add(band);
  }

  // Smooth rounded travertine marble coping rim (raised cleanly above skirt top — zero z-fighting)
  const htRim = new THREE.Mesh(
    new THREE.TorusGeometry(htR - 0.06, 0.24, 14, 36),
    travertineMat
  );
  htRim.rotation.x = Math.PI / 2;
  htRim.position.set(htX, y0 + 0.92, htZ);
  g.add(htRim);

  // Step-up entry platform on South side of hot tub
  const htStep = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.44, 0.72, 4, 0.05), teakMat);
  htStep.position.set(htX, y0 + 0.22, htZ + htR + 0.34);
  g.add(htStep);

  // Warm illuminated turquoise hot-tub water (GLSL shader with strong caustics!)
  const htWater = createRealisticWaterMaterial({
    deepColor: '#148da3',
    shallowColor: '#56eef5',
    waveScale: 1.55,
    waveStrength: 0.14,
    caustics: 0.85,
  });
  const htWaterUniforms: WaterUniforms = htWater.uniforms;
  const htWaterMesh = new THREE.Mesh(
    new THREE.CircleGeometry(htR - 0.16, 32),
    htWater.material
  );
  htWaterMesh.rotation.x = -Math.PI / 2;
  htWaterMesh.position.set(htX, y0 + 0.84, htZ);
  g.add(htWaterMesh);

  // Soft warm cyan underwater LED glow halo at dusk/night
  const htGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: '#5cf0ff',
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  htGlow.position.set(htX, y0 + 1.05, htZ);
  htGlow.scale.set(5.4, 5.4, 1);
  g.add(htGlow);
  stringSprites.push(htGlow);

  // Bubbling jet foam spots encircling the water surface
  const bubbleGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: '#e8fcff',
    transparent: true,
    opacity: 0.65,
  });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const dist = 0.5 + (i % 3) * 0.52;
    const bm = new THREE.Mesh(bubbleGeo, bubbleMat);
    bm.position.set(htX + Math.cos(a) * dist, y0 + 0.85, htZ + Math.sin(a) * dist);
    g.add(bm);
    bubbleMeshes.push({ mesh: bm, angle: a, dist, phase: i * 0.7 });
  }

  // Rising warm translucent steam wisps!
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#f2faff',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    const rx = (Math.sin(i * 2.1) * 0.9);
    const rz = (Math.cos(i * 1.7) * 0.9);
    sp.position.set(htX + rx, y0 + 1.1 + (i % 4) * 0.4, htZ + rz);
    sp.scale.set(1.8, 1.8, 1);
    g.add(sp);
    steamParticles.push({
      sprite: sp,
      baseX: htX + rx,
      baseZ: htZ + rz,
      phase: i * 0.55,
      speed: 0.45 + (i % 3) * 0.12,
      radius: 0.35 + (i % 2) * 0.22,
    });
  }

  // Hot tub collision & interactive soak prompt!
  addCol(htX - htR - 0.15, htX + htR + 0.15, y0, y0 + 1.0, htZ - htR - 0.15, htZ + htR + 0.15);
  interactables.push({
    id: 'rooftop-hottub',
    label: () => 'Soak in the Steaming Hot Tub',
    position: new THREE.Vector3(htX, y0 + 1.05, htZ + htR + 0.3),
    radius: 3.1,
    onInteract: () => {
      sound.playAutoDoor();
      callbacks.onSit(
        new THREE.Vector3(htX, y0 + 1.48, htZ + 1.05),
        new THREE.Vector3(htX, y0, htZ + htR + 1.45),
        Math.PI,
        'Soaking in the warm bubbling hot tub above Aurelia City. Press SPACE or move to step out.'
      );
    },
  });

  // === 3. SCULPTED TEAK SUN LOUNGERS & REALISTIC SUNBATHERS IN BIKINIS ===
  const addLounger = (
    x: number,
    z: number,
    rotY: number,
    towelHex: string,
    includeBather?: SunbatherConfig
  ) => {
    const lg = new THREE.Group();
    lg.position.set(x, y0, z);
    lg.rotation.y = rotY;
    g.add(lg);

    // 4 Tapered Teak Legs
    for (const lx of [-0.36, 0.36]) {
      for (const lz of [-0.82, 0.82]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.32, 10), darkTeakMat);
        leg.position.set(lx, 0.16, lz);
        lg.add(leg);
      }
    }

    // Rounded teak deck frame + plush lower mattress
    const frame = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.08, 2.04, 4, 0.03), teakMat);
    frame.position.set(0, 0.34, 0);
    frame.castShadow = true;
    lg.add(frame);

    const seatPad = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.11, 1.24, 5, 0.048), cushionMat);
    seatPad.position.set(0, 0.43, 0.34);
    lg.add(seatPad);

    // Reclined hinged backrest cushion (~32° comfortable sun lounging angle!)
    const backPivot = new THREE.Group();
    backPivot.position.set(0, 0.42, -0.28);
    backPivot.rotation.x = 0.56;
    lg.add(backPivot);

    const backPad = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.1, 0.78, 5, 0.045), cushionMat);
    backPad.position.set(0, 0.03, -0.39);
    backPivot.add(backPad);

    // Rolled headrest bolster pillow
    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.56, 14), cushionMat);
    bolster.rotation.z = Math.PI / 2;
    bolster.position.set(0, 0.11, -0.64);
    backPivot.add(bolster);

    // Striped Resort Beach Towel draped neatly over lounger
    const towelMat = new THREE.MeshStandardMaterial({ color: towelHex, roughness: 0.9 });
    const towelSeat = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.025, 1.05, 3, 0.01), towelMat);
    towelSeat.position.set(0, 0.495, 0.25);
    lg.add(towelSeat);
    const towelBack = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.025, 0.56, 3, 0.01), towelMat);
    towelBack.position.set(0, 0.088, -0.34);
    backPivot.add(towelBack);

    // High-craft continuous sculpted sunbathing woman resting naturally on lounger!
    if (includeBather) {
      const bather = createRealisticSunbather(includeBather, sunbathers.length * 2.1);
      lg.add(bather.group);
      sunbathers.push(bather);
    }

    addCol(x - 0.52, x + 0.52, y0, y0 + 0.85, z - 1.02, z + 1.02);
  };

  // Shuffle all 10 requested swimsuit styles (+ bonus turquoise floral) across all 11 rooftop women
  const shuffledSuits = getShuffledSwimwearVariants();

  // Sunlit Row of 6 Loungers facing South toward the Aurelia skyline + 3 Realistic Sunbathing Women!
  addLounger(-5.8, 4.6, 0, '#2a6c7d', {
    skinHex: '#eab995',
    hairHex: '#3b2216',
    eyeHex: '#5c4228',
    lipHex: '#c85a62',
    bikiniHex: '#e84855',
    hasHat: true,
    sunglasses: 'aviator',
    pose: 0,
    swimwearVariant: shuffledSuits[0],
  });
  addLounger(-3.5, 4.6, 0, '#f2e8d5'); // Open interactive lounger!
  addLounger(-1.2, 4.6, 0, '#e09f3e', {
    skinHex: '#c98c64',
    hairHex: '#181312',
    eyeHex: '#2e211b',
    lipHex: '#a95152',
    bikiniHex: '#1ec4c7',
    hasHat: false,
    sunglasses: 'cateye',
    pose: 1,
    swimwearVariant: shuffledSuits[1],
  });
  addLounger(1.1, 4.6, 0, '#d67465');
  addLounger(3.4, 4.6, 0, '#3e8c68', {
    skinHex: '#f3caac',
    hairHex: '#cc9c4d', // Honey-blonde layered waves
    eyeHex: '#3c6e8f',
    lipHex: '#d46d75',
    bikiniHex: '#f7c948',
    hasHat: false,
    sunglasses: 'none',
    pose: 2,
    swimwearVariant: shuffledSuits[2],
  });
  addLounger(5.7, 4.6, 0, '#2b475c');

  // 2 Poolside Loungers right beside the swimming pool deck
  addLounger(-4.6, -5.2, Math.PI, '#f2e8d5');
  addLounger(-1.0, -5.2, Math.PI, '#d46642');

  // Round marble cocktail tables between lounger pairs with colorful tropical drinks!
  const drinkColors = ['#ff6b81', '#ffa502', '#2ed573'];
  [-4.65, -0.05, 4.55].forEach((tx, idx) => {
    const tblPed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.42, 14), brassMat);
    tblPed.position.set(tx, y0 + 0.21, 4.6);
    g.add(tblPed);
    const tblTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.035, 18), travertineMat);
    tblTop.position.set(tx, y0 + 0.43, 4.6);
    g.add(tblTop);

    // Tropical cocktail glass with colorful drink & straw
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.035, 0.14, 12),
      new THREE.MeshPhysicalMaterial({ color: drinkColors[idx], roughness: 0.15, transparent: true, opacity: 0.85 })
    );
    cup.position.set(tx + 0.06, y0 + 0.52, 4.55);
    g.add(cup);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6), cushionMat);
    straw.position.set(tx + 0.08, y0 + 0.6, 4.55);
    straw.rotation.z = -0.25;
    g.add(straw);
  });

  // Interactive Open Lounger
  interactables.push({
    id: 'rooftop-lounger',
    label: () => 'Relax on Rooftop Sky Lounger',
    position: new THREE.Vector3(-3.5, y0 + 0.65, 4.8),
    radius: 2.8,
    onInteract: () => {
      callbacks.onSit(
        new THREE.Vector3(-3.5, y0 + 1.25, 4.4),
        new THREE.Vector3(-3.5, y0, 2.75),
        Math.PI,
        'Soaking up the Aurelia sunshine on the Sky Lounger. Press SPACE or move to stand up.'
      );
    },
  });

  // === 4. SCALLOPED RESORT PATIO UMBRELLAS (Weighted Marble Base + Ribbed Canopy) ===
  for (const ux of [-4.65, -0.05, 4.55]) {
    const uBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.12, 18), travertineMat);
    uBase.position.set(ux, y0 + 0.06, 3.22);
    g.add(uBase);
    const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 2.95, 10), brassMat);
    uPole.position.set(ux, y0 + 1.5, 3.22);
    g.add(uPole);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.58, 12), terracottaMat);
    canopy.position.set(ux, y0 + 2.92, 3.22);
    canopy.castShadow = true;
    g.add(canopy);
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.97, 0.12, 12, 1, true), cushionMat);
    trim.position.set(ux, y0 + 2.58, 3.22);
    g.add(trim);
  }

  // === 5. LUXURY PRIVATE CABANA DAYBED (East Terrace) ===
  const cabX = 11.4;
  const cabZ = 4.2;
  const cabW = 3.2;
  const cabD = 2.8;
  for (const px of [-cabW / 2, cabW / 2]) {
    for (const pz of [-cabD / 2, cabD / 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.75, 12), brassMat);
      post.position.set(cabX + px, y0 + 1.38, cabZ + pz);
      g.add(post);
    }
  }
  const cabRoof = new THREE.Mesh(new RoundedBoxGeometry(cabW + 0.3, 0.1, cabD + 0.3, 3, 0.04), cushionMat);
  cabRoof.position.set(cabX, y0 + 2.78, cabZ);
  cabRoof.castShadow = true;
  g.add(cabRoof);
  const dayBase = new THREE.Mesh(new RoundedBoxGeometry(cabW - 0.3, 0.32, cabD - 0.3, 4, 0.06), darkTeakMat);
  dayBase.position.set(cabX, y0 + 0.24, cabZ);
  g.add(dayBase);
  const dayMattress = new THREE.Mesh(new RoundedBoxGeometry(cabW - 0.45, 0.24, cabD - 0.45, 5, 0.09), cushionMat);
  dayMattress.position.set(cabX, y0 + 0.5, cabZ);
  g.add(dayMattress);
  for (const px of [-0.75, 0, 0.75]) {
    const pil = new THREE.Mesh(
      new RoundedBoxGeometry(0.54, 0.32, 0.2, 4, 0.08),
      px === 0 ? terracottaMat : cushionMat
    );
    pil.position.set(cabX + px, y0 + 0.74, cabZ - 0.85);
    pil.rotation.x = -0.25;
    g.add(pil);
  }
  // Draped linen cabana corner curtains
  for (const side of [-1, 1]) {
    const cur = new THREE.Group();
    cur.position.set(cabX + side * (cabW / 2 - 0.12), y0 + 1.4, cabZ + cabD / 2 - 0.15);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.55, 10), linenMat);
      f.position.set(i * 0.12 - 0.12, 0, 0);
      cur.add(f);
    }
    g.add(cur);
    curtainGroups.push(cur);
  }
  addCol(cabX - cabW / 2, cabX + cabW / 2, y0, y0 + 0.9, cabZ - cabD / 2, cabZ + cabD / 2);

  // === 6. FIRE PIT LOUNGE TABLE (Center Social Zone) ===
  const fpX = 2.8;
  const fpZ = -1.6;
  const fpBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.46, 24), travertineMat);
  fpBase.position.set(fpX, y0 + 0.23, fpZ);
  g.add(fpBase);
  const fpBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.32, 0.1, 20),
    new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.6 })
  );
  fpBowl.position.set(fpX, y0 + 0.46, fpZ);
  g.add(fpBowl);
  for (let i = 0; i < 4; i++) {
    const fs = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: i % 2 === 0 ? '#ff9d3b' : '#ffd86b',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    fs.position.set(fpX + Math.sin(i * 1.6) * 0.1, y0 + 0.68 + i * 0.06, fpZ + Math.cos(i * 1.6) * 0.1);
    const sc = 0.65 - i * 0.08;
    fs.scale.set(sc, sc * 1.35, 1);
    g.add(fs);
    fireSprites.push({ sprite: fs, phase: i * 1.3, baseScale: sc });
  }
  addCol(fpX - 1.2, fpX + 1.2, y0, y0 + 0.7, fpZ - 1.2, fpZ + 1.2);

  // === 7. ROUNDED SKY BAR, BAR STOOLS, BARTENDER & DRINKS ===
  const barX = -10.2;
  const barBody = new THREE.Mesh(new RoundedBoxGeometry(2.4, 1.06, 4.4, 4, 0.08), darkTeakMat);
  barBody.position.set(barX, y0 + 0.53, 4.0);
  g.add(barBody);
  const barTop = new THREE.Mesh(new RoundedBoxGeometry(2.72, 0.08, 4.72, 4, 0.03), travertineMat);
  barTop.position.set(barX, y0 + 1.08, 4.0);
  g.add(barTop);
  addCol(barX - 1.35, barX + 1.35, y0, y0 + 1.2, 1.7, 6.3);

  // 4 Leather & Chrome Swivel Bar Stools
  for (let i = 0; i < 4; i++) {
    const sz = 2.4 + i * 1.05;
    const sx = barX + 1.85;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.74, 10), chromeMat);
    pole.position.set(sx, y0 + 0.37, sz);
    g.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.03, 16), chromeMat);
    base.position.set(sx, y0 + 0.015, sz);
    g.add(base);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16), terracottaMat);
    seat.position.set(sx, y0 + 0.76, sz);
    g.add(seat);
  }

  // Friendly Realistic Rooftop Bartender NPC behind bar
  bartender = createRealisticStandingPerson({
    gender: 'male',
    skinHex: '#d9a47c',
    hairHex: '#251a14',
    eyeHex: '#463324',
    hairStyle: 'short-part',
    topHex: '#f4f0e8',
    bottomHex: '#242a34',
    apronHex: '#28313e',
    accentHex: '#e6dfd3',
    hasStubble: true,
    sleeveStyle: 'rolled',
    shoeStyle: 'dress',
    highDetail: true,
    avatarId: 'Business_Male_06',
    idleClip: 'idle_breathe',
    priority: 1,
  });
  bartender.group.position.set(barX - 0.65, y0, 4.0);
  bartender.group.rotation.y = Math.PI / 2;
  g.add(bartender.group);

  // Bar Sign mounted on beveled brass frame
  const barSignFrame = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.76, 3.4, 3, 0.025), brassMat);
  barSignFrame.position.set(barX + 0.15, y0 + 2.48, 4.0);
  g.add(barSignFrame);
  const barSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 0.62),
    new THREE.MeshBasicMaterial({
      map: createSignTexture('SKY LOUNGE BAR', '#151b2a', '#ffe29c', '#f0c26b', 512, 100),
    })
  );
  barSign.position.set(barX + 0.2, y0 + 2.48, 4.0);
  barSign.rotation.y = Math.PI / 2;
  g.add(barSign);

  interactables.push({
    id: 'rooftop-bar',
    label: () => 'Order a Sunset Tropical Drink',
    position: new THREE.Vector3(barX + 1.5, y0 + 1.35, 4.0),
    radius: 3.3,
    onInteract: () => {
      sound.playShopBell();
      bartenderTalkTimer = 4.0;
      callbacks.onGiveItem('sunset-spritz');
    },
  });

  // === 8. EDISON STRING LIGHTS ON REAL SAGGING CABLES ===
  const wireMat = new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.7 });
  const poleCoords = [
    [-11.5, -3.4],
    [7.5, -3.4],
    [-11.5, 7.8],
    [7.5, 7.8],
  ];
  for (const [px, pz] of poleCoords) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 3.45, 10), brassMat);
    p.position.set(px, y0 + 1.72, pz);
    g.add(p);
  }
  for (const sz of [-3.4, 7.8]) {
    const wirePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const sx = THREE.MathUtils.lerp(-11.5, 7.5, t);
      const sag = Math.sin(t * Math.PI) * 0.45;
      wirePts.push(new THREE.Vector3(sx, y0 + 3.42 - sag, sz));

      if (i > 0 && i < 10) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: '#ffd98c',
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
          })
        );
        sp.position.set(sx, y0 + 3.32 - sag, sz);
        sp.scale.set(0.85, 0.85, 1);
        g.add(sp);
        stringSprites.push(sp);
      }
    }
    const wireCurve = new THREE.CatmullRomCurve3(wirePts);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 24, 0.015, 6, false), wireMat));
  }

  // === 9. HUGE TOWERING SPIRAL WATERSLIDE (MERIDIAN PLUNGE) ===
  const waterslide = new WaterslideController(y0, sound, {
    onStartRide: callbacks.onStartWaterslide,
    onSplashdown: callbacks.onWaterslideSplashdown,
    onFinishRide: callbacks.onWaterslideFinish,
    onShowToast: callbacks.onShowToast,
  });
  g.add(waterslide.group);
  colliders.push(...waterslide.colliders);
  ramps.push(...waterslide.ramps);
  interactables.push(...waterslide.interactables);

  // === 10. LIVELY ROOFTOP POOL CROWD (+14 GUESTS: 3 SWIMMERS, 3 HOT TUB, 5 WALKERS, 3 SOCIAL) ===
  const waterY = y0 + 0.38;

  // 10A. Pool Swimmers (strictly clear of waterslide splashdown lane X∈[-7.8,-3.2], Z∈[-11.4,-9.4])
  const lapSwimmer = createRealisticSwimmer({
    avatarId: 'Sports_Male_01',
    gender: 'male',
    style: 'freestyle',
    phase: 0.4,
  });
  lapSwimmer.position.set(-4.2, waterY, -8.45);
  lapSwimmer.rotation.y = Math.PI / 2;
  g.add(lapSwimmer);

  const breastSwimmer = createRealisticSwimmer({
    avatarId: 'Sports_Female_01',
    gender: 'female',
    style: 'breaststroke',
    swimwearVariant: shuffledSuits[3],
    phase: 2.1,
  });
  breastSwimmer.position.set(-1.2, waterY, -11.5);
  g.add(breastSwimmer);

  const ringFloater = createRealisticSwimmer({
    avatarId: 'Sports_Female_01',
    gender: 'female',
    style: 'ring_float',
    swimwearVariant: shuffledSuits[4],
    ringColor: '#ffd166',
    sunglasses: 'cateye',
    phase: 1.2,
  });
  ringFloater.position.set(-5.6, waterY, -12.25);
  g.add(ringFloater);

  // 10B. Steaming Hot Tub Guests (NW, NE, East arcs — South step & player soak seat stay wide open!)
  const htGuestDefs: {
    angle: number;
    avatarId: 'Sports_Male_01' | 'Sports_Female_01';
    gender: 'male' | 'female';
    swimwearVariant?: SwimwearVariant;
    pose: 0 | 1 | 2;
    drinkColor?: string;
    sunglasses?: 'aviator' | 'cateye' | 'none';
    phase: number;
  }[] = [
    {
      angle: -2.35,
      avatarId: 'Sports_Female_01',
      gender: 'female',
      swimwearVariant: shuffledSuits[5],
      pose: 0,
      phase: 0.6,
    },
    {
      angle: -0.82,
      avatarId: 'Sports_Male_01',
      gender: 'male',
      pose: 1,
      phase: 2.4,
    },
    {
      angle: 0.22,
      avatarId: 'Sports_Female_01',
      gender: 'female',
      swimwearVariant: shuffledSuits[6],
      pose: 2,
      drinkColor: '#ff6b81',
      sunglasses: 'aviator',
      phase: 4.1,
    },
  ];
  const htSeatR = 1.68;
  for (const d of htGuestDefs) {
    const guest = createRealisticHotTubGuest({
      avatarId: d.avatarId,
      gender: d.gender,
      swimwearVariant: d.swimwearVariant,
      pose: d.pose,
      drinkColor: d.drinkColor,
      sunglasses: d.sunglasses,
      phase: d.phase,
    });
    const cx = Math.cos(d.angle);
    const sz = Math.sin(d.angle);
    guest.position.set(htX + cx * htSeatR, y0, htZ + sz * htSeatR);
    guest.rotation.y = Math.atan2(-cx, -sz);
    g.add(guest);
  }

  // 10C. 5 Strolling Poolside Deck Guests (smooth curved steering & organic pauses, collision-checked)
  interface DeckWalker {
    group: THREE.Group;
    waypoints: THREE.Vector2[];
    targetIdx: number;
    dir: 1 | -1;
    speed: number;
    phase: number;
    laneOffset: number;
    swayAmp: number;
    swayFreq: number;
    pauseTimer: number;
    walkCooldown: number;
    setAction?: (a: string) => void;
    setWalkSpeed?: (mps: number) => void;
  }
  const deckWalkers: DeckWalker[] = [];

  const loopA = [
    new THREE.Vector2(-7.2, -2.0),
    new THREE.Vector2(0.4, -2.0),
    new THREE.Vector2(0.4, -6.2),
    new THREE.Vector2(9.0, -6.2),
    new THREE.Vector2(9.0, 0.5),
    new THREE.Vector2(0.4, 0.8),
    new THREE.Vector2(-7.2, 0.8),
  ];
  const loopB = [
    new THREE.Vector2(-6.9, 7.0),
    new THREE.Vector2(6.2, 7.0),
    new THREE.Vector2(8.4, 6.6),
    new THREE.Vector2(8.4, 1.3),
    new THREE.Vector2(-6.9, 1.3),
  ];
  const loopC = [
    new THREE.Vector2(-7.2, -5.8),
    new THREE.Vector2(-7.2, -1.6),
    new THREE.Vector2(-2.0, -1.6),
    new THREE.Vector2(-2.0, -3.4),
    new THREE.Vector2(-6.2, -3.4),
    new THREE.Vector2(-6.2, -5.8),
  ];

  const walkerDefs: {
    avatarId: string;
    gender: 'male' | 'female';
    route: THREE.Vector2[];
    startIdx: number;
    speed: number;
    sunglasses: 'aviator' | 'cateye' | 'none';
    swimwearVariant?: SwimwearVariant;
  }[] = [
    { avatarId: 'Sports_Male_04', gender: 'male', route: loopA, startIdx: 0, speed: 1.0, sunglasses: 'aviator' },
    { avatarId: 'Sports_Female_01', gender: 'female', route: loopA, startIdx: 3, speed: 0.94, sunglasses: 'cateye', swimwearVariant: shuffledSuits[7] },
    { avatarId: 'Male_Adult_01', gender: 'male', route: loopB, startIdx: 0, speed: 1.04, sunglasses: 'aviator' },
    { avatarId: 'Sports_Female_01', gender: 'female', route: loopB, startIdx: 2, speed: 0.92, sunglasses: 'none', swimwearVariant: shuffledSuits[8] },
    { avatarId: 'Sports_Male_01', gender: 'male', route: loopC, startIdx: 0, speed: 0.96, sunglasses: 'none' },
  ];

  for (const w of walkerDefs) {
    const person = createRealisticStandingPerson({
      gender: w.gender,
      skinHex: '#e6b894',
      hairHex: '#2b2019',
      topHex: '#3c5a78',
      bottomHex: '#222833',
      sunglasses: w.sunglasses,
      avatarId: w.avatarId,
      walkClip: 'stroll',
      swimwearVariant: w.swimwearVariant,
      priority: w.avatarId === 'Sports_Male_01' || w.avatarId === 'Sports_Female_01' ? 1 : 2,
    });
    person.setWalkSpeed?.(w.speed);
    person.setAction?.('stroll');
    const sPt = w.route[w.startIdx];
    const nextIdx = (w.startIdx + 1) % w.route.length;
    const nPt = w.route[nextIdx];
    person.group.position.set(sPt.x, y0, sPt.y);
    person.group.rotation.y = Math.atan2(nPt.x - sPt.x, nPt.y - sPt.y);
    g.add(person.group);
    deckWalkers.push({
      group: person.group,
      waypoints: w.route,
      targetIdx: nextIdx,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: w.speed,
      phase: Math.random() * Math.PI * 2,
      laneOffset: (Math.random() - 0.5) * 0.34,
      swayAmp: 0.14 + Math.random() * 0.18,
      swayFreq: 0.45 + Math.random() * 0.35,
      pauseTimer: 0,
      walkCooldown: 7 + Math.random() * 14,
      setAction: person.setAction,
      setWalkSpeed: person.setWalkSpeed,
    });
  }

  // 10D. 3 Social Sky Bar & Fire-Pit Guests
  const socialGuests: { setAction?: (a: string) => void; cycle: string[]; period: number; phase: number }[] = [];
  const socialDefs: {
    avatarId: string;
    gender: 'male' | 'female';
    x: number;
    z: number;
    rotY: number;
    cycle: string[];
    period: number;
    phase: number;
    swimwearVariant?: SwimwearVariant;
  }[] = [
    {
      avatarId: 'Sports_Female_01',
      gender: 'female',
      x: -7.75,
      z: 3.2,
      rotY: -Math.PI / 2,
      cycle: ['drink', 'talk', 'idle_look_around'],
      period: 9.0,
      phase: 0.3,
      swimwearVariant: shuffledSuits[9],
    },
    {
      avatarId: 'Male_Adult_06',
      gender: 'male',
      x: 2.4,
      z: -3.4,
      rotY: 0.25,
      cycle: ['drink', 'idle_look_around', 'phone_talk'],
      period: 10.0,
      phase: 2.1,
    },
    {
      avatarId: 'Sports_Female_01',
      gender: 'female',
      x: 4.6,
      z: -1.5,
      rotY: -Math.PI / 2,
      cycle: ['phone_text', 'drink', 'idle_breathe'],
      period: 9.5,
      phase: 4.5,
      swimwearVariant: shuffledSuits[10],
    },
  ];
  for (const s of socialDefs) {
    const p = createRealisticStandingPerson({
      gender: s.gender,
      skinHex: '#e6b894',
      hairHex: '#2b2019',
      topHex: '#4a5c6d',
      bottomHex: '#222833',
      avatarId: s.avatarId,
      idleClip: s.cycle[0],
      swimwearVariant: s.swimwearVariant,
      priority: s.avatarId === 'Sports_Female_01' ? 1 : 2,
    });
    p.group.position.set(s.x, y0, s.z);
    p.group.rotation.y = s.rotY;
    g.add(p.group);
    socialGuests.push({
      setAction: p.setAction,
      cycle: s.cycle,
      period: s.period,
      phase: s.phase,
    });
  }

  return {
    colliders,
    ramps,
    interactables,
    stringSprites,
    waterslide,
    update: (
      dt: number,
      elapsed: number,
      playerPos: THREE.Vector3,
      nightFactor: number,
      isRidingSlide = false
    ) => {
      // Gentle breeze on cabana curtains
      for (let i = 0; i < curtainGroups.length; i++) {
        curtainGroups[i].rotation.z = Math.sin(elapsed * 1.5 + i * 1.4) * 0.045;
      }

      // Subtle relaxed lifelike head movement & gentle breathing on sunbathing guests
      for (let i = 0; i < sunbathers.length; i++) {
        const sb = sunbathers[i];
        sb.headGroup.rotation.y = sb.baseHeadRotY + Math.sin(elapsed * 0.55 + sb.phase) * 0.07;
        sb.headGroup.rotation.x = sb.baseHeadRotX + Math.sin(elapsed * 0.9 + sb.phase) * 0.02;
        sb.chestBreathScaleTarget.scale.y = 1 + Math.sin(elapsed * 1.45 + sb.phase) * 0.0055;
      }
      bartender.head.rotation.y = Math.sin(elapsed * 0.85) * 0.22;
      const distBar = Math.hypot(playerPos.x - (barX + 1.2), playerPos.z - 4.0);
      const nearBar = Math.abs(playerPos.y - y0) < 2.2 && distBar < 5.5;
      if (nearBar && !bartenderWasNear) {
        bartenderWaveTimer = 2.2;
      }
      bartenderWasNear = nearBar;
      if (bartenderTalkTimer > 0) bartenderTalkTimer -= dt;
      if (bartenderWaveTimer > 0) bartenderWaveTimer -= dt;

      let barAction: string;
      if (bartenderTalkTimer > 0) {
        barAction = 'talk';
      } else if (bartenderWaveTimer > 0) {
        barAction = 'wave';
      } else if (Math.abs(playerPos.y - y0) < 2.2 && distBar < 4.2) {
        barAction = 'listen';
      } else {
        const barCycle = ['idle_breathe', 'work_table', 'idle_look_around'];
        barAction = barCycle[Math.floor((elapsed + 3.0) / 10) % barCycle.length];
      }
      bartender.setAction?.(barAction);
      const barWave = barAction === 'wave';
      const targetBarZ = barWave ? 2.4 + Math.sin(elapsed * 7.2) * 0.22 : 0;
      bartender.rightArm.rotation.z = THREE.MathUtils.lerp(
        bartender.rightArm.rotation.z,
        targetBarZ,
        Math.min(1, dt * 8)
      );

      // Empty coral float ring gently bobbing in East Bay (clear of splashdown & swimmers)
      floatRing.position.y = y0 + 0.41 + Math.sin(elapsed * 1.8) * 0.025;
      floatRing.position.x = poolX + 3.6 + Math.sin(elapsed * 0.45) * 0.34;
      floatRing.position.z = poolZ + 0.8 + Math.cos(elapsed * 0.38) * 0.24;

      // Animated Pool Swimmer 1: Freestyle back-and-forth along South Lap Lane (Z = -8.45, X ∈ [-6.2, -1.1])
      {
        const minX = -6.2;
        const maxX = -1.1;
        const halfLen = (maxX - minX) * 0.5;
        const midX = (minX + maxX) * 0.5;
        const omega = 0.62 / halfLen; // ~0.62 m/s peak
        const ph = elapsed * omega + 0.3;
        const sx = midX + Math.sin(ph) * halfLen;
        const dir = Math.cos(ph); // >0 heading +X, <0 heading -X
        lapSwimmer.position.set(sx, waterY, -8.45);
        lapSwimmer.rotation.y = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
        // Smooth U-turn turn-in at lane ends
        const absD = Math.abs(dir);
        if (absD < 0.32) {
          const turnT = (0.32 - absD) / 0.32;
          lapSwimmer.rotation.y += (dir >= 0 ? -1 : 1) * turnT * 0.9;
        }
      }

      // Animated Pool Swimmer 2: Breaststroke oval lap in NE Pool Half
      {
        const a = elapsed * 0.26 + 0.9;
        const rx = 1.9;
        const rz = 0.48;
        const cx = -1.2;
        const cz = -12.0;
        const px = cx + Math.cos(a) * rx;
        const pz = cz + Math.sin(a) * rz;
        const vx = -Math.sin(a) * rx;
        const vz = Math.cos(a) * rz;
        breastSwimmer.position.set(px, waterY, pz);
        breastSwimmer.rotation.y = Math.atan2(vx, vz);
      }

      // Animated Pool Swimmer 3: Gentle ring float drift in NW Quiet Corner (north of splashdown)
      ringFloater.position.set(
        -5.6 + Math.sin(elapsed * 0.24) * 0.28,
        waterY + Math.sin(elapsed * 1.4) * 0.015,
        -12.25 + Math.cos(elapsed * 0.19) * 0.16
      );
      ringFloater.rotation.y = 0.45 + Math.sin(elapsed * 0.16) * 0.38;

      // 5 Strolling Poolside Deck Guests (smooth curved steering, gentle sway & occasional pauses)
      const deckPauseClips = ['idle_look_around', 'idle_breathe', 'phone_text'];
      const isDeckPointClear = (px: number, pz: number): boolean => {
        // Keep safely clear of rooftop elevator shaft & stairwell footprint
        if (px > 6.2 && px < 12.0 && pz > 8.0 && pz < 15.0) return false;
        const pad = 0.24;
        for (let ci = 0; ci < colliders.length; ci++) {
          const c = colliders[ci];
          if (c.maxY <= y0 + 0.15) continue;
          if (px >= c.minX - pad && px <= c.maxX + pad && pz >= c.minZ - pad && pz <= c.maxZ + pad) {
            return false;
          }
        }
        return true;
      };

      for (let i = 0; i < deckWalkers.length; i++) {
        const w = deckWalkers[i];

        if (w.pauseTimer > 0) {
          w.pauseTimer -= dt;
          if (w.pauseTimer <= 0) {
            w.setAction?.('stroll');
            w.setWalkSpeed?.(w.speed);
            w.walkCooldown = 8 + Math.random() * 16;
          }
          continue;
        }

        w.walkCooldown -= dt;
        if (w.walkCooldown <= 0 && Math.random() < 0.06 * dt * 60) {
          w.pauseTimer = 1.4 + Math.random() * 2.8;
          w.setAction?.(deckPauseClips[Math.floor(Math.random() * deckPauseClips.length)]);
          continue;
        }

        const tgt = w.waypoints[w.targetIdx];
        const rawDx = tgt.x - w.group.position.x;
        const rawDz = tgt.y - w.group.position.z;
        const rawDist = Math.hypot(rawDx, rawDz);
        if (rawDist < 0.55) {
          const len = w.waypoints.length;
          w.targetIdx = (w.targetIdx + w.dir + len) % len;
          w.laneOffset = (Math.random() - 0.5) * 0.34;
        } else {
          const nx = rawDx / rawDist;
          const nz = rawDz / rawDist;
          const weave =
            Math.sin(elapsed * w.swayFreq + w.phase) * w.swayAmp +
            Math.sin(elapsed * w.swayFreq * 1.67 + w.phase * 1.9) * (w.swayAmp * 0.4);
          const fade = Math.min(1, rawDist / 1.8);
          const lat = Math.max(-0.32, Math.min(0.32, w.laneOffset + weave)) * fade;
          const steerX = rawDx - nz * lat;
          const steerZ = rawDz + nx * lat;
          const desiredYaw = Math.atan2(steerX, steerZ);
          let yawDiff = desiredYaw - w.group.rotation.y;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          const turnRate = 3.8;
          w.group.rotation.y += Math.max(-turnRate * dt, Math.min(turnRate * dt, yawDiff));

          const paceMul = 0.88 + Math.sin(elapsed * 0.48 + w.phase) * 0.12;
          const step = Math.min(rawDist, w.speed * paceMul * dt);
          const candX = w.group.position.x + Math.sin(w.group.rotation.y) * step;
          const candZ = w.group.position.z + Math.cos(w.group.rotation.y) * step;
          if (isDeckPointClear(candX, candZ)) {
            w.group.position.x = candX;
            w.group.position.z = candZ;
          } else {
            // Safe fallback directly toward the verified obstacle-free waypoint
            const fbX = w.group.position.x + nx * step;
            const fbZ = w.group.position.z + nz * step;
            if (isDeckPointClear(fbX, fbZ)) {
              w.group.position.x = fbX;
              w.group.position.z = fbZ;
            }
          }
        }
      }

      // 3 Social Sky Bar / Fire-Pit Guests
      for (let i = 0; i < socialGuests.length; i++) {
        const sg = socialGuests[i];
        const idx = Math.floor((elapsed + sg.phase) / sg.period) % sg.cycle.length;
        sg.setAction?.(sg.cycle[idx]);
      }

      // Hot tub bubbling rings pulsing on water
      for (let i = 0; i < bubbleMeshes.length; i++) {
        const b = bubbleMeshes[i];
        const pulse = (Math.sin(elapsed * 4.5 + b.phase) * 0.5 + 0.5);
        const s = 0.55 + pulse * 0.9;
        b.mesh.scale.set(s, 0.35, s);
      }

      // Rising warm steam wisps drifting gently skyward above the hot tub
      for (let i = 0; i < steamParticles.length; i++) {
        const st = steamParticles[i];
        const life = ((elapsed * st.speed + st.phase) % 2.4) / 2.4;
        st.sprite.position.y = y0 + 0.92 + life * 1.85;
        st.sprite.position.x = st.baseX + Math.sin(elapsed * 0.8 + st.phase) * st.radius;
        st.sprite.position.z = st.baseZ + Math.cos(elapsed * 0.7 + st.phase) * st.radius;
        const sc = 1.2 + life * 1.9;
        st.sprite.scale.set(sc, sc, 1);
        const alpha = Math.sin(life * Math.PI) * THREE.MathUtils.lerp(0.18, 0.32, nightFactor);
        (st.sprite.material as THREE.SpriteMaterial).opacity = alpha;
      }

      // Dancing warm fire pit flames
      for (let i = 0; i < fireSprites.length; i++) {
        const f = fireSprites[i];
        const flicker = 0.85 + Math.sin(elapsed * 11 + f.phase) * 0.18;
        f.sprite.scale.set(f.baseScale * flicker, f.baseScale * 1.38 * flicker, 1);
      }

      // Night string lights & hot tub LED glow boost
      const stringOpacity = THREE.MathUtils.lerp(0.32, 0.92, nightFactor);
      for (let i = 0; i < stringSprites.length; i++) {
        (stringSprites[i].material as THREE.SpriteMaterial).opacity = stringOpacity;
      }

      // Keep flowing waterslide textures & splash particles animating when not actively riding
      if (!isRidingSlide) {
        waterslide.update(dt, elapsed, { lean: 0, tuck: false }, false);
      }
    },
    updateWater: (elapsed, sunDir, sunColor, horizon, zenith, nightFactor) => {
      updateWaterUniforms(poolWaterUniforms, elapsed, sunDir, sunColor, horizon, zenith, nightFactor);
      updateWaterUniforms(htWaterUniforms, elapsed * 1.45, sunDir, sunColor, horizon, zenith, nightFactor);
    },
  };
}
