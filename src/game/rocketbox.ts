import * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Photorealistic rigged human loader, mocap animator, ARKit face controller,
 * sunbather texture recolorer, and analytic Biped poser for Microsoft Rocketbox
 * avatars (MIT License, ch-bas/rocketbox-threejs v0.1.5).
 */

export type RocketboxSkeleton = 'female' | 'male';

export interface RocketboxHeadAccessoryHooks {
  addSunglasses: (headAnchor: THREE.Group, style: 'aviator' | 'cateye', isFemale: boolean) => void;
  addSunHat: (headAnchor: THREE.Group, ribbonHex: string) => void;
}

export interface RocketboxStandingOpts {
  avatarId: string;
  gender: 'male' | 'female';
  idleClip?: string;
  walkClip?: string;
  priority?: 1 | 2;
  heightScale?: number;
  smileAmount?: number;
  sunglasses?: 'aviator' | 'cateye' | 'none';
  phase?: number;
  seatYOffset?: number;
  disableLookAt?: boolean;
  swimwearVariant?: SwimwearVariant;
  accessories?: RocketboxHeadAccessoryHooks;
}

export interface RocketboxSunbatherOpts {
  skinHex: string;
  hairHex: string;
  bikiniHex: string;
  hasHat: boolean;
  sunglasses: 'aviator' | 'cateye' | 'none';
  pose: 0 | 1 | 2;
  swimwearVariant?: SwimwearVariant;
  phase?: number;
  accessories: RocketboxHeadAccessoryHooks;
}

export type SwimStyle = 'freestyle' | 'breaststroke' | 'ring_float';

export interface RocketboxSwimmerOpts {
  avatarId: 'Sports_Male_01' | 'Sports_Female_01';
  gender: 'male' | 'female';
  style: SwimStyle;
  swimwearVariant?: SwimwearVariant;
  ringColor?: string;
  sunglasses?: 'aviator' | 'cateye' | 'none';
  phase?: number;
  accessories?: RocketboxHeadAccessoryHooks;
}

export interface RocketboxHotTubOpts {
  avatarId: 'Sports_Male_01' | 'Sports_Female_01';
  gender: 'male' | 'female';
  swimwearVariant?: SwimwearVariant;
  pose: 0 | 1 | 2;
  drinkColor?: string;
  sunglasses?: 'aviator' | 'cateye' | 'none';
  phase?: number;
  accessories?: RocketboxHeadAccessoryHooks;
}

export interface RocketboxStandingController {
  root: THREE.Group;
  setAction: (action: string) => void;
  setWalkSpeed: (mps: number) => void;
  setLookBias: (yaw: number) => void;
  isLoaded: () => boolean;
}

export interface RocketboxSunbatherController {
  root: THREE.Group;
  headAnchor: THREE.Group;
  isLoaded: () => boolean;
}

interface LoadedTemplate {
  scene: THREE.Group;
  skeleton: RocketboxSkeleton;
  legLength: number;
  hipHeight: number;
  bonesByKey: Map<string, string>; // boneKey -> exact GLTFLoader node name
}

interface ClipMeta {
  category: string;
  loop: boolean;
  rootMotion: 'none' | 'xy' | 'xyz';
  speed: number | null;
}

interface LoadedClipSet {
  skeleton: RocketboxSkeleton;
  hipHeight: number;
  clips: Map<string, { clip: THREE.AnimationClip; inPlace?: THREE.AnimationClip; meta: ClipMeta }>;
}

const DEFAULT_BASE_URL = '/assets/humans';
let assetBaseUrl = DEFAULT_BASE_URL;

export function setRocketboxBaseUrl(url: string): void {
  assetBaseUrl = url.replace(/\/+$/, '');
}

const PRIORITY_1_AVATARS = [
  'Business_Male_01',
  'Sports_Female_01',
  'Sports_Male_01',
  'Business_Male_06',
  'Police_Male_03',
  'Police_Male_07',
  'Chef_Female_01',
];

const HIGH_RES_AVATARS = new Set<string>(PRIORITY_1_AVATARS);

const PRIORITY_2_AVATARS = [
  'Business_Female_01',
  'Business_Female_03',
  'Business_Male_02',
  'Business_Male_04',
  'Female_Adult_01',
  'Female_Adult_02',
  'Female_Adult_05',
  'Female_Adult_08',
  'Female_Party_01',
  'Female_Party_02',
  'Male_Adult_01',
  'Male_Adult_02',
  'Male_Adult_04',
  'Male_Adult_06',
  'Male_Adult_08',
  'Male_Adult_12',
  'Sports_Male_04',
];

const FEMALE_LEG_LEN = 0.8344;
const MALE_LEG_LEN = 0.8023;
const FALLBACK_WALK_SPEED = 1.214;
const FALLBACK_STROLL_SPEED = 0.926;

function boneKey(name: string): string {
  return name.trim().replace(/[\s_]+/g, '_');
}

function isBrowserEnv(): boolean {
  if (typeof window === 'undefined' || typeof fetch === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const origin = window.location?.origin ?? '';
  return /^https?:/.test(origin) || /^https?:/.test(assetBaseUrl);
}

let sharedLoaderPromise: Promise<GLTFLoader> | null = null;
function getLoader(): Promise<GLTFLoader> {
  if (!sharedLoaderPromise) {
    sharedLoaderPromise = (async () => {
      await MeshoptDecoder.ready;
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      return loader;
    })();
  }
  return sharedLoaderPromise;
}

const templateCache = new Map<string, Promise<LoadedTemplate | null>>();
const clipSetCache = new Map<RocketboxSkeleton, Promise<LoadedClipSet | null>>();
const pendingPromises = new Set<Promise<void>>();
let preloadStarted = false;

// Priority concurrency limiter for streaming avatar GLBs without frame hitches
let activeLoads = 0;
const MAX_CONCURRENT_P2 = 3;
const p2Queue: (() => void)[] = [];

function runWithLimit(priority: 1 | 2, task: () => Promise<void>): Promise<void> {
  if (priority === 1) {
    return task();
  }
  return new Promise((resolve) => {
    const start = () => {
      activeLoads++;
      task().finally(() => {
        activeLoads--;
        const next = p2Queue.shift();
        if (next) next();
        resolve();
      });
    };
    if (activeLoads < MAX_CONCURRENT_P2) {
      start();
    } else {
      p2Queue.push(start);
    }
  });
}

function measureRig(root: THREE.Object3D): { legLength: number; hipHeight: number } {
  let result: { legLength: number; hipHeight: number } | null = null;
  root.traverse((obj) => {
    if (result) return;
    const sm = obj as THREE.SkinnedMesh;
    if (!sm.isSkinnedMesh || !sm.skeleton) return;
    const inv = (key: string) => {
      const idx = sm.skeleton.bones.findIndex((b) => boneKey(b.name) === key);
      return idx >= 0 ? sm.skeleton.boneInverses[idx] : undefined;
    };
    const pelvis = inv('Bip01_Pelvis');
    const foot = inv('Bip01_L_Foot');
    const toe = inv('Bip01_L_Toe0');
    if (!pelvis || !foot || !toe) return;
    const inPelvis = (m: THREE.Matrix4) =>
      new THREE.Vector3().setFromMatrixPosition(
        new THREE.Matrix4().copy(pelvis).multiply(new THREE.Matrix4().copy(m).invert())
      );
    const rot = new THREE.Quaternion();
    new THREE.Matrix4().copy(pelvis).invert().decompose(new THREE.Vector3(), rot, new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rot.clone().invert());
    result = {
      legLength: inPelvis(foot).length(),
      hipHeight: -inPelvis(toe).dot(up),
    };
  });
  return result ?? { legLength: MALE_LEG_LEN, hipHeight: 0.9 };
}

interface HumanShaderOpts {
  isHead: boolean;
  isHero: boolean;
}

const HUMAN_SSS_COMMON_GLSL = /* glsl */ `
#include <common>
uniform float uHumanSkinSss;
uniform float uHumanIsHead;
uniform float uHumanSkinSheen;
float computeHumanSkinMask( vec3 linearAlbedo ) {
  vec3 srgb = pow( max( linearAlbedo, vec3( 0.0001 ) ), vec3( 1.0 / 2.2 ) );
  float rg = srgb.r - srgb.g;
  float gb = srgb.g - srgb.b;
  float rb = srgb.r - srgb.b;
  float sat = rb / max( srgb.r, 0.001 );
  float warm = smoothstep( 0.015, 0.055, rg ) * smoothstep( 0.010, 0.050, gb );
  float ratio = rg / max( rb, 0.001 );
  float hueOk = smoothstep( 0.40, 0.49, ratio ) * ( 1.0 - smoothstep( 0.70, 0.82, ratio ) );
  float satOk = smoothstep( 0.09, 0.17, sat ) * ( 1.0 - smoothstep( 0.56, 0.70, sat ) );
  float lumOk = smoothstep( 0.14, 0.26, srgb.r );
  return warm * hueOk * satOk * lumOk;
}
`;

const HUMAN_DIRECT_DIFFUSE_TARGET =
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';

const HUMAN_DIRECT_DIFFUSE_SSS_GLSL = /* glsl */ `
reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
if ( uHumanSkinSss > 0.0 ) {
  float sssMask = computeHumanSkinMask( material.diffuseColor );
  if ( sssMask > 0.01 ) {
    float rawNL = dot( geometryNormal, directLight.direction );
    float sssWrap = saturate( ( rawNL + 0.38 ) / 1.38 );
    float wrapDelta = max( 0.0, sssWrap - dotNL );
    float terminator = smoothstep( -0.34, 0.16, rawNL ) * ( 1.0 - smoothstep( 0.08, 0.68, rawNL ) );
    float backRim = pow( saturate( dot( geometryViewDir, -directLight.direction ) ), 2.4 )
                  * pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 1.7 );
    vec3 dermisTint = vec3( 1.0, 0.36, 0.18 );
    reflectedLight.directDiffuse += directLight.color * material.diffuseColor * RECIPROCAL_PI
      * dermisTint * ( terminator * 0.38 + wrapDelta * 0.26 + backRim * 0.34 )
      * uHumanSkinSss * sssMask;
  }
}
`;

const HUMAN_PHYS_MOD_GLSL = /* glsl */ `
#include <lights_physical_fragment>
float rbSkinMask = computeHumanSkinMask( material.diffuseColor );
float rbEyeMask = 0.0;
float rbLipMask = 0.0;
#ifdef USE_MAP
  if ( uHumanIsHead > 0.5 ) {
    // Rocketbox standardized head UV: bottom-left eyeball island & center mouth/lip region
    rbEyeMask = step( 0.18, vMapUv.x ) * step( vMapUv.x, 0.37 ) * step( 0.82, vMapUv.y );
    rbLipMask = smoothstep( 0.43, 0.46, vMapUv.x ) * ( 1.0 - smoothstep( 0.54, 0.57, vMapUv.x ) )
              * smoothstep( 0.37, 0.39, vMapUv.y ) * ( 1.0 - smoothstep( 0.425, 0.445, vMapUv.y ) );
  }
#endif
rbSkinMask *= ( 1.0 - rbEyeMask );
#ifdef USE_CLEARCOAT
  material.clearcoat = 0.14 * rbSkinMask;
  material.clearcoatRoughness = 0.40;
  if ( rbLipMask > 0.01 ) {
    material.clearcoat = mix( material.clearcoat, 0.42, rbLipMask );
    material.clearcoatRoughness = mix( material.clearcoatRoughness, 0.22, rbLipMask );
  }
  if ( rbEyeMask > 0.5 ) {
    material.clearcoat = 0.98;
    material.clearcoatRoughness = 0.05;
    material.roughness = min( material.roughness, 0.12 );
  }
#endif
#ifdef USE_SHEEN
  material.sheenColor = vec3( 1.0, 0.84, 0.76 ) * ( uHumanSkinSheen * rbSkinMask );
#endif
`;

function applyHumanPhysicalShader(
  mat: THREE.MeshPhysicalMaterial,
  opts: HumanShaderOpts
): void {
  mat.userData.rbShaderOpts = opts;
  mat.customProgramCacheKey = () => (opts.isHead ? 'rb_phys_head_v2' : 'rb_phys_body_v2');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHumanSkinSss = { value: opts.isHero ? 1.0 : 0.85 };
    shader.uniforms.uHumanIsHead = { value: opts.isHead ? 1.0 : 0.0 };
    shader.uniforms.uHumanSkinSheen = { value: opts.isHero ? 0.34 : 0.24 };

    const src = shader.fragmentShader;
    const parsChunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    if (
      !src.includes('#include <common>') ||
      !src.includes('#include <lights_physical_pars_fragment>') ||
      !src.includes('#include <lights_physical_fragment>') ||
      !parsChunk.includes(HUMAN_DIRECT_DIFFUSE_TARGET)
    ) {
      console.warn('[Rocketbox] Shader chunk mismatch; skipping skin SSS patch for', mat.name);
      return;
    }

    const patchedPars = parsChunk.replace(
      HUMAN_DIRECT_DIFFUSE_TARGET,
      HUMAN_DIRECT_DIFFUSE_SSS_GLSL
    );
    let patched = src.replace('#include <common>', HUMAN_SSS_COMMON_GLSL);
    patched = patched.replace('#include <lights_physical_pars_fragment>', patchedPars);
    patched = patched.replace('#include <lights_physical_fragment>', HUMAN_PHYS_MOD_GLSL);
    shader.fragmentShader = patched;
  };
}

function upgradeToHumanPhysicalMaterial(
  std: THREE.MeshStandardMaterial,
  isHero: boolean
): THREE.MeshPhysicalMaterial {
  const name = std.name || '';
  const isHead = /head/i.test(name);
  const isEquip = /equp|equip|pistol|gun|metal/i.test(name);
  const aniso = isHero ? 8 : 4;

  if (std.map) std.map.anisotropy = aniso;
  if (std.normalMap) std.normalMap.anisotropy = aniso;
  if (std.roughnessMap) std.roughnessMap.anisotropy = aniso;

  const phys = new THREE.MeshPhysicalMaterial({
    name,
    color: std.color.clone(),
    map: std.map,
    normalMap: std.normalMap,
    normalScale: std.normalScale ? std.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: std.roughnessMap,
    metalnessMap: std.metalnessMap,
    aoMap: std.aoMap,
    aoMapIntensity: std.aoMapIntensity,
    emissive: std.emissive.clone(),
    emissiveMap: std.emissiveMap,
    emissiveIntensity: std.emissiveIntensity,
    roughness: std.roughness,
    metalness: std.metalness,
    side: std.side,
    vertexColors: std.vertexColors,
    alphaTest: std.alphaTest,
    transparent: std.transparent,
    opacity: std.opacity,
    depthWrite: std.depthWrite,
    ior: 1.4,
    specularIntensity: 0.85,
    envMapIntensity: isHero ? 0.82 : 0.74,
  });

  if (!isEquip) {
    phys.clearcoat = 0.01;
    phys.clearcoatRoughness = 0.40;
    phys.sheen = 1.0;
    phys.sheenRoughness = 0.64;
    // Zero fallback sheen prevents washing out dark suits/uniforms if unpatched
    phys.sheenColor = new THREE.Color('#000000');
    applyHumanPhysicalShader(phys, { isHead, isHero });
  }
  phys.needsUpdate = true;
  return phys;
}

function cloneHumanPhysicalMaterial(
  src: THREE.Material,
  newMap: THREE.Texture
): THREE.Material {
  const cloned = src.clone();
  const std = cloned as THREE.MeshStandardMaterial;
  std.map = newMap;
  if (cloned instanceof THREE.MeshPhysicalMaterial && src.userData.rbShaderOpts) {
    applyHumanPhysicalShader(cloned, src.userData.rbShaderOpts as HumanShaderOpts);
  }
  std.needsUpdate = true;
  return cloned;
}

function polishMaterials(root: THREE.Object3D, isHero: boolean): void {
  const upgraded = new Map<THREE.Material, THREE.Material>();
  const aniso = isHero ? 8 : 4;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      // KHR_mesh_quantization & bone motion shift vertices away from static bind bounds
      mesh.frustumCulled = false;
    }

    const convert = (m: THREE.Material): THREE.Material => {
      if (!m) return m;
      const existing = upgraded.get(m);
      if (existing) return existing;
      const std = m as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) return m;

      const isHairOrOpacity =
        std.transparent || /opacity|hair|lash|glass/i.test(std.name || '');

      if (isHairOrOpacity && /glass/i.test(std.name || '')) {
        std.envMapIntensity = 1.4;
        std.side = THREE.DoubleSide;
        std.needsUpdate = true;
        upgraded.set(m, std);
        return std;
      }
      if (isHairOrOpacity) {
        // Crisp alpha cutout avoids back-to-front hair-card sorting glitches
        std.side = THREE.DoubleSide;
        std.alphaTest = Math.max(std.alphaTest || 0, 0.36);
        std.transparent = false;
        std.depthWrite = true;
        std.roughness = Math.max(std.roughness ?? 0.65, 0.68);
        std.metalness = 0.0;
        std.envMapIntensity = 0.55;
        if (std.map) std.map.anisotropy = aniso;
        std.needsUpdate = true;
        upgraded.set(m, std);
        return std;
      }
      const phys = upgradeToHumanPhysicalMaterial(std, isHero);
      upgraded.set(m, phys);
      return phys;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convert);
    } else if (mesh.material) {
      mesh.material = convert(mesh.material);
    }
  });
}

function loadAvatarTemplate(avatarId: string, priority: 1 | 2 = 2): Promise<LoadedTemplate | null> {
  if (!isBrowserEnv()) return Promise.resolve(null);
  const existing = templateCache.get(avatarId);
  if (existing) return existing;

  const isHero = HIGH_RES_AVATARS.has(avatarId);
  const tier = isHero ? 'high' : 'mid';

  const p = (async (): Promise<LoadedTemplate | null> => {
    try {
      const loader = await getLoader();
      let gltf: GLTF | null = null;
      await runWithLimit(priority, async () => {
        gltf = await loader.loadAsync(`${assetBaseUrl}/${encodeURIComponent(avatarId)}.${tier}.glb`);
      });
      if (!gltf) return null;
      const scene = (gltf as GLTF).scene;
      polishMaterials(scene, isHero);

      const bonesByKey = new Map<string, string>();
      scene.traverse((o) => {
        if (o.name) {
          const key = boneKey(o.name);
          if (!bonesByKey.has(key)) bonesByKey.set(key, o.name);
        }
      });

      const { legLength, hipHeight } = measureRig(scene);
      const skeleton: RocketboxSkeleton =
        Math.abs(legLength - FEMALE_LEG_LEN) < Math.abs(legLength - MALE_LEG_LEN)
          ? 'female'
          : 'male';

      return { scene, skeleton, legLength, hipHeight, bonesByKey };
    } catch (err) {
      console.warn(`[Rocketbox] Failed to load avatar ${avatarId}:`, err);
      return null;
    }
  })();

  templateCache.set(avatarId, p);
  return p;
}

function extractClipExtras(gltf: GLTF): Map<string, ClipMeta> {
  const out = new Map<string, ClipMeta>();
  const stored = gltf.parser?.json?.animations as
    | { name?: string; extras?: Partial<ClipMeta> }[]
    | undefined;
  gltf.animations.forEach((clip, idx) => {
    const u = (clip as { userData?: Partial<ClipMeta> }).userData;
    const raw =
      u && typeof u.category === 'string'
        ? u
        : stored?.[idx]?.name === clip.name
          ? stored[idx]?.extras
          : stored?.find((s) => s.name === clip.name)?.extras;
    out.set(clip.name, {
      category: typeof raw?.category === 'string' ? raw.category : 'idle',
      loop: raw?.loop !== false,
      rootMotion:
        raw?.rootMotion === 'xy' || raw?.rootMotion === 'xyz' ? raw.rootMotion : 'none',
      speed: typeof raw?.speed === 'number' ? raw.speed : null,
    });
  });
  return out;
}

function loadClipSet(skeleton: RocketboxSkeleton): Promise<LoadedClipSet | null> {
  if (!isBrowserEnv()) return Promise.resolve(null);
  const existing = clipSetCache.get(skeleton);
  if (existing) return existing;

  const p = (async (): Promise<LoadedClipSet | null> => {
    try {
      const loader = await getLoader();
      const gltf = await loader.loadAsync(`${assetBaseUrl}/rocketbox-anims-${skeleton}.glb`);
      const extras = extractClipExtras(gltf);
      const userData = gltf.scene.userData as { rocketbox?: { restPelvisHeight?: number } };
      let hipHeight =
        typeof userData?.rocketbox?.restPelvisHeight === 'number'
          ? userData.rocketbox.restPelvisHeight
          : 0.9;
      if (!hipHeight) {
        gltf.scene.traverse((o) => {
          if (boneKey(o.name) === 'Bip01_Pelvis') hipHeight = o.position.y;
        });
      }

      const clips = new Map<
        string,
        { clip: THREE.AnimationClip; inPlace?: THREE.AnimationClip; meta: ClipMeta }
      >();
      for (const clip of gltf.animations) {
        const meta = extras.get(clip.name) ?? {
          category: 'idle',
          loop: true,
          rootMotion: 'none' as const,
          speed: null,
        };
        clips.set(clip.name, { clip, meta });
      }
      return { skeleton, hipHeight, clips };
    } catch (err) {
      console.warn(`[Rocketbox] Failed to load ${skeleton} clips:`, err);
      return null;
    }
  })();

  clipSetCache.set(skeleton, p);
  return p;
}

/** Pre-streams hero avatars + shared clips immediately, then secondary crowds at low concurrency */
export function preloadRocketboxHumans(): void {
  if (!isBrowserEnv() || preloadStarted) return;
  preloadStarted = true;
  loadClipSet('male');
  loadClipSet('female');
  for (const id of PRIORITY_1_AVATARS) {
    loadAvatarTemplate(id, 1);
  }
  for (const id of PRIORITY_2_AVATARS) {
    loadAvatarTemplate(id, 2);
  }
}

export async function waitForRocketboxHumans(): Promise<void> {
  while (pendingPromises.size > 0) {
    await Promise.allSettled([...pendingPromises]);
  }
}

// ============================================================================
// CLIP BINDING & IN-PLACE LOCOMOTION
// ============================================================================

const boundClipCache = new WeakMap<THREE.AnimationClip, Map<string, THREE.AnimationClip>>();

function bindClipToAvatar(
  clip: THREE.AnimationClip,
  bonesByKey: Map<string, string>,
  hipScale: number,
  inPlace: boolean
): THREE.AnimationClip {
  const cacheKey = `${inPlace ? 'ip' : 'rm'}:${hipScale.toFixed(3)}:${bonesByKey.size}`;
  let perClip = boundClipCache.get(clip);
  if (!perClip) {
    perClip = new Map();
    boundClipCache.set(clip, perClip);
  }
  const hit = perClip.get(cacheKey);
  if (hit) return hit;

  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const key = boneKey(parsed.nodeName);
    const targetName = bonesByKey.get(key);
    if (!targetName) {
      // Morph target tracks bind to mesh names (e.g. f001_head) — keep them intact
      if (parsed.propertyName === 'morphTargetInfluences') {
        tracks.push(track);
      }
      continue;
    }

    const isPosition = parsed.propertyName === 'position';
    if (isPosition && key !== 'Bip01_Pelvis' && key !== 'Bip01') {
      // Preserve this avatar's own bone proportions (rootPositionOnly)
      continue;
    }

    const newName = `${targetName}.${parsed.propertyName}`;
    if (isPosition) {
      const vals = Float32Array.from(track.values);
      if (inPlace && vals.length >= 3) {
        const x0 = vals[0];
        const z0 = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = x0 * hipScale;
          vals[i + 1] = vals[i + 1] * hipScale;
          vals[i + 2] = z0 * hipScale;
        }
      } else {
        for (let i = 0; i < vals.length; i++) {
          vals[i] *= hipScale;
        }
      }
      tracks.push(new THREE.VectorKeyframeTrack(newName, Float32Array.from(track.times), vals));
    } else if (parsed.propertyName === 'quaternion') {
      tracks.push(
        new THREE.QuaternionKeyframeTrack(
          newName,
          Float32Array.from(track.times),
          Float32Array.from(track.values)
        )
      );
    } else {
      const cloned = track.clone();
      cloned.name = newName;
      tracks.push(cloned);
    }
  }

  const bound = new THREE.AnimationClip(
    `${clip.name}_${inPlace ? 'ip' : 'rm'}`,
    clip.duration,
    tracks,
    clip.blendMode
  );
  perClip.set(cacheKey, bound);
  return bound;
}

// ============================================================================
// HEAD ACCESSORY MOUNTING (CONVERTS BIPED HEAD FRAME TO STANDARD +X RIGHT / +Y UP / +Z FWD)
// ============================================================================

function attachHeadAnchor(headBone: THREE.Object3D, isFemale: boolean): THREE.Group {
  const anchor = new THREE.Group();
  // Measured on Rocketbox Biped rig:
  //   Bone +X = UP (top of skull), Bone +Y = FORWARD (face), Bone +Z = LEFT (+X_char)
  // Proper right-handed character frame (det = +1): +X = LEFT (+BoneZ), +Y = UP (+BoneX), +Z = FORWARD (+BoneY)
  const basis = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0)
  );
  anchor.quaternion.setFromRotationMatrix(basis);
  // Offset up from base-of-skull pivot to eye/bridge level
  anchor.position.set(isFemale ? 0.088 : 0.094, isFemale ? 0.012 : 0.015, 0);
  headBone.add(anchor);
  return anchor;
}

// ============================================================================
// SUNBATHER PHOTOREALISTIC TEXTURE RECOLORING (PRESERVES 1024px FOLDS & FLOWERS)
// ============================================================================

export type SwimwearVariant = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type SwimwearPattern =
  | 'floral'
  | 'solid'
  | 'stripes'
  | 'polka_dot'
  | 'gingham'
  | 'leopard'
  | 'ombre'
  | 'palm'
  | 'color_block'
  | 'metallic';

export type SwimwearCut = 'classic' | 'high_cut' | 'cheeky' | 'tie_side';

interface SunbatherStylePreset {
  name: string;
  pattern: SwimwearPattern;
  cut: SwimwearCut;
  bikiniTargetHue: number; // degrees (used for floral hue-shift)
  bikiniSatMul: number;
  bikiniValMul: number;
  solidRgb?: [number, number, number];
  skinMul: [number, number, number];
  hairMul: [number, number, number]; // [1,1,1] keeps original honey-blonde
  recolorHair: boolean;
}

const SUNBATHER_PRESETS: Record<SwimwearVariant, SunbatherStylePreset> = {
  0: {
    name: 'Classic Hibiscus Floral',
    pattern: 'floral',
    cut: 'classic',
    bikiniTargetHue: 356,
    bikiniSatMul: 1.06,
    bikiniValMul: 1.08,
    skinMul: [0.97, 0.91, 0.84],
    hairMul: [0.42, 0.30, 0.23],
    recolorHair: true,
  },
  1: {
    name: 'Sleek Solid Minimalist',
    pattern: 'solid',
    cut: 'cheeky',
    bikiniTargetHue: 0,
    bikiniSatMul: 0,
    bikiniValMul: 1,
    solidRgb: [28, 30, 35], // Matte jet-black
    skinMul: [0.95, 0.88, 0.81],
    hairMul: [0.22, 0.17, 0.14],
    recolorHair: true,
  },
  2: {
    name: 'Nautical Cabana Stripes',
    pattern: 'stripes',
    cut: 'high_cut',
    bikiniTargetHue: 220,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [1, 1, 1],
    hairMul: [1, 1, 1],
    recolorHair: false,
  },
  3: {
    name: 'Retro Polka Dot',
    pattern: 'polka_dot',
    cut: 'tie_side',
    bikiniTargetHue: 354,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [0.93, 0.85, 0.77],
    hairMul: [0.26, 0.19, 0.15],
    recolorHair: true,
  },
  4: {
    name: 'Coastal Gingham Check',
    pattern: 'gingham',
    cut: 'classic',
    bikiniTargetHue: 208,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [0.98, 0.93, 0.88],
    hairMul: [0.62, 0.30, 0.18],
    recolorHair: true,
  },
  5: {
    name: 'Safari Leopard Print',
    pattern: 'leopard',
    cut: 'cheeky',
    bikiniTargetHue: 32,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [0.86, 0.75, 0.65],
    hairMul: [0.18, 0.14, 0.12],
    recolorHair: true,
  },
  6: {
    name: 'Sunset Ombré',
    pattern: 'ombre',
    cut: 'high_cut',
    bikiniTargetHue: 24,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [1, 1, 1],
    hairMul: [1, 1, 1],
    recolorHair: false,
  },
  7: {
    name: 'Tropical Palm Leaf',
    pattern: 'palm',
    cut: 'cheeky',
    bikiniTargetHue: 158,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [0.88, 0.77, 0.67],
    hairMul: [0.20, 0.15, 0.13],
    recolorHair: true,
  },
  8: {
    name: 'Color-Block Sporty',
    pattern: 'color_block',
    cut: 'high_cut',
    bikiniTargetHue: 218,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [1, 1, 1],
    hairMul: [1, 1, 1],
    recolorHair: false,
  },
  9: {
    name: 'Shimmer Metallic Luxe',
    pattern: 'metallic',
    cut: 'tie_side',
    bikiniTargetHue: 38,
    bikiniSatMul: 1,
    bikiniValMul: 1,
    skinMul: [0.84, 0.73, 0.63],
    hairMul: [0.38, 0.26, 0.20],
    recolorHair: true,
  },
  10: {
    name: 'Tropical Turquoise Floral',
    pattern: 'floral',
    cut: 'cheeky',
    bikiniTargetHue: 182,
    bikiniSatMul: 1.05,
    bikiniValMul: 1.12,
    skinMul: [0.92, 0.84, 0.75],
    hairMul: [0.54, 0.25, 0.16],
    recolorHair: true,
  },
};

export const SWIMWEAR_VARIANT_COUNT = 11;

export function getShuffledSwimwearVariants(): SwimwearVariant[] {
  const arr: SwimwearVariant[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const patternTileCache = new Map<SwimwearPattern, { data: Uint8ClampedArray; size: number }>();

function getPatternTile(pattern: SwimwearPattern): { data: Uint8ClampedArray; size: number } | null {
  if (pattern === 'floral' || pattern === 'solid' || pattern === 'ombre' || pattern === 'color_block' || pattern === 'metallic') {
    return null;
  }
  const existing = patternTileCache.get(pattern);
  if (existing) return existing;

  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  if (pattern === 'stripes') {
    // Crisp navy & white nautical cabana stripes (16 px period)
    ctx.fillStyle = '#f5f7fa';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#182b4d';
    for (let y = 0; y < size; y += 16) {
      ctx.fillRect(0, y, size, 8);
    }
  } else if (pattern === 'polka_dot') {
    // Cherry-red retro polka dots (staggered crisp white dots)
    ctx.fillStyle = '#cf2436';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f9f9fb';
    const step = 16;
    for (let row = 0; row < size / step + 1; row++) {
      const cy = row * step + step * 0.5;
      const offsetX = row % 2 === 1 ? step * 0.5 : 0;
      for (let col = -1; col < size / step + 2; col++) {
        const cx = col * step + offsetX;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'gingham') {
    // Coastal pastel sky-blue & white woven gingham check (16 px period)
    ctx.fillStyle = '#f7fafd';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(116, 174, 224, 0.55)';
    for (let x = 0; x < size; x += 16) {
      ctx.fillRect(x, 0, 8, size);
    }
    for (let y = 0; y < size; y += 16) {
      ctx.fillRect(0, y, size, 8);
    }
  } else if (pattern === 'leopard') {
    // Warm caramel, tan, and espresso leopard rosettes (seamless tiling)
    ctx.fillStyle = '#c89560';
    ctx.fillRect(0, 0, size, size);
    const spots: [number, number, number, number][] = [
      [14, 16, 7.2, 0.4], [46, 12, 6.2, 1.9], [80, 20, 7.8, 2.7], [112, 14, 6.5, 0.8],
      [30, 40, 7.5, 1.2], [64, 44, 6.6, 2.4], [98, 42, 7.2, 0.3], [6, 56, 5.8, 1.6],
      [20, 74, 6.8, 2.9], [52, 70, 7.9, 0.7], [86, 76, 6.4, 1.5], [116, 68, 7.0, 2.1],
      [36, 100, 7.4, 0.5], [70, 104, 6.7, 1.8], [104, 100, 7.6, 2.6], [10, 114, 6.2, 1.0],
      [54, 122, 5.6, 0.2], [88, 120, 6.0, 2.2], [122, 118, 5.8, 1.3],
    ];
    for (const [cx, cy, r, ang] of spots) {
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const x = cx + ox;
          const y = cy + oy;
          if (x < -16 || x > size + 16 || y < -16 || y > size + 16) continue;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.fillStyle = '#e0ab70';
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.78, r * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#2b1a10';
          ctx.lineWidth = r * 0.42;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.76, 0.25, 2.45);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.76, 3.05, 5.65);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.fillStyle = '#2b1a10';
    const specks: [number, number, number][] = [
      [30, 22, 2.0], [64, 26, 1.8], [96, 16, 2.1], [14, 42, 1.7], [48, 54, 2.2],
      [82, 56, 1.9], [116, 46, 1.8], [34, 80, 2.0], [72, 86, 1.7], [102, 82, 2.1],
      [20, 98, 1.9], [52, 108, 1.8], [86, 106, 2.0], [118, 92, 1.7],
    ];
    for (const [sx, sy, sr] of specks) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'palm') {
    // Deep emerald green with crisp cream monstera / palm leaf silhouettes
    ctx.fillStyle = '#145c44';
    ctx.fillRect(0, 0, size, size);
    const drawLeaf = (cx: number, cy: number, s: number, ang: number) => {
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const x = cx + ox;
          const y = cy + oy;
          if (x < -40 || x > size + 40 || y < -40 || y > size + 40) continue;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.fillStyle = '#edf2e6';
          ctx.beginPath();
          ctx.ellipse(0, 0, s * 0.62, s, 0, 0, Math.PI * 2);
          ctx.fill();
          // Center stem & fenestration slits
          ctx.strokeStyle = '#145c44';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.85);
          ctx.lineTo(0, s * 0.95);
          ctx.stroke();
          for (const side of [-1, 1]) {
            for (const ry of [-0.45, -0.05, 0.35]) {
              ctx.beginPath();
              ctx.moveTo(side * s * 0.14, ry * s);
              ctx.lineTo(side * s * 0.72, (ry - 0.18) * s);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
    };
    drawLeaf(24, 24, 16, -0.45);
    drawLeaf(88, 30, 15, 0.65);
    drawLeaf(56, 76, 17, 0.25);
    drawLeaf(112, 92, 15, -0.55);
    drawLeaf(14, 102, 14, 0.85);
  }

  const out = { data: ctx.getImageData(0, 0, size, size).data, size };
  patternTileCache.set(pattern, out);
  return out;
}

function drawTextureToCanvas(src: THREE.Texture): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const img = src.image as HTMLImageElement | ImageBitmap | HTMLCanvasElement | undefined;
  if (!img) return null;
  const w = (img as HTMLImageElement).naturalWidth || img.width || 1024;
  const h = (img as HTMLImageElement).naturalHeight || img.height || 1024;
  if (!w || !h) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  return { canvas, ctx };
}

function makeRecoloredTexture(canvas: HTMLCanvasElement, src: THREE.Texture): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  // CRITICAL: glTF WebP textures use flipY = false!
  tex.flipY = src.flipY;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = src.wrapS;
  tex.wrapT = src.wrapT;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const variantMatCache = new Map<string, { body?: THREE.CanvasTexture; head?: THREE.CanvasTexture }>();

function applySunbatherVariantMaps(root: THREE.Object3D, variant: SwimwearVariant): void {
  const preset = SUNBATHER_PRESETS[variant];
  const key = `sb-variant-${variant}`;
  let cached = variantMatCache.get(key);
  if (!cached) {
    cached = {};
    variantMatCache.set(key, cached);
  }

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const origMat = mesh.material as THREE.MeshStandardMaterial;
    if (!origMat || !origMat.isMeshStandardMaterial || !origMat.map) return;

    const mName = (origMat.name || '').toLowerCase();
    if (mName.includes('body')) {
      if (!cached!.body) {
        const dc = drawTextureToCanvas(origMat.map);
        if (dc) {
          const { canvas, ctx } = dc;
          const W = canvas.width;
          const H = canvas.height;
          const imgData = ctx.getImageData(0, 0, W, H);
          const d = imgData.data;
          const [sr, sg, sb] = preset.skinMul;
          const satMul = preset.bikiniSatMul;
          const valMul = preset.bikiniValMul;
          const isFloral = preset.pattern === 'floral';
          const tile = getPatternTile(preset.pattern);

          // Precompute unit-value, full-saturation target hue RGB once (for floral mode)
          const hSec = preset.bikiniTargetHue / 60;
          const f = 1 - Math.abs((hSec % 2) - 1);
          let hr0 = 0;
          let hg0 = 0;
          let hb0 = 0;
          if (hSec < 1) { hr0 = 1; hg0 = f; }
          else if (hSec < 2) { hr0 = f; hg0 = 1; }
          else if (hSec < 3) { hg0 = 1; hb0 = f; }
          else if (hSec < 4) { hg0 = f; hb0 = 1; }
          else if (hSec < 5) { hr0 = f; hb0 = 1; }
          else { hr0 = 1; hb0 = f; }

          const totalPx = W * H;
          // Mask values: 0 = skin/other, 1 = pink bikini fabric, 2 = white petal connected to bikini
          const bikiniMask = new Uint8Array(totalPx);
          const whiteMask = !isFloral || preset.cut !== 'classic' ? new Uint8Array(totalPx) : null;
          const queue: number[] = [];

          for (let p = 0; p < totalPx; p++) {
            const i = p * 4;
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            if (r + g + b < 18) continue;

            const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
            const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
            const delta = maxC - minC;
            const s = maxC === 0 ? 0 : delta / maxC;
            const v = maxC / 255;

            let isPinkBikini = false;
            if (r > g + 22 && b > g + 6 && s > 0.22 && v > 0.12 && delta > 0) {
              let h = 0;
              if (maxC === r) h = ((g - b) / delta) % 6;
              else if (maxC === g) h = (b - r) / delta + 2;
              else h = (r - g) / delta + 4;
              h *= 60;
              if (h < 0) h += 360;
              isPinkBikini = h >= 285 || h <= 14;
            }

            if (isPinkBikini) {
              bikiniMask[p] = 1;
            } else if (whiteMask && s < 0.22 && v > 0.62 && r + g + b > 440) {
              whiteMask[p] = 1;
            }
          }

          // Connected-component petal flood-fill for non-floral patterns OR non-classic cuts
          const needsPetalMask = !isFloral || preset.cut !== 'classic';
          if (whiteMask && needsPetalMask) {
            for (let y = 1; y < H - 1; y++) {
              const row = y * W;
              for (let x = 1; x < W - 1; x++) {
                const p = row + x;
                if (whiteMask[p] !== 1) continue;
                if (
                  bikiniMask[p - 1] === 1 ||
                  bikiniMask[p + 1] === 1 ||
                  bikiniMask[p - W] === 1 ||
                  bikiniMask[p + W] === 1
                ) {
                  bikiniMask[p] = 2;
                  queue.push(p);
                }
              }
            }
            let head = 0;
            while (head < queue.length) {
              const cur = queue[head++];
              const cx = cur % W;
              const cy = (cur - cx) / W;
              if (cx > 0 && whiteMask[cur - 1] === 1 && bikiniMask[cur - 1] === 0) {
                bikiniMask[cur - 1] = 2;
                queue.push(cur - 1);
              }
              if (cx < W - 1 && whiteMask[cur + 1] === 1 && bikiniMask[cur + 1] === 0) {
                bikiniMask[cur + 1] = 2;
                queue.push(cur + 1);
              }
              if (cy > 0 && whiteMask[cur - W] === 1 && bikiniMask[cur - W] === 0) {
                bikiniMask[cur - W] = 2;
                queue.push(cur - W);
              }
              if (cy < H - 1 && whiteMask[cur + W] === 1 && bikiniMask[cur + W] === 0) {
                bikiniMask[cur + W] = 2;
                queue.push(cur + W);
              }
            }
          }

          // Reshape bikini bottom cut in UV space (f021_body leg islands: v in [0.57, 0.68],
          // left island u in [0, 0.34] and mirrored right island u in [0.66, 1.0]).
          // s = 0 at CENTER BACK (glutes), s ≈ 0.52 at HIP/SIDE, s = 1 at CENTER FRONT.
          if (preset.cut !== 'classic') {
            const vMin = Math.floor(H * 0.57);
            const vMax = Math.ceil(H * 0.68);
            const leftMaxX = Math.floor(W * 0.34);
            const rightMinX = Math.floor(W * 0.66);

            // Save original unmodified pixels in this band so skin interpolation reads real skin
            const origBand = d.slice(vMin * W * 4, (vMax + 8) * W * 4);
            const readOrig = (x: number, y: number): [number, number, number] => {
              const cy = Math.max(vMin, Math.min(vMax + 7, y));
              const cx = Math.max(0, Math.min(W - 1, x));
              const idx = ((cy - vMin) * W + cx) * 4;
              return [origBand[idx], origBand[idx + 1], origBand[idx + 2]];
            };

            const applyCutToColumn = (x: number, s: number) => {
              let topY = -1;
              let botY = -1;
              for (let y = vMin; y <= vMax; y++) {
                if (bikiniMask[y * W + x] !== 0) {
                  if (topY === -1) topY = y;
                  botY = y;
                }
              }
              if (topY === -1 || botY <= topY + 2) return;
              const span = botY - topY;

              let trimBottomPx = 0;
              let trimTopPx = 0;

              if (preset.cut === 'cheeky') {
                // Concave curved Brazilian/cheeky arch raising the back lower hem while keeping front covered
                if (s < 0.62) {
                  const arch = Math.sin((s / 0.62) * Math.PI);
                  const backBoost = Math.max(0, 1 - s / 0.42) * 0.22;
                  trimBottomPx = Math.round(span * (0.28 * arch + backBoost));
                }
              } else if (preset.cut === 'high_cut') {
                // Sleek '90s high-cut raising the leg-opening arc along outer hips
                if (s > 0.16 && s < 0.88) {
                  const arch = Math.sin(((s - 0.16) / 0.72) * Math.PI);
                  trimBottomPx = Math.round(span * 0.30 * arch);
                }
              } else if (preset.cut === 'tie_side') {
                // Slimmer hip/side strap band centered on s ≈ 0.50
                if (s > 0.24 && s < 0.78) {
                  const arch = Math.sin(((s - 0.24) / 0.54) * Math.PI);
                  trimTopPx = Math.round(span * 0.22 * arch);
                  trimBottomPx = Math.round(span * 0.22 * arch);
                }
              }

              if (trimBottomPx <= 0 && trimTopPx <= 0) return;

              const newTopY = Math.min(botY - 3, topY + trimTopPx);
              const newBotY = Math.max(newTopY + 3, botY - trimBottomPx);

              // Sample average real skin in a small horizontal patch above & below original fabric (eliminates streaks)
              const sampleSkin = (cx: number, cy: number, fallback: [number, number, number]): [number, number, number] => {
                let sr = 0; let sg = 0; let sb = 0; let cnt = 0;
                for (let dx = -4; dx <= 4; dx += 2) {
                  for (let dy = 0; dy <= 4; dy += 2) {
                    const [pr, pg, pb] = readOrig(cx + dx, cy + dy);
                    // Skip black background, fabric pixels, and pinkish anti-alias halos
                    if (pr + pg + pb > 180 && pr >= pg && pb <= pg + 4) {
                      sr += pr; sg += pg; sb += pb; cnt++;
                    }
                  }
                }
                return cnt > 0 ? [sr / cnt, sg / cnt, sb / cnt] : fallback;
              };
              const sTop = sampleSkin(x, Math.max(vMin, topY - 10), [206, 160, 132]);
              const sBot = sampleSkin(x, Math.min(vMax + 4, botY + 6), sTop);

              // Pad scan slightly past topY/botY to erase original anti-aliased pink border halo
              const scanTop = Math.max(vMin, topY - 5);
              const scanBot = Math.min(vMax + 4, botY + 5);
              for (let y = scanTop; y <= scanBot; y++) {
                if (y >= newTopY && y <= newBotY) continue;
                const p = y * W + x;
                const i = p * 4;
                const isMasked = bikiniMask[p] !== 0;
                const isHalo = !isMasked && d[i] > d[i + 1] + 10 && d[i + 2] > d[i + 1] - 4 && d[i] + d[i + 1] + d[i + 2] > 100;
                if (!isMasked && !isHalo) continue;
                // Mark as synthesized skin (cleared from bikiniMask)
                bikiniMask[p] = 0;
                const t = Math.max(0, Math.min(1, (y - topY) / Math.max(1, span)));
                // Subtle contact shadow right along the reshaped fabric hem (first 2 px)
                const distEdge = y < newTopY ? newTopY - y : y - newBotY;
                const shadow = distEdge <= 2 ? 0.90 + distEdge * 0.04 : 1.0;
                d[i] = Math.round((sTop[0] + (sBot[0] - sTop[0]) * t) * shadow);
                d[i + 1] = Math.round((sTop[1] + (sBot[1] - sTop[1]) * t) * shadow);
                d[i + 2] = Math.round((sTop[2] + (sBot[2] - sTop[2]) * t) * shadow);
              }
            };

            for (let x = 0; x <= leftMaxX; x++) {
              applyCutToColumn(x, x / leftMaxX);
            }
            for (let x = rightMinX; x < W; x++) {
              applyCutToColumn(x, (W - 1 - x) / (W - 1 - rightMinX));
            }
          }

          // Connected-component bounding boxes for per-piece Sunset Ombré & Color-Block Sporty
          let compId: Int32Array | null = null;
          const compBounds: { minX: number; maxX: number; minY: number; maxY: number }[] = [];
          if (preset.pattern === 'ombre' || preset.pattern === 'color_block') {
            compId = new Int32Array(totalPx);
            compId.fill(-1);
            const bfs: number[] = [];
            for (let p = 0; p < totalPx; p++) {
              if (bikiniMask[p] === 0 || compId[p] !== -1) continue;
              const id = compBounds.length;
              let minX = W;
              let maxX = 0;
              let minY = H;
              let maxY = 0;
              compId[p] = id;
              bfs.length = 0;
              bfs.push(p);
              let bh = 0;
              while (bh < bfs.length) {
                const cur = bfs[bh++];
                const cx = cur % W;
                const cy = (cur - cx) / W;
                if (cx < minX) minX = cx;
                if (cx > maxX) maxX = cx;
                if (cy < minY) minY = cy;
                if (cy > maxY) maxY = cy;
                if (cx > 0 && bikiniMask[cur - 1] !== 0 && compId[cur - 1] === -1) {
                  compId[cur - 1] = id; bfs.push(cur - 1);
                }
                if (cx < W - 1 && bikiniMask[cur + 1] !== 0 && compId[cur + 1] === -1) {
                  compId[cur + 1] = id; bfs.push(cur + 1);
                }
                if (cy > 0 && bikiniMask[cur - W] !== 0 && compId[cur - W] === -1) {
                  compId[cur - W] = id; bfs.push(cur - W);
                }
                if (cy < H - 1 && bikiniMask[cur + W] !== 0 && compId[cur + W] === -1) {
                  compId[cur + W] = id; bfs.push(cur + W);
                }
              }
              compBounds.push({ minX, maxX, minY, maxY });
            }
          }

          for (let p = 0; p < totalPx; p++) {
            const i = p * 4;
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            if (r + g + b < 18) continue;

            const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
            const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
            const delta = maxC - minC;
            const s = maxC === 0 ? 0 : delta / maxC;
            const v = maxC / 255;

            const m = bikiniMask[p];
            if (m !== 0) {
              // Preserve 3D folds/lighting shading from original fabric luminance
              const shade = m === 2 ? Math.min(1.0, Math.max(0.72, (r * 0.299 + g * 0.587 + b * 0.114) / 235)) : Math.min(1.12, Math.max(0.32, v * 1.18));

              if (isFloral) {
                if (m === 1) {
                  const ns = s * satMul > 1 ? 1 : s * satMul;
                  const nv = v * valMul > 1 ? 1 : v * valMul;
                  const c = nv * ns;
                  const off = nv - c;
                  d[i] = Math.round((hr0 * c + off) * 255);
                  d[i + 1] = Math.round((hg0 * c + off) * 255);
                  d[i + 2] = Math.round((hb0 * c + off) * 255);
                }
              } else if (preset.pattern === 'solid') {
                const [br, bg, bb] = preset.solidRgb ?? [28, 30, 35];
                const sVal = Math.min(1.15, Math.max(0.45, shade));
                d[i] = Math.min(255, Math.round(br * sVal));
                d[i + 1] = Math.min(255, Math.round(bg * sVal));
                d[i + 2] = Math.min(255, Math.round(bb * sVal));
              } else if (tile) {
                const x = p % W;
                const y = (p - x) / W;
                const tx = x % tile.size;
                const ty = y % tile.size;
                const ti = (ty * tile.size + tx) * 4;
                d[i] = Math.min(255, Math.round(tile.data[ti] * shade));
                d[i + 1] = Math.min(255, Math.round(tile.data[ti + 1] * shade));
                d[i + 2] = Math.min(255, Math.round(tile.data[ti + 2] * shade));
              } else if (preset.pattern === 'ombre' && compId) {
                const x = p % W;
                const y = (p - x) / W;
                const bb = compBounds[compId[p]];
                const spanY = Math.max(1, bb.maxY - bb.minY);
                const t = (y - bb.minY) / spanY;
                // Coral-pink (#f26a7e) -> Peach (#f79d65) -> Golden yellow (#f7d458)
                let or: number;
                let og: number;
                let ob: number;
                if (t < 0.5) {
                  const u = t * 2;
                  or = 242 + (247 - 242) * u;
                  og = 106 + (157 - 106) * u;
                  ob = 126 + (101 - 126) * u;
                } else {
                  const u = (t - 0.5) * 2;
                  or = 247;
                  og = 157 + (212 - 157) * u;
                  ob = 101 + (88 - 101) * u;
                }
                d[i] = Math.min(255, Math.round(or * shade));
                d[i + 1] = Math.min(255, Math.round(og * shade));
                d[i + 2] = Math.min(255, Math.round(ob * shade));
              } else if (preset.pattern === 'color_block' && compId) {
                const x = p % W;
                const bb = compBounds[compId[p]];
                const spanX = Math.max(1, bb.maxX - bb.minX);
                const nx = (x - bb.minX) / spanX;
                const isSidePanel = spanX > 24 && (nx < 0.24 || nx > 0.76);
                const cr = isSidePanel ? 244 : 29;
                const cg = isSidePanel ? 247 : 86;
                const cb = isSidePanel ? 251 : 184;
                d[i] = Math.min(255, Math.round(cr * shade));
                d[i + 1] = Math.min(255, Math.round(cg * shade));
                d[i + 2] = Math.min(255, Math.round(cb * shade));
              } else if (preset.pattern === 'metallic') {
                // Glossy champagne-gold satin shimmer modulated by fabric folds
                const lum = Math.min(1, Math.max(0.15, (r * 0.299 + g * 0.587 + b * 0.114) / 205));
                const spec = Math.pow(lum, 2.2) * 0.65;
                const baseR = 204 * lum + 255 * spec;
                const baseG = 176 * lum + 244 * spec;
                const baseB = 132 * lum + 214 * spec;
                d[i] = Math.min(255, Math.round(baseR));
                d[i + 1] = Math.min(255, Math.round(baseG));
                d[i + 2] = Math.min(255, Math.round(baseB));
              }
            } else if (!(s < 0.16 && v > 0.72)) {
              // Recolor skin while leaving crisp white hibiscus petals pure white (in floral mode)
              const nr = (r * sr + 0.5) | 0;
              const ng = (g * sg + 0.5) | 0;
              const nb = (b * sb + 0.5) | 0;
              d[i] = nr > 255 ? 255 : nr;
              d[i + 1] = ng > 255 ? 255 : ng;
              d[i + 2] = nb > 255 ? 255 : nb;
            }
          }
          ctx.putImageData(imgData, 0, 0);
          cached!.body = makeRecoloredTexture(canvas, origMat.map);
        }
      }
      if (cached!.body) {
        const cloned = cloneHumanPhysicalMaterial(origMat, cached!.body) as THREE.MeshStandardMaterial;
        cloned.envMapIntensity = 0.82;
        mesh.material = cloned;
      }
    } else if (mName.includes('head')) {
      // Skip expensive 2048x2048 head loop for natural blonde pose 2 (uses studio original directly!)
      if (!preset.recolorHair) {
        origMat.envMapIntensity = 0.82;
        return;
      }
      if (!cached!.head) {
        const dc = drawTextureToCanvas(origMat.map);
        if (dc) {
          const { canvas, ctx } = dc;
          const W = canvas.width;
          const H = canvas.height;
          const imgData = ctx.getImageData(0, 0, W, H);
          const d = imgData.data;
          const [sr, sg, sb] = preset.skinMul;
          const [hr, hg, hb] = preset.hairMul;

          for (let y = 0; y < H; y++) {
            const yn = y / H;
            const rowBase = y * W;
            const inTopZone = yn < 0.44;
            const inBunY = yn > 0.68;
            const topFade = inTopZone ? Math.min(1, Math.max(0, (0.44 - yn) / 0.08)) : 0;
            for (let x = 0; x < W; x++) {
              const i = (rowBase + x) * 4;
              const r = d[i];
              const g = d[i + 1];
              const b = d[i + 2];
              if (r + g + b < 18) continue;

              const xn = x / W;
              // Protect bottom-left eyeball & teeth/mouth interior UV islands
              if (inBunY && xn < 0.44) continue;

              const inHairZone = inTopZone || (inBunY && xn > 0.54);
              let hairW = 0;
              if (inHairZone) {
                // Rosy-peach skin has (r-g)/(g-b) >= 1.12; blonde/olive hair has <= 0.92
                const rg = r > g ? r - g : 0;
                const gb = g - b > 8 ? g - b : 8;
                const yellowIdx = rg / gb;
                let t = (1.14 - yellowIdx) / 0.24;
                if (t < 0) t = 0;
                else if (t > 1) t = 1;
                hairW = t * t * (3 - 2 * t) * (inBunY && xn > 0.54 ? 1 : topFade);
              }

              if (hairW > 0.01) {
                const mr = sr + (hr - sr) * hairW;
                const mg = sg + (hg - sg) * hairW;
                const mb = sb + (hb - sb) * hairW;
                const nr = (r * mr + 0.5) | 0;
                const ng = (g * mg + 0.5) | 0;
                const nb = (b * mb + 0.5) | 0;
                d[i] = nr > 255 ? 255 : nr;
                d[i + 1] = ng > 255 ? 255 : ng;
                d[i + 2] = nb > 255 ? 255 : nb;
              } else {
                const nr = (r * sr + 0.5) | 0;
                const ng = (g * sg + 0.5) | 0;
                const nb = (b * sb + 0.5) | 0;
                d[i] = nr > 255 ? 255 : nr;
                d[i + 1] = ng > 255 ? 255 : ng;
                d[i + 2] = nb > 255 ? 255 : nb;
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
          cached!.head = makeRecoloredTexture(canvas, origMat.map);
        }
      }
      if (cached!.head) {
        const cloned = cloneHumanPhysicalMaterial(origMat, cached!.head) as THREE.MeshStandardMaterial;
        cloned.envMapIntensity = 0.82;
        mesh.material = cloned;
      }
    }
  });
}

// ============================================================================
// ANALYTIC RECLINED SUNBATHER SKELETAL POSER (EXACT LOUNGER CONTACT)
// ============================================================================

const _tmpRootInv = new THREE.Matrix4();
const _tmpBonePos = new THREE.Vector3();
const _tmpChildPos = new THREE.Vector3();
const _tmpParentQ = new THREE.Quaternion();
const _tmpRootQ = new THREE.Quaternion();
const _tmpCurDir = new THREE.Vector3();
const _tmpWantDir = new THREE.Vector3();
const _tmpDeltaQ = new THREE.Quaternion();

function aimBoneInRootSpace(
  root: THREE.Object3D,
  bone: THREE.Object3D | undefined,
  childBone: THREE.Object3D | undefined,
  targetInRoot: THREE.Vector3
): void {
  if (!bone || !childBone || !bone.parent) return;
  root.updateMatrixWorld(true);
  _tmpRootInv.copy(root.matrixWorld).invert();

  bone.getWorldPosition(_tmpBonePos).applyMatrix4(_tmpRootInv);
  childBone.getWorldPosition(_tmpChildPos).applyMatrix4(_tmpRootInv);
  _tmpCurDir.subVectors(_tmpChildPos, _tmpBonePos);
  _tmpWantDir.subVectors(targetInRoot, _tmpBonePos);
  if (_tmpCurDir.lengthSq() < 1e-6 || _tmpWantDir.lengthSq() < 1e-6) return;
  _tmpCurDir.normalize();
  _tmpWantDir.normalize();

  // Express both directions inside bone.parent's local space (zero heap allocations)
  root.getWorldQuaternion(_tmpRootQ).invert();
  bone.parent.getWorldQuaternion(_tmpParentQ);
  _tmpRootQ.multiply(_tmpParentQ).invert();

  _tmpCurDir.applyQuaternion(_tmpRootQ).normalize();
  _tmpWantDir.applyQuaternion(_tmpRootQ).normalize();

  _tmpDeltaQ.setFromUnitVectors(_tmpCurDir, _tmpWantDir);
  bone.quaternion.premultiply(_tmpDeltaQ);
  root.updateMatrixWorld(true);
}

function rotateBoneLocal(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angle: number): void {
  if (!bone) return;
  _tmpDeltaQ.setFromAxisAngle(axis, angle);
  bone.quaternion.multiply(_tmpDeltaQ);
}

function poseSunbatherOnLounger(
  model: THREE.Object3D,
  pose: 0 | 1 | 2,
  bones: Map<string, THREE.Object3D>
): { spine2?: THREE.Object3D; head?: THREE.Object3D; baseSpine2Q?: THREE.Quaternion; baseHeadQ?: THREE.Quaternion } {
  const pelvis = bones.get('Bip01_Pelvis');
  if (!pelvis) return {};

  // Place buttocks flush on lounger seat towel (top y = 0.508)
  pelvis.position.set(0, 0.595, -0.155);
  // Rotate torso back ~56° around world +X so back lies along the 32° reclined backrest
  const rootBack = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.99);
  pelvis.quaternion.premultiply(rootBack);
  model.updateMatrixWorld(true);

  // Subtle natural spinal/neck curve resting head on bolster looking out over the pool
  const zAxis = new THREE.Vector3(0, 0, 1);
  rotateBoneLocal(bones.get('Bip01_Spine'), zAxis, 0.04);
  rotateBoneLocal(bones.get('Bip01_Spine1'), zAxis, 0.05);
  rotateBoneLocal(bones.get('Bip01_Spine2'), zAxis, 0.06);
  rotateBoneLocal(bones.get('Bip01_Neck'), zAxis, 0.11);
  rotateBoneLocal(bones.get('Bip01_Head'), zAxis, 0.18);
  // Relaxed slight head turn per pose
  const head = bones.get('Bip01_Head');
  if (head) {
    const yaw = pose === 0 ? 0.16 : pose === 1 ? -0.18 : 0.08;
    head.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), yaw));
  }
  model.updateMatrixWorld(true);

  // Lower slightly abducted shoulders naturally onto mattress
  const lClav = bones.get('Bip01_L_Clavicle');
  const rClav = bones.get('Bip01_R_Clavicle');
  if (lClav) rotateBoneLocal(lClav, zAxis, -0.08);
  if (rClav) rotateBoneLocal(rClav, zAxis, -0.08);
  model.updateMatrixWorld(true);

  const lThigh = bones.get('Bip01_L_Thigh');
  const lCalf = bones.get('Bip01_L_Calf');
  const lFoot = bones.get('Bip01_L_Foot');
  const lToe = bones.get('Bip01_L_Toe0');
  const rThigh = bones.get('Bip01_R_Thigh');
  const rCalf = bones.get('Bip01_R_Calf');
  const rFoot = bones.get('Bip01_R_Foot');
  const rToe = bones.get('Bip01_R_Toe0');
  const lUA = bones.get('Bip01_L_UpperArm');
  const lFA = bones.get('Bip01_L_Forearm');
  const lHand = bones.get('Bip01_L_Hand');
  const rUA = bones.get('Bip01_R_UpperArm');
  const rFA = bones.get('Bip01_R_Forearm');
  const rHand = bones.get('Bip01_R_Hand');

  if (pose === 0) {
    // Left leg straight on towel, relaxed outward foot
    aimBoneInRootSpace(model, lThigh, lCalf, new THREE.Vector3(0.10, 0.585, 0.27));
    aimBoneInRootSpace(model, lCalf, lFoot, new THREE.Vector3(0.095, 0.548, 0.67));
    aimBoneInRootSpace(model, lFoot, lToe, new THREE.Vector3(0.135, 0.59, 0.81));

    // Right leg bent up sunbathing with foot planted flat on towel
    aimBoneInRootSpace(model, rThigh, rCalf, new THREE.Vector3(-0.11, 0.81, 0.23));
    aimBoneInRootSpace(model, rCalf, rFoot, new THREE.Vector3(-0.10, 0.538, 0.52));
    aimBoneInRootSpace(model, rFoot, rToe, new THREE.Vector3(-0.12, 0.51, 0.66));

    // Right arm relaxed behind head on bolster
    aimBoneInRootSpace(model, rUA, rFA, new THREE.Vector3(-0.29, 0.89, -0.58));
    aimBoneInRootSpace(model, rFA, rHand, new THREE.Vector3(-0.11, 0.94, -0.69));

    // Left arm resting beside hip/thigh
    aimBoneInRootSpace(model, lUA, lFA, new THREE.Vector3(0.245, 0.67, -0.27));
    aimBoneInRootSpace(model, lFA, lHand, new THREE.Vector3(0.24, 0.548, 0.01));
  } else if (pose === 1) {
    // Left leg straight, slightly centered
    aimBoneInRootSpace(model, lThigh, lCalf, new THREE.Vector3(0.06, 0.578, 0.27));
    aimBoneInRootSpace(model, lCalf, lFoot, new THREE.Vector3(0.015, 0.548, 0.67));
    aimBoneInRootSpace(model, lFoot, lToe, new THREE.Vector3(0.03, 0.61, 0.81));

    // Right leg gracefully crossed clearly over left shin/ankle
    aimBoneInRootSpace(model, rThigh, rCalf, new THREE.Vector3(-0.04, 0.64, 0.26));
    aimBoneInRootSpace(model, rCalf, rFoot, new THREE.Vector3(0.065, 0.642, 0.63));
    aimBoneInRootSpace(model, rFoot, rToe, new THREE.Vector3(0.095, 0.70, 0.76));

    // Left arm resting lightly over waist/abdomen
    aimBoneInRootSpace(model, lUA, lFA, new THREE.Vector3(0.255, 0.69, -0.31));
    aimBoneInRootSpace(model, lFA, lHand, new THREE.Vector3(0.075, 0.72, -0.14));

    // Right arm resting beside thigh
    aimBoneInRootSpace(model, rUA, rFA, new THREE.Vector3(-0.245, 0.67, -0.27));
    aimBoneInRootSpace(model, rFA, rHand, new THREE.Vector3(-0.24, 0.548, 0.01));
  } else {
    // Left leg gently bent outward sunbathing
    aimBoneInRootSpace(model, lThigh, lCalf, new THREE.Vector3(0.15, 0.76, 0.24));
    aimBoneInRootSpace(model, lCalf, lFoot, new THREE.Vector3(0.105, 0.565, 0.54));
    aimBoneInRootSpace(model, lFoot, lToe, new THREE.Vector3(0.135, 0.515, 0.68));

    // Right leg relaxed straight on towel
    aimBoneInRootSpace(model, rThigh, rCalf, new THREE.Vector3(-0.10, 0.585, 0.27));
    aimBoneInRootSpace(model, rCalf, rFoot, new THREE.Vector3(-0.10, 0.555, 0.67));
    aimBoneInRootSpace(model, rFoot, rToe, new THREE.Vector3(-0.13, 0.60, 0.81));

    // Both arms resting smoothly beside thighs
    aimBoneInRootSpace(model, lUA, lFA, new THREE.Vector3(0.245, 0.67, -0.27));
    aimBoneInRootSpace(model, lFA, lHand, new THREE.Vector3(0.24, 0.548, 0.01));
    aimBoneInRootSpace(model, rUA, rFA, new THREE.Vector3(-0.245, 0.67, -0.27));
    aimBoneInRootSpace(model, rFA, rHand, new THREE.Vector3(-0.24, 0.548, 0.01));
  }

  model.updateMatrixWorld(true);
  const spine2 = bones.get('Bip01_Spine2');
  return {
    spine2,
    head,
    baseSpine2Q: spine2?.quaternion.clone(),
    baseHeadQ: head?.quaternion.clone(),
  };
}

// ============================================================================
// CONTACT SHADOW DISC & LIGHTWEIGHT HANDHELD PROPS
// ============================================================================

let cachedContactShadowMat: THREE.MeshBasicMaterial | null = null;
let cachedContactShadowGeo: THREE.CircleGeometry | null = null;

function createContactShadowMesh(isSeated: boolean): THREE.Mesh {
  if (!cachedContactShadowMat) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      grad.addColorStop(0.0, 'rgba(12, 16, 24, 0.44)');
      grad.addColorStop(0.45, 'rgba(12, 16, 24, 0.18)');
      grad.addColorStop(1.0, 'rgba(12, 16, 24, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    cachedContactShadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  if (!cachedContactShadowGeo) {
    cachedContactShadowGeo = new THREE.CircleGeometry(0.42, 20);
    cachedContactShadowGeo.rotateX(-Math.PI / 2);
  }
  const mesh = new THREE.Mesh(cachedContactShadowGeo, cachedContactShadowMat);
  mesh.position.set(0, 0.008, isSeated ? 0.28 : 0);
  if (isSeated) mesh.scale.setScalar(0.85);
  mesh.renderOrder = 1;
  return mesh;
}

interface PropResources {
  phoneBodyGeo: THREE.BoxGeometry;
  phoneBodyMat: THREE.MeshStandardMaterial;
  phoneScreenGeo: THREE.PlaneGeometry;
  phoneScreenMat: THREE.MeshStandardMaterial;
  cupGeo: THREE.CylinderGeometry;
  cupMat: THREE.MeshStandardMaterial;
  sleeveGeo: THREE.CylinderGeometry;
  sleeveMat: THREE.MeshStandardMaterial;
  lidGeo: THREE.CylinderGeometry;
  lidMat: THREE.MeshStandardMaterial;
  paperGeo: THREE.BoxGeometry;
  paperMat: THREE.MeshStandardMaterial;
}

let cachedPropRes: PropResources | null = null;

function getPropResources(): PropResources {
  if (cachedPropRes) return cachedPropRes;
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 256;
  pCanvas.height = 256;
  const ctx = pCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ede8dc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#252a33';
    ctx.fillRect(16, 16, 224, 24);
    ctx.fillStyle = '#ede8dc';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('AURELIA CHRONICLE', 42, 33);
    ctx.fillStyle = '#5a5f68';
    for (let col = 0; col < 3; col++) {
      const cx = 18 + col * 76;
      for (let row = 0; row < 18; row++) {
        if (col === 0 && row < 5) continue;
        ctx.fillRect(cx, 54 + row * 10, 62 - (row % 3) * 8, 4);
      }
    }
    ctx.fillStyle = '#6c7d94';
    ctx.fillRect(18, 54, 62, 42);
  }
  const paperTex = new THREE.CanvasTexture(pCanvas);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  paperTex.needsUpdate = true;

  cachedPropRes = {
    phoneBodyGeo: new THREE.BoxGeometry(0.068, 0.135, 0.009),
    phoneBodyMat: new THREE.MeshStandardMaterial({
      color: '#1b2029',
      metalness: 0.78,
      roughness: 0.24,
    }),
    phoneScreenGeo: new THREE.PlaneGeometry(0.06, 0.122),
    phoneScreenMat: new THREE.MeshStandardMaterial({
      color: '#3e78ad',
      emissive: '#6cb8ff',
      emissiveIntensity: 0.45,
      roughness: 0.12,
    }),
    cupGeo: new THREE.CylinderGeometry(0.042, 0.032, 0.115, 12),
    cupMat: new THREE.MeshStandardMaterial({ color: '#f2eee6', roughness: 0.65 }),
    sleeveGeo: new THREE.CylinderGeometry(0.039, 0.035, 0.048, 12),
    sleeveMat: new THREE.MeshStandardMaterial({ color: '#a87d54', roughness: 0.9 }),
    lidGeo: new THREE.CylinderGeometry(0.044, 0.044, 0.016, 12),
    lidMat: new THREE.MeshStandardMaterial({ color: '#2b2422', roughness: 0.48 }),
    paperGeo: new THREE.BoxGeometry(0.28, 0.34, 0.012),
    paperMat: new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.92 }),
  };
  return cachedPropRes;
}

function attachHandheldProps(
  rHandBone?: THREE.Object3D,
  lHandBone?: THREE.Object3D
): { phoneProp?: THREE.Group; cupProp?: THREE.Group; paperProp?: THREE.Group } {
  const res = getPropResources();
  let phoneProp: THREE.Group | undefined;
  let cupProp: THREE.Group | undefined;
  let paperProp: THREE.Group | undefined;

  if (rHandBone) {
    phoneProp = new THREE.Group();
    const body = new THREE.Mesh(res.phoneBodyGeo, res.phoneBodyMat);
    const screen = new THREE.Mesh(res.phoneScreenGeo, res.phoneScreenMat);
    screen.position.z = 0.0049;
    phoneProp.add(body, screen);
    phoneProp.position.set(0.088, 0.025, 0.008);
    phoneProp.rotation.set(0.18, -0.35, -Math.PI / 2);
    phoneProp.visible = false;
    rHandBone.add(phoneProp);

    cupProp = new THREE.Group();
    const cup = new THREE.Mesh(res.cupGeo, res.cupMat);
    const sleeve = new THREE.Mesh(res.sleeveGeo, res.sleeveMat);
    sleeve.position.y = -0.006;
    const lid = new THREE.Mesh(res.lidGeo, res.lidMat);
    lid.position.y = 0.062;
    cupProp.add(cup, sleeve, lid);
    cupProp.position.set(0.082, 0.028, 0.012);
    cupProp.rotation.set(0.12, Math.PI, Math.PI / 2);
    cupProp.visible = false;
    rHandBone.add(cupProp);
  }

  if (lHandBone) {
    paperProp = new THREE.Group();
    const paper = new THREE.Mesh(res.paperGeo, res.paperMat);
    paperProp.add(paper);
    paperProp.position.set(0.09, 0.022, 0.03);
    paperProp.rotation.set(-0.2, 0.35, Math.PI / 2);
    paperProp.visible = false;
    lHandBone.add(paperProp);
  }

  return { phoneProp, cupProp, paperProp };
}

// ============================================================================
// RUNTIME HUMAN MANAGER (BLINKING, SMILES, LOOK-AT, SPEECH, DISTANCE CULLING)
// ============================================================================

interface MorphTargetRef {
  mesh: THREE.Mesh;
  index: number;
}

interface ManagedStanding {
  kind: 'standing';
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  currentName: string;
  targetName: string;
  walkSpeed: number;
  clipSpeeds: Map<string, number>;
  morphs: Map<string, MorphTargetRef[]>;
  smileAmount: number;
  phase: number;
  blinkTimer: number;
  blinking: number;
  accumDt: number;
  neckBone?: THREE.Object3D;
  headBone?: THREE.Object3D;
  lookBias: number;
  smoothLookYaw: number;
  smoothLookPitch: number;
  disableLookAt: boolean;
  phoneProp?: THREE.Group;
  cupProp?: THREE.Group;
  paperProp?: THREE.Group;
}

interface ManagedSunbather {
  kind: 'sunbather';
  root: THREE.Group;
  spine2?: THREE.Object3D;
  head?: THREE.Object3D;
  baseSpine2Q?: THREE.Quaternion;
  baseHeadQ?: THREE.Quaternion;
  morphs: Map<string, MorphTargetRef[]>;
  phase: number;
  blinkTimer: number;
  blinking: number;
}

interface ManagedSwimmer {
  kind: 'swimmer';
  root: THREE.Group;
  model: THREE.Object3D;
  style: SwimStyle;
  bones: Map<string, THREE.Object3D>;
  restQuats: Map<string, THREE.Quaternion>;
  morphs: Map<string, MorphTargetRef[]>;
  phase: number;
  blinkTimer: number;
  blinking: number;
  accumDt: number;
  ripples: THREE.Mesh[];
  baseSpine2Q?: THREE.Quaternion;
  baseHeadQ?: THREE.Quaternion;
  baseLFootQ?: THREE.Quaternion;
  baseRFootQ?: THREE.Quaternion;
}

interface ManagedHotTubGuest {
  kind: 'hottub';
  root: THREE.Group;
  spine2?: THREE.Object3D;
  head?: THREE.Object3D;
  baseSpine2Q?: THREE.Quaternion;
  baseHeadQ?: THREE.Quaternion;
  morphs: Map<string, MorphTargetRef[]>;
  phase: number;
  blinkTimer: number;
  blinking: number;
  canTalk: boolean;
}

type ManagedHuman = ManagedStanding | ManagedSunbather | ManagedSwimmer | ManagedHotTubGuest;
const managedHumans: ManagedHuman[] = [];
const _tmpWorldPos = new THREE.Vector3();
const _tmpOscQ = new THREE.Quaternion();
const _tmpLookInv = new THREE.Matrix4();
const _tmpLocalPlayer = new THREE.Vector3();
const _tmpLookAxisYaw = new THREE.Vector3(1, 0, 0);
const _tmpLookAxisPitch = new THREE.Vector3(0, 0, 1);

const _swTgt = new THREE.Vector3();
const _swAxisX = new THREE.Vector3(1, 0, 0);
const _swAxisZ = new THREE.Vector3(0, 0, 1);
const SWIM_RESTORE_BONES = [
  'Bip01_Pelvis',
  'Bip01_Spine',
  'Bip01_Spine1',
  'Bip01_Spine2',
  'Bip01_Neck',
  'Bip01_Head',
  'Bip01_L_Clavicle',
  'Bip01_R_Clavicle',
  'Bip01_L_UpperArm',
  'Bip01_L_Forearm',
  'Bip01_R_UpperArm',
  'Bip01_R_Forearm',
  'Bip01_L_Thigh',
  'Bip01_L_Calf',
  'Bip01_L_Foot',
  'Bip01_R_Thigh',
  'Bip01_R_Calf',
  'Bip01_R_Foot',
];

function restoreSwimmerRestQuats(h: ManagedSwimmer): void {
  for (let i = 0; i < SWIM_RESTORE_BONES.length; i++) {
    const key = SWIM_RESTORE_BONES[i];
    const bone = h.bones.get(key);
    const rq = h.restQuats.get(key);
    if (bone && rq) bone.quaternion.copy(rq);
  }
}

function updateSwimmerPose(h: ManagedSwimmer, elapsed: number): void {
  const pelvis = h.bones.get('Bip01_Pelvis');
  if (!pelvis) return;

  if (h.style === 'ring_float') {
    const bob = Math.sin(elapsed * 1.45 + h.phase) * 0.016;
    h.model.position.y = bob;
    const spine2 = h.bones.get('Bip01_Spine2');
    const head = h.bones.get('Bip01_Head');
    const lFoot = h.bones.get('Bip01_L_Foot');
    const rFoot = h.bones.get('Bip01_R_Foot');
    if (spine2 && h.baseSpine2Q) {
      _tmpOscQ.setFromAxisAngle(_swAxisZ, Math.sin(elapsed * 1.35 + h.phase) * 0.02);
      spine2.quaternion.copy(h.baseSpine2Q).multiply(_tmpOscQ);
    }
    if (head && h.baseHeadQ) {
      _tmpOscQ.setFromAxisAngle(_swAxisX, Math.sin(elapsed * 0.55 + h.phase) * 0.09);
      head.quaternion.copy(h.baseHeadQ).multiply(_tmpOscQ);
      _tmpOscQ.setFromAxisAngle(_swAxisZ, Math.sin(elapsed * 0.78 + h.phase) * 0.028);
      head.quaternion.multiply(_tmpOscQ);
    }
    if (lFoot && h.baseLFootQ) {
      _tmpOscQ.setFromAxisAngle(_swAxisZ, Math.sin(elapsed * 2.1 + h.phase) * 0.08);
      lFoot.quaternion.copy(h.baseLFootQ).multiply(_tmpOscQ);
    }
    if (rFoot && h.baseRFootQ) {
      _tmpOscQ.setFromAxisAngle(_swAxisZ, Math.sin(elapsed * 2.1 + h.phase + 2.2) * 0.08);
      rFoot.quaternion.copy(h.baseRFootQ).multiply(_tmpOscQ);
    }
    return;
  }

  restoreSwimmerRestQuats(h);
  const model = h.model;
  const neck = h.bones.get('Bip01_Neck');
  const head = h.bones.get('Bip01_Head');
  const spine = h.bones.get('Bip01_Spine');
  const spine1 = h.bones.get('Bip01_Spine1');
  const spine2 = h.bones.get('Bip01_Spine2');
  const lUA = h.bones.get('Bip01_L_UpperArm');
  const lFA = h.bones.get('Bip01_L_Forearm');
  const lHand = h.bones.get('Bip01_L_Hand');
  const rUA = h.bones.get('Bip01_R_UpperArm');
  const rFA = h.bones.get('Bip01_R_Forearm');
  const rHand = h.bones.get('Bip01_R_Hand');
  const lThigh = h.bones.get('Bip01_L_Thigh');
  const lCalf = h.bones.get('Bip01_L_Calf');
  const lFoot = h.bones.get('Bip01_L_Foot');
  const lToe = h.bones.get('Bip01_L_Toe0');
  const rThigh = h.bones.get('Bip01_R_Thigh');
  const rCalf = h.bones.get('Bip01_R_Calf');
  const rFoot = h.bones.get('Bip01_R_Foot');
  const rToe = h.bones.get('Bip01_R_Toe0');

  if (h.style === 'freestyle') {
    const t = elapsed * 2.9 + h.phase;
    pelvis.position.set(0, -0.068, 0);
    // Prone pitch (+1.44 rad around +X so crown aims +Z forward, back faces +Y up)
    _tmpOscQ.setFromAxisAngle(_swAxisX, 1.44);
    pelvis.quaternion.premultiply(_tmpOscQ);
    // Rhythmic freestyle torso roll around world +Z
    _tmpOscQ.setFromAxisAngle(_swAxisZ, Math.sin(t) * 0.22);
    pelvis.quaternion.premultiply(_tmpOscQ);

    rotateBoneLocal(spine, _swAxisZ, -0.05);
    rotateBoneLocal(spine1, _swAxisZ, -0.05);
    rotateBoneLocal(spine2, _swAxisZ, -0.06);
    rotateBoneLocal(neck, _swAxisZ, -0.28);
    rotateBoneLocal(head, _swAxisZ, -0.34);
    // Rhythmic right-side breathing turn
    const breath = Math.max(0, Math.sin(t * 0.5)) * 0.62;
    if (head && breath > 0.01) {
      _tmpOscQ.setFromAxisAngle(_swAxisX, -breath);
      head.quaternion.multiply(_tmpOscQ);
    }
    model.updateMatrixWorld(true);

    // Alternating front-crawl arms (left s=+1, right s=-1)
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const s = sideIdx === 0 ? 1 : -1;
      const ang = t + (sideIdx === 1 ? Math.PI : 0);
      const sa = Math.sin(ang);
      const ca = Math.cos(ang);
      const ua = sideIdx === 0 ? lUA : rUA;
      const fa = sideIdx === 0 ? lFA : rFA;
      const hd = sideIdx === 0 ? lHand : rHand;

      if (sa > 0) {
        // Above-water high-elbow recovery
        _swTgt.set(s * 0.31, 0.07 + sa * 0.20, ca * 0.28 + 0.28);
        aimBoneInRootSpace(model, ua, fa, _swTgt);
        _swTgt.set(s * 0.25, 0.03 + sa * 0.24, ca * 0.52 + 0.32);
        aimBoneInRootSpace(model, fa, hd, _swTgt);
      } else {
        // Underwater catch & pull (lowest y = -0.24 -> worldY = y0 + 0.14 > y0!)
        _swTgt.set(s * 0.27, sa * 0.11 - 0.05, ca * 0.25 + 0.28);
        aimBoneInRootSpace(model, ua, fa, _swTgt);
        _swTgt.set(s * 0.20, sa * 0.17 - 0.07, ca * 0.52 + 0.32);
        aimBoneInRootSpace(model, fa, hd, _swTgt);
      }
    }

    // Alternating flutter kick partially submerged with splashing heels (always >= y0 + 0.16)
    const kick = Math.sin(t * 2.8) * 0.078;
    _swTgt.set(0.11, -0.075 + kick * 0.4, -0.45);
    aimBoneInRootSpace(model, lThigh, lCalf, _swTgt);
    _swTgt.set(0.11, -0.068 + kick, -0.86);
    aimBoneInRootSpace(model, lCalf, lFoot, _swTgt);
    _swTgt.set(0.11, -0.062 + kick, -1.02);
    aimBoneInRootSpace(model, lFoot, lToe, _swTgt);

    _swTgt.set(-0.11, -0.075 - kick * 0.4, -0.45);
    aimBoneInRootSpace(model, rThigh, rCalf, _swTgt);
    _swTgt.set(-0.11, -0.068 - kick, -0.86);
    aimBoneInRootSpace(model, rCalf, rFoot, _swTgt);
    _swTgt.set(-0.11, -0.062 - kick, -1.02);
    aimBoneInRootSpace(model, rFoot, rToe, _swTgt);
  } else {
    // Breaststroke: head elevated clearly out of water, symmetric wide arm sweep & frog kick
    const t = elapsed * 2.15 + h.phase;
    const u = ((t / (Math.PI * 2)) % 1 + 1) % 1;
    pelvis.position.set(0, -0.09 + Math.sin(t) * 0.025, 0);
    _tmpOscQ.setFromAxisAngle(_swAxisX, 1.22);
    pelvis.quaternion.premultiply(_tmpOscQ);

    rotateBoneLocal(spine, _swAxisZ, -0.08);
    rotateBoneLocal(spine1, _swAxisZ, -0.08);
    rotateBoneLocal(spine2, _swAxisZ, -0.10);
    rotateBoneLocal(neck, _swAxisZ, -0.34);
    rotateBoneLocal(head, _swAxisZ, -0.38);
    model.updateMatrixWorld(true);

    let elX: number;
    let elY: number;
    let elZ: number;
    let haX: number;
    let haY: number;
    let haZ: number;
    if (u < 0.35) {
      // Forward streamline glide
      const k = u / 0.35;
      elX = 0.17 + k * 0.06;
      elY = -0.02 + k * 0.04;
      elZ = 0.56 + k * 0.06;
      haX = 0.07 + k * 0.08;
      haY = 0.01 + k * 0.03;
      haZ = 0.86 + k * 0.06;
    } else if (u < 0.72) {
      // Wide symmetric outward sweep
      const k = (u - 0.35) / 0.37;
      const sk = Math.sin(k * Math.PI);
      elX = 0.23 + sk * 0.22;
      elY = -0.02 - sk * 0.09;
      elZ = 0.62 - k * 0.36;
      haX = 0.15 + sk * 0.36;
      haY = -0.02 - sk * 0.14;
      haZ = 0.92 - k * 0.50;
    } else {
      // Inward tuck under chest back to forward reach
      const k = (u - 0.72) / 0.28;
      elX = 0.23 - (1 - k) * 0.08;
      elY = -0.11 + k * 0.09;
      elZ = 0.26 + k * 0.30;
      haX = 0.15 - (1 - k) * 0.09;
      haY = -0.13 + k * 0.14;
      haZ = 0.42 + k * 0.44;
    }
    _swTgt.set(elX, elY, elZ);
    aimBoneInRootSpace(model, lUA, lFA, _swTgt);
    _swTgt.set(haX, haY, haZ);
    aimBoneInRootSpace(model, lFA, lHand, _swTgt);

    _swTgt.set(-elX, elY, elZ);
    aimBoneInRootSpace(model, rUA, rFA, _swTgt);
    _swTgt.set(-haX, haY, haZ);
    aimBoneInRootSpace(model, rFA, rHand, _swTgt);

    // Frog kick out of phase with arm sweep (lowest foot >= y0 + 0.14)
    const ku = (u + 0.45) % 1;
    const frog = Math.sin(ku * Math.PI);
    const kneeX = 0.10 + frog * 0.14;
    const kneeY = -0.08 - frog * 0.05;
    const kneeZ = -0.44 + frog * 0.10;
    const footX = 0.09 + frog * 0.19;
    const footY = -0.09 - frog * 0.05;
    const footZ = -0.88 + frog * 0.12;

    _swTgt.set(kneeX, kneeY, kneeZ);
    aimBoneInRootSpace(model, lThigh, lCalf, _swTgt);
    _swTgt.set(footX, footY, footZ);
    aimBoneInRootSpace(model, lCalf, lFoot, _swTgt);
    _swTgt.set(footX, footY, footZ - 0.14);
    aimBoneInRootSpace(model, lFoot, lToe, _swTgt);

    _swTgt.set(-kneeX, kneeY, kneeZ);
    aimBoneInRootSpace(model, rThigh, rCalf, _swTgt);
    _swTgt.set(-footX, footY, footZ);
    aimBoneInRootSpace(model, rCalf, rFoot, _swTgt);
    _swTgt.set(-footX, footY, footZ - 0.14);
    aimBoneInRootSpace(model, rFoot, rToe, _swTgt);
  }

  // Subtle expanding/fading translucent white surface ripple rings trailing swimmer
  for (let r = 0; r < h.ripples.length; r++) {
    const rip = h.ripples[r];
    const life = ((elapsed * 0.72 + h.phase * 0.35 + r * 0.5) % 1 + 1) % 1;
    const sc = 0.8 + life * 1.9;
    rip.scale.set(sc, sc, 1);
    const mat = rip.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.sin(life * Math.PI) * 0.22;
  }
}

function collectMorphs(root: THREE.Object3D): Map<string, MorphTargetRef[]> {
  const morphs = new Map<string, MorphTargetRef[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) {
      for (const [name, idx] of Object.entries(m.morphTargetDictionary)) {
        let list = morphs.get(name);
        if (!list) morphs.set(name, (list = []));
        list.push({ mesh: m, index: idx });
      }
    }
  });
  return morphs;
}

function setMorph(morphs: Map<string, MorphTargetRef[]>, name: string, weight: number): void {
  const list = morphs.get(name);
  if (!list) return;
  for (const ref of list) {
    if (ref.mesh.morphTargetInfluences) {
      ref.mesh.morphTargetInfluences[ref.index] = weight;
    }
  }
}

function updateBlinkAndSmile(
  h: ManagedHuman,
  dt: number,
  smileWeight: number
): void {
  h.blinkTimer -= dt;
  if (h.blinkTimer <= 0 && h.blinking <= 0) {
    h.blinking = 0.16;
    h.blinkTimer = 3.2 + ((h.phase * 1.7 + Math.random()) % 2.4);
  }
  let blinkW = 0;
  if (h.blinking > 0) {
    h.blinking -= dt;
    const t = Math.max(0, Math.min(1, h.blinking / 0.16));
    blinkW = Math.sin(t * Math.PI);
  }
  setMorph(h.morphs, 'AK_09_EyeBlinkLeft', blinkW);
  setMorph(h.morphs, 'AK_10_EyeBlinkRight', blinkW);
  if (smileWeight > 0) {
    setMorph(h.morphs, 'AK_44_MouthSmileLeft', smileWeight);
    setMorph(h.morphs, 'AK_45_MouthSmileRight', smileWeight);
  }
}

export function updateAllRocketboxHumans(
  dt: number,
  elapsed: number,
  playerPos: THREE.Vector3
): void {
  const safeDt = Math.min(dt, 0.1);
  for (let i = 0; i < managedHumans.length; i++) {
    const h = managedHumans[i];
    h.root.getWorldPosition(_tmpWorldPos);
    const dy = Math.abs(_tmpWorldPos.y - playerPos.y);
    const dx = _tmpWorldPos.x - playerPos.x;
    const dz = _tmpWorldPos.z - playerPos.z;
    const distSq = dx * dx + dz * dz;

    // Skip far-off characters and different floor elevations (9.5m allows looking down from waterslide tower)
    if (dy > 9.5 || distSq > 75 * 75) continue;

    if (h.kind === 'standing') {
      const farMid = distSq > 35 * 35;
      let stepDt = safeDt;
      if (farMid) {
        h.accumDt += safeDt;
        if (h.accumDt < 0.05) continue;
        stepDt = h.accumDt;
        h.accumDt = 0;
      }
      h.mixer.update(stepDt);

      if (!farMid) {
        // Natural head & neck look-at tracking toward nearby player
        let targetYaw = h.lookBias;
        let targetPitch = 0;
        if (
          distSq < 9 * 9 &&
          !h.disableLookAt &&
          h.currentName !== 'phone_text' &&
          h.currentName !== 'newspaper'
        ) {
          _tmpLookInv.copy(h.root.matrixWorld).invert();
          _tmpLocalPlayer.set(playerPos.x, playerPos.y + 1.55, playerPos.z).applyMatrix4(_tmpLookInv);
          const localDistXZ = Math.hypot(_tmpLocalPlayer.x, _tmpLocalPlayer.z);
          if (localDistXZ > 0.25) {
            const yaw = Math.atan2(_tmpLocalPlayer.x, _tmpLocalPlayer.z);
            if (Math.abs(yaw) < 1.3) {
              targetYaw = THREE.MathUtils.clamp(yaw, -0.52, 0.52);
              const pitch = Math.atan2(_tmpLocalPlayer.y - 1.58, localDistXZ);
              targetPitch = THREE.MathUtils.clamp(pitch, -0.2, 0.2);
            }
          }
        }
        const damp = Math.min(1, stepDt * 5.0);
        h.smoothLookYaw += (targetYaw - h.smoothLookYaw) * damp;
        h.smoothLookPitch += (targetPitch - h.smoothLookPitch) * damp;
        if (Math.abs(h.smoothLookYaw) > 0.003 || Math.abs(h.smoothLookPitch) > 0.003) {
          if (h.neckBone) {
            _tmpOscQ.setFromAxisAngle(_tmpLookAxisYaw, h.smoothLookYaw * 0.35);
            h.neckBone.quaternion.multiply(_tmpOscQ);
            _tmpOscQ.setFromAxisAngle(_tmpLookAxisPitch, -h.smoothLookPitch * 0.35);
            h.neckBone.quaternion.multiply(_tmpOscQ);
          }
          if (h.headBone) {
            _tmpOscQ.setFromAxisAngle(_tmpLookAxisYaw, h.smoothLookYaw * 0.65);
            h.headBone.quaternion.multiply(_tmpOscQ);
            _tmpOscQ.setFromAxisAngle(_tmpLookAxisPitch, -h.smoothLookPitch * 0.65);
            h.headBone.quaternion.multiply(_tmpOscQ);
          }
        }

        // ARKit lip/jaw speech micro-animation during active dialogue
        const isTalking = h.currentName === 'talk' || h.currentName === 'phone_talk';
        let smile = h.targetName === 'wave' ? Math.max(h.smileAmount, 0.34) : h.smileAmount;
        if (isTalking) {
          const talkWave = Math.max(
            0,
            Math.sin(elapsed * 7.4 + h.phase) * 0.55 +
              Math.sin(elapsed * 12.1 + h.phase * 1.7) * 0.45
          );
          setMorph(h.morphs, 'AK_25_JawOpen', 0.03 + talkWave * 0.14);
          setMorph(h.morphs, 'AK_32_MouthFunnel', talkWave * 0.08);
          smile = Math.max(smile, 0.18 + talkWave * 0.08);
        } else {
          setMorph(h.morphs, 'AK_25_JawOpen', 0);
          setMorph(h.morphs, 'AK_32_MouthFunnel', 0);
        }
        updateBlinkAndSmile(h, stepDt, smile);
      }
    } else if (h.kind === 'swimmer') {
      const farSwim = distSq > 30 * 30;
      let stepDt = safeDt;
      if (farSwim) {
        h.accumDt += safeDt;
        if (h.accumDt < 0.05) continue;
        stepDt = h.accumDt;
        h.accumDt = 0;
      }
      updateSwimmerPose(h, elapsed);
      updateBlinkAndSmile(h, stepDt, h.style === 'ring_float' ? 0.2 : 0.14);
    } else if (h.kind === 'hottub') {
      if (h.spine2 && h.baseSpine2Q) {
        const breath = Math.sin(elapsed * 1.45 + h.phase) * 0.024;
        _tmpOscQ.setFromAxisAngle(_swAxisZ, breath);
        h.spine2.quaternion.copy(h.baseSpine2Q).multiply(_tmpOscQ);
      }
      if (h.head && h.baseHeadQ) {
        const yaw = Math.sin(elapsed * 0.65 + h.phase) * 0.22;
        const pitch = Math.sin(elapsed * 0.9 + h.phase) * 0.04;
        _tmpOscQ.setFromAxisAngle(_swAxisX, yaw);
        h.head.quaternion.copy(h.baseHeadQ).multiply(_tmpOscQ);
        _tmpOscQ.setFromAxisAngle(_swAxisZ, pitch);
        h.head.quaternion.multiply(_tmpOscQ);
      }
      const chatOn = h.canTalk && Math.sin(elapsed * 0.55 + h.phase * 1.7) > 0.25;
      let smile = 0.22;
      if (chatOn) {
        const talkWave = Math.max(
          0,
          Math.sin(elapsed * 7.2 + h.phase) * 0.55 + Math.sin(elapsed * 11.4 + h.phase) * 0.45
        );
        setMorph(h.morphs, 'AK_25_JawOpen', 0.02 + talkWave * 0.11);
        setMorph(h.morphs, 'AK_32_MouthFunnel', talkWave * 0.06);
        smile = 0.22 + talkWave * 0.08;
      } else {
        setMorph(h.morphs, 'AK_25_JawOpen', 0);
        setMorph(h.morphs, 'AK_32_MouthFunnel', 0);
      }
      updateBlinkAndSmile(h, safeDt, smile);
    } else {
      // Gentle lifelike breathing & subtle head sway on reclined sunbathers
      if (h.spine2 && h.baseSpine2Q) {
        const breath = Math.sin(elapsed * 1.45 + h.phase) * 0.022;
        _tmpOscQ.setFromAxisAngle(_swAxisZ, breath);
        h.spine2.quaternion.copy(h.baseSpine2Q).multiply(_tmpOscQ);
      }
      if (h.head && h.baseHeadQ) {
        const yaw = Math.sin(elapsed * 0.55 + h.phase) * 0.075;
        const pitch = Math.sin(elapsed * 0.85 + h.phase) * 0.022;
        _tmpOscQ.setFromAxisAngle(_swAxisX, yaw);
        h.head.quaternion.copy(h.baseHeadQ).multiply(_tmpOscQ);
        _tmpOscQ.setFromAxisAngle(_swAxisZ, pitch);
        h.head.quaternion.multiply(_tmpOscQ);
      }
      updateBlinkAndSmile(h, safeDt, 0.16);
    }
  }
}

// ============================================================================
// PUBLIC FACTORY FUNCTIONS
// ============================================================================

const WANTED_STANDING_CLIPS = [
  'idle',
  'idle_breathe',
  'idle_look_around',
  'yawn',
  'walk',
  'stroll',
  'sit_chair_idle',
  'sit_table_idle',
  'talk',
  'listen',
  'wave',
  'phone_talk',
  'phone_text',
  'drink',
  'newspaper',
  'work_table',
];

function syncPropVisibility(rec: ManagedStanding, action: string): void {
  if (rec.phoneProp) rec.phoneProp.visible = action === 'phone_talk' || action === 'phone_text';
  if (rec.cupProp) rec.cupProp.visible = action === 'drink';
  if (rec.paperProp) rec.paperProp.visible = action === 'newspaper';
}

export function createRocketboxStanding(opts: RocketboxStandingOpts): RocketboxStandingController {
  const root = new THREE.Group();
  let loaded = false;
  let desiredAction = opts.idleClip ?? 'idle';
  let desiredSpeed = 1.35;
  let desiredLookBias = 0;
  let record: ManagedStanding | null = null;
  const phase = opts.phase ?? Math.random() * 10;
  const isInitiallySeated =
    desiredAction === 'sit_chair_idle' || desiredAction === 'sit_table_idle';

  const setAction = (name: string) => {
    desiredAction = name;
    if (!record || record.targetName === name) return;
    const nextAction = record.actions.get(name) ?? record.actions.get('idle');
    if (!nextAction) return;
    const prevAction = record.actions.get(record.currentName);
    if (prevAction === nextAction) {
      record.targetName = name;
      syncPropVisibility(record, name);
      return;
    }
    record.targetName = name;
    record.currentName = name;
    syncPropVisibility(record, name);
    nextAction.enabled = true;
    nextAction.reset();
    if (name === 'walk' || name === 'stroll') {
      const nat = record.clipSpeeds.get(name) ?? (name === 'stroll' ? FALLBACK_STROLL_SPEED : FALLBACK_WALK_SPEED);
      nextAction.timeScale = THREE.MathUtils.clamp(record.walkSpeed / nat, 0.65, 1.55);
    } else {
      nextAction.timeScale = 1;
    }
    if (prevAction) {
      nextAction.crossFadeFrom(prevAction, 0.3, false);
    }
    nextAction.play();
  };

  const setWalkSpeed = (mps: number) => {
    desiredSpeed = mps;
    if (!record) return;
    record.walkSpeed = mps;
    if (record.currentName === 'walk' || record.currentName === 'stroll') {
      const act = record.actions.get(record.currentName);
      if (act) {
        const nat =
          record.clipSpeeds.get(record.currentName) ??
          (record.currentName === 'stroll' ? FALLBACK_STROLL_SPEED : FALLBACK_WALK_SPEED);
        act.timeScale = THREE.MathUtils.clamp(mps / nat, 0.65, 1.55);
      }
    }
  };

  const setLookBias = (yaw: number) => {
    desiredLookBias = yaw;
    if (record) record.lookBias = yaw;
  };

  if (isBrowserEnv()) {
    // Grounded soft contact shadow disc beneath feet
    root.add(createContactShadowMesh(isInitiallySeated));

    const task = (async () => {
      const tpl = await loadAvatarTemplate(opts.avatarId, opts.priority ?? 2);
      if (!tpl) return;
      const clipSet = await loadClipSet(tpl.skeleton);

      const clone = SkeletonUtils.clone(tpl.scene);
      if (opts.avatarId === 'Sports_Female_01' && opts.swimwearVariant !== undefined) {
        applySunbatherVariantMaps(clone, opts.swimwearVariant);
      }
      if (opts.heightScale && opts.heightScale !== 1) {
        clone.scale.setScalar(opts.heightScale);
      }
      if (opts.seatYOffset) {
        clone.position.y += opts.seatYOffset;
      }
      root.add(clone);

      // Locate neck, head, and hand bones for accessories, handheld props, and look-at tracking
      let neckBone: THREE.Object3D | undefined;
      let headBone: THREE.Object3D | undefined;
      let rHandBone: THREE.Object3D | undefined;
      let lHandBone: THREE.Object3D | undefined;
      clone.traverse((o) => {
        const k = boneKey(o.name);
        if (k === 'Bip01_Neck') neckBone = o;
        else if (k === 'Bip01_Head') headBone = o;
        else if (k === 'Bip01_R_Hand') rHandBone = o;
        else if (k === 'Bip01_L_Hand') lHandBone = o;
      });
      if (opts.sunglasses && opts.sunglasses !== 'none' && headBone && opts.accessories) {
        const anchor = attachHeadAnchor(headBone, opts.gender === 'female');
        opts.accessories.addSunglasses(anchor, opts.sunglasses, opts.gender === 'female');
      }
      const { phoneProp, cupProp, paperProp } = attachHandheldProps(rHandBone, lHandBone);

      const mixer = new THREE.AnimationMixer(clone);
      const actions = new Map<string, THREE.AnimationAction>();
      const clipSpeeds = new Map<string, number>();

      if (clipSet) {
        const hipScale = clipSet.hipHeight > 0 ? tpl.hipHeight / clipSet.hipHeight : 1;
        for (const clipName of WANTED_STANDING_CLIPS) {
          const entry = clipSet.clips.get(clipName);
          if (!entry) continue;
          // Strip XZ drift whenever a clip carries root motion (e.g. walk, stroll, female phone_talk)
          const stripRootXY = entry.meta.rootMotion !== 'none';
          const bound = bindClipToAvatar(
            entry.clip,
            tpl.bonesByKey,
            Math.abs(hipScale - 1) < 0.005 ? 1 : hipScale,
            stripRootXY
          );
          const act = mixer.clipAction(bound);
          act.setLoop(THREE.LoopRepeat, Infinity);
          actions.set(clipName, act);
          if (entry.meta.speed) {
            clipSpeeds.set(clipName, entry.meta.speed * hipScale);
          }
        }
      }

      const morphs = collectMorphs(clone);
      record = {
        kind: 'standing',
        root,
        mixer,
        actions,
        currentName: '',
        targetName: '',
        walkSpeed: desiredSpeed,
        clipSpeeds,
        morphs,
        smileAmount: opts.smileAmount ?? 0.12,
        phase,
        blinkTimer: 1.5 + (phase % 3.5),
        blinking: 0,
        accumDt: 0,
        neckBone,
        headBone,
        lookBias: desiredLookBias,
        smoothLookYaw: 0,
        smoothLookPitch: 0,
        disableLookAt: !!opts.disableLookAt,
        phoneProp,
        cupProp,
        paperProp,
      };
      managedHumans.push(record);
      loaded = true;

      const startClip = desiredAction;
      desiredAction = '';
      setAction(startClip);
      // Offset phase so crowds and shopkeepers never breathe/stride in lockstep
      const activeAct = actions.get(record.currentName);
      if (activeAct) {
        mixer.setTime(phase % Math.max(0.5, activeAct.getClip().duration));
      }
      if (record.smileAmount > 0) {
        setMorph(morphs, 'AK_44_MouthSmileLeft', record.smileAmount);
        setMorph(morphs, 'AK_45_MouthSmileRight', record.smileAmount);
      }
    })();
    pendingPromises.add(task);
    task.finally(() => pendingPromises.delete(task));
  }

  return {
    root,
    setAction,
    setWalkSpeed,
    setLookBias,
    isLoaded: () => loaded,
  };
}

export function createRocketboxSunbather(opts: RocketboxSunbatherOpts): RocketboxSunbatherController {
  const root = new THREE.Group();
  const headAnchor = new THREE.Group();
  let loaded = false;
  const phase = opts.phase ?? 0;

  if (isBrowserEnv()) {
    const task = (async () => {
      const tpl = await loadAvatarTemplate('Sports_Female_01', 1);
      if (!tpl) return;

      const clone = SkeletonUtils.clone(tpl.scene);
      applySunbatherVariantMaps(clone, opts.swimwearVariant ?? opts.pose);

      const bones = new Map<string, THREE.Object3D>();
      clone.traverse((o) => {
        if ((o as THREE.Bone).isBone || boneKey(o.name).startsWith('Bip01')) {
          const key = boneKey(o.name);
          if (!bones.has(key)) bones.set(key, o);
        }
      });

      root.add(clone);
      const posed = poseSunbatherOnLounger(clone, opts.pose, bones);

      if (posed.head) {
        const mounted = attachHeadAnchor(posed.head, true);
        mounted.add(headAnchor);
        if (opts.sunglasses && opts.sunglasses !== 'none') {
          opts.accessories.addSunglasses(headAnchor, opts.sunglasses, true);
        }
        if (opts.hasHat) {
          opts.accessories.addSunHat(headAnchor, opts.bikiniHex);
        }
      }

      const morphs = collectMorphs(clone);
      // Warm serene poolside smile
      setMorph(morphs, 'AK_44_MouthSmileLeft', 0.16);
      setMorph(morphs, 'AK_45_MouthSmileRight', 0.16);

      managedHumans.push({
        kind: 'sunbather',
        root,
        spine2: posed.spine2,
        head: posed.head,
        baseSpine2Q: posed.baseSpine2Q,
        baseHeadQ: posed.baseHeadQ,
        morphs,
        phase,
        blinkTimer: 1.8 + (phase % 3.2),
        blinking: 0,
      });
      loaded = true;
    })();
    pendingPromises.add(task);
    task.finally(() => pendingPromises.delete(task));
  }

  return {
    root,
    headAnchor,
    isLoaded: () => loaded,
  };
}

// ============================================================================
// SWIMMERS (FREESTYLE, BREASTSTROKE, RING FLOAT) & HOT TUB SOAKERS
// ============================================================================

function collectBipedBones(clone: THREE.Object3D): {
  bones: Map<string, THREE.Object3D>;
  restQuats: Map<string, THREE.Quaternion>;
} {
  const bones = new Map<string, THREE.Object3D>();
  const restQuats = new Map<string, THREE.Quaternion>();
  clone.traverse((o) => {
    const key = boneKey(o.name);
    if ((o as THREE.Bone).isBone || key.startsWith('Bip01')) {
      if (!bones.has(key)) {
        bones.set(key, o);
        restQuats.set(key, o.quaternion.clone());
      }
    }
  });
  return { bones, restQuats };
}

function poseRingFloater(
  model: THREE.Object3D,
  bones: Map<string, THREE.Object3D>
): {
  spine2?: THREE.Object3D;
  head?: THREE.Object3D;
  baseSpine2Q?: THREE.Quaternion;
  baseHeadQ?: THREE.Quaternion;
  baseLFootQ?: THREE.Quaternion;
  baseRFootQ?: THREE.Quaternion;
} {
  const pelvis = bones.get('Bip01_Pelvis');
  if (!pelvis) return {};

  // Cradled comfortably inside the inflatable swim ring (waterY = root.y = y0 + 0.38 -> pelvis y0 + 0.28)
  pelvis.position.set(0, -0.10, -0.05);
  _tmpOscQ.setFromAxisAngle(_swAxisX, -0.84);
  pelvis.quaternion.premultiply(_tmpOscQ);
  model.updateMatrixWorld(true);

  rotateBoneLocal(bones.get('Bip01_Spine'), _swAxisZ, 0.05);
  rotateBoneLocal(bones.get('Bip01_Spine1'), _swAxisZ, 0.06);
  rotateBoneLocal(bones.get('Bip01_Spine2'), _swAxisZ, 0.08);
  rotateBoneLocal(bones.get('Bip01_Neck'), _swAxisZ, 0.14);
  rotateBoneLocal(bones.get('Bip01_Head'), _swAxisZ, 0.18);
  rotateBoneLocal(bones.get('Bip01_L_Clavicle'), _swAxisZ, -0.08);
  rotateBoneLocal(bones.get('Bip01_R_Clavicle'), _swAxisZ, -0.08);
  model.updateMatrixWorld(true);

  // Arms draped comfortably over left & right tube edges
  aimBoneInRootSpace(model, bones.get('Bip01_L_UpperArm'), bones.get('Bip01_L_Forearm'), _swTgt.set(0.36, 0.20, -0.18));
  aimBoneInRootSpace(model, bones.get('Bip01_L_Forearm'), bones.get('Bip01_L_Hand'), _swTgt.set(0.50, 0.14, 0.14));
  aimBoneInRootSpace(model, bones.get('Bip01_R_UpperArm'), bones.get('Bip01_R_Forearm'), _swTgt.set(-0.36, 0.20, -0.18));
  aimBoneInRootSpace(model, bones.get('Bip01_R_Forearm'), bones.get('Bip01_R_Hand'), _swTgt.set(-0.50, 0.14, 0.14));

  // Legs resting forward across front rim, safely above Floor 2 ceiling (worldY >= y0 + 0.14)
  aimBoneInRootSpace(model, bones.get('Bip01_L_Thigh'), bones.get('Bip01_L_Calf'), _swTgt.set(0.11, 0.02, 0.36));
  aimBoneInRootSpace(model, bones.get('Bip01_L_Calf'), bones.get('Bip01_L_Foot'), _swTgt.set(0.12, -0.10, 0.72));
  aimBoneInRootSpace(model, bones.get('Bip01_L_Foot'), bones.get('Bip01_L_Toe0'), _swTgt.set(0.14, -0.03, 0.85));

  aimBoneInRootSpace(model, bones.get('Bip01_R_Thigh'), bones.get('Bip01_R_Calf'), _swTgt.set(-0.11, 0.04, 0.35));
  aimBoneInRootSpace(model, bones.get('Bip01_R_Calf'), bones.get('Bip01_R_Foot'), _swTgt.set(-0.12, -0.09, 0.71));
  aimBoneInRootSpace(model, bones.get('Bip01_R_Foot'), bones.get('Bip01_R_Toe0'), _swTgt.set(-0.14, -0.02, 0.84));

  const spine2 = bones.get('Bip01_Spine2');
  const head = bones.get('Bip01_Head');
  const lFoot = bones.get('Bip01_L_Foot');
  const rFoot = bones.get('Bip01_R_Foot');
  return {
    spine2,
    head,
    baseSpine2Q: spine2?.quaternion.clone(),
    baseHeadQ: head?.quaternion.clone(),
    baseLFootQ: lFoot?.quaternion.clone(),
    baseRFootQ: rFoot?.quaternion.clone(),
  };
}

function createTropicalCocktailMesh(colorHex: string): THREE.Group {
  const cg = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.031, 0.12, 12),
    new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.14,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.88,
    })
  );
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.004, 6, 14),
    new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.6 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.058;
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.17, 6),
    new THREE.MeshStandardMaterial({ color: '#fff7e8', roughness: 0.6 })
  );
  straw.position.set(0.014, 0.06, 0);
  straw.rotation.z = -0.22;
  const umbrella = new THREE.Mesh(
    new THREE.ConeGeometry(0.04, 0.022, 8),
    new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.7, side: THREE.DoubleSide })
  );
  umbrella.position.set(-0.016, 0.105, 0);
  umbrella.rotation.z = 0.3;
  cg.add(glass, rim, straw, umbrella);
  return cg;
}

function poseHotTubSoaker(
  model: THREE.Object3D,
  bones: Map<string, THREE.Object3D>,
  pose: 0 | 1 | 2,
  drinkColor?: string
): {
  spine2?: THREE.Object3D;
  head?: THREE.Object3D;
  baseSpine2Q?: THREE.Quaternion;
  baseHeadQ?: THREE.Quaternion;
} {
  const pelvis = bones.get('Bip01_Pelvis');
  if (!pelvis) return {};

  // Seated on underwater bench inside hot tub (water line at y = 0.84, Floor 2 ceiling at y = 0.0)
  pelvis.position.set(0, 0.50, 0);
  _tmpOscQ.setFromAxisAngle(_swAxisX, -0.22);
  pelvis.quaternion.premultiply(_tmpOscQ);
  model.updateMatrixWorld(true);

  rotateBoneLocal(bones.get('Bip01_Spine'), _swAxisZ, 0.03);
  rotateBoneLocal(bones.get('Bip01_Spine2'), _swAxisZ, 0.04);
  rotateBoneLocal(bones.get('Bip01_Neck'), _swAxisZ, 0.06);
  rotateBoneLocal(bones.get('Bip01_Head'), _swAxisZ, 0.08);
  model.updateMatrixWorld(true);

  // Legs seated forward inside the tub, strictly above y0 = 10.0
  aimBoneInRootSpace(model, bones.get('Bip01_L_Thigh'), bones.get('Bip01_L_Calf'), _swTgt.set(0.12, 0.50, 0.40));
  aimBoneInRootSpace(model, bones.get('Bip01_L_Calf'), bones.get('Bip01_L_Foot'), _swTgt.set(0.12, 0.14, 0.44));
  aimBoneInRootSpace(model, bones.get('Bip01_L_Foot'), bones.get('Bip01_L_Toe0'), _swTgt.set(0.12, 0.10, 0.58));

  aimBoneInRootSpace(model, bones.get('Bip01_R_Thigh'), bones.get('Bip01_R_Calf'), _swTgt.set(-0.12, 0.50, 0.40));
  aimBoneInRootSpace(model, bones.get('Bip01_R_Calf'), bones.get('Bip01_R_Foot'), _swTgt.set(-0.12, 0.14, 0.44));
  aimBoneInRootSpace(model, bones.get('Bip01_R_Foot'), bones.get('Bip01_R_Toe0'), _swTgt.set(-0.12, 0.10, 0.58));

  if (pose === 0) {
    // Both arms casually draped back resting gently along the travertine marble rim
    aimBoneInRootSpace(model, bones.get('Bip01_L_UpperArm'), bones.get('Bip01_L_Forearm'), _swTgt.set(0.36, 0.98, -0.06));
    aimBoneInRootSpace(model, bones.get('Bip01_L_Forearm'), bones.get('Bip01_L_Hand'), _swTgt.set(0.48, 1.00, -0.34));
    aimBoneInRootSpace(model, bones.get('Bip01_R_UpperArm'), bones.get('Bip01_R_Forearm'), _swTgt.set(-0.36, 0.98, -0.06));
    aimBoneInRootSpace(model, bones.get('Bip01_R_Forearm'), bones.get('Bip01_R_Hand'), _swTgt.set(-0.48, 1.00, -0.34));
  } else if (pose === 1) {
    // Casual chat lean: right arm relaxed smoothly along rim, left arm floating comfortably at water edge
    aimBoneInRootSpace(model, bones.get('Bip01_R_UpperArm'), bones.get('Bip01_R_Forearm'), _swTgt.set(-0.36, 0.97, -0.02));
    aimBoneInRootSpace(model, bones.get('Bip01_R_Forearm'), bones.get('Bip01_R_Hand'), _swTgt.set(-0.48, 0.99, -0.30));
    aimBoneInRootSpace(model, bones.get('Bip01_L_UpperArm'), bones.get('Bip01_L_Forearm'), _swTgt.set(0.30, 0.90, 0.08));
    aimBoneInRootSpace(model, bones.get('Bip01_L_Forearm'), bones.get('Bip01_L_Hand'), _swTgt.set(0.28, 0.92, 0.34));
  } else {
    // Right arm draped smoothly on rim, left hand raising a colorful tropical cocktail above water
    aimBoneInRootSpace(model, bones.get('Bip01_R_UpperArm'), bones.get('Bip01_R_Forearm'), _swTgt.set(-0.36, 0.98, -0.04));
    aimBoneInRootSpace(model, bones.get('Bip01_R_Forearm'), bones.get('Bip01_R_Hand'), _swTgt.set(-0.48, 1.00, -0.30));
    aimBoneInRootSpace(model, bones.get('Bip01_L_UpperArm'), bones.get('Bip01_L_Forearm'), _swTgt.set(0.29, 0.95, 0.09));
    aimBoneInRootSpace(model, bones.get('Bip01_L_Forearm'), bones.get('Bip01_L_Hand'), _swTgt.set(0.18, 1.06, 0.31));

    const lHand = bones.get('Bip01_L_Hand');
    if (lHand) {
      model.updateMatrixWorld(true);
      const cocktail = createTropicalCocktailMesh(drinkColor ?? '#ff6b81');
      // Orient cocktail straight upright in root/world space regardless of wrist rotation
      const worldQ = new THREE.Quaternion();
      lHand.getWorldQuaternion(worldQ);
      const rootQ = new THREE.Quaternion();
      model.getWorldQuaternion(rootQ);
      cocktail.quaternion.copy(worldQ).invert().multiply(rootQ);
      cocktail.position.set(0.06, 0.02, 0.03);
      lHand.add(cocktail);
    }
  }

  model.updateMatrixWorld(true);
  const spine2 = bones.get('Bip01_Spine2');
  const head = bones.get('Bip01_Head');
  return {
    spine2,
    head,
    baseSpine2Q: spine2?.quaternion.clone(),
    baseHeadQ: head?.quaternion.clone(),
  };
}

export function createRocketboxSwimmer(opts: RocketboxSwimmerOpts): {
  root: THREE.Group;
  isLoaded: () => boolean;
} {
  const root = new THREE.Group();
  let loaded = false;
  const phase = opts.phase ?? 0;

  if (isBrowserEnv()) {
    const task = (async () => {
      const tpl = await loadAvatarTemplate(opts.avatarId, 1);
      if (!tpl) return;

      const clone = SkeletonUtils.clone(tpl.scene);
      if (opts.avatarId === 'Sports_Female_01' && opts.swimwearVariant !== undefined) {
        applySunbatherVariantMaps(clone, opts.swimwearVariant);
      }
      root.add(clone);

      const { bones, restQuats } = collectBipedBones(clone);
      const ripples: THREE.Mesh[] = [];

      let extra: ReturnType<typeof poseRingFloater> = {};
      if (opts.style === 'ring_float') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.16, 16, 28),
          new THREE.MeshPhysicalMaterial({
            color: opts.ringColor ?? '#ffd166',
            roughness: 0.24,
            clearcoat: 0.72,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.03;
        ring.castShadow = true;
        root.add(ring);
        extra = poseRingFloater(clone, bones);
      } else {
        const rippleGeo = new THREE.RingGeometry(0.24, 0.275, 28);
        rippleGeo.rotateX(-Math.PI / 2);
        const offsets = [0.22, -0.68];
        for (let r = 0; r < offsets.length; r++) {
          const rip = new THREE.Mesh(
            rippleGeo,
            new THREE.MeshBasicMaterial({
              color: '#eefcff',
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
            })
          );
          rip.position.set(0, 0.015, offsets[r]);
          root.add(rip);
          ripples.push(rip);
        }
      }

      const headBone = bones.get('Bip01_Head');
      if (opts.sunglasses && opts.sunglasses !== 'none' && headBone && opts.accessories) {
        const anchor = attachHeadAnchor(headBone, opts.gender === 'female');
        opts.accessories.addSunglasses(anchor, opts.sunglasses, opts.gender === 'female');
      }

      const morphs = collectMorphs(clone);
      setMorph(morphs, 'AK_44_MouthSmileLeft', opts.style === 'ring_float' ? 0.2 : 0.14);
      setMorph(morphs, 'AK_45_MouthSmileRight', opts.style === 'ring_float' ? 0.2 : 0.14);

      const managed: ManagedSwimmer = {
        kind: 'swimmer',
        root,
        model: clone,
        style: opts.style,
        bones,
        restQuats,
        morphs,
        phase,
        blinkTimer: 1.8 + (phase % 3.2),
        blinking: 0,
        accumDt: 0,
        ripples,
        ...extra,
      };
      updateSwimmerPose(managed, phase);
      managedHumans.push(managed);
      loaded = true;
    })();
    pendingPromises.add(task);
    task.finally(() => pendingPromises.delete(task));
  }

  return { root, isLoaded: () => loaded };
}

export function createRocketboxHotTubSoaker(opts: RocketboxHotTubOpts): {
  root: THREE.Group;
  isLoaded: () => boolean;
} {
  const root = new THREE.Group();
  let loaded = false;
  const phase = opts.phase ?? 0;

  if (isBrowserEnv()) {
    const task = (async () => {
      const tpl = await loadAvatarTemplate(opts.avatarId, 1);
      if (!tpl) return;

      const clone = SkeletonUtils.clone(tpl.scene);
      if (opts.avatarId === 'Sports_Female_01' && opts.swimwearVariant !== undefined) {
        applySunbatherVariantMaps(clone, opts.swimwearVariant);
      }
      root.add(clone);

      const { bones } = collectBipedBones(clone);
      const posed = poseHotTubSoaker(clone, bones, opts.pose, opts.drinkColor);

      if (posed.head && opts.sunglasses && opts.sunglasses !== 'none' && opts.accessories) {
        const anchor = attachHeadAnchor(posed.head, opts.gender === 'female');
        opts.accessories.addSunglasses(anchor, opts.sunglasses, opts.gender === 'female');
      }

      const morphs = collectMorphs(clone);
      setMorph(morphs, 'AK_44_MouthSmileLeft', 0.22);
      setMorph(morphs, 'AK_45_MouthSmileRight', 0.22);

      managedHumans.push({
        kind: 'hottub',
        root,
        spine2: posed.spine2,
        head: posed.head,
        baseSpine2Q: posed.baseSpine2Q,
        baseHeadQ: posed.baseHeadQ,
        morphs,
        phase,
        blinkTimer: 1.6 + (phase % 3.0),
        blinking: 0,
        canTalk: true,
      });
      loaded = true;
    })();
    pendingPromises.add(task);
    task.finally(() => pendingPromises.delete(task));
  }

  return { root, isLoaded: () => loaded };
}
