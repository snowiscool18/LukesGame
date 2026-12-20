import * as THREE from 'three';
import {
  createRocketboxHotTubSoaker,
  createRocketboxStanding,
  createRocketboxSunbather,
  createRocketboxSwimmer,
  preloadRocketboxHumans,
  setRocketboxBaseUrl,
  type SwimStyle,
  type SwimwearVariant,
  updateAllRocketboxHumans,
  waitForRocketboxHumans,
} from './rocketbox';

/**
 * Photorealistic rigged 3D human character API backed by Microsoft Rocketbox
 * 80-bone PBR avatars (2048px hero / 1024px crowd color/normal/roughness maps,
 * physical skin SSS + wet eyes + peach-fuzz sheen, 67 ARKit blendshapes,
 * 25 shared mocap animation clips, MIT License).
 */

export {
  preloadRocketboxHumans,
  setRocketboxBaseUrl,
  updateAllRocketboxHumans,
  waitForRocketboxHumans,
};

// ============================================================================
// 1. HEAD ACCESSORIES (WOVEN RAFFIA SUN HAT & DESIGNER SUNGLASSES)
// ============================================================================

let cachedStrawTex: THREE.CanvasTexture | null = null;

function createStrawTexture(): THREE.CanvasTexture {
  if (cachedStrawTex) return cachedStrawTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e0c798';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(148,110,58,0.32)' : 'rgba(255,244,218,0.25)';
    ctx.fillRect(0, y, 256, 3);
    for (let x = y % 12 === 0 ? 0 : 8; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(130,92,42,0.25)';
      ctx.fillRect(x, y, 7, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedStrawTex = tex;
  return tex;
}

/** Contoured designer sunglasses with nose pads & slim wrapped frames resting on the nose bridge */
export function addDesignerSunglasses(
  headGroup: THREE.Group,
  style: 'aviator' | 'cateye',
  isFemale: boolean
): void {
  const sg = new THREE.Group();
  const zFront = isFemale ? 0.092 : 0.098;
  const yEye = 0.002;

  const frameMat = new THREE.MeshStandardMaterial({
    color: style === 'aviator' ? '#d4b064' : '#1b1616',
    metalness: style === 'aviator' ? 0.92 : 0.35,
    roughness: style === 'aviator' ? 0.18 : 0.24,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: style === 'aviator' ? '#16202c' : '#121018',
    metalness: 0.38,
    roughness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.9,
    envMapIntensity: 1.65,
  });

  for (const side of [-1, 1] as const) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 20), lensMat);
    lens.scale.set(1.22, style === 'cateye' ? 0.76 : 0.94, 1);
    lens.position.set(side * 0.032, yEye, zFront);
    lens.rotation.y = side * 0.16;
    if (style === 'cateye') lens.rotation.z = side * 0.14;
    sg.add(lens);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0215, 0.0022, 6, 22), frameMat);
    rim.scale.set(1.22, style === 'cateye' ? 0.76 : 0.94, 1);
    rim.position.copy(lens.position);
    rim.rotation.copy(lens.rotation);
    sg.add(rim);

    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), frameMat);
    pad.scale.set(0.6, 1.35, 0.8);
    pad.position.set(side * 0.0085, yEye - 0.002, zFront - 0.006);
    sg.add(pad);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.057, yEye + 0.004, zFront - 0.007),
      new THREE.Vector3(side * 0.079, yEye + 0.003, 0.03),
      new THREE.Vector3(side * 0.08, yEye - 0.002, -0.016),
      new THREE.Vector3(side * 0.075, yEye - 0.018, -0.028),
    ]);
    sg.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.0016, 5, false), frameMat));
  }

  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.009, yEye + 0.005, zFront + 0.001),
    new THREE.Vector3(0, yEye + 0.008, zFront + 0.0035),
    new THREE.Vector3(0.009, yEye + 0.005, zFront + 0.001),
  ]);
  sg.add(new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 6, 0.0017, 5, false), frameMat));
  if (style === 'aviator') {
    const browBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.056, 6), frameMat);
    browBar.rotation.z = Math.PI / 2;
    browBar.position.set(0, yEye + 0.019, zFront + 0.001);
    sg.add(browBar);
  }
  headGroup.add(sg);
}

/** Chic organic wavy-brimmed woven raffia resort sun hat with fabric ribbon bow */
export function addWovenSunHat(headGroup: THREE.Group, ribbonHex: string): void {
  const hat = new THREE.Group();
  hat.position.set(0, 0.06, -0.01);
  hat.rotation.x = -0.1;
  hat.rotation.z = 0.04;

  const strawTex = createStrawTexture();
  const strawMat = new THREE.MeshStandardMaterial({
    map: strawTex,
    bumpMap: strawTex,
    bumpScale: 0.004,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });

  const radSegs = 40;
  const ringSegs = 16;
  const stride = radSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let ir = 0; ir <= ringSegs; ir++) {
    const t = ir / ringSegs;
    let r: number;
    let y: number;
    if (t < 0.45) {
      const k = t / 0.45;
      r = Math.sin(k * Math.PI * 0.5) * 0.104;
      y = 0.082 * Math.cos(k * Math.PI * 0.48) + 0.004;
    } else {
      const k = (t - 0.45) / 0.55;
      r = 0.104 + k * 0.132;
      y = 0.006 - k * k * 0.025;
    }

    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const th = u * Math.PI * 2;
      const brimFactor = Math.max(0, (t - 0.5) / 0.5);
      const wave =
        (Math.sin(th * 3 + 0.4) * 0.015 + Math.cos(th * 2 - 0.7) * 0.009) *
        brimFactor *
        brimFactor;
      pos.push(Math.sin(th) * r, y + wave, Math.cos(th) * r);
      uv.push(u * 2, t);
    }
  }

  for (let ir = 0; ir < ringSegs; ir++) {
    for (let j = 0; j < radSegs; j++) {
      const a = ir * stride + j;
      const b = ir * stride + j + 1;
      const c = (ir + 1) * stride + j;
      const d = (ir + 1) * stride + j + 1;
      idx.push(a, c, d);
      idx.push(a, d, b);
    }
  }

  const hatGeo = new THREE.BufferGeometry();
  hatGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hatGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  hatGeo.setIndex(idx);
  hatGeo.computeVertexNormals();

  const hatMesh = new THREE.Mesh(hatGeo, strawMat);
  hatMesh.castShadow = true;
  hat.add(hatMesh);

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonHex,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.106, 0.109, 0.022, 32, 1, true),
    ribbonMat
  );
  ribbon.position.y = 0.02;
  hat.add(ribbon);

  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.107, 0.02, 0.018);
  bowGroup.rotation.y = Math.PI / 2 - 0.15;
  for (const sgn of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0045, 6, 12), ribbonMat);
    loop.scale.set(1.3, 0.68, 0.7);
    loop.position.x = sgn * 0.016;
    bowGroup.add(loop);
  }
  bowGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), ribbonMat));
  hat.add(bowGroup);

  headGroup.add(hat);
}

const ACCESSORY_HOOKS = {
  addSunglasses: addDesignerSunglasses,
  addSunHat: addWovenSunHat,
};

// ============================================================================
// 2. PUBLIC INTERFACES & DEFAULT AVATAR MAPPING
// ============================================================================

export interface SunbatherConfig {
  skinHex: string;
  hairHex: string;
  eyeHex: string;
  lipHex: string;
  bikiniHex: string;
  hasHat: boolean;
  sunglasses: 'aviator' | 'cateye' | 'none';
  pose: 0 | 1 | 2;
  swimwearVariant?: SwimwearVariant;
}

export interface SunbatherHandle {
  group: THREE.Group;
  headGroup: THREE.Group;
  baseHeadRotY: number;
  baseHeadRotX: number;
  chestBreathScaleTarget: THREE.Object3D;
  phase: number;
}

export interface StandingPersonConfig {
  gender: 'male' | 'female';
  skinHex: string;
  hairHex: string;
  eyeHex?: string;
  lipHex?: string;
  hairStyle?: 'long-wavy' | 'bob' | 'ponytail' | 'bun' | 'short-part' | 'cropped';
  topHex: string;
  bottomHex: string;
  shoeHex?: string;
  accentHex?: string;
  apronHex?: string;
  isTuxedo?: boolean;
  hasSkirt?: boolean;
  hasStubble?: boolean;
  sleeveStyle?: 'long' | 'short' | 'rolled';
  shoeStyle?: 'dress' | 'sneaker';
  sunglasses?: 'aviator' | 'cateye' | 'none';
  heightScale?: number;
  highDetail?: boolean;
  avatarId?: string;
  idleClip?: string;
  walkClip?: string;
  priority?: 1 | 2;
  seatYOffset?: number;
  disableLookAt?: boolean;
  swimwearVariant?: SwimwearVariant;
}

export interface StandingPersonHandle {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  setAction?: (action: string) => void;
  setWalkSpeed?: (mps: number) => void;
}

const DEFAULT_FEMALE_POOL = [
  'Female_Adult_01',
  'Female_Adult_02',
  'Female_Adult_05',
  'Female_Adult_08',
  'Female_Party_01',
  'Female_Party_02',
  'Business_Female_01',
  'Business_Female_03',
];

const DEFAULT_MALE_POOL = [
  'Male_Adult_01',
  'Male_Adult_02',
  'Male_Adult_04',
  'Male_Adult_06',
  'Male_Adult_08',
  'Male_Adult_12',
  'Business_Male_02',
  'Business_Male_04',
];

let fallbackSeq = 0;

function pickDefaultAvatarId(cfg: StandingPersonConfig): string {
  if (cfg.avatarId) return cfg.avatarId;
  if (cfg.isTuxedo) return 'Business_Male_01';
  if (cfg.apronHex && cfg.gender === 'female') return 'Chef_Female_01';
  if (cfg.apronHex && cfg.gender === 'male') return 'Business_Male_06';
  const idx = fallbackSeq++;
  return cfg.gender === 'female'
    ? DEFAULT_FEMALE_POOL[idx % DEFAULT_FEMALE_POOL.length]
    : DEFAULT_MALE_POOL[idx % DEFAULT_MALE_POOL.length];
}

function isHeadlessEnv(): boolean {
  if (typeof window === 'undefined' || typeof fetch === 'undefined' || typeof document === 'undefined') {
    return true;
  }
  return !/^https?:/.test(window.location?.origin ?? '');
}

function makeHeadlessPlaceholder(colorHex: string, height = 1.72): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, Math.max(0.4, height - 0.36), 4, 8),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.75 })
  );
  m.position.y = height * 0.5;
  g.add(m);
  return g;
}

export function createRealisticSunbather(
  cfg: SunbatherConfig,
  phase = 0
): SunbatherHandle {
  const group = new THREE.Group();
  // Detached dummy handles so legacy rooftop callers don't double-rotate Rocketbox bones
  const dummyHead = new THREE.Group();
  const dummyBreath = new THREE.Group();

  if (isHeadlessEnv()) {
    const p = makeHeadlessPlaceholder(cfg.skinHex, 0.55);
    p.position.set(0, 0.45, -0.1);
    group.add(p);
  } else {
    const ctrl = createRocketboxSunbather({
      skinHex: cfg.skinHex,
      hairHex: cfg.hairHex,
      bikiniHex: cfg.bikiniHex,
      hasHat: cfg.hasHat,
      sunglasses: cfg.sunglasses,
      pose: cfg.pose,
      swimwearVariant: cfg.swimwearVariant,
      phase,
      accessories: ACCESSORY_HOOKS,
    });
    group.add(ctrl.root);
  }

  return {
    group,
    headGroup: dummyHead,
    baseHeadRotY: 0,
    baseHeadRotX: 0,
    chestBreathScaleTarget: dummyBreath,
    phase,
  };
}

export function createRealisticStandingPerson(cfg: StandingPersonConfig): StandingPersonHandle {
  const group = new THREE.Group();
  // Compatibility dummy nodes (real bones are driven via mocap AnimationMixer)
  const head = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();

  if (isHeadlessEnv()) {
    group.add(makeHeadlessPlaceholder(cfg.topHex, 1.72 * (cfg.heightScale ?? 1)));
    return {
      group,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      setAction: () => {},
      setWalkSpeed: () => {},
    };
  }

  const avatarId = pickDefaultAvatarId(cfg);
  const ctrl = createRocketboxStanding({
    avatarId,
    gender: cfg.gender,
    idleClip: cfg.idleClip ?? (cfg.walkClip ? cfg.walkClip : 'idle'),
    walkClip: cfg.walkClip,
    priority: cfg.priority ?? (cfg.highDetail ? 1 : 2),
    heightScale: cfg.heightScale,
    smileAmount: cfg.isTuxedo || cfg.apronHex ? 0.2 : 0.1,
    sunglasses: cfg.sunglasses,
    phase: fallbackSeq++ * 1.37,
    seatYOffset: cfg.seatYOffset,
    disableLookAt: cfg.disableLookAt,
    swimwearVariant: cfg.swimwearVariant,
    accessories: ACCESSORY_HOOKS,
  });
  group.add(ctrl.root);

  return {
    group,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    setAction: ctrl.setAction,
    setWalkSpeed: ctrl.setWalkSpeed,
  };
}

export type { SwimStyle, SwimwearVariant };

export interface SwimmerConfig {
  avatarId: 'Sports_Male_01' | 'Sports_Female_01';
  gender: 'male' | 'female';
  style: SwimStyle;
  swimwearVariant?: SwimwearVariant;
  ringColor?: string;
  sunglasses?: 'aviator' | 'cateye' | 'none';
  phase?: number;
}

export function createRealisticSwimmer(cfg: SwimmerConfig): THREE.Group {
  const group = new THREE.Group();
  if (isHeadlessEnv()) {
    const p = makeHeadlessPlaceholder(cfg.gender === 'female' ? '#3a86ff' : '#e0b090', 0.5);
    p.position.set(0, 0.12, 0);
    group.add(p);
    return group;
  }
  const ctrl = createRocketboxSwimmer({
    ...cfg,
    accessories: ACCESSORY_HOOKS,
  });
  group.add(ctrl.root);
  return group;
}

export interface HotTubGuestConfig {
  avatarId: 'Sports_Male_01' | 'Sports_Female_01';
  gender: 'male' | 'female';
  swimwearVariant?: SwimwearVariant;
  pose: 0 | 1 | 2;
  drinkColor?: string;
  sunglasses?: 'aviator' | 'cateye' | 'none';
  phase?: number;
}

export function createRealisticHotTubGuest(cfg: HotTubGuestConfig): THREE.Group {
  const group = new THREE.Group();
  if (isHeadlessEnv()) {
    const p = makeHeadlessPlaceholder(cfg.gender === 'female' ? '#d46b9e' : '#e0b090', 0.85);
    p.position.set(0, 0.5, 0);
    group.add(p);
    return group;
  }
  const ctrl = createRocketboxHotTubSoaker({
    ...cfg,
    accessories: ACCESSORY_HOOKS,
  });
  group.add(ctrl.root);
  return group;
}
