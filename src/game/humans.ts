import * as THREE from 'three';

/**
 * High-craft procedural anatomical 3D human character generator (v2 — visually tuned).
 * Features:
 * - Natural matte-soft PBR skin with subtle warm subsurface sheen (no plastic glaze)
 * - Anatomically proportioned 3D sculpted head (subtle realistic nose, almond orbital
 *   sockets, glossy iris/pupil eyes, soft eyelids, natural lips, rounded chin, ears)
 * - Lush, dense volumetric sculpted hair + fine layered wispy locks & strand textures
 * - Continuous reclined feminine torso/waist/bust/shoulders/slender neck loft
 * - Razor-smooth parametric conformal bikini top & bottoms (zero jagged stair-steps)
 * - Seamlessly embedded continuous bent limbs (shoulders, hips, knees, ankles, wrists),
 *   sculpted 5-finger hands, and arched 5-toed bare feet
 * - Tailored standing NPCs with clean shoulder seams, crisp tuxedo/apron/casual wear
 */

// ============================================================================
// 1. PROCEDURAL PBR TEXTURES (SKIN, FACE, EYES, HAIR, SWIMWEAR, STRAW)
// ============================================================================

const textureCache = new Map<string, THREE.CanvasTexture>();
const materialCache = new Map<string, THREE.Material>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a < 1 ? `rgba(${cr},${cg},${cb},${a})` : `rgb(${cr},${cg},${cb})`;
}

/** Subtle micro-detail body skin texture with natural warm subcutaneous tonal variation */
function createBodySkinTextures(skinHex: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = `bodyskin2:${skinHex}`;
  const bumpKey = `bodyskin2-bump`;
  let map = textureCache.get(key);
  if (!map) {
    const [c, ctx] = makeCanvas(256, 256);
    const [r, g, b] = hexToRgb(skinHex);
    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, 256, 256);

    // Very subtle natural organic skin tone warmth (no blotchy spots)
    for (let i = 0; i < 28; i++) {
      const px = (i * 67 + 23) % 256;
      const py = (i * 97 + 41) % 256;
      const rad = 36 + (i % 4) * 18;
      const warm = i % 2 === 0;
      const grad = ctx.createRadialGradient(px, py, 4, px, py, rad);
      grad.addColorStop(
        0,
        warm
          ? rgbStr(r + 8, g + 1, b - 3, 0.08)
          : rgbStr(r - 7, g - 8, b - 7, 0.06)
      );
      grad.addColorStop(1, rgbStr(r, g, b, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }

    // Ultra-fine imperceptible pore texture
    for (let i = 0; i < 1200; i++) {
      const px = (i * 131 + 17) % 256;
      const py = (i * 211 + 53) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,236,0.025)' : 'rgba(95,55,40,0.022)';
      ctx.fillRect(px, py, 1.2, 1.2);
    }

    map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let bumpMap = textureCache.get(bumpKey);
  if (!bumpMap) {
    const [bc, bctx] = makeCanvas(256, 256);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const px = (i * 149 + 11) % 256;
      const py = (i * 193 + 29) % 256;
      const v = 120 + (i % 16);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(px, py, 1.5, 1.5);
    }
    bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.needsUpdate = true;
    textureCache.set(bumpKey, bumpMap);
  }

  return { map, bumpMap };
}

/**
 * Pixel-aligned 512x512 face skin texture matching getSculptedHeadGeometry UVs:
 *   u = 0.5 -> theta = 0 (center of face)
 *   v = 0.0 -> phi = 0 (crown), v = 0.50 -> eye level, v = 0.66 -> lips, v = 1.0 -> chin/neck base
 */
function createFaceSkinTexture(
  skinHex: string,
  hairHex: string,
  lipHex: string,
  isFemale: boolean,
  hasStubble = false
): THREE.CanvasTexture {
  const key = `face2:${skinHex}:${hairHex}:${lipHex}:${isFemale ? 'f' : 'm'}:${hasStubble ? 's' : 'n'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const [c, ctx] = makeCanvas(W, H);
  const [r, g, b] = hexToRgb(skinHex);
  const [hr, hg, hb] = hexToRgb(hairHex);
  const [lr, lg, lb] = hexToRgb(lipHex);

  // Base skin tone
  ctx.fillStyle = rgbStr(r, g, b);
  ctx.fillRect(0, 0, W, H);

  // Soft natural under-chin/neck ambient modeling
  const jawGrad = ctx.createLinearGradient(0, H * 0.78, 0, H);
  jawGrad.addColorStop(0, rgbStr(r, g, b, 0));
  jawGrad.addColorStop(0.65, rgbStr(r - 18, g - 18, b - 16, 0.24));
  jawGrad.addColorStop(1, rgbStr(r - 28, g - 26, b - 24, 0.36));
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, H * 0.78, W, H * 0.22);

  // Natural curved hairline descending gracefully over upper forehead (v ≈ 0.35 center, 0.40 temples)
  const topGrad = ctx.createLinearGradient(0, 0, 0, H * 0.37);
  topGrad.addColorStop(0, rgbStr(hr * 0.9, hg * 0.9, hb * 0.9, 0.96));
  topGrad.addColorStop(0.74, rgbStr(hr * 0.92, hg * 0.92, hb * 0.92, 0.85));
  topGrad.addColorStop(0.92, rgbStr(hr * 0.95, hg * 0.95, hb * 0.95, 0.32));
  topGrad.addColorStop(1, rgbStr(r, g, b, 0));
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, H * 0.37);

  // Back & sides of cranium hair coverage (blends cleanly under volumetric hair)
  const backGradL = ctx.createLinearGradient(W * 0.21, 0, W * 0.33, 0);
  backGradL.addColorStop(0, rgbStr(hr * 0.9, hg * 0.9, hb * 0.9, 0.95));
  backGradL.addColorStop(1, rgbStr(r, g, b, 0));
  ctx.fillStyle = backGradL;
  ctx.fillRect(0, 0, W * 0.33, H * 0.68);

  const backGradR = ctx.createLinearGradient(W * 0.79, 0, W * 0.67, 0);
  backGradR.addColorStop(0, rgbStr(hr * 0.9, hg * 0.9, hb * 0.9, 0.95));
  backGradR.addColorStop(1, rgbStr(r, g, b, 0));
  ctx.fillStyle = backGradR;
  ctx.fillRect(W * 0.67, 0, W * 0.33, H * 0.68);

  // Natural warm cheek blush (centered at cheekbones u ≈ 0.5 ± 0.095, v ≈ 0.575)
  for (const side of [-1, 1]) {
    const cx = W * (0.5 + side * 0.095);
    const cy = H * 0.575;
    const blush = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    blush.addColorStop(0, rgbStr(Math.min(255, r + 24), g - 12, b - 14, isFemale ? 0.28 : 0.14));
    blush.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 38, cy - 38, 76, 76);
  }

  // Gentle nose bridge highlight & very subtle soft nostril shadow
  const noseHi = ctx.createRadialGradient(W * 0.5, H * 0.545, 1, W * 0.5, H * 0.545, 14);
  noseHi.addColorStop(0, rgbStr(Math.min(255, r + 16), Math.min(255, g + 12), Math.min(255, b + 8), 0.26));
  noseHi.addColorStop(1, rgbStr(r, g, b, 0));
  ctx.fillStyle = noseHi;
  ctx.fillRect(W * 0.46, H * 0.50, W * 0.08, H * 0.10);

  for (const side of [-1, 1]) {
    const nx = W * (0.5 + side * 0.013);
    const ny = H * 0.594;
    const nGrad = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, 4.5);
    nGrad.addColorStop(0, rgbStr(r - 42, g - 42, b - 40, 0.42));
    nGrad.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = nGrad;
    ctx.fillRect(nx - 6, ny - 6, 12, 12);
  }

  // Soft eye makeup, crease, lash line & natural feathered eyebrows (u = 0.5 ± 0.064, v = 0.495)
  for (const side of [-1, 1]) {
    const ex = W * (0.5 + side * 0.064);
    const ey = H * 0.495;

    // Gentle orbital depth
    const sock = ctx.createRadialGradient(ex, ey - 3, 2, ex, ey, 22);
    sock.addColorStop(0, rgbStr(r - 24, g - 26, b - 24, isFemale ? 0.30 : 0.22));
    sock.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = sock;
    ctx.fillRect(ex - 26, ey - 24, 52, 48);

    // Subtle eyelid crease
    ctx.strokeStyle = rgbStr(r - 45, g - 46, b - 44, 0.45);
    ctx.lineWidth = isFemale ? 1.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(ex - side * 14, ey - 5);
    ctx.quadraticCurveTo(ex, ey - 13, ex + side * 15, ey - 4);
    ctx.stroke();

    // Crisp dark upper lash line & soft lower lash smudge
    ctx.strokeStyle = rgbStr(
      Math.min(44, hr * 0.4),
      Math.min(34, hg * 0.36),
      Math.min(30, hb * 0.36),
      isFemale ? 0.9 : 0.65
    );
    ctx.lineWidth = isFemale ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.moveTo(ex - side * 14, ey + 1);
    ctx.quadraticCurveTo(ex, ey - 7, ex + side * 15, ey + 0.5);
    ctx.stroke();

    // Natural multi-stroke feathered EYEBROWS
    const browR = Math.max(24, hr * 0.72);
    const browG = Math.max(18, hg * 0.68);
    const browB = Math.max(14, hb * 0.65);
    ctx.strokeStyle = rgbStr(browR, browG, browB, 0.85);
    ctx.lineCap = 'round';
    const strokes = isFemale ? 16 : 20;
    for (let s = 0; s < strokes; s++) {
      const f = s / (strokes - 1);
      const bx0 = ex - side * 15 + side * f * 33;
      const arch = Math.sin(f * Math.PI * 0.9) * (isFemale ? 6.2 : 3.6);
      const by0 = H * 0.450 - arch + (f > 0.72 ? (f - 0.72) * 6.5 : 0);
      ctx.lineWidth = isFemale ? (2.6 - f * 1.1) : (3.8 - f * 1.2);
      ctx.beginPath();
      ctx.moveTo(bx0, by0 + 1.4);
      ctx.lineTo(bx0 + side * 4.2, by0 - 1.4);
      ctx.stroke();
    }
  }

  // Subtle refined masculine jawline stubble
  if (hasStubble && !isFemale) {
    const stubGrad = ctx.createRadialGradient(W * 0.5, H * 0.74, 10, W * 0.5, H * 0.74, 72);
    stubGrad.addColorStop(0, rgbStr(hr * 0.45, hg * 0.45, hb * 0.45, 0.22));
    stubGrad.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = stubGrad;
    ctx.fillRect(W * 0.34, H * 0.62, W * 0.32, H * 0.22);
  }

  // Sculpted natural smiling LIPS (u = 0.5, v = 0.668)
  const lipCx = W * 0.5;
  const lipCy = H * 0.668;
  const lipW = isFemale ? 27 : 28;

  // Upper lip with Cupid's bow & gentle smile lift at corners
  ctx.fillStyle = rgbStr(lr, lg, lb, isFemale ? 0.88 : 0.58);
  ctx.beginPath();
  ctx.moveTo(lipCx - lipW, lipCy - 1.5);
  ctx.quadraticCurveTo(lipCx - lipW * 0.46, lipCy - 8.5, lipCx - 5, lipCy - 7.4);
  ctx.quadraticCurveTo(lipCx, lipCy - 4.4, lipCx + 5, lipCy - 7.4);
  ctx.quadraticCurveTo(lipCx + lipW * 0.46, lipCy - 8.5, lipCx + lipW, lipCy - 1.5);
  ctx.quadraticCurveTo(lipCx, lipCy + 2.2, lipCx - lipW, lipCy - 1.5);
  ctx.closePath();
  ctx.fill();

  // Soft fuller lower lip
  ctx.fillStyle = rgbStr(Math.min(255, lr + 14), Math.min(255, lg + 10), Math.min(255, lb + 10), isFemale ? 0.86 : 0.54);
  ctx.beginPath();
  ctx.moveTo(lipCx - lipW * 0.92, lipCy - 0.8);
  ctx.quadraticCurveTo(lipCx, lipCy + 13.0, lipCx + lipW * 0.92, lipCy - 0.8);
  ctx.quadraticCurveTo(lipCx, lipCy + 1.8, lipCx - lipW * 0.92, lipCy - 0.8);
  ctx.closePath();
  ctx.fill();

  // Delicate smile seam line
  ctx.strokeStyle = rgbStr(lr * 0.45, lg * 0.38, lb * 0.38, 0.68);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(lipCx - lipW * 0.96, lipCy - 1.2);
  ctx.quadraticCurveTo(lipCx, lipCy + 2.2, lipCx + lipW * 0.96, lipCy - 1.2);
  ctx.stroke();

  if (isFemale) {
    const gloss = ctx.createRadialGradient(lipCx, lipCy + 6, 1, lipCx, lipCy + 6, 11);
    gloss.addColorStop(0, 'rgba(255,245,245,0.36)');
    gloss.addColorStop(1, 'rgba(255,245,245,0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(lipCx - 13, lipCy, 26, 13);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Realistic eyeball texture with white sclera, limbal ring, detailed radial iris, pupil, catchlight */
function createEyeTexture(irisHex: string): THREE.CanvasTexture {
  const key = `eye2:${irisHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f4f0eb';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  const scleraShade = ctx.createRadialGradient(cx, cy, 38, cx, cy, 124);
  scleraShade.addColorStop(0, 'rgba(255,250,248,0)');
  scleraShade.addColorStop(0.75, 'rgba(215,190,185,0.3)');
  scleraShade.addColorStop(1, 'rgba(180,145,140,0.45)');
  ctx.fillStyle = scleraShade;
  ctx.fillRect(0, 0, 256, 256);

  const [ir, ig, ib] = hexToRgb(irisHex);
  const irisR = 35;

  ctx.fillStyle = rgbStr(ir * 0.34, ig * 0.34, ib * 0.34);
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 2.5, 0, Math.PI * 2);
  ctx.fill();

  const irisGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, irisR);
  irisGrad.addColorStop(0, rgbStr(Math.min(255, ir + 42), Math.min(255, ig + 36), Math.min(255, ib + 20)));
  irisGrad.addColorStop(0.65, rgbStr(ir, ig, ib));
  irisGrad.addColorStop(1, rgbStr(ir * 0.45, ig * 0.45, ib * 0.45));
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0
        ? rgbStr(Math.min(255, ir + 52), Math.min(255, ig + 46), Math.min(255, ib + 30), 0.35)
        : rgbStr(ir * 0.3, ig * 0.3, ib * 0.3, 0.3);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12);
    ctx.lineTo(cx + Math.cos(a) * (irisR - 2), cy + Math.sin(a) * (irisR - 2));
    ctx.stroke();
  }

  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(cx - 8, cy - 8, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.beginPath();
  ctx.arc(cx + 9, cy + 8, 2.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Fine silky multi-strand hair texture */
function createHairTexture(hairHex: string): THREE.CanvasTexture {
  const key = `hair2:${hairHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  const [r, g, b] = hexToRgb(hairHex);
  ctx.fillStyle = rgbStr(r, g, b);
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 280; i++) {
    const x = (i / 280) * 256;
    const shift = ((i * 37) % 35) - 17;
    ctx.strokeStyle = rgbStr(r + shift * 1.2, g + shift * 1.1, b + shift * 0.9, 0.5);
    ctx.lineWidth = 1.0 + (i % 3) * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + Math.sin(i) * 3, 85, x - Math.sin(i) * 3, 170, x, 256);
    ctx.stroke();
  }

  const sheen = ctx.createLinearGradient(0, 55, 0, 145);
  sheen.addColorStop(0, 'rgba(255,248,235,0)');
  sheen.addColorStop(0.5, 'rgba(255,248,235,0.12)');
  sheen.addColorStop(1, 'rgba(255,248,235,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 55, 256, 90);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Woven knit swimsuit / tailored clothing fabric texture */
function createFabricTexture(hex: string, ribbed = false): THREE.CanvasTexture {
  const key = `fab2:${hex}:${ribbed ? 'r' : 'p'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(128, 128);
  const [r, g, b] = hexToRgb(hex);
  ctx.fillStyle = rgbStr(r, g, b);
  ctx.fillRect(0, 0, 128, 128);

  if (ribbed) {
    for (let x = 0; x < 128; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(x, 0, 2, 128);
    }
  } else {
    for (let y = 0; y < 128; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, 128, 1);
    }
    for (let x = 0; x < 128; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, 0, 1, 128);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Natural woven raffia straw texture for sun hats */
function createStrawTexture(): THREE.CanvasTexture {
  const key = 'straw2:natural';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#e0c798';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(148,110,58,0.3)' : 'rgba(255,244,218,0.24)';
    ctx.fillRect(0, y, 256, 3);
    for (let x = y % 12 === 0 ? 0 : 8; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(130,92,42,0.24)';
      ctx.fillRect(x, y, 7, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Soft natural realistic skin PBR material — NO oily plastic clearcoat! */
function getSkinMaterial(skinHex: string, sunKissed = false): THREE.MeshPhysicalMaterial {
  const key = `skinmat2:${skinHex}:${sunKissed ? 'sun' : 'std'}`;
  const cached = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (cached) return cached;

  const { map, bumpMap } = createBodySkinTextures(skinHex);
  const base = new THREE.Color(skinHex);
  const sheenColor = base.clone().lerp(new THREE.Color('#ff9d80'), 0.35);

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.0014,
    roughness: sunKissed ? 0.66 : 0.72,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.82,
    sheenColor,
    clearcoat: 0.0,
    envMapIntensity: 0.45,
  });
  materialCache.set(key, mat);
  return mat;
}

function getHairMaterial(hairHex: string, glossy = true): THREE.MeshPhysicalMaterial {
  const key = `hairmat3:${hairHex}:${glossy ? 'g' : 'm'}`;
  const cached = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (cached) return cached;

  const tex = createHairTexture(hairHex);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.0025,
    roughness: glossy ? 0.58 : 0.72,
    metalness: 0.0,
    sheen: glossy ? 0.32 : 0.18,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(hairHex).lerp(new THREE.Color('#fff2dc'), 0.25),
    clearcoat: 0.0,
    side: THREE.DoubleSide,
  });
  materialCache.set(key, mat);
  return mat;
}

function getFabricMaterial(hex: string, ribbed = false): THREE.MeshPhysicalMaterial {
  const key = `fabmat2:${hex}:${ribbed ? 'r' : 'p'}`;
  const cached = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (cached) return cached;

  const tex = createFabricTexture(hex, ribbed);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: ribbed ? 0.0032 : 0.0018,
    roughness: ribbed ? 0.68 : 0.80,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.2),
    side: THREE.DoubleSide,
  });
  materialCache.set(key, mat);
  return mat;
}

// ============================================================================
// 2. SMOOTH ANATOMICAL GEOMETRY ENGINE (TWIST-FREE PARALLEL-TRANSPORT LOFTS)
// ============================================================================

function gaussian(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-d * d);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface FrameSample {
  C: THREE.Vector3;
  T: THREE.Vector3;
  N: THREE.Vector3;
  B: THREE.Vector3;
}

function buildParallelTransportFrames(
  curve: THREE.CatmullRomCurve3,
  steps: number,
  initialHintNormal: THREE.Vector3
): FrameSample[] {
  const frames: FrameSample[] = [];
  const tangents: THREE.Vector3[] = [];
  const centers: THREE.Vector3[] = [];

  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    centers.push(curve.getPointAt(s));
    tangents.push(curve.getTangentAt(s).normalize());
  }

  const n0 = initialHintNormal
    .clone()
    .addScaledVector(tangents[0], -initialHintNormal.dot(tangents[0]));
  if (n0.lengthSq() < 1e-5) {
    n0.set(1, 0, 0).cross(tangents[0]);
    if (n0.lengthSq() < 1e-5) n0.set(0, 0, 1).cross(tangents[0]);
  }
  n0.normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  frames.push({ C: centers[0], T: tangents[0], N: n0, B: b0 });

  const q = new THREE.Quaternion();
  for (let i = 1; i <= steps; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const ni = frames[i - 1].N.clone().applyQuaternion(q);
    ni.addScaledVector(tangents[i], -ni.dot(tangents[i])).normalize();
    const bi = new THREE.Vector3().crossVectors(tangents[i], ni).normalize();
    frames.push({ C: centers[i], T: tangents[i], N: ni, B: bi });
  }
  return frames;
}

function sampleFrameAt(frames: FrameSample[], curve: THREE.CatmullRomCurve3, s: number): FrameSample {
  const maxIdx = frames.length - 1;
  const f = Math.max(0, Math.min(maxIdx - 1e-6, s * maxIdx));
  const i0 = Math.floor(f);
  const i1 = Math.min(maxIdx, i0 + 1);
  const a = f - i0;
  const C = curve.getPointAt(Math.max(0, Math.min(1, s)));
  const T = frames[i0].T.clone().lerp(frames[i1].T, a).normalize();
  const N = frames[i0].N.clone().lerp(frames[i1].N, a).normalize();
  const B = frames[i0].B.clone().lerp(frames[i1].B, a).normalize();
  return { C, T, N, B };
}

function createAnatomicalTube(
  curve: THREE.CatmullRomCurve3,
  profileFn: (s: number, theta: number) => { rN: number; rB: number; dN?: number; dB?: number },
  lengthSegs: number,
  radialSegs: number,
  initialHintNormal: THREE.Vector3,
  capStart = true,
  capEnd = true
): THREE.BufferGeometry {
  const sValues: { s: number; capScale: number; axialShift: number }[] = [];
  if (capStart) {
    sValues.push({ s: 0, capScale: 0.01, axialShift: -0.024 });
    sValues.push({ s: 0, capScale: 0.58, axialShift: -0.017 });
    sValues.push({ s: 0, capScale: 0.90, axialShift: -0.007 });
  }
  for (let i = 0; i <= lengthSegs; i++) {
    sValues.push({ s: i / lengthSegs, capScale: 1, axialShift: 0 });
  }
  if (capEnd) {
    sValues.push({ s: 1, capScale: 0.90, axialShift: 0.007 });
    sValues.push({ s: 1, capScale: 0.58, axialShift: 0.016 });
    sValues.push({ s: 1, capScale: 0.01, axialShift: 0.022 });
  }

  const frames = buildParallelTransportFrames(curve, lengthSegs, initialHintNormal);
  const stride = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ri = 0; ri < sValues.length; ri++) {
    const { s, capScale, axialShift } = sValues[ri];
    const f = frames[Math.round(s * lengthSegs)];

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const prof = profileFn(s, theta);
      const rN = prof.rN * capScale;
      const rB = prof.rB * capScale;
      const dN = (prof.dN ?? 0) * capScale;
      const dB = (prof.dB ?? 0) * capScale;

      const cth = Math.cos(theta);
      const sth = Math.sin(theta);

      positions.push(
        f.C.x + f.T.x * axialShift + f.N.x * (rN * cth + dN) + f.B.x * (rB * sth + dB),
        f.C.y + f.T.y * axialShift + f.N.y * (rN * cth + dN) + f.B.y * (rB * sth + dB),
        f.C.z + f.T.z * axialShift + f.N.z * (rN * cth + dN) + f.B.z * (rB * sth + dB)
      );
      uvs.push(u, s);
    }
  }

  for (let ri = 0; ri < sValues.length - 1; ri++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = ri * stride + j;
      const b = ri * stride + j + 1;
      const c = (ri + 1) * stride + j;
      const d = (ri + 1) * stride + j + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 3. REFINED SCULPTED 3D HEAD (NATURAL PROPORTIONS, EYES, VOLUMETRIC HAIR)
// ============================================================================

const headGeoCache = new Map<string, THREE.BufferGeometry>();

function getSculptedHeadGeometry(isFemale: boolean, highDetail = true): THREE.BufferGeometry {
  const key = `head2:${isFemale ? 'f' : 'm'}:${highDetail ? 'hi' : 'md'}`;
  const cached = headGeoCache.get(key);
  if (cached) return cached;

  const uSegs = highDetail ? 44 : 28;
  const vSegs = highDetail ? 36 : 22;
  const stride = uSegs + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rxBase = isFemale ? 0.075 : 0.080;
  const ryBase = isFemale ? 0.110 : 0.116;
  const rzBase = isFemale ? 0.092 : 0.097;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const phi = Math.max(0.002, Math.min(Math.PI - 0.002, v * Math.PI));
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let x = rxBase * sinP * sinT;
      let y = ryBase * cosP;
      let z = rzBase * sinP * cosT;

      // Occiput back cranium fullness + clean nape taper
      if (cosT < 0) {
        const backAmt = -cosT;
        z -= gaussian(v, 0.42, 0.25) * 0.013 * backAmt;
        z += smoothstep(0.62, 0.92, v) * 0.020 * backAmt;
        x *= 1 + gaussian(v, 0.34, 0.22) * 0.05 * backAmt;
      }

      // Soft natural oval jawline & gentle rounded chin (NO sharp cone pinch!)
      if (v > 0.52) {
        const lowerT = smoothstep(0.52, 0.96, v);
        const jawTaper = isFemale ? 0.26 : 0.18;
        x *= 1.0 - lowerT * jawTaper * (0.45 + 0.55 * Math.max(0, cosT));
        if (!isFemale) {
          const jawCorner = gaussian(v, 0.72, 0.09) * gaussian(Math.abs(theta), 1.05, 0.35);
          x += Math.sign(sinT) * jawCorner * 0.0055;
        }
      }

      const frontMask = smoothstep(-0.1, 0.45, cosT);
      if (frontMask > 0) {
        const absU = Math.abs(u - 0.5);

        // Subtle brow ridge
        const brow = gaussian(v, 0.445, 0.032) * gaussian(absU, 0.064, 0.055) * frontMask;
        z += brow * (isFemale ? 0.0026 : 0.0046);

        // Soft recessed orbital sockets (centered at absU = 0.064, v = 0.495)
        const socket = gaussian(v, 0.495, 0.035) * gaussian(absU, 0.064, 0.032) * frontMask;
        z -= socket * 0.0085;

        // Soft sculpted eyelid rims
        const upperLid = gaussian(v, 0.474, 0.012) * gaussian(absU, 0.064, 0.026) * frontMask;
        const lowerLid = gaussian(v, 0.518, 0.013) * gaussian(absU, 0.064, 0.025) * frontMask;
        z += upperLid * 0.0038 + lowerLid * 0.0026;

        // Anatomically refined realistic 3D nose (proportional — no exaggerated spike!)
        const noseBridge =
          smoothstep(0.45, 0.505, v) *
          (1 - smoothstep(0.568, 0.610, v)) *
          gaussian(absU, 0, 0.015) *
          frontMask;
        const noseTip = gaussian(v, 0.576, 0.022) * gaussian(absU, 0, 0.019) * frontMask;
        const noseWings = gaussian(v, 0.584, 0.015) * gaussian(absU, 0.017, 0.012) * frontMask;
        const underNose = gaussian(v, 0.612, 0.011) * gaussian(absU, 0, 0.020) * frontMask;
        z += noseBridge * (isFemale ? 0.0082 : 0.0102);
        z += noseTip * (isFemale ? 0.0105 : 0.0125);
        z += noseWings * 0.0045;
        z -= underNose * 0.0028;

        // Soft cheekbones
        const cheekBone = gaussian(v, 0.565, 0.055) * gaussian(absU, 0.095, 0.048) * frontMask;
        z += cheekBone * (isFemale ? 0.0052 : 0.0042);
        x += Math.sign(sinT) * cheekBone * 0.0035;

        // Soft sculpted 3D lips & gently rounded chin
        const mouthSpan = gaussian(absU, 0, isFemale ? 0.044 : 0.046);
        const upperLip = gaussian(v, 0.654, 0.015) * mouthSpan * frontMask;
        const lipGroove = gaussian(v, 0.669, 0.007) * mouthSpan * frontMask;
        const lowerLip = gaussian(v, 0.685, 0.017) * gaussian(absU, 0, 0.038) * frontMask;
        const chinDip = gaussian(v, 0.722, 0.018) * gaussian(absU, 0, 0.038) * frontMask;
        const chinProm = gaussian(v, 0.790, 0.052) * gaussian(absU, 0, 0.055) * frontMask;

        z += upperLip * (isFemale ? 0.0058 : 0.0050);
        z -= lipGroove * 0.0026;
        z += lowerLip * (isFemale ? 0.0068 : 0.0056);
        z -= chinDip * 0.0032;
        z += chinProm * (isFemale ? 0.0065 : 0.0092);
      }

      if (v > 0.87) {
        const baseBlend = smoothstep(0.87, 1.0, v);
        y = THREE.MathUtils.lerp(y, -ryBase * 0.90, baseBlend * 0.42);
      }

      positions.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + iu + 1;
      const c = (iv + 1) * stride + iu;
      const d = (iv + 1) * stride + iu + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  headGeoCache.set(key, geo);
  return geo;
}

function createSculptedEar(side: -1 | 1, skinMat: THREE.Material): THREE.Group {
  const ear = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.020, 0.007),
    new THREE.Vector3(side * 0.006, 0.024, -0.004),
    new THREE.Vector3(side * 0.010, 0.006, -0.012),
    new THREE.Vector3(side * 0.007, -0.014, -0.008),
    new THREE.Vector3(side * 0.002, -0.022, 0.002),
  ]);
  ear.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0048, 6, false), skinMat));

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), skinMat);
  shell.scale.set(0.42, 1.32, 0.78);
  shell.position.set(side * 0.003, -0.002, -0.003);
  ear.add(shell);
  return ear;
}

/**
 * Generates lush, full volumetric sculpted hair (continuous coiffure volume +
 * natural lower forehead hairline + wispy accent locks — zero sparse banana-peel gaps!).
 */
function addRealisticHair(
  headGroup: THREE.Group,
  style: 'long-reclined' | 'long-wavy' | 'bob' | 'ponytail' | 'short-part' | 'cropped',
  hairHex: string,
  isFemale: boolean,
  highDetail: boolean
): void {
  const isLong = style === 'long-reclined' || style === 'long-wavy' || style === 'bob' || style === 'ponytail';
  const hairMat = getHairMaterial(hairHex, isLong);
  const hairHighlightMat = getHairMaterial(
    '#' + new THREE.Color(hairHex).lerp(new THREE.Color('#f7dfb2'), 0.16).getHexString(),
    isLong
  );

  // Helper to build a smooth continuous sculpted hair canopy/curtain shell around the head
  const buildHairShell = (
    rings: { y: number; zOff: number; rx: number; rzBack: number; rzFront: number; openHalfAngle: number }[],
    radialSegs = 28
  ) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const stride = radialSegs + 1;

    for (let ir = 0; ir < rings.length; ir++) {
      const r = rings[ir];
      const v = ir / (rings.length - 1);
      // Sweep around back & sides from +openHalfAngle -> 2*PI - openHalfAngle (theta=0 is front face!)
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const theta = THREE.MathUtils.lerp(r.openHalfAngle, Math.PI * 2 - r.openHalfAngle, u);
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const rz = cosT >= 0 ? r.rzFront : r.rzBack;
        // Soft natural hair wave ripples around the perimeter
        const wave = Math.sin(theta * 5 + ir * 0.7) * 0.0038 * smoothstep(0.25, 0.9, v);
        const x = (r.rx + wave) * sinT;
        const z = r.zOff + (rz + wave) * cosT;
        pos.push(x, r.y, z);
        uv.push(u * 2.5, v * 1.5);
      }
    }

    for (let ir = 0; ir < rings.length - 1; ir++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = ir * stride + j;
        const b = ir * stride + j + 1;
        const c = (ir + 1) * stride + j;
        const d = (ir + 1) * stride + j + 1;
        idx.push(a, c, d);
        idx.push(a, d, b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, hairMat);
    m.castShadow = true;
    headGroup.add(m);
  };

  const addAccentStrand = (pts: THREE.Vector3[], width: number, thickness: number, hi = false) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = createAnatomicalTube(
      curve,
      (s) => {
        const env = Math.sin(Math.pow(s, 0.75) * Math.PI * 0.92) * 0.85 + 0.15 * (1 - s);
        return { rN: thickness * env, rB: width * env };
      },
      12,
      6,
      new THREE.Vector3(0, 0, 1),
      false,
      true
    );
    headGroup.add(new THREE.Mesh(geo, hi ? hairHighlightMat : hairMat));
  };

  // Fitted scalp dome base (covers crown & temples seamlessly)
  const scalpGeo = new THREE.SphereGeometry(
    isFemale ? 0.088 : 0.092,
    highDetail ? 22 : 14,
    highDetail ? 16 : 10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.58
  );
  scalpGeo.scale(0.95, 1.24, 1.07);
  const scalp = new THREE.Mesh(scalpGeo, hairMat);
  scalp.position.set(0, 0.012, -0.008);
  scalp.rotation.x = -0.26;
  headGroup.add(scalp);

  if (style === 'long-reclined') {
    // Full lush wavy resort hair hugging the upper forehead, framing both cheeks,
    // and feathering smoothly backward across the bolster pillow & shoulders!
    buildHairShell(
      [
        { y: 0.123, zOff: -0.005, rx: 0.004, rzBack: 0.004, rzFront: 0.004, openHalfAngle: 0.0 },
        { y: 0.114, zOff: -0.004, rx: 0.064, rzBack: 0.078, rzFront: 0.076, openHalfAngle: 0.02 },
        { y: 0.084, zOff: -0.006, rx: 0.088, rzBack: 0.102, rzFront: 0.092, openHalfAngle: 0.34 },
        { y: 0.036, zOff: -0.012, rx: 0.096, rzBack: 0.108, rzFront: 0.086, openHalfAngle: 0.68 },
        { y: -0.020, zOff: -0.022, rx: 0.106, rzBack: 0.106, rzFront: 0.080, openHalfAngle: 0.86 },
        { y: -0.085, zOff: -0.038, rx: 0.122, rzBack: 0.100, rzFront: 0.072, openHalfAngle: 1.02 },
        { y: -0.155, zOff: -0.056, rx: 0.128, rzBack: 0.086, rzFront: 0.054, openHalfAngle: 1.18 },
        { y: -0.210, zOff: -0.072, rx: 0.105, rzBack: 0.052, rzFront: 0.024, openHalfAngle: 1.48 },
      ],
      highDetail ? 32 : 20
    );

    // Soft side-swept bangs framing upper forehead so forehead looks naturally proportioned!
    addAccentStrand(
      [
        new THREE.Vector3(-0.022, 0.114, 0.046),
        new THREE.Vector3(0.026, 0.082, 0.086),
        new THREE.Vector3(0.068, 0.042, 0.076),
        new THREE.Vector3(0.088, -0.022, 0.048),
        new THREE.Vector3(0.102, -0.095, 0.025),
      ],
      0.028,
      0.011,
      true
    );
    addAccentStrand(
      [
        new THREE.Vector3(-0.022, 0.114, 0.042),
        new THREE.Vector3(-0.056, 0.076, 0.082),
        new THREE.Vector3(-0.082, 0.026, 0.066),
        new THREE.Vector3(-0.096, -0.048, 0.038),
        new THREE.Vector3(-0.112, -0.125, 0.014),
      ],
      0.026,
      0.011,
      false
    );

    // Subtle wispy layered strands over shoulders for organic flow
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const idx = Math.floor(i / 2);
      addAccentStrand(
        [
          new THREE.Vector3(side * (0.042 + idx * 0.015), 0.098, 0.032 - idx * 0.025),
          new THREE.Vector3(side * (0.092 + idx * 0.010), 0.018, 0.026 - idx * 0.032),
          new THREE.Vector3(side * (0.115 + idx * 0.014), -0.085, 0.010 - idx * 0.035),
          new THREE.Vector3(side * (0.132 + idx * 0.016), -0.175, -0.012 - idx * 0.03),
        ],
        0.020,
        0.0085,
        idx === 1
      );
    }
  } else if (style === 'long-wavy') {
    buildHairShell(
      [
        { y: 0.122, zOff: -0.006, rx: 0.022, rzBack: 0.028, rzFront: 0.024, openHalfAngle: 0.02 },
        { y: 0.104, zOff: -0.004, rx: 0.074, rzBack: 0.088, rzFront: 0.084, openHalfAngle: 0.08 },
        { y: 0.072, zOff: -0.008, rx: 0.090, rzBack: 0.104, rzFront: 0.090, openHalfAngle: 0.44 },
        { y: 0.025, zOff: -0.012, rx: 0.095, rzBack: 0.106, rzFront: 0.084, openHalfAngle: 0.74 },
        { y: -0.045, zOff: -0.020, rx: 0.102, rzBack: 0.102, rzFront: 0.074, openHalfAngle: 0.96 },
        { y: -0.130, zOff: -0.028, rx: 0.112, rzBack: 0.094, rzFront: 0.064, openHalfAngle: 1.08 },
        { y: -0.205, zOff: -0.032, rx: 0.106, rzBack: 0.080, rzFront: 0.052, openHalfAngle: 1.22 },
      ],
      highDetail ? 28 : 18
    );
    // Soft parted forehead sweep
    addAccentStrand(
      [
        new THREE.Vector3(-0.018, 0.112, 0.044),
        new THREE.Vector3(0.034, 0.078, 0.084),
        new THREE.Vector3(0.076, 0.028, 0.064),
        new THREE.Vector3(0.092, -0.065, 0.032),
      ],
      0.025,
      0.010,
      true
    );
    addAccentStrand(
      [
        new THREE.Vector3(-0.018, 0.112, 0.042),
        new THREE.Vector3(-0.052, 0.076, 0.082),
        new THREE.Vector3(-0.082, 0.022, 0.058),
        new THREE.Vector3(-0.094, -0.072, 0.026),
      ],
      0.024,
      0.010,
      false
    );
  } else if (style === 'bob') {
    buildHairShell(
      [
        { y: 0.122, zOff: -0.006, rx: 0.022, rzBack: 0.028, rzFront: 0.024, openHalfAngle: 0.02 },
        { y: 0.104, zOff: -0.004, rx: 0.074, rzBack: 0.088, rzFront: 0.084, openHalfAngle: 0.08 },
        { y: 0.068, zOff: -0.008, rx: 0.092, rzBack: 0.104, rzFront: 0.088, openHalfAngle: 0.44 },
        { y: 0.012, zOff: -0.012, rx: 0.096, rzBack: 0.104, rzFront: 0.082, openHalfAngle: 0.78 },
        { y: -0.055, zOff: -0.014, rx: 0.092, rzBack: 0.094, rzFront: 0.072, openHalfAngle: 0.94 },
        { y: -0.095, zOff: -0.012, rx: 0.076, rzBack: 0.078, rzFront: 0.058, openHalfAngle: 1.08 },
      ],
      highDetail ? 26 : 16
    );
  } else if (style === 'ponytail') {
    // Sleek pulled-back hair shell + full bouncy ponytail
    buildHairShell(
      [
        { y: 0.120, zOff: -0.006, rx: 0.022, rzBack: 0.026, rzFront: 0.022, openHalfAngle: 0.02 },
        { y: 0.098, zOff: -0.006, rx: 0.076, rzBack: 0.090, rzFront: 0.080, openHalfAngle: 0.16 },
        { y: 0.058, zOff: -0.010, rx: 0.084, rzBack: 0.100, rzFront: 0.076, openHalfAngle: 0.85 },
        { y: 0.008, zOff: -0.014, rx: 0.078, rzBack: 0.098, rzFront: 0.066, openHalfAngle: 1.25 },
      ],
      20
    );
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.022, 0.006, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#c45260', roughness: 0.6 })
    );
    tie.position.set(0, 0.032, -0.102);
    headGroup.add(tie);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.032, -0.102),
      new THREE.Vector3(0, 0.006, -0.142),
      new THREE.Vector3(0, -0.085, -0.155),
      new THREE.Vector3(0, -0.185, -0.132),
    ]);
    const tailGeo = createAnatomicalTube(
      tailCurve,
      (s) => {
        const r = Math.sin(Math.pow(s, 0.65) * Math.PI * 0.94) * 0.038 + 0.012 * (1 - s);
        return { rN: r, rB: r * 1.12 };
      },
      12,
      12,
      new THREE.Vector3(0, 0, -1),
      true,
      true
    );
    headGroup.add(new THREE.Mesh(tailGeo, hairMat));
  } else {
    // Clean, tailored, realistic men's hair (close-fitted sculpted volume, natural temple hairline, ZERO Elvis blob!)
    const isParted = style === 'short-part';
    buildHairShell(
      [
        { y: 0.123, zOff: -0.006, rx: 0.026, rzBack: 0.032, rzFront: 0.028, openHalfAngle: 0.02 },
        { y: 0.108, zOff: -0.004, rx: 0.076, rzBack: 0.090, rzFront: isParted ? 0.088 : 0.084, openHalfAngle: 0.05 },
        { y: 0.078, zOff: -0.008, rx: 0.087, rzBack: 0.102, rzFront: isParted ? 0.092 : 0.088, openHalfAngle: 0.62 },
        { y: 0.038, zOff: -0.012, rx: 0.084, rzBack: 0.102, rzFront: 0.078, openHalfAngle: 1.18 },
        { y: -0.006, zOff: -0.016, rx: 0.074, rzBack: 0.092, rzFront: 0.064, openHalfAngle: 1.52 },
        { y: -0.044, zOff: -0.020, rx: 0.058, rzBack: 0.072, rzFront: 0.050, openHalfAngle: 1.85 },
      ],
      highDetail ? 24 : 16
    );
    if (isParted) {
      // Subtle groomed side-part front quiff (low & natural, hugging the forehead cleanly)
      addAccentStrand(
        [
          new THREE.Vector3(-0.042, 0.084, 0.074),
          new THREE.Vector3(0.006, 0.104, 0.076),
          new THREE.Vector3(0.054, 0.092, 0.056),
          new THREE.Vector3(0.076, 0.055, 0.012),
        ],
        0.024,
        0.011,
        false
      );
    }
  }
}

/** Sleek designer sunglasses resting accurately on the sculpted 3D nose bridge */
function addDesignerSunglasses(
  headGroup: THREE.Group,
  style: 'aviator' | 'cateye',
  isFemale: boolean
): void {
  const sg = new THREE.Group();
  const zFront = isFemale ? 0.091 : 0.095;
  const yEye = 0.002;

  const frameMat = new THREE.MeshStandardMaterial({
    color: style === 'aviator' ? '#d4b064' : '#181414',
    metalness: style === 'aviator' ? 0.92 : 0.3,
    roughness: style === 'aviator' ? 0.2 : 0.28,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: style === 'aviator' ? '#1c2630' : '#141218',
    metalness: 0.32,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.6,
  });

  for (const side of [-1, 1] as const) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0205, 18), lensMat);
    lens.scale.set(1.18, style === 'cateye' ? 0.78 : 0.92, 1);
    lens.position.set(side * 0.031, yEye, zFront);
    lens.rotation.y = side * 0.14;
    if (style === 'cateye') lens.rotation.z = side * 0.14;
    sg.add(lens);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.002, 6, 20), frameMat);
    rim.scale.set(1.18, style === 'cateye' ? 0.78 : 0.92, 1);
    rim.position.copy(lens.position);
    rim.rotation.copy(lens.rotation);
    sg.add(rim);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.055, yEye + 0.004, zFront - 0.006),
      new THREE.Vector3(side * 0.075, yEye + 0.003, 0.03),
      new THREE.Vector3(side * 0.076, yEye - 0.002, -0.016),
      new THREE.Vector3(side * 0.071, yEye - 0.018, -0.028),
    ]);
    sg.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.0017, 5, false), frameMat));
  }

  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.009, yEye + 0.005, zFront + 0.001),
    new THREE.Vector3(0, yEye + 0.008, zFront + 0.003),
    new THREE.Vector3(0.009, yEye + 0.005, zFront + 0.001),
  ]);
  sg.add(new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 6, 0.0017, 5, false), frameMat));
  headGroup.add(sg);
}

/** Chic organic wavy-brimmed woven raffia resort sun hat seated naturally on the crown */
function addWovenSunHat(headGroup: THREE.Group, ribbonHex: string): void {
  const hat = new THREE.Group();
  // Seated snugly & stylishly on her head (not floating behind!)
  hat.position.set(0, 0.062, -0.008);
  hat.rotation.x = -0.16;
  hat.rotation.z = 0.05;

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
      r = Math.sin(k * Math.PI * 0.5) * 0.095;
      y = 0.078 * Math.cos(k * Math.PI * 0.48) + 0.002;
    } else {
      const k = (t - 0.45) / 0.55;
      r = 0.095 + k * 0.135; // Tasteful realistic wide sun hat brim (~23cm radius)
      y = 0.006 - k * k * 0.026;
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

  const ribbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.098, 0.100, 0.022, 32, 1, true),
    getFabricMaterial(ribbonHex, false)
  );
  ribbon.position.y = 0.019;
  hat.add(ribbon);

  headGroup.add(hat);
}

function createRealisticHeadAssembly(cfg: {
  skinHex: string;
  hairHex: string;
  eyeHex: string;
  lipHex: string;
  isFemale: boolean;
  hairStyle: 'long-reclined' | 'long-wavy' | 'bob' | 'ponytail' | 'short-part' | 'cropped';
  sunglasses?: 'aviator' | 'cateye' | 'none';
  sunHat?: { strawRibbonHex: string } | null;
  hasStubble?: boolean;
  highDetail?: boolean;
}): THREE.Group {
  const headGroup = new THREE.Group();
  const hi = cfg.highDetail ?? true;

  const faceTex = createFaceSkinTexture(
    cfg.skinHex,
    cfg.hairHex,
    cfg.lipHex,
    cfg.isFemale,
    cfg.hasStubble
  );
  const { bumpMap } = createBodySkinTextures(cfg.skinHex);
  const baseSkin = new THREE.Color(cfg.skinHex);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    bumpMap,
    bumpScale: 0.0014,
    roughness: 0.68,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.80,
    sheenColor: baseSkin.clone().lerp(new THREE.Color('#ff9d80'), 0.35),
    clearcoat: 0.0,
    envMapIntensity: 0.45,
  });

  const headMesh = new THREE.Mesh(getSculptedHeadGeometry(cfg.isFemale, hi), faceMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const skinMat = getSkinMaterial(cfg.skinHex, false);

  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: createEyeTexture(cfg.eyeHex),
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.3,
  });
  const eyeGeo = new THREE.SphereGeometry(0.0118, 14, 12);
  const lashMat = new THREE.MeshStandardMaterial({ color: '#17110e', roughness: 0.85 });

  const eyeX = cfg.isFemale ? 0.0285 : 0.0305;
  const eyeY = 0.0015;
  const eyeZ = cfg.isFemale ? 0.0755 : 0.0795;

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.rotation.y = -Math.PI / 2;
    eye.position.set(side * eyeX, eyeY, eyeZ);
    headGroup.add(eye);

    if (hi) {
      const lashCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * (eyeX - 0.0115), eyeY + 0.002, eyeZ + 0.006),
        new THREE.Vector3(side * eyeX, eyeY + 0.0078, eyeZ + 0.0115),
        new THREE.Vector3(side * (eyeX + 0.012), eyeY + 0.003, eyeZ + 0.0055),
      ]);
      headGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(lashCurve, 8, cfg.isFemale ? 0.0016 : 0.0011, 5, false),
          lashMat
        )
      );
    }

    const ear = createSculptedEar(side, skinMat);
    ear.position.set(side * (cfg.isFemale ? 0.071 : 0.076), -0.008, -0.006);
    ear.rotation.y = -side * 0.25;
    headGroup.add(ear);
  }

  addRealisticHair(headGroup, cfg.hairStyle, cfg.hairHex, cfg.isFemale, hi);

  if (cfg.sunglasses && cfg.sunglasses !== 'none') {
    addDesignerSunglasses(headGroup, cfg.sunglasses, cfg.isFemale);
  }
  if (cfg.sunHat) {
    addWovenSunHat(headGroup, cfg.sunHat.strawRibbonHex);
  }

  return headGroup;
}

// ============================================================================
// 4. SCULPTED REALISTIC HANDS & SEAMLESS ARCHED BARE FEET
// ============================================================================

function createRealisticHand(
  side: -1 | 1,
  skinMat: THREE.Material,
  nailMat?: THREE.Material,
  scale = 1
): THREE.Group {
  const hand = new THREE.Group();
  hand.scale.setScalar(scale);

  // Smooth wrist blend overlapping forearm end by 2cm for zero seam!
  const palmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.022),
    new THREE.Vector3(0, 0.001, 0.006),
    new THREE.Vector3(0, 0.002, 0.036),
    new THREE.Vector3(0, 0.001, 0.070),
  ]);
  const palmGeo = createAnatomicalTube(
    palmCurve,
    (s, theta) => {
      const w = THREE.MathUtils.lerp(0.023, 0.036, Math.sin(smoothstep(0.1, 1.0, s) * Math.PI * 0.72));
      const t = THREE.MathUtils.lerp(0.019, 0.012, s);
      const thumbMound = Math.max(0, Math.sin(theta) * -side) * (1 - s) * 0.005;
      return { rN: t, rB: w + thumbMound };
    },
    10,
    12,
    new THREE.Vector3(0, 1, 0),
    true,
    true
  );
  hand.add(new THREE.Mesh(palmGeo, skinMat));

  const fingerSpecs = [
    { x: -side * 0.024, len: 0.066, r: 0.0068, curl: 0.015 },
    { x: -side * 0.008, len: 0.074, r: 0.0070, curl: 0.017 },
    { x: side * 0.008, len: 0.068, r: 0.0065, curl: 0.019 },
    { x: side * 0.023, len: 0.054, r: 0.0056, curl: 0.021 },
  ];

  for (const f of fingerSpecs) {
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(f.x, 0.001, 0.064),
      new THREE.Vector3(f.x, -f.curl * 0.35, 0.064 + f.len * 0.52),
      new THREE.Vector3(f.x, -f.curl, 0.064 + f.len),
    ]);
    const fGeo = createAnatomicalTube(
      fCurve,
      (s) => {
        const rad = THREE.MathUtils.lerp(f.r, f.r * 0.68, s);
        return { rN: rad * 0.92, rB: rad };
      },
      6,
      8,
      new THREE.Vector3(0, 1, 0),
      false,
      true
    );
    hand.add(new THREE.Mesh(fGeo, skinMat));

    if (nailMat) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(f.r * 0.6, 6, 5), nailMat);
      nail.scale.set(0.85, 0.3, 1.25);
      nail.position.set(f.x, -f.curl + f.r * 0.44, 0.064 + f.len - 0.002);
      hand.add(nail);
    }
  }

  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-side * 0.022, -0.005, 0.024),
    new THREE.Vector3(-side * 0.043, -0.011, 0.055),
    new THREE.Vector3(-side * 0.049, -0.015, 0.085),
  ]);
  const thumbGeo = createAnatomicalTube(
    thumbCurve,
    (s) => {
      const rad = THREE.MathUtils.lerp(0.0092, 0.0066, s);
      return { rN: rad * 0.9, rB: rad };
    },
    6,
    8,
    new THREE.Vector3(0, 1, 0),
    true,
    true
  );
  hand.add(new THREE.Mesh(thumbGeo, skinMat));
  return hand;
}

/** Realistic arched bare foot seamlessly blending from spherical ankle joint into heel, instep & 5 toes */
function createRealisticBareFoot(
  side: -1 | 1,
  skinMat: THREE.Material,
  polishMat?: THREE.Material
): THREE.Group {
  const foot = new THREE.Group();

  // Smooth rounded ankle sphere bridging seamlessly into the lower shin (ZERO cut-off notch!)
  const ankleSphere = new THREE.Mesh(new THREE.SphereGeometry(0.0345, 14, 12), skinMat);
  ankleSphere.scale.set(0.95, 1.15, 1.06);
  ankleSphere.position.set(0, -0.004, -0.004);
  foot.add(ankleSphere);

  // Continuous sculpted heel -> instep -> arch -> ball of foot loft
  const footCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.042, -0.038),
    new THREE.Vector3(0, -0.022, 0.006),
    new THREE.Vector3(0, -0.038, 0.070),
    new THREE.Vector3(0, -0.046, 0.132),
  ]);

  const footGeo = createAnatomicalTube(
    footCurve,
    (s, theta) => {
      const w = 0.030 + 0.015 * smoothstep(0.15, 0.95, s);
      const h = THREE.MathUtils.lerp(0.033, 0.016, smoothstep(0.12, 0.95, s));
      const soleFlat = Math.cos(theta) < 0 ? 0.78 : 1.08;
      return { rN: h * soleFlat, rB: w };
    },
    14,
    14,
    new THREE.Vector3(0, 1, 0),
    true,
    true
  );
  foot.add(new THREE.Mesh(footGeo, skinMat));

  const toes = [
    { x: -side * 0.027, len: 0.044, r: 0.0102, z0: 0.134 },
    { x: -side * 0.010, len: 0.041, r: 0.0075, z0: 0.136 },
    { x: side * 0.005, len: 0.036, r: 0.0068, z0: 0.133 },
    { x: side * 0.018, len: 0.030, r: 0.0062, z0: 0.127 },
    { x: side * 0.030, len: 0.023, r: 0.0056, z0: 0.119 },
  ];

  for (const t of toes) {
    const tc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(t.x, -0.046, t.z0),
      new THREE.Vector3(t.x, -0.047, t.z0 + t.len * 0.55),
      new THREE.Vector3(t.x, -0.050, t.z0 + t.len),
    ]);
    const tGeo = createAnatomicalTube(
      tc,
      (s) => {
        const rad = THREE.MathUtils.lerp(t.r, t.r * 0.78, s);
        return { rN: rad * 0.82, rB: rad };
      },
      5,
      8,
      new THREE.Vector3(0, 1, 0),
      false,
      true
    );
    foot.add(new THREE.Mesh(tGeo, skinMat));

    if (polishMat) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(t.r * 0.62, 6, 5), polishMat);
      nail.scale.set(0.9, 0.3, 1.1);
      nail.position.set(t.x, -0.050 + t.r * 0.65, t.z0 + t.len - 0.003);
      foot.add(nail);
    }
  }

  return foot;
}

// ============================================================================
// 5. ULTRA-REALISTIC RECLINING SUNBATHING WOMEN IN SMOOTH CONFORMAL BIKINIS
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
}

export interface SunbatherHandle {
  group: THREE.Group;
  headGroup: THREE.Group;
  baseHeadRotY: number;
  baseHeadRotX: number;
  chestBreathScaleTarget: THREE.Object3D;
  phase: number;
}

/**
 * Anatomically sculpted feminine torso/pelvis/bust/shoulder/slender-neck profile!
 * Notice the crisp horizontal collarbone/shoulder shelf at t ∈ [0.78, 0.86] transitioning
 * smoothly into a true slender anatomical neck cylinder at t ∈ [0.87, 1.00].
 */
function sampleFemaleTorsoProfile(
  t: number,
  theta: number,
  offset = 0
): { rN: number; rB: number; dN: number } {
  const cth = Math.cos(theta);
  const sth = Math.sin(theta);

  let rx = 0.075;
  if (t < 0.16) {
    rx = THREE.MathUtils.lerp(0.088, 0.172, smoothstep(0.0, 0.16, t));
  } else if (t < 0.42) {
    rx = THREE.MathUtils.lerp(0.172, 0.116, smoothstep(0.16, 0.42, t));
  } else if (t < 0.72) {
    rx = THREE.MathUtils.lerp(0.116, 0.156, smoothstep(0.42, 0.72, t));
  } else if (t < 0.81) {
    // Broad graceful feminine shoulder line
    rx = THREE.MathUtils.lerp(0.156, 0.184, smoothstep(0.72, 0.81, t));
  } else if (t < 0.885) {
    // Crisp organic shoulder-to-trapezius curve down into slender neck!
    rx = THREE.MathUtils.lerp(0.184, 0.050, smoothstep(0.81, 0.885, t));
  } else {
    // True slender anatomical neck cylinder rising cleanly into skull base!
    rx = THREE.MathUtils.lerp(0.050, 0.045, smoothstep(0.885, 1.0, t));
  }

  let rz = 0.068;
  if (t < 0.18) {
    rz = THREE.MathUtils.lerp(0.070, 0.106, smoothstep(0.0, 0.18, t));
  } else if (t < 0.42) {
    rz = THREE.MathUtils.lerp(0.106, 0.082, smoothstep(0.18, 0.42, t));
  } else if (t < 0.76) {
    rz = THREE.MathUtils.lerp(0.082, 0.095, smoothstep(0.42, 0.76, t));
  } else if (t < 0.88) {
    rz = THREE.MathUtils.lerp(0.095, 0.050, smoothstep(0.76, 0.88, t));
  } else {
    rz = THREE.MathUtils.lerp(0.050, 0.046, smoothstep(0.88, 1.0, t));
  }

  let radialBoost = 0;

  if (cth < 0) {
    const backF = -cth;
    const glutePeak = gaussian(t, 0.12, 0.085);
    const twinGlute = gaussian(Math.abs(sth), 0.42, 0.34);
    const spineFurrow = gaussian(Math.abs(sth), 0, 0.18) * gaussian(t, 0.48, 0.30);
    radialBoost += glutePeak * twinGlute * 0.022 * backF;
    radialBoost -= spineFurrow * 0.007 * backF;
  }

  if (cth > 0) {
    const frontF = cth;
    const bustVert = gaussian(t, 0.642, 0.065);
    const bustLat = gaussian(Math.abs(sth), 0.44, 0.28);
    const sternumDip = gaussian(Math.abs(sth), 0, 0.16) * bustVert;
    radialBoost += bustVert * bustLat * 0.045 * frontF;
    radialBoost -= sternumDip * 0.011 * frontF;

    const belly = gaussian(t, 0.26, 0.10) * gaussian(Math.abs(sth), 0, 0.45);
    const navel = gaussian(t, 0.33, 0.016) * gaussian(Math.abs(sth), 0, 0.075);
    radialBoost += belly * 0.007 * frontF - navel * 0.004 * frontF;

    const clavicle = gaussian(t, 0.802, 0.018) * gaussian(Math.abs(sth), 0.36, 0.32);
    radialBoost += clavicle * 0.005 * frontF;
  }

  const dN = gaussian(t, 0.62, 0.18) * 0.007 - gaussian(t, 0.12, 0.10) * 0.009;
  return {
    rN: rz + radialBoost + offset,
    rB: rx + radialBoost * 0.36 + offset,
    dN,
  };
}

function evalTorsoSurfacePoint(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  t: number,
  theta: number,
  offset: number
): THREE.Vector3 {
  const f = sampleFrameAt(frames, spineCurve, t);
  const prof = sampleFemaleTorsoProfile(t, theta, offset);
  const cth = Math.cos(theta);
  const sth = Math.sin(theta);
  return new THREE.Vector3(
    f.C.x + f.N.x * (prof.rN * cth + prof.dN) + f.B.x * (prof.rB * sth),
    f.C.y + f.N.y * (prof.rN * cth + prof.dN) + f.B.y * (prof.rB * sth),
    f.C.z + f.N.z * (prof.rN * cth + prof.dN) + f.B.z * (prof.rB * sth)
  );
}

/**
 * Builds a RAZOR-SMOOTH parametric UV-warped conformal bikini bottom mesh!
 * Instead of stair-stepped quad culling, every ring vertex smoothly interpolates
 * along the exact curved top waistband & curved high-cut leg openings!
 */
function createSmoothBikiniBottomGeometry(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  offset = 0.005
): THREE.BufferGeometry {
  const uSegs = 48;
  const vSegs = 16;
  const stride = uSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2;
      const absSth = Math.abs(Math.sin(theta));
      const cth = Math.cos(theta);

      // Smooth stylish V-dip front waistband & full-coverage flattering back
      const tTop = cth >= 0
        ? 0.205 + Math.pow(absSth, 1.4) * 0.040
        : 0.232 + Math.pow(absSth, 1.6) * 0.013;
      // Smooth curved leg-cut openings on left & right hips
      const legCut = smoothstep(0.42, 0.98, absSth);
      const tBot = legCut * 0.142;

      const t = THREE.MathUtils.lerp(tBot, tTop, v);
      const pt = evalTorsoSurfacePoint(frames, spineCurve, t, theta, offset);
      pos.push(pt.x, pt.y, pt.z);
      uv.push(u * 2, v);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + iu + 1;
      const c = (iv + 1) * stride + iu;
      const d = (iv + 1) * stride + iu + 1;
      idx.push(a, b, d);
      idx.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE razor-smooth parametric conformal triangle bikini cup hugging the
 * exact sculpted anatomical bust (side = -1 left cup, +1 right cup)! ZERO stair-stepping!
 */
function createSmoothBikiniCupGeometry(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  side: -1 | 1,
  offset = 0.0062
): THREE.BufferGeometry {
  const uSegs = 20;
  const vSegs = 16;
  const stride = uSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  // Triangle cup spans from underbust base (t = 0.562) up to halter apex (t = 0.742)
  const tBase = 0.560;
  const tApex = 0.744;
  // Angular span around the anterior bust peak (thetaCenter ≈ side * 0.48 rad)
  const thetaCenter = side * 0.49;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = underbust base edge, 1 = halter apex tip
    const t = THREE.MathUtils.lerp(tBase, tApex, v);
    // Smooth gently rounded triangle side curves (slightly fuller mid-cup for full natural coverage!)
    const halfSpan = THREE.MathUtils.lerp(0.45, 0.055, Math.pow(v, 0.88)) + Math.sin(v * Math.PI) * 0.075;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs; // 0 = inner sternum edge, 1 = outer lateral edge
      const sOff = (u * 2 - 1) * halfSpan;
      // Keep inner cleavage curve smoothly separated from center sternum
      const theta = thetaCenter + side * sOff;
      // Slight gentle curve on bottom edge
      const tLocal = t - Math.sin(u * Math.PI) * 0.008 * (1 - v);
      const pt = evalTorsoSurfacePoint(frames, spineCurve, tLocal, theta, offset);
      pos.push(pt.x, pt.y, pt.z);
      uv.push(u, v);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + iu + 1;
      const c = (iv + 1) * stride + iu;
      const d = (iv + 1) * stride + iu + 1;
      if (side === 1) {
        idx.push(a, b, d);
        idx.push(a, d, c);
      } else {
        idx.push(a, d, b);
        idx.push(a, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth continuous thin underbust & back bikini band wrapping cleanly around the ribcage */
function createSmoothBikiniBandGeometry(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  offset = 0.0055
): THREE.BufferGeometry {
  const uSegs = 44;
  const vSegs = 4;
  const stride = uSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const t = THREE.MathUtils.lerp(0.556, 0.584, v);
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2;
      const pt = evalTorsoSurfacePoint(frames, spineCurve, t, theta, offset);
      pos.push(pt.x, pt.y, pt.z);
      uv.push(u * 4, v);
    }
  }
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + iu + 1;
      const c = (iv + 1) * stride + iu;
      const d = (iv + 1) * stride + iu + 1;
      idx.push(a, b, d);
      idx.push(a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createRealisticSunbather(
  cfg: SunbatherConfig,
  phase = 0
): SunbatherHandle {
  const group = new THREE.Group();
  const skinMat = getSkinMaterial(cfg.skinHex, true);
  const bikiniMat = getFabricMaterial(cfg.bikiniHex, true);
  const nailMat = new THREE.MeshPhysicalMaterial({
    color: cfg.bikiniHex,
    roughness: 0.18,
    clearcoat: 0.9,
  });

  // Continuous reclined spine curve matching lounger seat + 32° backrest + bolster pillow
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.592, 0.045),
    new THREE.Vector3(0, 0.600, -0.075),
    new THREE.Vector3(0, 0.635, -0.215),
    new THREE.Vector3(0, 0.720, -0.365),
    new THREE.Vector3(0, 0.818, -0.505),
    new THREE.Vector3(0, 0.878, -0.592),
    new THREE.Vector3(0, 0.972, -0.706), // Seats seamlessly up into skull base behind chin!
  ]);

  const breathGroup = new THREE.Group();
  group.add(breathGroup);

  const torsoHint = new THREE.Vector3(0, 1, 0.45).normalize();
  const torsoFrames = buildParallelTransportFrames(spineCurve, 44, torsoHint);
  const torsoGeo = createAnatomicalTube(
    spineCurve,
    (s, theta) => sampleFemaleTorsoProfile(s, theta, 0),
    44,
    40,
    torsoHint,
    true,
    true
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, skinMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  breathGroup.add(torsoMesh);

  // =========================================================================
  // B. RAZOR-SMOOTH CONFORMAL BIKINI (BOTTOMS + SCULPTED CUPS + BAND + STRAPS)
  // =========================================================================
  breathGroup.add(new THREE.Mesh(createSmoothBikiniBottomGeometry(torsoFrames, spineCurve, 0.005), bikiniMat));
  breathGroup.add(new THREE.Mesh(createSmoothBikiniBandGeometry(torsoFrames, spineCurve, 0.0055), bikiniMat));
  breathGroup.add(new THREE.Mesh(createSmoothBikiniCupGeometry(torsoFrames, spineCurve, -1, 0.0062), bikiniMat));
  breathGroup.add(new THREE.Mesh(createSmoothBikiniCupGeometry(torsoFrames, spineCurve, 1, 0.0062), bikiniMat));

  // Delicate bikini bottom side-tie hip knots & bows seated right on hip surface
  for (const side of [-1, 1] as const) {
    const hipPt = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.19, side * Math.PI * 0.5, 0.006);
    for (const sgn of [-1, 1]) {
      const bowLoop = new THREE.CatmullRomCurve3([
        hipPt,
        hipPt.clone().add(new THREE.Vector3(side * 0.015, 0.01 * sgn, 0.016 * sgn)),
        hipPt.clone().add(new THREE.Vector3(side * 0.010, -0.004 * sgn, 0.024 * sgn)),
        hipPt,
      ]);
      breathGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bowLoop, 8, 0.0036, 5, false), bikiniMat));
    }
  }

  // Exact surface-anchored 5-point halter straps hugging smoothly from cup apex around neck!
  for (const side of [-1, 1] as const) {
    const p0 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.740, side * 0.49, 0.0065);
    const p1 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.788, side * 0.46, 0.0065);
    const p2 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.840, side * 0.58, 0.0065);
    const p3 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.892, side * 1.15, 0.0055);
    const p4 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.925, side * 2.25, 0.0045);
    const strapCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
    breathGroup.add(new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 18, 0.0048, 6, false), bikiniMat));
  }

  // =========================================================================
  // C. SCULPTED 3D HEAD + LUSH VOLUMETRIC HAIR RESTING ON BOLSTER PILLOW
  // =========================================================================
  const headGroup = createRealisticHeadAssembly({
    skinHex: cfg.skinHex,
    hairHex: cfg.hairHex,
    eyeHex: cfg.eyeHex,
    lipHex: cfg.lipHex,
    isFemale: true,
    hairStyle: 'long-reclined',
    sunglasses: cfg.sunglasses,
    sunHat: cfg.hasHat ? { strawRibbonHex: cfg.bikiniHex } : null,
    highDetail: true,
  });

  headGroup.position.set(0, 1.005, -0.732);
  const baseHeadRotX = -0.80 + (cfg.pose === 2 ? 0.10 : 0);
  const baseHeadRotY = cfg.pose === 0 ? 0.16 : cfg.pose === 1 ? -0.18 : 0.08;
  headGroup.rotation.set(baseHeadRotX, baseHeadRotY, cfg.pose === 1 ? 0.06 : -0.04);
  group.add(headGroup);

  // =========================================================================
  // D. CONTINUOUS SEAMLESS BENT LEGS (EMBEDDED IN PELVIS -> SEAMLESS ANKLE/FOOT)
  // =========================================================================
  const femaleLegProfile = (s: number, theta: number) => {
    const cth = Math.cos(theta);
    let r = 0.04;
    if (s < 0.14) {
      r = THREE.MathUtils.lerp(0.094, 0.084, s / 0.14);
    } else if (s < 0.47) {
      r = THREE.MathUtils.lerp(0.084, 0.055, smoothstep(0.14, 0.47, s));
    } else if (s < 0.68) {
      r = THREE.MathUtils.lerp(0.055, 0.058, smoothstep(0.47, 0.65, s));
    } else {
      r = THREE.MathUtils.lerp(0.058, 0.0335, smoothstep(0.68, 1.0, s));
    }
    const kneecap = gaussian(s, 0.48, 0.055) * Math.max(0, cth) * 0.0065;
    const calfMuscle = gaussian(s, 0.64, 0.095) * Math.max(0, -cth) * 0.010;
    return {
      rN: r * 1.04 + kneecap + calfMuscle,
      rB: r * 0.96,
    };
  };

  for (const side of [-1, 1] as const) {
    let legPts: THREE.Vector3[];
    let footRotX = -0.84;
    let footRotY = side * 0.16;

    if (cfg.pose === 0 && side === 1) {
      legPts = [
        new THREE.Vector3(0.088, 0.594, -0.035), // Deeply embedded inside pelvis under bikini
        new THREE.Vector3(0.102, 0.695, 0.20),
        new THREE.Vector3(0.110, 0.815, 0.375),
        new THREE.Vector3(0.105, 0.690, 0.52),
        new THREE.Vector3(0.102, 0.562, 0.648),
      ];
      footRotX = 0.04;
      footRotY = 0.08;
    } else if (cfg.pose === 1) {
      if (side === -1) {
        legPts = [
          new THREE.Vector3(-0.088, 0.594, -0.035),
          new THREE.Vector3(-0.095, 0.592, 0.23),
          new THREE.Vector3(-0.082, 0.576, 0.46),
          new THREE.Vector3(-0.055, 0.572, 0.68),
          new THREE.Vector3(-0.025, 0.564, 0.865),
        ];
        footRotX = -0.82;
        footRotY = -0.18;
      } else {
        legPts = [
          new THREE.Vector3(0.088, 0.594, -0.035),
          new THREE.Vector3(0.094, 0.606, 0.23),
          new THREE.Vector3(0.068, 0.608, 0.47),
          new THREE.Vector3(0.015, 0.616, 0.69),
          new THREE.Vector3(-0.046, 0.624, 0.855),
        ];
        footRotX = -0.90;
        footRotY = -0.30;
      }
    } else if (cfg.pose === 2 && side === -1) {
      legPts = [
        new THREE.Vector3(-0.088, 0.594, -0.035),
        new THREE.Vector3(-0.140, 0.665, 0.21),
        new THREE.Vector3(-0.168, 0.740, 0.40),
        new THREE.Vector3(-0.120, 0.635, 0.56),
        new THREE.Vector3(-0.088, 0.562, 0.705),
      ];
      footRotX = -0.16;
      footRotY = -0.22;
    } else {
      legPts = [
        new THREE.Vector3(side * 0.088, 0.594, -0.035),
        new THREE.Vector3(side * 0.096, 0.590, 0.23),
        new THREE.Vector3(side * 0.095, 0.578, 0.46),
        new THREE.Vector3(side * 0.092, 0.574, 0.68),
        new THREE.Vector3(side * 0.090, 0.564, 0.875),
      ];
    }

    const legCurve = new THREE.CatmullRomCurve3(legPts);
    const legGeo = createAnatomicalTube(
      legCurve,
      femaleLegProfile,
      36,
      24,
      new THREE.Vector3(0, 1, 0),
      true,
      false
    );
    const legMesh = new THREE.Mesh(legGeo, skinMat);
    legMesh.castShadow = true;
    group.add(legMesh);

    const anklePos = legPts[legPts.length - 1];
    const foot = createRealisticBareFoot(side, skinMat, nailMat);
    foot.position.copy(anklePos);
    foot.rotation.set(footRotX, footRotY, side * -0.08);
    group.add(foot);
  }

  // =========================================================================
  // E. CONTINUOUS SEAMLESS ARMS (DEEPLY BLENDED DELTOID -> ELBOW -> WRIST -> HAND)
  // =========================================================================
  const femaleArmProfile = (s: number) => {
    let r = 0.036;
    if (s < 0.16) {
      r = THREE.MathUtils.lerp(0.056, 0.044, s / 0.16);
    } else if (s < 0.48) {
      r = THREE.MathUtils.lerp(0.044, 0.035, smoothstep(0.16, 0.48, s));
    } else if (s < 0.65) {
      r = THREE.MathUtils.lerp(0.035, 0.036, smoothstep(0.48, 0.65, s));
    } else {
      r = THREE.MathUtils.lerp(0.036, 0.0225, smoothstep(0.65, 1.0, s));
    }
    return { rN: r * 0.96, rB: r * 1.04 };
  };

  for (const side of [-1, 1] as const) {
    // Embedded anatomical shoulder origin inside the torso shoulder curve (ZERO detached joint step!)
    const shoulderCore = new THREE.Vector3(side * 0.132, 0.848, -0.556);
    const shoulderOut = new THREE.Vector3(side * 0.186, 0.842, -0.546);

    // Sculpted deltoid muscle cap smoothly bridging torso clavicle/trapezius into upper arm
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.054, 16, 14), skinMat);
    deltoid.scale.set(1.12, 0.94, 0.98);
    deltoid.position.set(side * 0.166, 0.848, -0.552);
    breathGroup.add(deltoid);

    let armPts: THREE.Vector3[];

    if (cfg.pose === 0 && side === -1) {
      armPts = [
        shoulderCore,
        new THREE.Vector3(-0.215, 0.875, -0.590),
        new THREE.Vector3(-0.285, 0.955, -0.695),
        new THREE.Vector3(-0.185, 0.995, -0.770),
        new THREE.Vector3(-0.088, 1.002, -0.782),
      ];
    } else if (cfg.pose === 1 && side === 1) {
      armPts = [
        shoulderCore,
        shoulderOut,
        new THREE.Vector3(0.232, 0.755, -0.435),
        new THREE.Vector3(0.242, 0.695, -0.315),
        new THREE.Vector3(0.152, 0.728, -0.242),
        new THREE.Vector3(0.055, 0.735, -0.222),
      ];
    } else {
      armPts = [
        shoulderCore,
        shoulderOut,
        new THREE.Vector3(side * 0.228, 0.752, -0.430),
        new THREE.Vector3(side * 0.254, 0.662, -0.300),
        new THREE.Vector3(side * 0.266, 0.594, -0.145),
        new THREE.Vector3(side * 0.252, 0.556, -0.015),
      ];
    }

    const armCurve = new THREE.CatmullRomCurve3(armPts);
    const armGeo = createAnatomicalTube(
      armCurve,
      femaleArmProfile,
      26,
      18,
      new THREE.Vector3(0, 1, 0),
      true,
      false
    );
    const armMesh = new THREE.Mesh(armGeo, skinMat);
    armMesh.castShadow = true;
    breathGroup.add(armMesh);

    const wristPos = armPts[armPts.length - 1];
    const wristTan = armCurve.getTangentAt(1).normalize();
    const hand = createRealisticHand(side, skinMat, nailMat, 0.92);
    hand.position.copy(wristPos);
    const qHand = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), wristTan);
    hand.quaternion.copy(qHand);
    breathGroup.add(hand);
  }

  return {
    group,
    headGroup,
    baseHeadRotY,
    baseHeadRotX,
    chestBreathScaleTarget: breathGroup,
    phase,
  };
}

// ============================================================================
// 6. REALISTIC TAILORED STANDING PEOPLE (CONCIERGE, BARTENDER, SHOPKEEPERS, CITIZENS)
// ============================================================================

export interface StandingPersonConfig {
  gender: 'male' | 'female';
  skinHex: string;
  hairHex: string;
  eyeHex?: string;
  lipHex?: string;
  hairStyle?: 'long-wavy' | 'bob' | 'ponytail' | 'short-part' | 'cropped';
  topHex: string;
  bottomHex: string;
  shoeHex?: string;
  accentHex?: string;
  apronHex?: string;
  isTuxedo?: boolean;
  hasSkirt?: boolean;
  hasStubble?: boolean;
  heightScale?: number;
  highDetail?: boolean;
}

export interface StandingPersonHandle {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

const standingGeoCache = new Map<string, THREE.BufferGeometry>();

function getStandingTorsoGeometry(gender: 'male' | 'female', hasSkirt: boolean): THREE.BufferGeometry {
  const key = `st3-torso:${gender}:${hasSkirt ? 'sk' : 'pt'}`;
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const isF = gender === 'female';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.84, 0.0),
    new THREE.Vector3(0, 1.04, -0.010),
    new THREE.Vector3(0, 1.26, 0.008),
    new THREE.Vector3(0, 1.40, 0.003),
    new THREE.Vector3(0, 1.49, -0.002),
  ]);

  const geo = createAnatomicalTube(
    curve,
    (s, theta) => {
      const cth = Math.cos(theta);
      const sth = Math.sin(theta);
      let rx: number;
      let rz: number;
      if (isF) {
        if (s < 0.22) {
          rx = THREE.MathUtils.lerp(hasSkirt ? 0.168 : 0.160, 0.162, s / 0.22);
          rz = 0.102;
        } else if (s < 0.46) {
          rx = THREE.MathUtils.lerp(0.162, 0.122, smoothstep(0.22, 0.46, s));
          rz = THREE.MathUtils.lerp(0.102, 0.088, smoothstep(0.22, 0.46, s));
        } else if (s < 0.82) {
          rx = THREE.MathUtils.lerp(0.122, 0.178, smoothstep(0.46, 0.82, s));
          rz = THREE.MathUtils.lerp(0.088, 0.102, smoothstep(0.46, 0.82, s));
        } else {
          rx = THREE.MathUtils.lerp(0.178, 0.056, smoothstep(0.82, 1.0, s));
          rz = THREE.MathUtils.lerp(0.102, 0.056, smoothstep(0.82, 1.0, s));
        }
        const bust = cth > 0 ? gaussian(s, 0.66, 0.09) * gaussian(Math.abs(sth), 0.4, 0.32) * 0.025 * cth : 0;
        return { rN: rz + bust, rB: rx };
      } else {
        if (s < 0.34) {
          rx = THREE.MathUtils.lerp(0.164, 0.156, s / 0.34);
          rz = 0.106;
        } else if (s < 0.83) {
          rx = THREE.MathUtils.lerp(0.156, 0.214, smoothstep(0.34, 0.83, s));
          rz = THREE.MathUtils.lerp(0.106, 0.118, smoothstep(0.34, 0.83, s));
        } else {
          rx = THREE.MathUtils.lerp(0.214, 0.064, smoothstep(0.83, 1.0, s));
          rz = THREE.MathUtils.lerp(0.118, 0.064, smoothstep(0.83, 1.0, s));
        }
        const pecs = cth > 0 ? gaussian(s, 0.68, 0.1) * 0.011 * cth : 0;
        return { rN: rz + pecs, rB: rx };
      }
    },
    22,
    24,
    new THREE.Vector3(0, 0, 1),
    true,
    true
  );

  standingGeoCache.set(key, geo);
  return geo;
}

function getStandingLegGeometry(gender: 'male' | 'female', bare = false): THREE.BufferGeometry {
  const key = `st3-leg:${gender}:${bare ? 'b' : 'p'}`;
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const isF = gender === 'female';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.03, 0),
    new THREE.Vector3(0, -0.22, 0.008),
    new THREE.Vector3(0, -0.42, 0.012),
    new THREE.Vector3(0, -0.62, -0.004),
    new THREE.Vector3(0, -0.79, 0),
  ]);

  const geo = createAnatomicalTube(
    curve,
    (s, theta) => {
      const topR = isF ? (bare ? 0.074 : 0.076) : 0.084;
      const kneeR = isF ? (bare ? 0.050 : 0.056) : 0.064;
      const calfR = isF ? (bare ? 0.053 : 0.055) : 0.062;
      const ankleR = isF ? (bare ? 0.032 : 0.044) : 0.052;
      let r: number;
      if (s < 0.48) {
        r = THREE.MathUtils.lerp(topR, kneeR, smoothstep(0, 0.48, s));
      } else if (s < 0.68) {
        r = THREE.MathUtils.lerp(kneeR, calfR, smoothstep(0.48, 0.66, s));
      } else {
        r = THREE.MathUtils.lerp(calfR, ankleR, smoothstep(0.68, 1, s));
      }
      const calfCurve = bare ? gaussian(s, 0.65, 0.1) * Math.max(0, -Math.cos(theta)) * 0.007 : 0;
      return { rN: r * 1.03 + calfCurve, rB: r * 0.96 };
    },
    20,
    24,
    new THREE.Vector3(0, 0, 1),
    true,
    true
  );

  standingGeoCache.set(key, geo);
  return geo;
}

function getStandingArmGeometry(gender: 'male' | 'female'): THREE.BufferGeometry {
  const key = `st3-arm:${gender}`;
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const isF = gender === 'female';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.012, 0),
    new THREE.Vector3(0, -0.17, -0.008),
    new THREE.Vector3(0, -0.31, 0.006),
    new THREE.Vector3(0, -0.44, 0.022),
    new THREE.Vector3(0, -0.535, 0.034),
  ]);

  const geo = createAnatomicalTube(
    curve,
    (s) => {
      const shR = isF ? 0.043 : 0.052;
      const elR = isF ? 0.035 : 0.043;
      const wrR = isF ? 0.025 : 0.032;
      const r =
        s < 0.52
          ? THREE.MathUtils.lerp(shR, elR, smoothstep(0, 0.52, s))
          : THREE.MathUtils.lerp(elR, wrR, smoothstep(0.52, 1, s));
      return { rN: r * 1.02, rB: r * 0.96 };
    },
    14,
    16,
    new THREE.Vector3(0, 0, 1),
    true,
    true
  );

  standingGeoCache.set(key, geo);
  return geo;
}

function getShoeGeometry(): THREE.BufferGeometry {
  const key = 'st3-shoe';
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.05),
    new THREE.Vector3(0, 0.004, 0.02),
    new THREE.Vector3(0, -0.004, 0.105),
    new THREE.Vector3(0, -0.008, 0.165),
  ]);

  const geo = createAnatomicalTube(
    curve,
    (s, theta) => {
      const w = THREE.MathUtils.lerp(0.041, 0.047, Math.sin(s * Math.PI * 0.78));
      const h = THREE.MathUtils.lerp(0.042, 0.023, smoothstep(0.15, 0.95, s));
      const sole = Math.cos(theta) < 0 ? 0.72 : 1.05;
      return { rN: h * sole, rB: w };
    },
    10,
    12,
    new THREE.Vector3(0, 1, 0),
    true,
    true
  );

  standingGeoCache.set(key, geo);
  return geo;
}

export function createRealisticStandingPerson(cfg: StandingPersonConfig): StandingPersonHandle {
  const group = new THREE.Group();
  const isF = cfg.gender === 'female';
  const hi = cfg.highDetail ?? false;
  const scale = cfg.heightScale ?? (isF ? 0.96 : 1.02);

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  group.add(root);

  const skinMat = getSkinMaterial(cfg.skinHex, false);
  const topMat = getFabricMaterial(cfg.topHex, false);
  const bottomMat = getFabricMaterial(cfg.bottomHex, false);
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: cfg.shoeHex ?? '#201e22',
    roughness: 0.34,
    clearcoat: 0.35,
  });

  // 1. Tailored Sculpted Torso
  const torso = new THREE.Mesh(getStandingTorsoGeometry(cfg.gender, !!cfg.hasSkirt), topMat);
  torso.castShadow = true;
  root.add(torso);

  // Slender Anatomical Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(isF ? 0.045 : 0.053, isF ? 0.051 : 0.060, 0.13, 14),
    skinMat
  );
  neck.position.set(0, 1.525, 0.0);
  root.add(neck);

  // Clean Tailored Tuxedo V-Shirt, Silk Tie & Brass Buttons (curved seamlessly onto chest!)
  if (cfg.isTuxedo) {
    const crispShirt = getFabricMaterial('#f5f3ed', false);
    // Crisp white dress shirt collar snugly hugging the neck
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.012, 8, 22), crispShirt);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 1.484, 0.004);
    root.add(collar);

    // Smooth V-tapered white dress shirt chest placket hugging the curved chest surface
    const shirtCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.004, 0.24, 12, 1, true, -0.58, 1.16),
      crispShirt
    );
    shirtCone.position.set(0, 1.365, 0.066);
    shirtCone.rotation.x = -0.18;
    root.add(shirtCone);

    // Sleek silk tie sitting cleanly on the white dress shirt
    const tieMat = getFabricMaterial(cfg.accentHex ?? '#8a1f2d', false);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), tieMat);
    knot.scale.set(1.05, 0.95, 0.65);
    knot.position.set(0, 1.464, 0.098);
    root.add(knot);

    const tieShape = new THREE.Shape();
    tieShape.moveTo(-0.011, 0.0);
    tieShape.lineTo(0.011, 0.0);
    tieShape.lineTo(0.020, -0.22);
    tieShape.lineTo(0.0, -0.26);
    tieShape.lineTo(-0.020, -0.22);
    tieShape.closePath();
    const tieMesh = new THREE.Mesh(new THREE.ShapeGeometry(tieShape), tieMat);
    tieMesh.position.set(0, 1.454, 0.118);
    tieMesh.rotation.x = -0.10;
    root.add(tieMesh);

    const brassBtn = new THREE.MeshStandardMaterial({ color: '#e5be66', metalness: 0.92, roughness: 0.2 });
    for (const by of [1.14, 1.04]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), brassBtn);
      btn.scale.set(1, 1, 0.5);
      btn.position.set(0, by, 0.116);
      root.add(btn);
    }
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 8), brassBtn);
    pin.position.set(-0.088, 1.35, 0.118);
    root.add(pin);
  } else if (cfg.accentHex) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(isF ? 0.056 : 0.065, 0.011, 8, 18),
      getFabricMaterial(cfg.accentHex, false)
    );
    collar.rotation.x = Math.PI / 2 + 0.14;
    collar.position.set(0, 1.482, 0.006);
    root.add(collar);
  }

  // Fitted Shopkeeper / Bartender Bistro Apron + Neck Loop
  if (cfg.apronHex) {
    const apronMat = getFabricMaterial(cfg.apronHex, false);
    const apronPanel = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isF ? 0.118 : 0.138,
        isF ? 0.158 : 0.168,
        0.64,
        18,
        1,
        true,
        -Math.PI * 0.42,
        Math.PI * 0.84
      ),
      apronMat
    );
    apronPanel.position.set(0, 1.01, 0.008);
    root.add(apronPanel);

    const neckLoop = new THREE.Mesh(
      new THREE.TorusGeometry(isF ? 0.068 : 0.076, 0.007, 6, 18),
      apronMat
    );
    neckLoop.rotation.x = Math.PI / 2 + 0.35;
    neckLoop.position.set(0, 1.44, 0.014);
    root.add(neckLoop);
  }

  // Tailored Skirt or Fitted Trousers Pelvis
  if (cfg.hasSkirt && isF) {
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.140, 0.205, 0.42, 24),
      bottomMat
    );
    skirt.scale.set(1.04, 1, 0.76);
    skirt.position.set(0, 0.74, 0);
    root.add(skirt);
  } else {
    const pelvis = new THREE.Mesh(
      new THREE.SphereGeometry(isF ? 0.148 : 0.158, 18, 12),
      bottomMat
    );
    pelvis.scale.set(1.04, 0.78, 0.72);
    pelvis.position.set(0, 0.85, 0);
    root.add(pelvis);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(isF ? 0.138 : 0.154, isF ? 0.140 : 0.156, 0.032, 22),
      shoeMat
    );
    belt.scale.set(1.03, 1, 0.72);
    belt.position.set(0, 0.92, 0);
    root.add(belt);
  }

  // 2. Sculpted Realistic 3D Head & Lush Hair
  const defaultEyePalette = ['#4b6b8a', '#59402c', '#3c6b50', '#382a22'];
  const eyeIdx = Math.abs(cfg.skinHex.charCodeAt(1) + cfg.hairHex.charCodeAt(2)) % defaultEyePalette.length;
  const lipHex = cfg.lipHex ?? (isF ? '#c4686e' : '#b8786c');
  const hairStyle = cfg.hairStyle ?? (isF ? 'long-wavy' : 'short-part');

  const head = createRealisticHeadAssembly({
    skinHex: cfg.skinHex,
    hairHex: cfg.hairHex,
    eyeHex: cfg.eyeHex ?? defaultEyePalette[eyeIdx],
    lipHex,
    isFemale: isF,
    hairStyle,
    sunglasses: 'none',
    sunHat: null,
    hasStubble: cfg.hasStubble,
    highDetail: hi,
  });
  head.position.set(0, 1.635, 0.008);
  root.add(head);

  // 3. Smooth Articulated Legs (Hip Pivots)
  const legGeo = getStandingLegGeometry(cfg.gender, !!cfg.hasSkirt);
  const shoeGeo = getShoeGeometry();
  const legMat = cfg.hasSkirt ? skinMat : bottomMat;
  const hipX = isF ? 0.084 : 0.094;

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * hipX, 0.84, 0);
    const legMesh = new THREE.Mesh(legGeo, legMat);
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.805, 0.015);
    legPivot.add(shoe);
    return legPivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg);
  root.add(rightLeg);

  // 4. Clean Tailored Arms (Tucked Flush Under Shoulder Slope — ZERO Shoulder Bump!)
  const armGeo = getStandingArmGeometry(cfg.gender);
  const shoulderX = isF ? 0.148 : 0.180;

  const makeArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderX, 1.362, 0.002);
    armPivot.rotation.z = side * 0.048;

    const cap = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.042 : 0.050, 12, 10), topMat);
    cap.scale.set(0.94, 0.86, 0.94);
    armPivot.add(cap);

    const armMesh = new THREE.Mesh(armGeo, topMat);
    armMesh.castShadow = true;
    armPivot.add(armMesh);

    const hand = createRealisticHand(side, skinMat, undefined, isF ? 0.88 : 0.98);
    hand.position.set(0, -0.535, 0.034);
    hand.rotation.order = 'YXZ';
    hand.rotation.set(Math.PI / 2 - 0.12, side * Math.PI / 2, 0);
    armPivot.add(hand);
    return armPivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm);
  root.add(rightArm);

  return {
    group,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
  };
}
