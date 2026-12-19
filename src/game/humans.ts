import * as THREE from 'three';

/**
 * Studio-sculpted procedural anatomical 3D human character generator (v3).
 * - Multi-map PBR skin textures (diffuse + roughnessMap + bumpMap) with warm subcutaneous blush,
 *   clavicle/sternum/navel/knee/elbow shading, feathered hairline, realistic eyes & lips
 * - Alpha-feathered layered curved hair ribbon sheets (zero cylindrical hair tubes)
 * - Natural human head proportions (wider oval, refined jaw/chin, subtle eyelid rims)
 * - Seamless reclined sunbathers: zero shoulder spheres, proportionate legs (~0.78m),
 *   crisp anatomical knee bends, continuous ankle-to-foot transitions, compact nestled toes
 * - Tailored standing NPCs with woven garment textures, sleeve styles (long/short/rolled),
 *   notched tuxedo lapels, pleated A-line skirts, detailed dress shoes & sneakers, and sunglasses
 */

// ============================================================================
// 1. PROCEDURAL MULTI-MAP PBR TEXTURES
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

function gaussian(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-d * d);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function drawRadial(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  colorInner: string,
  colorOuter: string
): void {
  const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
  grad.addColorStop(0, colorInner);
  grad.addColorStop(1, colorOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - rOuter, cy - rOuter, rOuter * 2, rOuter * 2);
}

/** Shared micro-pore bump map */
function getSkinMicroBump(): THREE.CanvasTexture {
  const key = 'skin3-bump';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const px = (i * 149 + 11) % 256;
    const py = (i * 193 + 29) % 256;
    const v = 118 + (i % 20);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(px, py, 1.4, 1.4);
  }
  const tex = new THREE.CanvasTexture(bc);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Subtle generic body skin textures (for ears, hands, feet, necks) */
function createBodySkinMaps(skinHex: string): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = `bodyskin3:${skinHex}`;
  const rKey = 'bodyskin3-rough';
  let map = textureCache.get(key);
  if (!map) {
    const [c, ctx] = makeCanvas(256, 256);
    const [r, g, b] = hexToRgb(skinHex);
    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 32; i++) {
      const px = (i * 67 + 23) % 256;
      const py = (i * 97 + 41) % 256;
      const rad = 32 + (i % 4) * 18;
      const warm = i % 2 === 0;
      drawRadial(
        ctx,
        px,
        py,
        4,
        rad,
        warm ? rgbStr(r + 9, g + 1, b - 4, 0.08) : rgbStr(r - 7, g - 9, b - 7, 0.06),
        rgbStr(r, g, b, 0)
      );
    }
    for (let i = 0; i < 1400; i++) {
      const px = (i * 131 + 17) % 256;
      const py = (i * 211 + 53) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,236,0.028)' : 'rgba(95,55,40,0.024)';
      ctx.fillRect(px, py, 1.2, 1.2);
    }
    map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let roughnessMap = textureCache.get(rKey);
  if (!roughnessMap) {
    const [rc, rctx] = makeCanvas(128, 128);
    // ~0.64 matte-natural baseline
    rctx.fillStyle = 'rgb(164,164,164)';
    rctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 20; i++) {
      const px = (i * 41) % 128;
      const py = (i * 73) % 128;
      drawRadial(rctx, px, py, 2, 26, 'rgba(145,145,145,0.25)', 'rgba(164,164,164,0)');
    }
    roughnessMap = new THREE.CanvasTexture(rc);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.needsUpdate = true;
    textureCache.set(rKey, roughnessMap);
  }

  return { map, roughnessMap, bumpMap: getSkinMicroBump() };
}

/**
 * UV-aligned 512x512 anatomical female torso skin maps:
 *   u = 0 / 1 -> anterior center (chest/sternum/navel)
 *   u = 0.5   -> posterior spine
 *   v = 0..1  -> pelvis -> neck (with canvas flipY: y = H*(1-v))
 */
function createFemaleTorsoSkinMaps(skinHex: string): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = `ftorso3:${skinHex}`;
  const rKey = 'ftorso3-rough';
  let map = textureCache.get(key);
  if (!map) {
    const W = 512;
    const H = 512;
    const [c, ctx] = makeCanvas(W, H);
    const [r, g, b] = hexToRgb(skinHex);

    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, W, H);

    // Helper: stamp symmetrically on anterior center (u=0 and u=1 wrap seamlessly)
    const stampFront = (uOff: number, v: number, radX: number, radY: number, color: string) => {
      const cy = H * (1 - v);
      for (const u of [uOff, 1 + uOff]) {
        const cx = ((u % 1) + 1) % 1 * W;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, radY / radX);
        drawRadial(ctx, 0, 0, 2, radX, color, rgbStr(r, g, b, 0));
        ctx.restore();
      }
    };

    // Soft warm sunlit chest/shoulder/collarbone warmth
    stampFront(0, 0.78, 130, 68, rgbStr(r + 14, g + 1, b - 6, 0.22));
    stampFront(0.25, 0.80, 72, 46, rgbStr(r + 15, g + 2, b - 6, 0.26));
    stampFront(-0.25, 0.80, 72, 46, rgbStr(r + 15, g + 2, b - 6, 0.26));

    // Supraclavicular hollow & subtle clavicle highlights
    for (const sgn of [-1, 1]) {
      stampFront(sgn * 0.085, 0.825, 42, 12, rgbStr(r - 18, g - 20, b - 18, 0.22));
      stampFront(sgn * 0.095, 0.805, 46, 8, rgbStr(r + 20, g + 14, b + 8, 0.24));
      // Neck sternocleidomastoid V-tendon shading
      ctx.strokeStyle = rgbStr(r - 18, g - 20, b - 18, 0.16);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const wrap of [0, W]) {
        ctx.beginPath();
        ctx.moveTo(wrap + sgn * 12, H * (1 - 0.84));
        ctx.quadraticCurveTo(wrap + sgn * 28, H * (1 - 0.91), wrap + sgn * 44, H * (1 - 0.98));
        ctx.stroke();
      }
    }

    // Subtle under-bust crescent AO & sternum valley
    stampFront(0, 0.65, 22, 54, rgbStr(r - 16, g - 18, b - 16, 0.18));
    for (const sgn of [-1, 1]) {
      stampFront(sgn * 0.075, 0.562, 46, 16, rgbStr(r - 24, g - 26, b - 22, 0.26));
      // Warm bust crest highlight
      stampFront(sgn * 0.075, 0.652, 40, 32, rgbStr(r + 16, g + 8, b + 2, 0.18));
    }

    // Delicate abdominal midline (linea alba), obliques, & iliac crest shading
    ctx.strokeStyle = rgbStr(r - 18, g - 20, b - 18, 0.11);
    ctx.lineWidth = 8;
    for (const wrap of [0, W]) {
      ctx.beginPath();
      ctx.moveTo(wrap, H * (1 - 0.52));
      ctx.lineTo(wrap, H * (1 - 0.35));
      ctx.stroke();
    }
    for (const sgn of [-1, 1]) {
      stampFront(sgn * 0.115, 0.40, 26, 62, rgbStr(r - 15, g - 17, b - 15, 0.15));
      stampFront(sgn * 0.11, 0.22, 42, 18, rgbStr(r - 16, g - 18, b - 16, 0.16));
    }

    // Soft anatomical belly button (navel) at v = 0.33
    stampFront(0, 0.33, 9, 13, rgbStr(r - 48, g - 48, b - 42, 0.46));
    stampFront(0, 0.324, 5, 6, rgbStr(r - 62, g - 62, b - 54, 0.52));
    stampFront(0, 0.342, 9, 5, rgbStr(r + 14, g + 8, b + 4, 0.22));

    // Posterior spine hollow shading (u = 0.5)
    const spineX = W * 0.5;
    const spGrad = ctx.createLinearGradient(spineX - 24, 0, spineX + 24, 0);
    spGrad.addColorStop(0, rgbStr(r, g, b, 0));
    spGrad.addColorStop(0.5, rgbStr(r - 22, g - 24, b - 20, 0.22));
    spGrad.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = spGrad;
    ctx.fillRect(spineX - 24, H * 0.18, 48, H * 0.65);

    // Subtle organic micro-freckles across shoulders & chest
    for (let i = 0; i < 42; i++) {
      const fx = ((i * 79 + 19) % 200) + (i % 2 === 0 ? 0 : 312);
      const fy = H * (0.14 + ((i * 37) % 100) / 500);
      ctx.fillStyle = rgbStr(r - 36, g - 34, b - 30, 0.16 + (i % 3) * 0.05);
      ctx.beginPath();
      ctx.arc(fx, fy, 1.1 + (i % 2) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine pore noise
    for (let i = 0; i < 2200; i++) {
      const px = (i * 173 + 13) % W;
      const py = (i * 251 + 37) % H;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,236,0.024)' : 'rgba(95,55,40,0.022)';
      ctx.fillRect(px, py, 1.4, 1.4);
    }

    map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let roughnessMap = textureCache.get(rKey);
  if (!roughnessMap) {
    const W = 256;
    const H = 256;
    const [rc, rctx] = makeCanvas(W, H);
    // Soft matte torso baseline (~0.68 -> 174)
    rctx.fillStyle = 'rgb(174,174,174)';
    rctx.fillRect(0, 0, W, H);
    // Dewy sunlit shoulders, collarbones & bust crests (0.48-0.55 -> 122-140)
    const glowSpot = (u: number, v: number, rx: number, ry: number, val: number) => {
      rctx.save();
      rctx.translate(u * W, (1 - v) * H);
      rctx.scale(1, ry / rx);
      drawRadial(rctx, 0, 0, 2, rx, `rgba(${val},${val},${val},0.72)`, 'rgba(174,174,174,0)');
      rctx.restore();
    };
    glowSpot(0.25, 0.80, 42, 24, 128);
    glowSpot(0.75, 0.80, 42, 24, 128);
    glowSpot(0.0, 0.78, 56, 22, 134);
    glowSpot(1.0, 0.78, 56, 22, 134);
    glowSpot(0.08, 0.65, 28, 22, 126);
    glowSpot(0.92, 0.65, 28, 22, 126);
    roughnessMap = new THREE.CanvasTexture(rc);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
    roughnessMap.needsUpdate = true;
    textureCache.set(rKey, roughnessMap);
  }

  return { map, roughnessMap, bumpMap: getSkinMicroBump() };
}

/**
 * UV-aligned 256x512 limb skin maps (arms & legs):
 * Soft knee/elbow/ankle blush, anterior shin highlight, subtle posterior crease AO.
 */
function createLimbSkinMaps(skinHex: string): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = `limb3:${skinHex}`;
  const rKey = 'limb3-rough';
  let map = textureCache.get(key);
  if (!map) {
    const W = 256;
    const H = 512;
    const [c, ctx] = makeCanvas(W, H);
    const [r, g, b] = hexToRgb(skinHex);

    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, W, H);

    // Subtle warm sunlit anterior highlight along thigh/shin/forearm (u=0/1)
    for (const cx of [0, W]) {
      const hi = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
      hi.addColorStop(0, rgbStr(r, g, b, 0));
      hi.addColorStop(0.5, rgbStr(r + 12, g + 6, b + 1, 0.22));
      hi.addColorStop(1, rgbStr(r, g, b, 0));
      ctx.fillStyle = hi;
      ctx.fillRect(cx - 48, 0, 96, H);
    }

    // Warm peach-rose blush at mid-joint (knee/elbow v≈0.48) and distal joint (ankle/wrist v≈0.96)
    const stampWrap = (v: number, radX: number, radY: number, color: string) => {
      const cy = H * (1 - v);
      for (const cx of [0, W]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, radY / radX);
        drawRadial(ctx, 0, 0, 2, radX, color, rgbStr(r, g, b, 0));
        ctx.restore();
      }
    };
    stampWrap(0.49, 44, 34, rgbStr(r + 18, g - 6, b - 10, 0.22));
    stampWrap(0.95, 52, 26, rgbStr(r + 14, g - 5, b - 8, 0.16));

    // Gentle crease AO behind knee/elbow (u=0.5, v≈0.49) & upper inner thigh
    ctx.save();
    ctx.translate(W * 0.5, H * (1 - 0.49));
    ctx.scale(1, 0.42);
    drawRadial(ctx, 0, 0, 4, 58, rgbStr(r - 22, g - 24, b - 20, 0.24), rgbStr(r, g, b, 0));
    ctx.restore();

    for (let i = 0; i < 1400; i++) {
      const px = (i * 137 + 7) % W;
      const py = (i * 227 + 31) % H;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,236,0.024)' : 'rgba(95,55,40,0.022)';
      ctx.fillRect(px, py, 1.3, 1.3);
    }

    map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let roughnessMap = textureCache.get(rKey);
  if (!roughnessMap) {
    const W = 128;
    const H = 256;
    const [rc, rctx] = makeCanvas(W, H);
    rctx.fillStyle = 'rgb(168,168,168)'; // ~0.66
    rctx.fillRect(0, 0, W, H);
    // Slightly dewier anterior ridge (thigh/shin/knee)
    for (const cx of [0, W]) {
      const grad = rctx.createLinearGradient(cx - 32, 0, cx + 32, 0);
      grad.addColorStop(0, 'rgba(134,134,134,0)');
      grad.addColorStop(0.5, 'rgba(134,134,134,0.75)');
      grad.addColorStop(1, 'rgba(134,134,134,0)');
      rctx.fillStyle = grad;
      rctx.fillRect(cx - 32, 0, 64, H);
    }
    roughnessMap = new THREE.CanvasTexture(rc);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
    roughnessMap.needsUpdate = true;
    textureCache.set(rKey, roughnessMap);
  }

  return { map, roughnessMap, bumpMap: getSkinMicroBump() };
}

/**
 * High-resolution 1024x1024 face skin diffuse + 512x512 roughness map.
 * 3-zone human temperature: warm forehead, rosy-peach cheeks/nose, cooler soft-shaded jaw.
 */
function createFaceSkinMaps(
  skinHex: string,
  hairHex: string,
  lipHex: string,
  isFemale: boolean,
  hasStubble = false
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const key = `face3:${skinHex}:${hairHex}:${lipHex}:${isFemale ? 'f' : 'm'}:${hasStubble ? 's' : 'n'}`;
  const rKey = `face3-rough:${isFemale ? 'f' : 'm'}`;
  let map = textureCache.get(key);
  if (!map) {
    const W = 1024;
    const H = 1024;
    const [c, ctx] = makeCanvas(W, H);
    const [r, g, b] = hexToRgb(skinHex);
    const [hr, hg, hb] = hexToRgb(hairHex);
    const [lr, lg, lb] = hexToRgb(lipHex);

    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, W, H);

    // 3-zone skin temperature modulation
    // 1. Warm golden forehead
    const foreGrad = ctx.createLinearGradient(0, H * 0.25, 0, H * 0.46);
    foreGrad.addColorStop(0, rgbStr(r + 12, g + 6, b - 8, 0.24));
    foreGrad.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = foreGrad;
    ctx.fillRect(0, H * 0.25, W, H * 0.21);

    // 2. Slightly cooler under-jaw & neck ambient shadow
    const jawGrad = ctx.createLinearGradient(0, H * 0.74, 0, H);
    jawGrad.addColorStop(0, rgbStr(r, g, b, 0));
    jawGrad.addColorStop(0.55, rgbStr(r - 16, g - 14, b - 10, 0.24));
    jawGrad.addColorStop(1, rgbStr(r - 28, g - 24, b - 18, 0.38));
    ctx.fillStyle = jawGrad;
    ctx.fillRect(0, H * 0.74, W, H * 0.26);

    // Soft feathered hairline & baby hairs (NO harsh dark painted stripe!)
    const topGrad = ctx.createLinearGradient(0, 0, 0, H * 0.36);
    topGrad.addColorStop(0, rgbStr(hr * 0.88, hg * 0.88, hb * 0.88, 0.96));
    topGrad.addColorStop(0.68, rgbStr(hr * 0.9, hg * 0.9, hb * 0.9, 0.82));
    topGrad.addColorStop(0.9, rgbStr(hr * 0.94, hg * 0.94, hb * 0.94, 0.28));
    topGrad.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, H * 0.36);

    // Ultra-soft feathered hairline strokes across upper forehead/temples (no comb marks)
    ctx.strokeStyle = rgbStr(hr * 0.92, hg * 0.92, hb * 0.92, 0.16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 42; i++) {
      const f = i / 41;
      const hx = W * (0.28 + f * 0.44);
      const templeDrop = Math.pow(Math.abs(f - 0.5) * 2, 1.8) * H * 0.06;
      const hy0 = H * 0.305 + templeDrop;
      ctx.lineWidth = 2.6 + (i % 3) * 1.1;
      ctx.beginPath();
      ctx.moveTo(hx, hy0 - 20);
      ctx.lineTo(hx + (f - 0.5) * 20, hy0 + 12 + (i % 3) * 4);
      ctx.stroke();
    }

    // Back & side cranium coverage
    const backGradL = ctx.createLinearGradient(W * 0.2, 0, W * 0.33, 0);
    backGradL.addColorStop(0, rgbStr(hr * 0.88, hg * 0.88, hb * 0.88, 0.95));
    backGradL.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = backGradL;
    ctx.fillRect(0, 0, W * 0.33, H * 0.68);
    const backGradR = ctx.createLinearGradient(W * 0.8, 0, W * 0.67, 0);
    backGradR.addColorStop(0, rgbStr(hr * 0.88, hg * 0.88, hb * 0.88, 0.95));
    backGradR.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = backGradR;
    ctx.fillRect(W * 0.67, 0, W * 0.33, H * 0.68);

    // 3. Rosy-peach cheeks, soft cheek-hollow contour & nose bridge depth
    for (const side of [-1, 1]) {
      const cx = W * (0.5 + side * 0.095);
      const cy = H * 0.568;
      drawRadial(
        ctx,
        cx,
        cy,
        8,
        78,
        rgbStr(Math.min(255, r + 24), g - 18, b - 18, isFemale ? 0.38 : 0.2),
        rgbStr(r, g, b, 0)
      );
      // Soft under-cheekbone contour warmth
      drawRadial(
        ctx,
        cx + side * 26,
        cy + 36,
        6,
        58,
        rgbStr(r - 24, g - 26, b - 24, isFemale ? 0.2 : 0.16),
        rgbStr(r, g, b, 0)
      );
      // Soft cheekbone top highlight
      drawRadial(
        ctx,
        cx + side * 12,
        cy - 22,
        4,
        36,
        rgbStr(r + 22, g + 16, b + 12, isFemale ? 0.24 : 0.12),
        rgbStr(r, g, b, 0)
      );
      // Nose-bridge side contour shadow for natural 3D relief
      drawRadial(
        ctx,
        W * (0.5 + side * 0.024),
        H * 0.548,
        2,
        22,
        rgbStr(r - 28, g - 28, b - 24, 0.24),
        rgbStr(r, g, b, 0)
      );
    }

    // Nose bridge highlight, tip blush, soft shaded nostrils & philtrum groove
    drawRadial(
      ctx,
      W * 0.5,
      H * 0.545,
      2,
      24,
      rgbStr(Math.min(255, r + 24), Math.min(255, g + 16), Math.min(255, b + 10), 0.32),
      rgbStr(r, g, b, 0)
    );
    drawRadial(
      ctx,
      W * 0.5,
      H * 0.582,
      2,
      26,
      rgbStr(r + 18, g - 10, b - 10, 0.28),
      rgbStr(r, g, b, 0)
    );
    for (const side of [-1, 1]) {
      drawRadial(
        ctx,
        W * (0.5 + side * 0.013),
        H * 0.598,
        1,
        10,
        rgbStr(r - 52, g - 50, b - 46, 0.48),
        rgbStr(r, g, b, 0)
      );
    }
    // Subtle philtrum groove between nose and upper lip
    const phil = ctx.createLinearGradient(W * 0.488, 0, W * 0.512, 0);
    phil.addColorStop(0, rgbStr(r, g, b, 0));
    phil.addColorStop(0.5, rgbStr(r - 22, g - 22, b - 20, 0.22));
    phil.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = phil;
    ctx.fillRect(W * 0.488, H * 0.606, W * 0.024, H * 0.04);

    // Eyes: orbital depth, tear duct accent, eyelid crease, lashes & tapered feathered eyebrows
    for (const side of [-1, 1]) {
      const ex = W * (0.5 + side * 0.064);
      const ey = H * 0.495;

      drawRadial(
        ctx,
        ex,
        ey - 6,
        4,
        46,
        rgbStr(r - 26, g - 28, b - 24, isFemale ? 0.3 : 0.22),
        rgbStr(r, g, b, 0)
      );
      // Soft pink inner tear duct accent
      drawRadial(
        ctx,
        ex - side * 26,
        ey + 3,
        1,
        8,
        rgbStr(Math.min(255, r + 32), g - 22, b - 20, 0.46),
        rgbStr(r, g, b, 0)
      );

      // Eyelid crease
      ctx.strokeStyle = rgbStr(r - 48, g - 48, b - 44, 0.46);
      ctx.lineWidth = isFemale ? 3.0 : 3.2;
      ctx.beginPath();
      ctx.moveTo(ex - side * 28, ey - 10);
      ctx.quadraticCurveTo(ex, ey - 26, ex + side * 30, ey - 8);
      ctx.stroke();

      // Upper lash root & subtle feathered outer flick
      ctx.strokeStyle = rgbStr(
        Math.min(44, hr * 0.4),
        Math.min(34, hg * 0.36),
        Math.min(30, hb * 0.36),
        isFemale ? 0.92 : 0.68
      );
      ctx.lineWidth = isFemale ? 5.8 : 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 28, ey + 2);
      ctx.quadraticCurveTo(ex, ey - 14, ex + side * 32, ey + (isFemale ? -1 : 1));
      ctx.stroke();

      // Delicate lower lash shadow
      ctx.strokeStyle = rgbStr(r - 58, g - 56, b - 52, isFemale ? 0.38 : 0.22);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - side * 22, ey + 10);
      ctx.quadraticCurveTo(ex, ey + 15, ex + side * 26, ey + 9);
      ctx.stroke();

      // Tapered multi-stroke feathered eyebrows
      const browR = Math.max(22, hr * 0.72);
      const browG = Math.max(16, hg * 0.68);
      const browB = Math.max(12, hb * 0.65);
      ctx.strokeStyle = rgbStr(browR, browG, browB, 0.84);
      const strokes = isFemale ? 26 : 30;
      for (let s = 0; s < strokes; s++) {
        const f = s / (strokes - 1);
        const bx0 = ex - side * 30 + side * f * 66;
        const arch = Math.sin(f * Math.PI * 0.9) * (isFemale ? 12.5 : 7.2);
        const by0 = H * 0.448 - arch + (f > 0.72 ? (f - 0.72) * 14 : 0);
        ctx.lineWidth = isFemale ? 4.6 - f * 2.4 : 6.4 - f * 2.6;
        ctx.beginPath();
        ctx.moveTo(bx0, by0 + 2.8);
        ctx.lineTo(bx0 + side * 8.5, by0 - 2.6);
        ctx.stroke();
      }
    }

    // Realistic speckled masculine jawline stubble
    if (hasStubble && !isFemale) {
      drawRadial(
        ctx,
        W * 0.5,
        H * 0.735,
        24,
        142,
        rgbStr(hr * 0.42, hg * 0.42, hb * 0.42, 0.16),
        rgbStr(r, g, b, 0)
      );
      for (let i = 0; i < 650; i++) {
        const a = (i * 2.39996) % (Math.PI * 2);
        const rad = Math.sqrt((i % 650) / 650);
        const sx = W * 0.5 + Math.cos(a) * rad * W * 0.125;
        const sy = H * 0.725 + Math.sin(a) * rad * H * 0.09;
        if (sy > H * 0.625 && sy < H * 0.695 && Math.abs(sx - W * 0.5) < W * 0.06) continue;
        ctx.fillStyle = rgbStr(hr * 0.35, hg * 0.35, hb * 0.35, 0.32);
        ctx.fillRect(sx, sy, 2, 2.2);
      }
    }

    // Blended realistic lips with Cupid's bow & soft lower-lip gloss
    const lipCx = W * 0.5;
    const lipCy = H * 0.668;
    const lipW = isFemale ? 54 : 56;

    // Soft lip blush halo
    drawRadial(
      ctx,
      lipCx,
      lipCy + 2,
      8,
      lipW * 1.15,
      rgbStr(lr, lg, lb, isFemale ? 0.24 : 0.14),
      rgbStr(r, g, b, 0)
    );

    ctx.fillStyle = rgbStr(lr, lg, lb, isFemale ? 0.88 : 0.56);
    ctx.beginPath();
    ctx.moveTo(lipCx - lipW, lipCy - 3);
    ctx.quadraticCurveTo(lipCx - lipW * 0.46, lipCy - 17, lipCx - 10, lipCy - 15);
    ctx.quadraticCurveTo(lipCx, lipCy - 9, lipCx + 10, lipCy - 15);
    ctx.quadraticCurveTo(lipCx + lipW * 0.46, lipCy - 17, lipCx + lipW, lipCy - 3);
    ctx.quadraticCurveTo(lipCx, lipCy + 4.4, lipCx - lipW, lipCy - 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = rgbStr(
      Math.min(255, lr + 14),
      Math.min(255, lg + 10),
      Math.min(255, lb + 10),
      isFemale ? 0.86 : 0.52
    );
    ctx.beginPath();
    ctx.moveTo(lipCx - lipW * 0.92, lipCy - 1.5);
    ctx.quadraticCurveTo(lipCx, lipCy + 26, lipCx + lipW * 0.92, lipCy - 1.5);
    ctx.quadraticCurveTo(lipCx, lipCy + 3.6, lipCx - lipW * 0.92, lipCy - 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgbStr(lr * 0.45, lg * 0.36, lb * 0.36, 0.72);
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(lipCx - lipW * 0.96, lipCy - 2.4);
    ctx.quadraticCurveTo(lipCx, lipCy + 4.4, lipCx + lipW * 0.96, lipCy - 2.4);
    ctx.stroke();

    if (isFemale) {
      drawRadial(
        ctx,
        lipCx,
        lipCy + 12,
        2,
        22,
        'rgba(255,246,246,0.42)',
        'rgba(255,246,246,0)'
      );
    }

    // Subtle pore texture across face
    for (let i = 0; i < 4200; i++) {
      const px = (i * 197 + 19) % W;
      const py = (i * 283 + 47) % H;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,236,0.022)' : 'rgba(95,55,40,0.02)';
      ctx.fillRect(px, py, 1.5, 1.5);
    }

    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let roughnessMap = textureCache.get(rKey);
  if (!roughnessMap) {
    const W = 512;
    const H = 512;
    const [rc, rctx] = makeCanvas(W, H);
    // Velvety matte temples/jaw baseline (~0.68 -> 173)
    rctx.fillStyle = 'rgb(173,173,173)';
    rctx.fillRect(0, 0, W, H);
    // Dewy T-zone, nose bridge, cheekbones & lower lip (0.42-0.48 -> 108-122)
    drawRadial(rctx, W * 0.5, H * 0.4, 8, 66, 'rgba(116,116,116,0.75)', 'rgba(173,173,173,0)');
    drawRadial(rctx, W * 0.5, H * 0.55, 6, 36, 'rgba(108,108,108,0.85)', 'rgba(173,173,173,0)');
    drawRadial(rctx, W * 0.405, H * 0.555, 6, 42, 'rgba(118,118,118,0.75)', 'rgba(173,173,173,0)');
    drawRadial(rctx, W * 0.595, H * 0.555, 6, 42, 'rgba(118,118,118,0.75)', 'rgba(173,173,173,0)');
    drawRadial(
      rctx,
      W * 0.5,
      H * 0.678,
      4,
      24,
      isFemale ? 'rgba(86,86,86,0.9)' : 'rgba(128,128,128,0.7)',
      'rgba(173,173,173,0)'
    );
    roughnessMap = new THREE.CanvasTexture(rc);
    roughnessMap.needsUpdate = true;
    textureCache.set(rKey, roughnessMap);
  }

  return { map, roughnessMap };
}

/** Realistic eyeball texture with white sclera, limbal ring, radial iris, pupil, catchlight */
function createEyeTexture(irisHex: string): THREE.CanvasTexture {
  const key = `eye3:${irisHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f5f1ec';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  drawRadial(ctx, cx, cy, 42, 126, 'rgba(255,250,248,0)', 'rgba(182,148,142,0.48)');

  const [ir, ig, ib] = hexToRgb(irisHex);
  const irisR = 36;

  ctx.fillStyle = rgbStr(ir * 0.3, ig * 0.3, ib * 0.3);
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 2.8, 0, Math.PI * 2);
  ctx.fill();

  const irisGrad = ctx.createRadialGradient(cx, cy, 7, cx, cy, irisR);
  irisGrad.addColorStop(0, rgbStr(Math.min(255, ir + 46), Math.min(255, ig + 40), Math.min(255, ib + 24)));
  irisGrad.addColorStop(0.62, rgbStr(ir, ig, ib));
  irisGrad.addColorStop(1, rgbStr(ir * 0.42, ig * 0.42, ib * 0.42));
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0
        ? rgbStr(Math.min(255, ir + 56), Math.min(255, ig + 48), Math.min(255, ib + 32), 0.38)
        : rgbStr(ir * 0.28, ig * 0.28, ib * 0.28, 0.32);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
    ctx.lineTo(cx + Math.cos(a) * (irisR - 2), cy + Math.sin(a) * (irisR - 2));
    ctx.stroke();
  }

  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath();
  ctx.arc(cx - 8, cy - 8, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(cx + 9, cy + 8, 2.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Multi-tone undulating fine hair texture with root darkening & warm specular sheen band */
function createHairTextureMaps(hairHex: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = `hair3:${hairHex}`;
  const bKey = 'hair3-bump';
  let map = textureCache.get(key);
  if (!map) {
    const W = 512;
    const H = 512;
    const [c, ctx] = makeCanvas(W, H);
    const [r, g, b] = hexToRgb(hairHex);
    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 420; i++) {
      const x = (i / 420) * W;
      const shift = ((i * 37) % 41) - 20;
      ctx.strokeStyle = rgbStr(r + shift * 1.25, g + shift * 1.15, b + shift * 0.95, 0.52);
      ctx.lineWidth = 1.0 + (i % 3) * 0.55;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + Math.sin(i * 0.7) * 5, 170, x - Math.sin(i * 0.7) * 5, 340, x, H);
      ctx.stroke();
    }

    // Subtle root darkening (v in [0, 0.2] at top of image)
    const rootGrad = ctx.createLinearGradient(0, 0, 0, H * 0.22);
    rootGrad.addColorStop(0, rgbStr(r * 0.62, g * 0.62, b * 0.62, 0.45));
    rootGrad.addColorStop(1, rgbStr(r, g, b, 0));
    ctx.fillStyle = rootGrad;
    ctx.fillRect(0, 0, W, H * 0.22);

    // Warm sun-kissed anisotropic specular halo (v in [0.22, 0.54])
    const sheen = ctx.createLinearGradient(0, H * 0.22, 0, H * 0.54);
    sheen.addColorStop(0, 'rgba(255,248,232,0)');
    sheen.addColorStop(0.5, 'rgba(255,248,232,0.18)');
    sheen.addColorStop(1, 'rgba(255,248,232,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, H * 0.22, W, H * 0.32);

    map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let bumpMap = textureCache.get(bKey);
  if (!bumpMap) {
    const W = 256;
    const H = 256;
    const [bc, bctx] = makeCanvas(W, H);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 240; i++) {
      const x = (i / 240) * W;
      const v = 90 + ((i * 29) % 75);
      bctx.strokeStyle = `rgb(${v},${v},${v})`;
      bctx.lineWidth = 1.2;
      bctx.beginPath();
      bctx.moveTo(x, 0);
      bctx.lineTo(x, H);
      bctx.stroke();
    }
    bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.needsUpdate = true;
    textureCache.set(bKey, bumpMap);
  }

  return { map, bumpMap };
}

/** Shared alpha mask for layered wispy hair ribbon sheets: solid root -> tapered wispy tips */
function createHairRibbonAlphaMap(): THREE.CanvasTexture {
  const key = 'hair3-alpha';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 256;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  // Solid softly rounded core from root (y=0) through y=0.58*H with feathered side margins
  const sideGrad = ctx.createLinearGradient(0, 0, W, 0);
  sideGrad.addColorStop(0, '#000000');
  sideGrad.addColorStop(0.11, '#f4f4f4');
  sideGrad.addColorStop(0.89, '#f4f4f4');
  sideGrad.addColorStop(1, '#000000');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, W, H * 0.6);

  // Broad overlapping tapered locks so tips flow naturally without comb-tooth spikes
  for (let i = 0; i < 16; i++) {
    const f = i / 15;
    const xBase = W * (0.1 + f * 0.8 + Math.sin(i * 7.3) * 0.025);
    const crownArch = Math.pow(Math.abs(f - 0.5) * 2, 1.55) * 0.2;
    const hVar =
      Math.sin(i * 3.17) * 0.09 + Math.cos(i * 6.41) * 0.05 + Math.sin(i * 11.2) * 0.03;
    const tipY = H * Math.max(0.6, Math.min(0.97, 0.9 - crownArch + hVar));
    const wRoot = 15 + ((i * 7) % 11);
    const gLock = ctx.createLinearGradient(xBase, H * 0.45, xBase, tipY);
    gLock.addColorStop(0, 'rgba(255,255,255,1)');
    gLock.addColorStop(0.72, 'rgba(240,240,240,0.92)');
    gLock.addColorStop(1, 'rgba(180,180,180,0)');
    ctx.fillStyle = gLock;
    ctx.beginPath();
    ctx.moveTo(xBase - wRoot, H * 0.44);
    ctx.quadraticCurveTo(xBase - wRoot * 0.55, (H * 0.44 + tipY) * 0.58, xBase + Math.sin(i * 5.1) * 4, tipY);
    ctx.quadraticCurveTo(xBase + wRoot * 0.55, (H * 0.44 + tipY) * 0.58, xBase + wRoot, H * 0.44);
    ctx.closePath();
    ctx.fill();
  }

  // Fine scattered wispy flyaways for organic silhouette
  for (let i = 0; i < 18; i++) {
    const f = ((i * 0.6180339) % 1);
    const xBase = W * (0.08 + f * 0.84);
    const crownArch = Math.pow(Math.abs(f - 0.5) * 2, 1.6) * 0.22;
    const tipY = H * Math.max(0.62, Math.min(0.985, 0.94 - crownArch + Math.sin(i * 9.3) * 0.06));
    const wRoot = 5 + (i % 4) * 1.8;
    ctx.fillStyle = 'rgba(235,235,235,0.85)';
    ctx.beginPath();
    ctx.moveTo(xBase - wRoot, H * 0.5);
    ctx.quadraticCurveTo(xBase - wRoot * 0.25, (H * 0.5 + tipY) * 0.6, xBase, tipY);
    ctx.quadraticCurveTo(xBase + wRoot * 0.25, (H * 0.5 + tipY) * 0.6, xBase + wRoot, H * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Tailored woven garment textures with seam stitching & subtle fold shading */
function createGarmentTextures(
  hex: string,
  kind: 'jacket' | 'shirt' | 'trousers' | 'swimwear'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `garm3:${kind}:${hex}`;
  const bKey = `garm3-bump:${kind}`;
  let map = textureCache.get(key);
  if (!map) {
    const [c, ctx] = makeCanvas(256, 256);
    const [r, g, b] = hexToRgb(hex);
    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, 256, 256);

    if (kind === 'swimwear') {
      // Fine ribbed resort knit + subtle hem stitching shadow
      for (let x = 0; x < 256; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(x, 0, 2, 256);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(256, 14);
      ctx.moveTo(0, 242);
      ctx.lineTo(256, 242);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (kind === 'trousers') {
      // Diagonal twill/denim weave + subtle crease & knee fold shading
      for (let y = 0; y < 256; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
        ctx.fillRect(0, y, 256, 1);
      }
      for (let x = 0; x < 256; x += 4) {
        ctx.fillStyle = 'rgba(0,0,0,0.03)';
        ctx.fillRect(x, 0, 1, 256);
      }
      // Faint pressed vertical crease & knee wrinkles
      const cGrad = ctx.createLinearGradient(0, 118, 0, 152);
      cGrad.addColorStop(0, 'rgba(0,0,0,0)');
      cGrad.addColorStop(0.5, 'rgba(0,0,0,0.14)');
      cGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cGrad;
      ctx.fillRect(0, 118, 256, 34);
      // Ankle cuff shadow
      const hem = ctx.createLinearGradient(0, 232, 0, 256);
      hem.addColorStop(0, 'rgba(0,0,0,0)');
      hem.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = hem;
      ctx.fillRect(0, 232, 256, 24);
    } else {
      // Tailored jacket or cotton shirt weave + waist fold shadows & seam lines
      for (let y = 0; y < 256; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.038)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(0, y, 256, 1);
      }
      for (let x = 0; x < 256; x += 3) {
        ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.032)';
        ctx.fillRect(x, 0, 1, 256);
      }
      // Side seams
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 0);
      ctx.lineTo(64, 256);
      ctx.moveTo(192, 0);
      ctx.lineTo(192, 256);
      ctx.stroke();

      if (kind === 'jacket') {
        // Subtle pocket welt lines near lower front
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(26, 200);
        ctx.lineTo(54, 200);
        ctx.moveTo(202, 200);
        ctx.lineTo(230, 200);
        ctx.stroke();
      }
      // Soft ribcage drape shade
      const waist = ctx.createLinearGradient(0, 140, 0, 190);
      waist.addColorStop(0, 'rgba(0,0,0,0)');
      waist.addColorStop(0.5, 'rgba(0,0,0,0.09)');
      waist.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = waist;
      ctx.fillRect(0, 140, 256, 50);
    }

    map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = kind === 'swimwear' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (kind === 'swimwear') map.repeat.set(3, 3);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    textureCache.set(key, map);
  }

  let bumpMap = textureCache.get(bKey);
  if (!bumpMap) {
    const [bc, bctx] = makeCanvas(128, 128);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 128, 128);
    const step = kind === 'swimwear' ? 4 : 3;
    for (let x = 0; x < 128; x += step) {
      bctx.fillStyle = x % (step * 2) === 0 ? '#969696' : '#6c6c6c';
      bctx.fillRect(x, 0, 1.5, 128);
    }
    bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    if (kind === 'swimwear') bumpMap.repeat.set(3, 3);
    bumpMap.needsUpdate = true;
    textureCache.set(bKey, bumpMap);
  }

  return { map, bumpMap };
}

/** Natural woven raffia straw texture for sun hats */
function createStrawTexture(): THREE.CanvasTexture {
  const key = 'straw3:natural';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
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
  textureCache.set(key, tex);
  return tex;
}

function getSkinMaterial(
  skinHex: string,
  region: 'body' | 'torso' | 'limb' = 'body',
  sunKissed = false
): THREE.MeshPhysicalMaterial {
  const key = `skinmat3:${region}:${skinHex}:${sunKissed ? 'sun' : 'std'}`;
  const cached = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (cached) return cached;

  const maps =
    region === 'torso'
      ? createFemaleTorsoSkinMaps(skinHex)
      : region === 'limb'
        ? createLimbSkinMaps(skinHex)
        : createBodySkinMaps(skinHex);

  const base = new THREE.Color(skinHex);
  const sheenColor = base.clone().lerp(new THREE.Color('#ff9b7c'), 0.36);

  const mat = new THREE.MeshPhysicalMaterial({
    map: maps.map,
    roughnessMap: maps.roughnessMap,
    bumpMap: maps.bumpMap,
    bumpScale: 0.0014,
    roughness: sunKissed ? 0.96 : 1.0, // roughnessMap carries exact 0.48-0.72 values
    metalness: 0.0,
    sheen: 0.3,
    sheenRoughness: 0.8,
    sheenColor,
    clearcoat: 0.0,
    envMapIntensity: 0.48,
  });
  materialCache.set(key, mat);
  return mat;
}

function getHairMaterial(
  hairHex: string,
  glossy: boolean,
  alphaFeathered = false
): THREE.MeshPhysicalMaterial {
  const key = `hairmat4:${hairHex}:${glossy ? 'g' : 'm'}:${alphaFeathered ? 'a' : 'o'}`;
  const cached = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (cached) return cached;

  const { map, bumpMap } = createHairTextureMaps(hairHex);
  const mat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.0028,
    roughness: glossy ? 0.56 : 0.72,
    metalness: 0.0,
    sheen: glossy ? 0.36 : 0.2,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color(hairHex).lerp(new THREE.Color('#fff2dc'), 0.28),
    clearcoat: 0.0,
    side: THREE.DoubleSide,
    ...(alphaFeathered
      ? { alphaMap: createHairRibbonAlphaMap(), alphaTest: 0.36 }
      : {}),
  });
  materialCache.set(key, mat);
  return mat;
}

function getFabricMaterial(
  hex: string,
  kind: 'jacket' | 'shirt' | 'trousers' | 'swimwear' = 'shirt'
): THREE.MeshPhysicalMaterial {
  const key = `fabmat3:${kind}:${hex}`;
  const cached = materialCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (cached) return cached;

  const { map, bumpMap } = createGarmentTextures(hex, kind);
  const mat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: kind === 'swimwear' ? 0.003 : 0.002,
    roughness: kind === 'swimwear' ? 0.68 : kind === 'trousers' ? 0.84 : 0.78,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.2),
    side: THREE.DoubleSide,
  });
  materialCache.set(key, mat);
  return mat;
}

// ============================================================================
// 2. SMOOTH ANATOMICAL GEOMETRY ENGINE (TWIST-FREE PARALLEL-TRANSPORT LOFTS)
// ============================================================================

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
  const clamped = Math.max(0, Math.min(1, s));
  const f = Math.min(maxIdx - 1e-6, clamped * maxIdx);
  const i0 = Math.floor(f);
  const i1 = Math.min(maxIdx, i0 + 1);
  const a = f - i0;
  const C = curve.getPointAt(clamped);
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
    sValues.push({ s: 0, capScale: 0.01, axialShift: -0.02 });
    sValues.push({ s: 0, capScale: 0.58, axialShift: -0.014 });
    sValues.push({ s: 0, capScale: 0.9, axialShift: -0.005 });
  }
  for (let i = 0; i <= lengthSegs; i++) {
    sValues.push({ s: i / lengthSegs, capScale: 1, axialShift: 0 });
  }
  if (capEnd) {
    sValues.push({ s: 1, capScale: 0.9, axialShift: 0.005 });
    sValues.push({ s: 1, capScale: 0.58, axialShift: 0.013 });
    sValues.push({ s: 1, capScale: 0.01, axialShift: 0.018 });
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

/** Smooth thin arched 3D ribbon sheet for layered alpha-feathered hair strands */
function createHairRibbonSheet(
  curve: THREE.CatmullRomCurve3,
  widthFn: (s: number) => number,
  normalHint: THREE.Vector3,
  lengthSegs = 14,
  widthSegs = 4
): THREE.BufferGeometry {
  const frames = buildParallelTransportFrames(curve, lengthSegs, normalHint);
  const stride = widthSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const s = i / lengthSegs;
    const f = frames[i];
    const halfW = widthFn(s) * 0.5;
    for (let j = 0; j <= widthSegs; j++) {
      const u = j / widthSegs;
      const across = (u * 2 - 1) * halfW;
      // Gentle convex arch across ribbon width so light rolls softly over the lock
      const arch = (1 - Math.pow(u * 2 - 1, 2)) * halfW * 0.24;
      pos.push(
        f.C.x + f.B.x * across + f.N.x * arch,
        f.C.y + f.B.y * across + f.N.y * arch,
        f.C.z + f.B.z * across + f.N.z * arch
      );
      // v = 1 at root (canvas y=0 top), v = 0 at wispy tip (canvas y=H bottom)
      uv.push(u, 1 - s);
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j;
      const d = (i + 1) * stride + j + 1;
      idx.push(a, c, d);
      idx.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 3. REFINED SCULPTED HEAD, REALISTIC EYES, LAYERED FEATHERED HAIR & ACCESSORIES
// ============================================================================

const headGeoCache = new Map<string, THREE.BufferGeometry>();

function getSculptedHeadGeometry(isFemale: boolean, highDetail = true): THREE.BufferGeometry {
  const key = `head3:${isFemale ? 'f' : 'm'}:${highDetail ? 'hi' : 'md'}`;
  const cached = headGeoCache.get(key);
  if (cached) return cached;

  const uSegs = highDetail ? 48 : 34;
  const vSegs = highDetail ? 40 : 26;
  const stride = uSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Natural balanced human oval proportions
  const rxBase = isFemale ? 0.081 : 0.085;
  const ryBase = isFemale ? 0.109 : 0.115;
  const rzBase = isFemale ? 0.094 : 0.099;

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

      if (cosT < 0) {
        const backAmt = -cosT;
        z -= gaussian(v, 0.42, 0.25) * 0.013 * backAmt;
        z += smoothstep(0.62, 0.92, v) * 0.02 * backAmt;
        x *= 1 + gaussian(v, 0.34, 0.22) * 0.05 * backAmt;
      }

      if (v > 0.52) {
        const lowerT = smoothstep(0.52, 0.96, v);
        const jawTaper = isFemale ? 0.25 : 0.17;
        x *= 1.0 - lowerT * jawTaper * (0.45 + 0.55 * Math.max(0, cosT));
        if (!isFemale) {
          const jawCorner = gaussian(v, 0.72, 0.09) * gaussian(Math.abs(theta), 1.05, 0.35);
          x += Math.sign(sinT) * jawCorner * 0.006;
        }
      }

      const frontMask = smoothstep(-0.1, 0.45, cosT);
      if (frontMask > 0) {
        const absU = Math.abs(u - 0.5);
        const brow = gaussian(v, 0.445, 0.032) * gaussian(absU, 0.064, 0.055) * frontMask;
        z += brow * (isFemale ? 0.0028 : 0.0048);

        const socket = gaussian(v, 0.495, 0.036) * gaussian(absU, 0.064, 0.033) * frontMask;
        z -= socket * 0.0102;

        const upperLid = gaussian(v, 0.473, 0.012) * gaussian(absU, 0.064, 0.027) * frontMask;
        const lowerLid = gaussian(v, 0.518, 0.013) * gaussian(absU, 0.064, 0.026) * frontMask;
        z += upperLid * 0.0046 + lowerLid * 0.003;

        const noseBridge =
          smoothstep(0.45, 0.505, v) *
          (1 - smoothstep(0.568, 0.61, v)) *
          gaussian(absU, 0, 0.015) *
          frontMask;
        const noseTip = gaussian(v, 0.576, 0.022) * gaussian(absU, 0, 0.019) * frontMask;
        const noseWings = gaussian(v, 0.584, 0.015) * gaussian(absU, 0.017, 0.012) * frontMask;
        const underNose = gaussian(v, 0.612, 0.011) * gaussian(absU, 0, 0.02) * frontMask;
        z += noseBridge * (isFemale ? 0.0086 : 0.0106);
        z += noseTip * (isFemale ? 0.0108 : 0.0128);
        z += noseWings * 0.0048;
        z -= underNose * 0.0028;

        const cheekBone = gaussian(v, 0.562, 0.056) * gaussian(absU, 0.095, 0.05) * frontMask;
        z += cheekBone * (isFemale ? 0.0062 : 0.0048);
        x += Math.sign(sinT) * cheekBone * 0.0042;

        const mouthSpan = gaussian(absU, 0, isFemale ? 0.045 : 0.047);
        const upperLip = gaussian(v, 0.654, 0.015) * mouthSpan * frontMask;
        const lipGroove = gaussian(v, 0.669, 0.007) * mouthSpan * frontMask;
        const lowerLip = gaussian(v, 0.685, 0.017) * gaussian(absU, 0, 0.039) * frontMask;
        const chinDip = gaussian(v, 0.722, 0.018) * gaussian(absU, 0, 0.038) * frontMask;
        const chinProm = gaussian(v, 0.79, 0.052) * gaussian(absU, 0, 0.055) * frontMask;

        z += upperLip * (isFemale ? 0.006 : 0.005);
        z -= lipGroove * 0.0028;
        z += lowerLip * (isFemale ? 0.007 : 0.0058);
        z -= chinDip * 0.0032;
        z += chinProm * (isFemale ? 0.0068 : 0.0094);
      }

      if (v > 0.87) {
        const baseBlend = smoothstep(0.87, 1.0, v);
        y = THREE.MathUtils.lerp(y, -ryBase * 0.9, baseBlend * 0.44);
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

function createSculptedEar(
  side: -1 | 1,
  skinMat: THREE.Material,
  withHoop = false
): THREE.Group {
  const ear = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.007),
    new THREE.Vector3(side * 0.006, 0.024, -0.004),
    new THREE.Vector3(side * 0.01, 0.006, -0.012),
    new THREE.Vector3(side * 0.007, -0.014, -0.008),
    new THREE.Vector3(side * 0.002, -0.022, 0.002),
  ]);
  ear.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0048, 6, false), skinMat));
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), skinMat);
  shell.scale.set(0.42, 1.32, 0.78);
  shell.position.set(side * 0.003, -0.002, -0.003);
  ear.add(shell);

  if (withHoop) {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e5bf69',
      metalness: 0.94,
      roughness: 0.18,
    });
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0014, 6, 16), goldMat);
    hoop.position.set(side * 0.005, -0.028, 0.001);
    hoop.rotation.y = Math.PI / 2;
    ear.add(hoop);
  }
  return ear;
}

type HairStyle =
  | 'long-reclined'
  | 'long-wavy'
  | 'bob'
  | 'ponytail'
  | 'bun'
  | 'short-part'
  | 'cropped';

function addRealisticHair(
  headGroup: THREE.Group,
  style: HairStyle,
  hairHex: string,
  isFemale: boolean,
  highDetail: boolean
): void {
  const isLong =
    style === 'long-reclined' ||
    style === 'long-wavy' ||
    style === 'bob' ||
    style === 'ponytail' ||
    style === 'bun';
  const baseMat = getHairMaterial(hairHex, isLong, false);
  const sheetMat = getHairMaterial(hairHex, isLong, true);
  const highlightHex =
    '#' + new THREE.Color(hairHex).lerp(new THREE.Color('#f7dfb2'), 0.18).getHexString();
  const hiSheetMat = getHairMaterial(highlightHex, isLong, true);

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
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const theta = THREE.MathUtils.lerp(r.openHalfAngle, Math.PI * 2 - r.openHalfAngle, u);
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const rz = cosT >= 0 ? r.rzFront : r.rzBack;
        const wave = Math.sin(theta * 5 + ir * 0.7) * 0.0034 * smoothstep(0.25, 0.9, v);
        pos.push((r.rx + wave) * sinT, r.y, r.zOff + (rz + wave) * cosT);
        uv.push(u * 2.5, 1 - v);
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
    const m = new THREE.Mesh(geo, baseMat);
    m.castShadow = true;
    headGroup.add(m);
  };

  const addRibbon = (
    pts: THREE.Vector3[],
    baseW: number,
    tipW: number,
    normalHint: THREE.Vector3,
    hi = false
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = createHairRibbonSheet(
      curve,
      (s) => THREE.MathUtils.lerp(baseW, tipW, Math.pow(s, 0.85)) * (0.94 + Math.sin(s * Math.PI) * 0.14),
      normalHint,
      highDetail ? 18 : 12,
      6
    );
    const m = new THREE.Mesh(geo, hi ? hiSheetMat : sheetMat);
    m.castShadow = highDetail;
    headGroup.add(m);
  };

  // Fitted inner scalp dome (matches widened oval head!)
  const scalpGeo = new THREE.SphereGeometry(
    isFemale ? 0.091 : 0.095,
    highDetail ? 22 : 16,
    highDetail ? 16 : 12,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.56
  );
  scalpGeo.scale(0.97, 1.2, 1.07);
  const scalp = new THREE.Mesh(scalpGeo, baseMat);
  scalp.position.set(0, 0.011, -0.008);
  scalp.rotation.x = -0.24;
  headGroup.add(scalp);

  if (style === 'long-reclined') {
    // Snug opaque inner crown & pillow-draped nape volume (zero bald gaps or wide temple flare)
    buildHairShell(
      [
        { y: 0.118, zOff: -0.006, rx: 0.006, rzBack: 0.006, rzFront: 0.006, openHalfAngle: 0.0 },
        { y: 0.104, zOff: -0.005, rx: 0.066, rzBack: 0.078, rzFront: 0.074, openHalfAngle: 0.04 },
        { y: 0.072, zOff: -0.008, rx: 0.086, rzBack: 0.1, rzFront: 0.086, openHalfAngle: 0.32 },
        { y: 0.026, zOff: -0.014, rx: 0.096, rzBack: 0.108, rzFront: 0.082, openHalfAngle: 0.66 },
        { y: -0.032, zOff: -0.026, rx: 0.108, rzBack: 0.105, rzFront: 0.074, openHalfAngle: 0.9 },
        { y: -0.096, zOff: -0.044, rx: 0.122, rzBack: 0.096, rzFront: 0.06, openHalfAngle: 1.1 },
        { y: -0.165, zOff: -0.062, rx: 0.118, rzBack: 0.074, rzFront: 0.036, openHalfAngle: 1.36 },
      ],
      highDetail ? 34 : 22
    );

    // 2 broad softly swept alpha-feathered curtain bangs hugging forehead, temples & cheeks
    addRibbon(
      [
        new THREE.Vector3(-0.012, 0.106, 0.042),
        new THREE.Vector3(0.03, 0.076, 0.082),
        new THREE.Vector3(0.074, 0.034, 0.07),
        new THREE.Vector3(0.092, -0.026, 0.04),
        new THREE.Vector3(0.108, -0.096, 0.014),
      ],
      0.06,
      0.036,
      new THREE.Vector3(0.45, 0.25, 0.85),
      true
    );
    addRibbon(
      [
        new THREE.Vector3(-0.012, 0.106, 0.042),
        new THREE.Vector3(-0.05, 0.074, 0.08),
        new THREE.Vector3(-0.08, 0.026, 0.066),
        new THREE.Vector3(-0.096, -0.04, 0.036),
        new THREE.Vector3(-0.112, -0.11, 0.01),
      ],
      0.058,
      0.036,
      new THREE.Vector3(-0.45, 0.25, 0.85),
      false
    );

    // 8 overlapping soft S-wave shoulder/pillow drape sheets (NO spaghetti tubes!)
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const layer = Math.floor(i / 2);
      const zBase = 0.024 - layer * 0.024;
      const sway = (layer % 2 === 0 ? 1 : -1) * 0.012;
      addRibbon(
        [
          new THREE.Vector3(side * (0.048 + layer * 0.012), 0.086 - layer * 0.008, zBase),
          new THREE.Vector3(side * (0.094 + layer * 0.01), 0.014, zBase - 0.012 + sway * 0.4),
          new THREE.Vector3(side * (0.118 + layer * 0.016), -0.08, zBase - 0.026 - sway * 0.4),
          new THREE.Vector3(side * (0.136 + layer * 0.018), -0.168, zBase - 0.042 + sway * 0.5),
          new THREE.Vector3(side * (0.146 + layer * 0.016), -0.228, zBase - 0.052),
        ],
        0.056,
        0.034,
        new THREE.Vector3(side * 0.72, 0.16, 0.65),
        layer === 1 || layer === 3
      );
    }
  } else if (style === 'long-wavy') {
    buildHairShell(
      [
        { y: 0.118, zOff: -0.006, rx: 0.022, rzBack: 0.028, rzFront: 0.024, openHalfAngle: 0.02 },
        { y: 0.102, zOff: -0.005, rx: 0.078, rzBack: 0.09, rzFront: 0.084, openHalfAngle: 0.1 },
        { y: 0.07, zOff: -0.008, rx: 0.094, rzBack: 0.106, rzFront: 0.09, openHalfAngle: 0.46 },
        { y: 0.022, zOff: -0.014, rx: 0.1, rzBack: 0.108, rzFront: 0.084, openHalfAngle: 0.78 },
        { y: -0.05, zOff: -0.022, rx: 0.108, rzBack: 0.104, rzFront: 0.074, openHalfAngle: 0.98 },
        { y: -0.138, zOff: -0.03, rx: 0.118, rzBack: 0.096, rzFront: 0.062, openHalfAngle: 1.12 },
      ],
      highDetail ? 28 : 18
    );
    for (const side of [-1, 1] as const) {
      addRibbon(
        [
          new THREE.Vector3(-0.01, 0.105, 0.044),
          new THREE.Vector3(side * 0.048, 0.072, 0.086),
          new THREE.Vector3(side * 0.084, 0.02, 0.062),
          new THREE.Vector3(side * 0.098, -0.07, 0.028),
          new THREE.Vector3(side * 0.108, -0.165, 0.012),
        ],
        0.054,
        0.032,
        new THREE.Vector3(side * 0.55, 0.2, 0.8),
        side === 1
      );
      addRibbon(
        [
          new THREE.Vector3(side * 0.068, 0.05, -0.02),
          new THREE.Vector3(side * 0.096, -0.02, -0.03),
          new THREE.Vector3(side * 0.114, -0.11, -0.034),
          new THREE.Vector3(side * 0.122, -0.195, -0.028),
        ],
        0.052,
        0.03,
        new THREE.Vector3(side * 0.85, 0.1, 0.45),
        false
      );
    }
  } else if (style === 'bob') {
    buildHairShell(
      [
        { y: 0.118, zOff: -0.006, rx: 0.022, rzBack: 0.028, rzFront: 0.024, openHalfAngle: 0.02 },
        { y: 0.102, zOff: -0.005, rx: 0.078, rzBack: 0.09, rzFront: 0.084, openHalfAngle: 0.1 },
        { y: 0.066, zOff: -0.008, rx: 0.096, rzBack: 0.106, rzFront: 0.088, openHalfAngle: 0.44 },
        { y: 0.012, zOff: -0.012, rx: 0.102, rzBack: 0.106, rzFront: 0.084, openHalfAngle: 0.78 },
        { y: -0.055, zOff: -0.014, rx: 0.098, rzBack: 0.096, rzFront: 0.072, openHalfAngle: 0.94 },
        { y: -0.092, zOff: -0.012, rx: 0.082, rzBack: 0.08, rzFront: 0.058, openHalfAngle: 1.08 },
      ],
      highDetail ? 26 : 16
    );
    for (const side of [-1, 1] as const) {
      addRibbon(
        [
          new THREE.Vector3(side * 0.01, 0.104, 0.048),
          new THREE.Vector3(side * 0.052, 0.07, 0.082),
          new THREE.Vector3(side * 0.084, 0.016, 0.056),
          new THREE.Vector3(side * 0.082, -0.075, 0.03),
        ],
        0.048,
        0.03,
        new THREE.Vector3(side * 0.5, 0.2, 0.85),
        side === 1
      );
    }
  } else if (style === 'ponytail') {
    buildHairShell(
      [
        { y: 0.118, zOff: -0.006, rx: 0.022, rzBack: 0.026, rzFront: 0.022, openHalfAngle: 0.02 },
        { y: 0.098, zOff: -0.006, rx: 0.08, rzBack: 0.092, rzFront: 0.082, openHalfAngle: 0.16 },
        { y: 0.058, zOff: -0.01, rx: 0.088, rzBack: 0.102, rzFront: 0.078, openHalfAngle: 0.85 },
        { y: 0.008, zOff: -0.014, rx: 0.082, rzBack: 0.1, rzFront: 0.068, openHalfAngle: 1.25 },
      ],
      20
    );
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.022, 0.006, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#c45260', roughness: 0.6 })
    );
    tie.position.set(0, 0.032, -0.104);
    headGroup.add(tie);
    for (let k = -1; k <= 1; k++) {
      addRibbon(
        [
          new THREE.Vector3(k * 0.008, 0.032, -0.106),
          new THREE.Vector3(k * 0.018, 0.004, -0.146),
          new THREE.Vector3(k * 0.024, -0.088, -0.156),
          new THREE.Vector3(k * 0.028, -0.188, -0.132),
        ],
        0.048,
        0.028,
        new THREE.Vector3(k * 0.35, 0.15, -0.92),
        k === 0
      );
    }
  } else if (style === 'bun') {
    buildHairShell(
      [
        { y: 0.118, zOff: -0.006, rx: 0.022, rzBack: 0.026, rzFront: 0.022, openHalfAngle: 0.02 },
        { y: 0.098, zOff: -0.006, rx: 0.08, rzBack: 0.092, rzFront: 0.082, openHalfAngle: 0.16 },
        { y: 0.058, zOff: -0.01, rx: 0.088, rzBack: 0.102, rzFront: 0.078, openHalfAngle: 0.85 },
        { y: 0.012, zOff: -0.014, rx: 0.082, rzBack: 0.1, rzFront: 0.068, openHalfAngle: 1.25 },
      ],
      20
    );
    const bunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), baseMat);
    bunMesh.scale.set(1.06, 0.9, 0.92);
    bunMesh.position.set(0, 0.058, -0.112);
    bunMesh.castShadow = true;
    headGroup.add(bunMesh);
    const pinBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.0055, 6, 16),
      new THREE.MeshStandardMaterial({ color: '#d8b262', metalness: 0.85, roughness: 0.25 })
    );
    pinBand.position.set(0, 0.054, -0.095);
    pinBand.rotation.x = 0.25;
    headGroup.add(pinBand);
    // Soft side-swept face-framing wisps
    for (const side of [-1, 1] as const) {
      addRibbon(
        [
          new THREE.Vector3(side * 0.018, 0.098, 0.054),
          new THREE.Vector3(side * 0.058, 0.066, 0.078),
          new THREE.Vector3(side * 0.08, 0.022, 0.054),
        ],
        0.034,
        0.018,
        new THREE.Vector3(side * 0.5, 0.25, 0.82),
        side === 1
      );
    }
  } else {
    const isParted = style === 'short-part';
    buildHairShell(
      [
        { y: 0.122, zOff: -0.006, rx: 0.026, rzBack: 0.032, rzFront: 0.028, openHalfAngle: 0.02 },
        { y: 0.106, zOff: -0.004, rx: 0.08, rzBack: 0.092, rzFront: isParted ? 0.09 : 0.086, openHalfAngle: 0.05 },
        { y: 0.076, zOff: -0.008, rx: 0.091, rzBack: 0.104, rzFront: isParted ? 0.094 : 0.09, openHalfAngle: 0.62 },
        { y: 0.036, zOff: -0.012, rx: 0.088, rzBack: 0.104, rzFront: 0.08, openHalfAngle: 1.18 },
        { y: -0.006, zOff: -0.016, rx: 0.078, rzBack: 0.094, rzFront: 0.066, openHalfAngle: 1.52 },
        { y: -0.044, zOff: -0.02, rx: 0.062, rzBack: 0.074, rzFront: 0.052, openHalfAngle: 1.85 },
      ],
      highDetail ? 24 : 16
    );
    if (isParted) {
      addRibbon(
        [
          new THREE.Vector3(-0.044, 0.088, 0.072),
          new THREE.Vector3(0.008, 0.104, 0.082),
          new THREE.Vector3(0.056, 0.092, 0.06),
          new THREE.Vector3(0.082, 0.054, 0.016),
        ],
        0.046,
        0.026,
        new THREE.Vector3(0, 0.72, 0.68),
        false
      );
    }
  }
}

/** Contoured designer sunglasses with nose pads & slim wrapped frames resting on the nose bridge */
function addDesignerSunglasses(
  headGroup: THREE.Group,
  style: 'aviator' | 'cateye',
  isFemale: boolean
): void {
  const sg = new THREE.Group();
  const zFront = isFemale ? 0.0925 : 0.0975;
  const yEye = 0.003;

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

    // Nose pad tucked onto nasal bridge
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
function addWovenSunHat(headGroup: THREE.Group, ribbonHex: string): void {
  const hat = new THREE.Group();
  hat.position.set(0, 0.056, -0.008);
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
      r = Math.sin(k * Math.PI * 0.5) * 0.102;
      y = 0.082 * Math.cos(k * Math.PI * 0.48) + 0.004;
    } else {
      const k = (t - 0.45) / 0.55;
      r = 0.102 + k * 0.132;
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

  const ribbonMat = getFabricMaterial(ribbonHex, 'swimwear');
  const ribbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.104, 0.107, 0.022, 32, 1, true),
    ribbonMat
  );
  ribbon.position.y = 0.02;
  hat.add(ribbon);

  // Neat side bow knot on hat band
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.105, 0.02, 0.018);
  bowGroup.rotation.y = Math.PI / 2 - 0.15;
  for (const sgn of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0045, 6, 12), ribbonMat);
    loop.scale.set(1.3, 0.68, 0.7);
    loop.position.x = sgn * 0.016;
    bowGroup.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), ribbonMat);
  bowGroup.add(knot);
  hat.add(bowGroup);

  headGroup.add(hat);
}

function createRealisticHeadAssembly(cfg: {
  skinHex: string;
  hairHex: string;
  eyeHex: string;
  lipHex: string;
  isFemale: boolean;
  hairStyle: HairStyle;
  sunglasses?: 'aviator' | 'cateye' | 'none';
  sunHat?: { strawRibbonHex: string } | null;
  hasStubble?: boolean;
  withEarrings?: boolean;
  highDetail?: boolean;
}): THREE.Group {
  const headGroup = new THREE.Group();
  const hi = cfg.highDetail ?? true;

  const { map: faceMap, roughnessMap: faceRough } = createFaceSkinMaps(
    cfg.skinHex,
    cfg.hairHex,
    cfg.lipHex,
    cfg.isFemale,
    cfg.hasStubble
  );
  const baseSkin = new THREE.Color(cfg.skinHex);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceMap,
    roughnessMap: faceRough,
    bumpMap: getSkinMicroBump(),
    bumpScale: 0.0014,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.3,
    sheenRoughness: 0.78,
    sheenColor: baseSkin.clone().lerp(new THREE.Color('#ff9b7c'), 0.36),
    clearcoat: 0.0,
    envMapIntensity: 0.48,
  });

  const headMesh = new THREE.Mesh(getSculptedHeadGeometry(cfg.isFemale, hi), faceMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const skinMat = getSkinMaterial(cfg.skinHex, 'body', false);

  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: createEyeTexture(cfg.eyeHex),
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  });
  const eyeGeo = new THREE.SphereGeometry(0.012, 14, 12);
  const lashMat = new THREE.MeshStandardMaterial({ color: '#17110e', roughness: 0.85 });

  const eyeX = cfg.isFemale ? 0.0305 : 0.032;
  const eyeY = 0.002;
  const eyeZ = cfg.isFemale ? 0.077 : 0.081;

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.rotation.y = -Math.PI / 2;
    eye.position.set(side * eyeX, eyeY, eyeZ);
    headGroup.add(eye);

    if (hi) {
      const lashCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * (eyeX - 0.0118), eyeY + 0.002, eyeZ + 0.0062),
        new THREE.Vector3(side * eyeX, eyeY + 0.008, eyeZ + 0.0118),
        new THREE.Vector3(side * (eyeX + 0.0122), eyeY + 0.003, eyeZ + 0.0056),
      ]);
      headGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(lashCurve, 8, cfg.isFemale ? 0.0016 : 0.0011, 5, false),
          lashMat
        )
      );
    }

    const ear = createSculptedEar(side, skinMat, !!cfg.withEarrings);
    ear.position.set(side * (cfg.isFemale ? 0.0765 : 0.081), -0.008, -0.006);
    ear.rotation.y = -side * 0.24;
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
// 4. SCULPTED COMPACT REALISTIC HANDS & SEAMLESS BARE FEET
// ============================================================================

function createRealisticHand(
  side: -1 | 1,
  skinMat: THREE.Material,
  nailMat?: THREE.Material,
  scale = 1
): THREE.Group {
  const hand = new THREE.Group();
  hand.scale.setScalar(scale);

  // Smooth wrist blend overlapping forearm end by 2cm for zero seam
  const palmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.022),
    new THREE.Vector3(0, 0.001, 0.008),
    new THREE.Vector3(0, 0.002, 0.036),
    new THREE.Vector3(0, 0.001, 0.068),
  ]);
  const palmGeo = createAnatomicalTube(
    palmCurve,
    (s, theta) => {
      const w = THREE.MathUtils.lerp(0.022, 0.035, Math.sin(smoothstep(0.1, 1.0, s) * Math.PI * 0.72));
      const t = THREE.MathUtils.lerp(0.017, 0.011, s);
      const thumbMound = Math.max(0, Math.sin(theta) * -side) * (1 - s) * 0.0048;
      return { rN: t, rB: w + thumbMound };
    },
    10,
    12,
    new THREE.Vector3(0, 1, 0),
    true,
    true
  );
  hand.add(new THREE.Mesh(palmGeo, skinMat));

  // Compact natural finger proportions (5.0-6.4cm)
  const fingerSpecs = [
    { x: -side * 0.022, len: 0.058, r: 0.0064, curl: 0.011 },
    { x: -side * 0.007, len: 0.064, r: 0.0066, curl: 0.013 },
    { x: side * 0.007, len: 0.060, r: 0.0062, curl: 0.014 },
    { x: side * 0.020, len: 0.048, r: 0.0054, curl: 0.015 },
  ];

  for (const f of fingerSpecs) {
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(f.x, 0.001, 0.062),
      new THREE.Vector3(f.x, -f.curl * 0.3, 0.062 + f.len * 0.54),
      new THREE.Vector3(f.x, -f.curl, 0.062 + f.len),
    ]);
    const fGeo = createAnatomicalTube(
      fCurve,
      (s) => {
        const rad = THREE.MathUtils.lerp(f.r, f.r * 0.7, s);
        return { rN: rad * 0.9, rB: rad };
      },
      6,
      8,
      new THREE.Vector3(0, 1, 0),
      false,
      true
    );
    hand.add(new THREE.Mesh(fGeo, skinMat));

    if (nailMat) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(f.r * 0.52, 6, 5), nailMat);
      nail.scale.set(0.85, 0.2, 1.15);
      nail.position.set(f.x, -f.curl + f.r * 0.42, 0.062 + f.len - 0.003);
      hand.add(nail);
    }
  }

  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-side * 0.021, -0.004, 0.022),
    new THREE.Vector3(-side * 0.039, -0.008, 0.048),
    new THREE.Vector3(-side * 0.044, -0.011, 0.073),
  ]);
  const thumbGeo = createAnatomicalTube(
    thumbCurve,
    (s) => {
      const rad = THREE.MathUtils.lerp(0.0086, 0.0064, s);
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

/**
 * Attaches 5 compact, softly rounded toes with flat subtle toenails directly to the end frame
 * of a seamless continuous leg+foot anatomical tube (ZERO ankle joint seam!).
 */
function addForefootToes(
  parent: THREE.Object3D,
  endFrame: FrameSample,
  side: -1 | 1,
  skinMat: THREE.Material,
  polishMat?: THREE.Material
): void {
  // B = T x N points toward -X for forward-facing legs, so +side*B always points inward (big toe)
  const toes = [
    { bOff: 0.024, len: 0.023, r: 0.0082, tOff: 0.002 },
    { bOff: 0.009, len: 0.021, r: 0.0066, tOff: 0.003 },
    { bOff: -0.004, len: 0.018, r: 0.0059, tOff: 0.001 },
    { bOff: -0.016, len: 0.015, r: 0.0053, tOff: -0.003 },
    { bOff: -0.026, len: 0.012, r: 0.0046, tOff: -0.008 },
  ];

  const basis = new THREE.Matrix4().makeBasis(endFrame.B, endFrame.N, endFrame.T);
  const q = new THREE.Quaternion().setFromRotationMatrix(basis);

  for (const t of toes) {
    const base = endFrame.C.clone()
      .addScaledVector(endFrame.T, t.tOff)
      .addScaledVector(endFrame.N, -0.004)
      .addScaledVector(endFrame.B, side * t.bOff);
    const tip = base
      .clone()
      .addScaledVector(endFrame.T, t.len)
      .addScaledVector(endFrame.N, -0.002);

    const tc = new THREE.CatmullRomCurve3([base, base.clone().lerp(tip, 0.5), tip]);
    const tGeo = createAnatomicalTube(
      tc,
      (s) => {
        const rad = THREE.MathUtils.lerp(t.r, t.r * 0.88, s);
        return { rN: rad * 0.82, rB: rad };
      },
      4,
      8,
      endFrame.N,
      false,
      false
    );
    parent.add(new THREE.Mesh(tGeo, skinMat));

    const toeTip = new THREE.Mesh(new THREE.SphereGeometry(t.r * 0.88, 8, 6), skinMat);
    toeTip.scale.set(1.0, 0.82, 0.92);
    toeTip.quaternion.copy(q);
    toeTip.position.copy(tip);
    parent.add(toeTip);

    if (polishMat) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(t.r * 0.48, 6, 5), polishMat);
      nail.scale.set(0.9, 0.16, 0.95);
      nail.quaternion.copy(q);
      nail.position
        .copy(tip)
        .addScaledVector(endFrame.T, -0.002)
        .addScaledVector(endFrame.N, t.r * 0.66);
      parent.add(nail);
    }
  }
}

// ============================================================================
// 5. STUDIO-SCULPTED RECLINING SUNBATHING WOMEN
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

function sampleFemaleTorsoProfile(
  t: number,
  theta: number,
  offset = 0
): { rN: number; rB: number; dN: number } {
  const cth = Math.cos(theta);
  const sth = Math.sin(theta);

  let rx = 0.075;
  if (t < 0.16) {
    rx = THREE.MathUtils.lerp(0.092, 0.174, smoothstep(0.0, 0.16, t));
  } else if (t < 0.42) {
    // Slightly fuller, natural athletic feminine waist
    rx = THREE.MathUtils.lerp(0.174, 0.122, smoothstep(0.16, 0.42, t));
  } else if (t < 0.72) {
    rx = THREE.MathUtils.lerp(0.122, 0.156, smoothstep(0.42, 0.72, t));
  } else if (t < 0.79) {
    rx = THREE.MathUtils.lerp(0.156, 0.172, smoothstep(0.72, 0.79, t));
  } else if (t < 0.895) {
    // Gentle rounded trapezius slope into neck base
    const slope = Math.pow(smoothstep(0.79, 0.895, t), 1.15);
    rx = THREE.MathUtils.lerp(0.172, 0.052, slope);
  } else {
    rx = THREE.MathUtils.lerp(0.052, 0.047, smoothstep(0.895, 1.0, t));
  }

  let rz = 0.068;
  if (t < 0.18) {
    rz = THREE.MathUtils.lerp(0.072, 0.108, smoothstep(0.0, 0.18, t));
  } else if (t < 0.42) {
    rz = THREE.MathUtils.lerp(0.108, 0.085, smoothstep(0.18, 0.42, t));
  } else if (t < 0.76) {
    rz = THREE.MathUtils.lerp(0.085, 0.096, smoothstep(0.42, 0.76, t));
  } else if (t < 0.88) {
    rz = THREE.MathUtils.lerp(0.096, 0.051, smoothstep(0.76, 0.88, t));
  } else {
    rz = THREE.MathUtils.lerp(0.051, 0.047, smoothstep(0.88, 1.0, t));
  }

  let radialBoost = 0;
  if (cth < 0) {
    const backF = -cth;
    const glutePeak = gaussian(t, 0.12, 0.085);
    const twinGlute = gaussian(Math.abs(sth), 0.42, 0.34);
    const spineFurrow = gaussian(Math.abs(sth), 0, 0.18) * gaussian(t, 0.48, 0.3);
    radialBoost += glutePeak * twinGlute * 0.022 * backF;
    radialBoost -= spineFurrow * 0.007 * backF;
  }
  if (cth > 0) {
    const frontF = cth;
    const bustVert = gaussian(t, 0.642, 0.066);
    const bustLat = gaussian(Math.abs(sth), 0.44, 0.28);
    const sternumDip = gaussian(Math.abs(sth), 0, 0.16) * bustVert;
    radialBoost += bustVert * bustLat * 0.044 * frontF;
    radialBoost -= sternumDip * 0.011 * frontF;

    const belly = gaussian(t, 0.26, 0.1) * gaussian(Math.abs(sth), 0, 0.45);
    const navel = gaussian(t, 0.33, 0.016) * gaussian(Math.abs(sth), 0, 0.075);
    radialBoost += belly * 0.007 * frontF - navel * 0.004 * frontF;

    const clavicle = gaussian(t, 0.802, 0.018) * gaussian(Math.abs(sth), 0.36, 0.32);
    radialBoost += clavicle * 0.005 * frontF;
  }

  const dN = gaussian(t, 0.62, 0.18) * 0.007 - gaussian(t, 0.12, 0.1) * 0.009;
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

function createSmoothBikiniBottomGeometry(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  offset = 0.004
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

      const tTop =
        cth >= 0
          ? 0.205 + Math.pow(absSth, 1.4) * 0.04
          : 0.232 + Math.pow(absSth, 1.6) * 0.013;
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

function createSmoothBikiniCupGeometry(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  side: -1 | 1,
  offset = 0.0046
): THREE.BufferGeometry {
  const uSegs = 20;
  const vSegs = 16;
  const stride = uSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const tBase = 0.56;
  const tApex = 0.742;
  const thetaCenter = side * 0.49;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const t = THREE.MathUtils.lerp(tBase, tApex, v);
    const halfSpan =
      THREE.MathUtils.lerp(0.45, 0.055, Math.pow(v, 0.88)) +
      Math.sin(v * Math.PI) * 0.075;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const sOff = (u * 2 - 1) * halfSpan;
      const theta = thetaCenter + side * sOff;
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

function createSmoothBikiniBandGeometry(
  frames: FrameSample[],
  spineCurve: THREE.CatmullRomCurve3,
  offset = 0.0042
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
  const torsoSkinMat = getSkinMaterial(cfg.skinHex, 'torso', true);
  const limbSkinMat = getSkinMaterial(cfg.skinHex, 'limb', true);
  const bodySkinMat = getSkinMaterial(cfg.skinHex, 'body', true);
  const bikiniMat = getFabricMaterial(cfg.bikiniHex, 'swimwear');
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e5bf69',
    metalness: 0.94,
    roughness: 0.18,
  });
  const nailMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.bikiniHex).lerp(new THREE.Color('#e8c4be'), 0.45),
    roughness: 0.24,
    clearcoat: 0.7,
  });

  // Grounded reclined spine resting flush on lounger seat/backrest/bolster
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.585, 0.02),
    new THREE.Vector3(0, 0.618, -0.13),
    new THREE.Vector3(0, 0.695, -0.29),
    new THREE.Vector3(0, 0.785, -0.44),
    new THREE.Vector3(0, 0.858, -0.545),
    new THREE.Vector3(0, 0.9, -0.605),
    new THREE.Vector3(0, 0.962, -0.682),
  ]);

  const breathGroup = new THREE.Group();
  group.add(breathGroup);

  const torsoHint = new THREE.Vector3(0, 1, 0.46).normalize();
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
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoSkinMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  breathGroup.add(torsoMesh);

  // Flush conformal bikini bottoms, cups, underbust band & brushed-gold slider rings
  breathGroup.add(new THREE.Mesh(createSmoothBikiniBottomGeometry(torsoFrames, spineCurve, 0.004), bikiniMat));
  breathGroup.add(new THREE.Mesh(createSmoothBikiniBandGeometry(torsoFrames, spineCurve, 0.0042), bikiniMat));
  breathGroup.add(new THREE.Mesh(createSmoothBikiniCupGeometry(torsoFrames, spineCurve, -1, 0.0046), bikiniMat));
  breathGroup.add(new THREE.Mesh(createSmoothBikiniCupGeometry(torsoFrames, spineCurve, 1, 0.0046), bikiniMat));

  // Subtle flat hip side-tie ribbons lying smoothly along the skin (no protruding wire loops!)
  for (const side of [-1, 1] as const) {
    const hipA = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.195, side * Math.PI * 0.46, 0.0045);
    const hipB = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.188, side * Math.PI * 0.51, 0.0045);
    const hipC = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.142, side * Math.PI * 0.525, 0.0048);
    const hipD = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.128, side * Math.PI * 0.495, 0.0048);
    const tieRibbon = new THREE.CatmullRomCurve3([hipA, hipB, hipC, hipD]);
    breathGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tieRibbon, 8, 0.003, 5, false), bikiniMat));
    const hipBead = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 8, 6), goldMat);
    hipBead.position.copy(hipB);
    breathGroup.add(hipBead);
  }

  // Flush halter straps (offset = 0.003-0.0044) + tiny brushed-gold slider rings at cup apexes
  for (const side of [-1, 1] as const) {
    const p0 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.738, side * 0.49, 0.0032);
    const p1 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.788, side * 0.46, 0.0038);
    const p2 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.84, side * 0.56, 0.0044);
    const p3 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.892, side * 1.12, 0.0042);
    const p4 = evalTorsoSurfacePoint(torsoFrames, spineCurve, 0.925, side * 2.25, 0.003);
    const strapCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
    breathGroup.add(new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 18, 0.0038, 6, false), bikiniMat));

    const slider = new THREE.Mesh(new THREE.TorusGeometry(0.0068, 0.0014, 6, 14), goldMat);
    slider.position.copy(p0);
    slider.lookAt(p1);
    breathGroup.add(slider);
  }

  // Sculpted head resting snugly on the bolster pillow with delicate hoop earrings
  const headGroup = createRealisticHeadAssembly({
    skinHex: cfg.skinHex,
    hairHex: cfg.hairHex,
    eyeHex: cfg.eyeHex,
    lipHex: cfg.lipHex,
    isFemale: true,
    hairStyle: 'long-reclined',
    sunglasses: cfg.sunglasses,
    sunHat: cfg.hasHat ? { strawRibbonHex: cfg.bikiniHex } : null,
    withEarrings: true,
    highDetail: true,
  });
  headGroup.position.set(0, 0.996, -0.708);
  const baseHeadRotX = -0.76 + (cfg.pose === 2 ? 0.08 : 0);
  const baseHeadRotY = cfg.pose === 0 ? 0.16 : cfg.pose === 1 ? -0.18 : 0.08;
  headGroup.rotation.set(baseHeadRotX, baseHeadRotY, cfg.pose === 1 ? 0.05 : -0.04);
  group.add(headGroup);

  // Seamless single-tube legs + heel + arch + forefoot (~0.90m hip-to-ball, ZERO ankle seam!)
  const femaleLegProfile = (s: number, theta: number) => {
    const cth = Math.cos(theta);
    let rN = 0.04;
    let rB = 0.04;

    if (s < 0.14) {
      const r = THREE.MathUtils.lerp(0.095, 0.085, s / 0.14);
      rN = r * 1.04;
      rB = r * 0.96;
    } else if (s < 0.41) {
      const r = THREE.MathUtils.lerp(0.085, 0.056, smoothstep(0.14, 0.41, s));
      rN = r * 1.04;
      rB = r * 0.96;
    } else if (s < 0.49) {
      const r = THREE.MathUtils.lerp(0.056, 0.053, smoothstep(0.41, 0.49, s));
      rN = r * 1.04;
      rB = r * 0.96;
    } else if (s < 0.63) {
      const r = THREE.MathUtils.lerp(0.053, 0.056, smoothstep(0.49, 0.61, s));
      rN = r * 1.04;
      rB = r * 0.96;
    } else if (s < 0.8) {
      const r = THREE.MathUtils.lerp(0.056, 0.0275, smoothstep(0.63, 0.8, s));
      const pinch = smoothstep(0.7, 0.8, s);
      rN = r * THREE.MathUtils.lerp(1.04, 1.07, pinch);
      rB = r * THREE.MathUtils.lerp(0.96, 0.91, pinch);
    } else {
      // Smooth continuous ankle -> slender arch -> softly broadened forefoot ball
      const ft = smoothstep(0.82, 0.99, s);
      rN = THREE.MathUtils.lerp(0.0294, 0.0155, ft);
      rB = THREE.MathUtils.lerp(0.025, 0.039, ft);
    }

    const kneecap = gaussian(s, 0.455, 0.044) * Math.max(0, cth) * 0.0075;
    const calfMuscle = gaussian(s, 0.605, 0.08) * Math.max(0, -cth) * 0.011;
    // Soft anatomical calcaneus heel curve resting naturally on the towel (sole side -N)
    const heelBulge = gaussian(s, 0.845, 0.028) * Math.max(0, -cth) * 0.014;
    const soleFlat = THREE.MathUtils.lerp(1, cth < 0 ? 0.74 : 1.06, smoothstep(0.83, 0.94, s));

    return {
      rN: (rN + kneecap + calfMuscle + heelBulge) * soleFlat,
      rB,
    };
  };

  for (const side of [-1, 1] as const) {
    let legPts: THREE.Vector3[];

    if (cfg.pose === 0 && side === 1) {
      // Crisp realistic ~92° bent knee sweeping continuously into heel, arch & planted forefoot
      legPts = [
        new THREE.Vector3(0.086, 0.588, -0.055),
        new THREE.Vector3(0.098, 0.688, 0.145),
        new THREE.Vector3(0.104, 0.785, 0.285),
        new THREE.Vector3(0.106, 0.798, 0.322), // crisp patella crest
        new THREE.Vector3(0.106, 0.778, 0.352), // crisp tibial tuberosity bend
        new THREE.Vector3(0.102, 0.665, 0.452),
        new THREE.Vector3(0.099, 0.562, 0.515), // ankle
        new THREE.Vector3(0.098, 0.542, 0.542), // heel bend resting softly on towel
        new THREE.Vector3(0.102, 0.528, 0.605), // arch / instep
        new THREE.Vector3(0.108, 0.523, 0.675), // forefoot ball
      ];
    } else if (cfg.pose === 1) {
      if (side === -1) {
        legPts = [
          new THREE.Vector3(-0.086, 0.588, -0.055),
          new THREE.Vector3(-0.092, 0.578, 0.16),
          new THREE.Vector3(-0.082, 0.564, 0.35),
          new THREE.Vector3(-0.056, 0.556, 0.535),
          new THREE.Vector3(-0.032, 0.542, 0.68), // ankle
          new THREE.Vector3(-0.028, 0.54, 0.718), // heel
          new THREE.Vector3(-0.034, 0.568, 0.768), // instep
          new THREE.Vector3(-0.044, 0.618, 0.818), // ball
        ];
      } else {
        // Crossed right leg gracefully elevated over left shin
        legPts = [
          new THREE.Vector3(0.086, 0.588, -0.055),
          new THREE.Vector3(0.09, 0.594, 0.16),
          new THREE.Vector3(0.068, 0.598, 0.35),
          new THREE.Vector3(0.018, 0.606, 0.535),
          new THREE.Vector3(-0.034, 0.608, 0.675), // ankle
          new THREE.Vector3(-0.042, 0.606, 0.712), // heel
          new THREE.Vector3(-0.058, 0.642, 0.762), // instep
          new THREE.Vector3(-0.076, 0.692, 0.808), // ball
        ];
      }
    } else if (cfg.pose === 2 && side === -1) {
      // Relaxed outward-angled bent left knee sweeping continuously into planted foot
      legPts = [
        new THREE.Vector3(-0.086, 0.588, -0.055),
        new THREE.Vector3(-0.132, 0.662, 0.155),
        new THREE.Vector3(-0.16, 0.735, 0.305),
        new THREE.Vector3(-0.162, 0.742, 0.338),
        new THREE.Vector3(-0.148, 0.722, 0.368),
        new THREE.Vector3(-0.118, 0.63, 0.472),
        new THREE.Vector3(-0.094, 0.562, 0.54), // ankle
        new THREE.Vector3(-0.092, 0.542, 0.568), // heel
        new THREE.Vector3(-0.104, 0.528, 0.63), // arch
        new THREE.Vector3(-0.12, 0.523, 0.698), // ball
      ];
    } else {
      // Proportionate relaxed straight leg resting on towel with soft plantarflexed foot
      legPts = [
        new THREE.Vector3(side * 0.086, 0.588, -0.055),
        new THREE.Vector3(side * 0.092, 0.578, 0.16),
        new THREE.Vector3(side * 0.092, 0.564, 0.35),
        new THREE.Vector3(side * 0.09, 0.556, 0.525),
        new THREE.Vector3(side * 0.088, 0.542, 0.68), // ankle
        new THREE.Vector3(side * 0.088, 0.54, 0.718), // heel
        new THREE.Vector3(side * 0.094, 0.568, 0.768), // instep
        new THREE.Vector3(side * 0.102, 0.618, 0.82), // ball
      ];
    }

    const legCurve = new THREE.CatmullRomCurve3(legPts);
    const legSegs = 54;
    const legFrames = buildParallelTransportFrames(legCurve, legSegs, new THREE.Vector3(0, 1, 0));
    const legGeo = createAnatomicalTube(
      legCurve,
      femaleLegProfile,
      legSegs,
      26,
      new THREE.Vector3(0, 1, 0),
      true,
      true
    );
    const legMesh = new THREE.Mesh(legGeo, limbSkinMat);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    group.add(legMesh);

    // Compact rounded toes growing directly off the continuous forefoot end frame
    const endFrame = legFrames[legFrames.length - 1];
    addForefootToes(group, endFrame, side, bodySkinMat, nailMat);

    // Delicate gold ankle bracelet wrapped seamlessly around left ankle of pose 0/2 sunbathers
    if (side === -1 && cfg.pose !== 1) {
      const ankleFrame = sampleFrameAt(legFrames, legCurve, 0.775);
      const anklet = new THREE.Mesh(new THREE.TorusGeometry(0.0315, 0.0018, 6, 18), goldMat);
      anklet.position.copy(ankleFrame.C);
      anklet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ankleFrame.T);
      group.add(anklet);
    }
  }

  // Seamless anatomical arms (ZERO detached shoulder ball-joint sphere or sharp peak!)
  const femaleArmProfile = (s: number) => {
    let r = 0.034;
    if (s < 0.22) {
      // Broad tangential deltoid flare deeply anchored inside torso shoulder core
      r = THREE.MathUtils.lerp(0.056, 0.047, smoothstep(0.0, 0.22, s));
    } else if (s < 0.5) {
      r = THREE.MathUtils.lerp(0.047, 0.036, smoothstep(0.22, 0.5, s));
    } else if (s < 0.6) {
      r = THREE.MathUtils.lerp(0.036, 0.035, smoothstep(0.5, 0.6, s));
    } else {
      r = THREE.MathUtils.lerp(0.035, 0.022, smoothstep(0.6, 1.0, s));
    }
    const wristOval = smoothstep(0.75, 1.0, s);
    return {
      rN: r * THREE.MathUtils.lerp(0.96, 0.86, wristOval),
      rB: r * THREE.MathUtils.lerp(1.04, 1.1, wristOval),
    };
  };

  for (const side of [-1, 1] as const) {
    // Deeply embedded pectoral/shoulder core -> smooth midpoint -> rounded outer deltoid
    const shoulderCore = new THREE.Vector3(side * 0.112, 0.828, -0.525);
    const shoulderMid = new THREE.Vector3(side * 0.145, 0.826, -0.522);
    const shoulderOut = new THREE.Vector3(side * 0.172, 0.818, -0.515);

    let armPts: THREE.Vector3[];
    let handUpHint = new THREE.Vector3(0, 1, 0);

    if (cfg.pose === 0 && side === -1) {
      // Crisp anatomical bent elbow beside pillow, hand softly behind head on bolster
      armPts = [
        shoulderCore,
        shoulderMid,
        new THREE.Vector3(-0.188, 0.85, -0.542),
        new THREE.Vector3(-0.292, 0.928, -0.648),
        new THREE.Vector3(-0.298, 0.952, -0.678), // crisp elbow bend
        new THREE.Vector3(-0.205, 0.985, -0.745),
        new THREE.Vector3(-0.088, 0.992, -0.768),
      ];
      handUpHint = new THREE.Vector3(0, 0.7, 0.7).normalize();
    } else if (cfg.pose === 1 && side === 1) {
      // Relaxed bent arm resting softly above waist/hip
      armPts = [
        shoulderCore,
        shoulderMid,
        shoulderOut,
        new THREE.Vector3(0.236, 0.732, -0.415),
        new THREE.Vector3(0.258, 0.692, -0.305),
        new THREE.Vector3(0.25, 0.688, -0.275),
        new THREE.Vector3(0.165, 0.718, -0.215),
        new THREE.Vector3(0.068, 0.732, -0.192),
      ];
    } else {
      // Resting arm kept strictly ABOVE the towel (wrist y >= 0.542) outside thigh!
      armPts = [
        shoulderCore,
        shoulderMid,
        shoulderOut,
        new THREE.Vector3(side * 0.232, 0.732, -0.405),
        new THREE.Vector3(side * 0.262, 0.648, -0.285),
        new THREE.Vector3(side * 0.268, 0.584, -0.145),
        new THREE.Vector3(side * 0.262, 0.542, -0.02),
      ];
    }

    const armCurve = new THREE.CatmullRomCurve3(armPts);
    const armGeo = createAnatomicalTube(
      armCurve,
      femaleArmProfile,
      34,
      22,
      new THREE.Vector3(0, 1, 0),
      true,
      true
    );
    const armMesh = new THREE.Mesh(armGeo, limbSkinMat);
    armMesh.castShadow = true;
    breathGroup.add(armMesh);

    const wristPos = armPts[armPts.length - 1];
    const wristTan = armCurve.getTangentAt(1).normalize();
    const hand = createRealisticHand(side, bodySkinMat, nailMat, 0.84);
    hand.position.copy(wristPos);
    const xAxis = new THREE.Vector3().crossVectors(handUpHint, wristTan).normalize();
    const yAxis = new THREE.Vector3().crossVectors(wristTan, xAxis).normalize();
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, wristTan));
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
// 6. TAILORED REALISTIC STANDING PEOPLE (CONCIERGE, BARTENDER, SHOPS, CITIZENS)
// ============================================================================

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
  const key = `st4-torso:${gender}:${hasSkirt ? 'sk' : 'pt'}`;
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const isF = gender === 'female';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.84, 0.0),
    new THREE.Vector3(0, 1.04, -0.01),
    new THREE.Vector3(0, 1.26, 0.008),
    new THREE.Vector3(0, 1.4, 0.003),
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
          rx = THREE.MathUtils.lerp(hasSkirt ? 0.168 : 0.16, 0.162, s / 0.22);
          rz = 0.102;
        } else if (s < 0.46) {
          rx = THREE.MathUtils.lerp(0.162, 0.124, smoothstep(0.22, 0.46, s));
          rz = THREE.MathUtils.lerp(0.102, 0.088, smoothstep(0.22, 0.46, s));
        } else if (s < 0.82) {
          rx = THREE.MathUtils.lerp(0.124, 0.178, smoothstep(0.46, 0.82, s));
          rz = THREE.MathUtils.lerp(0.088, 0.102, smoothstep(0.46, 0.82, s));
        } else {
          rx = THREE.MathUtils.lerp(0.178, 0.056, smoothstep(0.82, 1.0, s));
          rz = THREE.MathUtils.lerp(0.102, 0.056, smoothstep(0.82, 1.0, s));
        }
        const bust =
          cth > 0
            ? gaussian(s, 0.66, 0.09) * gaussian(Math.abs(sth), 0.4, 0.32) * 0.025 * cth
            : 0;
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
    26,
    new THREE.Vector3(0, 0, 1),
    true,
    true
  );

  standingGeoCache.set(key, geo);
  return geo;
}

function getStandingLegGeometry(gender: 'male' | 'female', bare = false): THREE.BufferGeometry {
  const key = `st4-leg:${gender}:${bare ? 'b' : 'p'}`;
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
      const topR = isF ? (bare ? 0.072 : 0.076) : 0.084;
      const kneeR = isF ? (bare ? 0.049 : 0.056) : 0.064;
      const calfR = isF ? (bare ? 0.052 : 0.055) : 0.062;
      const ankleR = isF ? (bare ? 0.031 : 0.044) : 0.052;
      let r: number;
      if (s < 0.48) r = THREE.MathUtils.lerp(topR, kneeR, smoothstep(0, 0.48, s));
      else if (s < 0.68) r = THREE.MathUtils.lerp(kneeR, calfR, smoothstep(0.48, 0.66, s));
      else r = THREE.MathUtils.lerp(calfR, ankleR, smoothstep(0.68, 1, s));
      const calfCurve = bare ? gaussian(s, 0.65, 0.1) * Math.max(0, -Math.cos(theta)) * 0.008 : 0;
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

function getArmSegmentGeometry(
  gender: 'male' | 'female',
  sStart: number,
  sEnd: number,
  extraRad = 0
): THREE.BufferGeometry {
  const key = `st4-arm:${gender}:${sStart.toFixed(2)}:${sEnd.toFixed(2)}:${extraRad.toFixed(4)}`;
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const isF = gender === 'female';
  const fullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.014, 0),
    new THREE.Vector3(0, -0.17, -0.006),
    new THREE.Vector3(0, -0.31, 0.006),
    new THREE.Vector3(0, -0.44, 0.02),
    new THREE.Vector3(0, -0.53, 0.032),
  ]);

  const pts: THREE.Vector3[] = [];
  const subSteps = 6;
  for (let i = 0; i <= subSteps; i++) {
    pts.push(fullCurve.getPointAt(THREE.MathUtils.lerp(sStart, sEnd, i / subSteps)));
  }
  const segCurve = new THREE.CatmullRomCurve3(pts);

  const geo = createAnatomicalTube(
    segCurve,
    (t) => {
      const s = THREE.MathUtils.lerp(sStart, sEnd, t);
      const shR = isF ? 0.043 : 0.052;
      const elR = isF ? 0.034 : 0.042;
      const wrR = isF ? 0.024 : 0.031;
      const r =
        (s < 0.52
          ? THREE.MathUtils.lerp(shR, elR, smoothstep(0, 0.52, s))
          : THREE.MathUtils.lerp(elR, wrR, smoothstep(0.52, 1, s))) + extraRad;
      return { rN: r * 1.02, rB: r * 0.96 };
    },
    10,
    16,
    new THREE.Vector3(0, 0, 1),
    true,
    true
  );
  standingGeoCache.set(key, geo);
  return geo;
}

function getPleatedSkirtGeometry(): THREE.BufferGeometry {
  const key = 'st4-pleated-skirt';
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const uSegs = 40;
  const vSegs = 10;
  const stride = uSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 waist -> 1 hem
    const y = THREE.MathUtils.lerp(0.95, 0.51, v);
    const rxBase = THREE.MathUtils.lerp(0.144, 0.235, Math.pow(v, 0.85));
    const rzBase = THREE.MathUtils.lerp(0.106, 0.175, Math.pow(v, 0.85));
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const th = u * Math.PI * 2;
      const pleat = Math.sin(th * 8) * 0.014 * Math.pow(v, 1.15);
      pos.push(Math.sin(th) * (rxBase + pleat), y, Math.cos(th) * (rzBase + pleat * 0.8));
      uv.push(u * 2, v);
    }
  }
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + iu + 1;
      const c = (iv + 1) * stride + iu;
      const d = (iv + 1) * stride + iu + 1;
      idx.push(a, c, d);
      idx.push(a, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  standingGeoCache.set(key, geo);
  return geo;
}

function getShoeUpperGeometry(): THREE.BufferGeometry {
  const key = 'st4-shoe-upper';
  const cached = standingGeoCache.get(key);
  if (cached) return cached;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.008, -0.048),
    new THREE.Vector3(0, 0.012, 0.02),
    new THREE.Vector3(0, 0.002, 0.105),
    new THREE.Vector3(0, -0.004, 0.165),
  ]);
  const geo = createAnatomicalTube(
    curve,
    (s, theta) => {
      const w = THREE.MathUtils.lerp(0.041, 0.048, Math.sin(s * Math.PI * 0.78));
      const h = THREE.MathUtils.lerp(0.04, 0.022, smoothstep(0.15, 0.95, s));
      const sole = Math.cos(theta) < 0 ? 0.65 : 1.06;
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

function createDetailedShoe(
  style: 'dress' | 'sneaker',
  colorHex: string
): THREE.Group {
  const g = new THREE.Group();
  const upperMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: style === 'dress' ? 0.3 : 0.62,
    clearcoat: style === 'dress' ? 0.42 : 0.08,
  });
  const upper = new THREE.Mesh(getShoeUpperGeometry(), upperMat);
  g.add(upper);

  if (style === 'sneaker') {
    const soleMat = new THREE.MeshStandardMaterial({ color: '#eef1f5', roughness: 0.78 });
    const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.024, 0.228), soleMat);
    midsole.position.set(0, -0.018, 0.056);
    g.add(midsole);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), soleMat);
    toeCap.scale.set(1.06, 0.48, 0.95);
    toeCap.position.set(0, -0.008, 0.145);
    g.add(toeCap);
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.04, 0.008, 6, 14),
      new THREE.MeshStandardMaterial({ color: '#f2f4f7', roughness: 0.85 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.036, 0.002);
    g.add(collar);
  } else {
    const weltMat = new THREE.MeshStandardMaterial({ color: '#1b1615', roughness: 0.65 });
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.012, 0.222), weltMat);
    sole.position.set(0, -0.018, 0.056);
    g.add(sole);
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.068), weltMat);
    heel.position.set(0, -0.026, -0.022);
    g.add(heel);
  }
  return g;
}

export function createRealisticStandingPerson(cfg: StandingPersonConfig): StandingPersonHandle {
  const group = new THREE.Group();
  const isF = cfg.gender === 'female';
  const hi = cfg.highDetail ?? false;
  const scale = cfg.heightScale ?? (isF ? 0.96 : 1.02);
  const sleeveStyle = cfg.sleeveStyle ?? 'long';
  const shoeStyle = cfg.shoeStyle ?? (cfg.isTuxedo ? 'dress' : 'dress');

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  group.add(root);

  const skinMat = getSkinMaterial(cfg.skinHex, 'body', false);
  const limbSkinMat = getSkinMaterial(cfg.skinHex, 'limb', false);
  const topMat = getFabricMaterial(cfg.topHex, cfg.isTuxedo ? 'jacket' : 'shirt');
  const bottomMat = getFabricMaterial(cfg.bottomHex, 'trousers');
  const beltMat = new THREE.MeshPhysicalMaterial({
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
    new THREE.CylinderGeometry(isF ? 0.045 : 0.053, isF ? 0.051 : 0.06, 0.13, 14),
    skinMat
  );
  neck.position.set(0, 1.525, 0.0);
  root.add(neck);

  // Tuxedo: 3D notched lapels, white dress shirt V-placket, collar points, silk tie & pocket square
  if (cfg.isTuxedo) {
    const crispShirt = getFabricMaterial('#f5f3ed', 'shirt');
    const lapelMat = getFabricMaterial(
      '#' + new THREE.Color(cfg.topHex).multiplyScalar(0.72).getHexString(),
      'jacket'
    );
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.012, 8, 22), crispShirt);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 1.484, 0.004);
    root.add(collar);

    const shirtCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.004, 0.24, 12, 1, true, -0.58, 1.16),
      crispShirt
    );
    shirtCone.position.set(0, 1.365, 0.066);
    shirtCone.rotation.x = -0.18;
    root.add(shirtCone);

    // Sculpted 3D notched jacket lapels framing the V-opening
    for (const sgn of [-1, 1] as const) {
      const lapelCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sgn * 0.048, 1.482, 0.056),
        new THREE.Vector3(sgn * 0.068, 1.402, 0.098),
        new THREE.Vector3(sgn * 0.04, 1.305, 0.116),
        new THREE.Vector3(sgn * 0.012, 1.218, 0.118),
      ]);
      const lapelGeo = createAnatomicalTube(
        lapelCurve,
        (s) => ({
          rN: 0.0065,
          rB: THREE.MathUtils.lerp(0.022, 0.01, s),
        }),
        10,
        6,
        new THREE.Vector3(0, 0, 1),
        true,
        true
      );
      root.add(new THREE.Mesh(lapelGeo, lapelMat));
    }

    // Silk tie
    const tieMat = getFabricMaterial(cfg.accentHex ?? '#8a1f2d', 'shirt');
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), tieMat);
    knot.scale.set(1.05, 0.95, 0.65);
    knot.position.set(0, 1.464, 0.098);
    root.add(knot);

    const tieShape = new THREE.Shape();
    tieShape.moveTo(-0.011, 0.0);
    tieShape.lineTo(0.011, 0.0);
    tieShape.lineTo(0.02, -0.22);
    tieShape.lineTo(0.0, -0.26);
    tieShape.lineTo(-0.02, -0.22);
    tieShape.closePath();
    const tieMesh = new THREE.Mesh(new THREE.ShapeGeometry(tieShape), tieMat);
    tieMesh.position.set(0, 1.454, 0.118);
    tieMesh.rotation.x = -0.1;
    root.add(tieMesh);

    // Crisp folded white pocket square on left chest
    const sq = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.008), crispShirt);
    sq.position.set(-0.098, 1.328, 0.114);
    sq.rotation.set(-0.14, 0.35, -0.06);
    root.add(sq);

    const brassBtn = new THREE.MeshStandardMaterial({
      color: '#e5be66',
      metalness: 0.92,
      roughness: 0.2,
    });
    for (const by of [1.14, 1.04]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), brassBtn);
      btn.scale.set(1, 1, 0.5);
      btn.position.set(0, by, 0.116);
      root.add(btn);
    }
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), brassBtn);
    pin.position.set(-0.072, 1.385, 0.106);
    root.add(pin);
  } else if (cfg.accentHex) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(isF ? 0.056 : 0.065, 0.011, 8, 18),
      getFabricMaterial(cfg.accentHex, 'shirt')
    );
    collar.rotation.x = Math.PI / 2 + 0.14;
    collar.position.set(0, 1.482, 0.006);
    root.add(collar);
  }

  // Fitted Shopkeeper / Bartender Bistro Apron
  if (cfg.apronHex) {
    const apronMat = getFabricMaterial(cfg.apronHex, 'shirt');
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

  // Sculpted Pleated A-Line Skirt OR Tailored Trousers Pelvis + Belt
  if (cfg.hasSkirt && isF) {
    const skirt = new THREE.Mesh(getPleatedSkirtGeometry(), bottomMat);
    skirt.castShadow = true;
    root.add(skirt);
    const waistBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.141, 0.146, 0.035, 24),
      beltMat
    );
    waistBand.scale.set(1.03, 1, 0.74);
    waistBand.position.set(0, 0.94, 0);
    root.add(waistBand);
  } else {
    const pelvis = new THREE.Mesh(
      new THREE.SphereGeometry(isF ? 0.148 : 0.158, 18, 12),
      bottomMat
    );
    pelvis.scale.set(1.04, 0.78, 0.72);
    pelvis.position.set(0, 0.85, 0);
    root.add(pelvis);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(isF ? 0.138 : 0.154, isF ? 0.14 : 0.156, 0.032, 22),
      beltMat
    );
    belt.scale.set(1.03, 1, 0.72);
    belt.position.set(0, 0.92, 0);
    root.add(belt);
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.028, 0.012),
      new THREE.MeshStandardMaterial({ color: '#d8b464', metalness: 0.9, roughness: 0.2 })
    );
    buckle.position.set(0, 0.92, isF ? 0.104 : 0.114);
    root.add(buckle);
  }

  // 2. Sculpted Realistic Head & Layered Hair
  const defaultEyePalette = ['#4b6b8a', '#59402c', '#3c6b50', '#382a22'];
  const eyeIdx =
    Math.abs(cfg.skinHex.charCodeAt(1) + cfg.hairHex.charCodeAt(2)) % defaultEyePalette.length;
  const lipHex = cfg.lipHex ?? (isF ? '#c4686e' : '#b8786c');
  const hairStyle = cfg.hairStyle ?? (isF ? 'long-wavy' : 'short-part');

  const head = createRealisticHeadAssembly({
    skinHex: cfg.skinHex,
    hairHex: cfg.hairHex,
    eyeHex: cfg.eyeHex ?? defaultEyePalette[eyeIdx],
    lipHex,
    isFemale: isF,
    hairStyle,
    sunglasses: cfg.sunglasses ?? 'none',
    sunHat: null,
    hasStubble: cfg.hasStubble,
    withEarrings: isF && hi,
    highDetail: hi,
  });
  head.position.set(0, 1.635, 0.008);
  root.add(head);

  // 3. Smooth Articulated Legs + Detailed Footwear
  const legGeo = getStandingLegGeometry(cfg.gender, !!cfg.hasSkirt);
  const legMat = cfg.hasSkirt ? limbSkinMat : bottomMat;
  const hipX = isF ? 0.084 : 0.094;
  const shoeHex = cfg.shoeHex ?? (shoeStyle === 'sneaker' ? '#364458' : '#201e22');

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * hipX, 0.84, 0);
    const legMesh = new THREE.Mesh(legGeo, legMat);
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    const shoe = createDetailedShoe(shoeStyle, shoeHex);
    shoe.position.set(0, -0.805, 0.015);
    legPivot.add(shoe);
    return legPivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg);
  root.add(rightLeg);

  // 4. Tailored Sleeves (long / short / rolled) + Natural Inward-Facing Hands
  const shoulderX = isF ? 0.146 : 0.176;
  const crispCuffMat = getFabricMaterial('#f5f3ed', 'shirt');

  const makeArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderX, 1.36, 0.002);
    armPivot.rotation.z = side * 0.044;

    const cap = new THREE.Mesh(new THREE.SphereGeometry(isF ? 0.042 : 0.05, 12, 10), topMat);
    cap.scale.set(0.94, 0.86, 0.94);
    armPivot.add(cap);

    if (sleeveStyle === 'long') {
      const sleeveEnd = cfg.isTuxedo ? 0.94 : 1.0;
      const sleeveMesh = new THREE.Mesh(
        getArmSegmentGeometry(cfg.gender, 0, sleeveEnd, cfg.isTuxedo ? 0.004 : 0.002),
        topMat
      );
      sleeveMesh.castShadow = true;
      armPivot.add(sleeveMesh);
      if (cfg.isTuxedo) {
        const cuff = new THREE.Mesh(
          new THREE.CylinderGeometry(isF ? 0.0235 : 0.0295, isF ? 0.022 : 0.0275, 0.036, 14),
          crispCuffMat
        );
        cuff.position.set(0, -0.514, 0.03);
        cuff.rotation.x = 0.08;
        armPivot.add(cuff);
      }
    } else if (sleeveStyle === 'short') {
      const upper = new THREE.Mesh(getArmSegmentGeometry(cfg.gender, 0, 0.38, 0.0035), topMat);
      upper.castShadow = true;
      armPivot.add(upper);
      const hem = new THREE.Mesh(
        new THREE.TorusGeometry(isF ? 0.04 : 0.048, 0.0045, 6, 16),
        topMat
      );
      hem.rotation.x = Math.PI / 2;
      hem.position.set(0, -0.194, -0.003);
      armPivot.add(hem);
      const bareArm = new THREE.Mesh(getArmSegmentGeometry(cfg.gender, 0.35, 1.0), limbSkinMat);
      bareArm.castShadow = true;
      armPivot.add(bareArm);
    } else {
      // 'rolled' sleeve folded just below elbow + bare forearm
      const upper = new THREE.Mesh(getArmSegmentGeometry(cfg.gender, 0, 0.62, 0.0035), topMat);
      upper.castShadow = true;
      armPivot.add(upper);
      const roll = new THREE.Mesh(
        new THREE.TorusGeometry(isF ? 0.037 : 0.045, 0.011, 8, 16),
        topMat
      );
      roll.rotation.x = Math.PI / 2;
      roll.position.set(0, -0.326, 0.008);
      armPivot.add(roll);
      const bareFore = new THREE.Mesh(getArmSegmentGeometry(cfg.gender, 0.58, 1.0), limbSkinMat);
      bareFore.castShadow = true;
      armPivot.add(bareFore);
    }

    // Natural standing hand: palms facing inward toward thighs, thumbs forward
    const hand = createRealisticHand(side, skinMat, undefined, isF ? 0.86 : 0.96);
    hand.position.set(0, -0.532, 0.032);
    const handDown = new THREE.Vector3(0, -1, 0.08).normalize();
    const palmIn = new THREE.Vector3(-side, 0, 0); // palm normal faces thigh inward
    const dorsalOut = palmIn.clone().negate();
    const hZ = handDown;
    const hY = dorsalOut.addScaledVector(hZ, -dorsalOut.dot(hZ)).normalize();
    const hX = new THREE.Vector3().crossVectors(hY, hZ).normalize();
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hX, hY, hZ));
    armPivot.add(hand);

    return armPivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm);
  root.add(rightArm);

  return { group, head, leftArm, rightArm, leftLeg, rightLeg };
}
