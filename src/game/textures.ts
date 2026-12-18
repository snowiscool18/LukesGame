import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createOakFloorTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#9c6e44';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const toneShift = ((row * 37) % 19) - 9;
    ctx.fillStyle = `rgb(${156 + toneShift}, ${108 + toneShift}, ${66 + Math.floor(toneShift * 0.6)})`;
    ctx.fillRect(0, y, 512, plankH - 2);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(72, 42, 20, 0.16)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = y + 8 + g * 9;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(160, gy + ((row + g) % 3) - 1, 340, gy - ((row + g) % 3) + 1, 512, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(46, 26, 12, 0.45)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
    const jointX = ((row * 173 + 90) % 420) + 40;
    ctx.fillRect(jointX, y, 2, plankH);
  }
  return toTexture(c, repeatX, repeatY);
}

export function createHallwayCarpetTexture(repeatX = 6, repeatY = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#252d48';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric weave
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }

  // Art-Deco gold diamond lattice
  ctx.strokeStyle = 'rgba(222, 181, 102, 0.36)';
  ctx.lineWidth = 2.5;
  const step = 64;
  for (let x = 0; x <= 256; x += step) {
    for (let y = 0; y <= 256; y += step) {
      ctx.beginPath();
      ctx.moveTo(x, y - 24);
      ctx.lineTo(x + 24, y);
      ctx.lineTo(x, y + 24);
      ctx.lineTo(x - 24, y);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = 'rgba(222, 181, 102, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(c, repeatX, repeatY);
}

export function createMarbleTileTexture(repeatX = 8, repeatY = 8): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const tile = 128;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const dark = (gx + gy) % 2 === 1;
      ctx.fillStyle = dark ? '#2a303b' : '#ebe4d8';
      ctx.fillRect(gx * tile, gy * tile, tile, tile);

      // Marble veining
      ctx.strokeStyle = dark ? 'rgba(210, 215, 230, 0.14)' : 'rgba(130, 118, 102, 0.16)';
      ctx.lineWidth = 2;
      for (let v = 0; v < 3; v++) {
        ctx.beginPath();
        const sx = gx * tile + ((gx * 37 + v * 41) % tile);
        ctx.moveTo(sx, gy * tile);
        ctx.quadraticCurveTo(
          gx * tile + tile * 0.5,
          gy * tile + tile * 0.5 + (v - 1) * 18,
          gx * tile + tile - ((v * 33) % tile),
          gy * tile + tile
        );
        ctx.stroke();
      }

      // Grout border
      ctx.strokeStyle = 'rgba(180, 155, 105, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
    }
  }
  return toTexture(c, repeatX, repeatY);
}

export function createBathroomTileTexture(repeatX = 3, repeatY = 3): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dde5ea';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#b4c2cb';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return toTexture(c, repeatX, repeatY);
}

export function createDuvetTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(185, 175, 160, 0.35)';
  ctx.lineWidth = 2;
  for (let i = -256; i < 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  return toTexture(c, 2, 2);
}

export function createSidewalkTexture(repeatX = 20, repeatY = 20): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c8c6c0';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle aggregate speckles
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(60,60,65,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Slab joints
  ctx.strokeStyle = 'rgba(70, 72, 78, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 125, 125);
  ctx.strokeRect(129.5, 1.5, 125, 125);
  ctx.strokeRect(1.5, 129.5, 125, 125);
  ctx.strokeRect(129.5, 129.5, 125, 125);

  return toTexture(c, repeatX, repeatY);
}

export function createAsphaltTexture(repeatX = 4, repeatY = 20): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const x = (i * 97) % 256;
    const y = (i * 193) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }
  return toTexture(c, repeatX, repeatY);
}

export function createGrassTexture(repeatX = 12, repeatY = 12): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4e8a4a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = (i * 83) % 256;
    const y = (i * 157) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(116, 178, 92, 0.25)' : 'rgba(42, 84, 44, 0.22)';
    ctx.fillRect(x, y, 4, 4);
  }
  return toTexture(c, repeatX, repeatY);
}

export function createWaterBoardwalkTexture(repeatX = 30, repeatY = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b684b';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const delta = ((x * 13) % 15) - 7;
    ctx.fillStyle = `rgb(${138 + delta}, ${103 + delta}, ${74 + delta})`;
    ctx.fillRect(x + 1, 0, 30, 256);
    ctx.fillStyle = 'rgba(35, 22, 12, 0.5)';
    ctx.fillRect(x, 0, 2, 256);
  }
  return toTexture(c, repeatX, repeatY);
}

export interface BuildingFacadePair {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const facadeCache = new Map<string, BuildingFacadePair>();

export function createBuildingFacadeTextures(
  baseHex: string,
  windowHex: string,
  seed: number,
  style: 'glass' | 'deco' | 'brick' = 'glass'
): BuildingFacadePair {
  const key = `${baseHex}_${windowHex}_${seed}_${style}`;
  const cached = facadeCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const [ec, ectx] = makeCanvas(512, 512);
  const [rc, rctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);

  // Base wall color + architectural grain
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);
  // Roughness: matte walls (high value) vs glossy glass (low value)
  rctx.fillStyle = style === 'glass' ? '#686868' : '#d8d8d8';
  rctx.fillRect(0, 0, 512, 512);
  // Bump: walls protrude (bright), window glass recedes (dark)
  bctx.fillStyle = '#d4d4d4';
  bctx.fillRect(0, 0, 512, 512);

  let rng = seed * 9301 + 49297;
  const nextRand = () => {
    rng = (rng * 9301 + 49297) % 233280;
    return rng / 233280;
  };

  // Subtle stone/brick surface texture variation on building walls
  if (style === 'brick') {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    bctx.fillStyle = '#b8b8b8';
    for (let y = 0; y < 512; y += 12) {
      ctx.fillRect(0, y, 512, 1.5);
      bctx.fillRect(0, y, 512, 1.5);
      const offset = (Math.floor(y / 12) % 2) * 16;
      for (let x = offset; x < 512; x += 32) {
        ctx.fillRect(x, y, 1.5, 12);
      }
    }
  } else {
    for (let i = 0; i < 600; i++) {
      const gx = (i * 73) % 512;
      const gy = (i * 151) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(gx, gy, 18, 8);
    }
  }

  const cols = style === 'glass' ? 8 : 6;
  const rows = style === 'glass' ? 10 : 8;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  const padX = style === 'glass' ? 4 : 9;
  const padY = style === 'glass' ? 6 : 9;

  // Architectural floor spandrel bands + subtle cornice shadow
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(0, r * cellH, 512, style === 'glass' ? 6 : 9);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, r * cellH + (style === 'glass' ? 6 : 9), 512, 2);
    bctx.fillStyle = '#f2f2f2';
    bctx.fillRect(0, r * cellH, 512, style === 'glass' ? 5 : 8);
  }

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cellW + padX;
      const y = r * cellH + padY;
      const w = cellW - padX * 2;
      const h = cellH - padY * 2;

      const litRoll = nextRand();
      const isLit = litRoll > 0.44;
      const blindAmount = nextRand() < 0.48 ? nextRand() * 0.55 : 0;

      // Realistic glass pane with sky-to-street gradient reflection
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, windowHex);
      grad.addColorStop(0.48, '#2b4059');
      grad.addColorStop(1, '#121b29');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Subtle interior room depth (floor band, ceiling, occasional silhouette)
      ctx.fillStyle = 'rgba(18, 22, 32, 0.35)';
      ctx.fillRect(x + 2, y + h * 0.62, w - 4, h * 0.35);
      if (nextRand() > 0.55) {
        ctx.fillStyle = 'rgba(255, 250, 238, 0.08)';
        ctx.fillRect(x + 4, y + 3, w - 8, 5);
      }

      // Venetian blinds / curtains on select windows
      if (blindAmount > 0.08) {
        const bh = h * blindAmount;
        ctx.fillStyle = 'rgba(220, 214, 200, 0.24)';
        ctx.fillRect(x + 1, y + 1, w - 2, bh);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        for (let sy = y + 3; sy < y + bh; sy += 4) {
          ctx.fillRect(x + 1, sy, w - 2, 1);
        }
      }

      // Crisp specular diagonal reflection glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.55, y);
      ctx.lineTo(x, y + h * 0.6);
      ctx.closePath();
      ctx.fill();

      // Glossy smooth glass roughness & recessed pane bump
      rctx.fillStyle = '#181818';
      rctx.fillRect(x, y, w, h);
      bctx.fillStyle = '#404040';
      bctx.fillRect(x, y, w, h);

      // Center vertical mullion bar + frame bevel
      ctx.strokeStyle = 'rgba(12, 16, 24, 0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + w / 2 - 1, y, 2, h);
      ctx.fillStyle = 'rgba(15, 20, 28, 0.5)';
      ctx.fillRect(x + w / 2 - 1, y, 2, h);

      // Warm varied interior office/apartment lighting at dusk/night
      if (isLit) {
        const warmPick = nextRand();
        const litColor =
          warmPick < 0.62
            ? '#ffd78f'
            : warmPick < 0.86
            ? '#ffebc4'
            : '#a1dcff';
        ectx.fillStyle = litColor;
        const topOffset = blindAmount > 0.1 ? h * blindAmount * 0.72 : 2;
        ectx.fillRect(x + 2, y + topOffset, w - 4, Math.max(4, h - topOffset - 2));
        // Subtle darker mullion line across lit window
        ectx.fillStyle = '#201810';
        ectx.fillRect(x + w / 2 - 1, y + topOffset, 2, Math.max(4, h - topOffset - 2));
      }
    }
  }

  const pair: BuildingFacadePair = {
    map: toTexture(c, 1, 1, true),
    emissiveMap: toTexture(ec, 1, 1, true),
    roughnessMap: toTexture(rc, 1, 1, false),
    bumpMap: toTexture(bc, 1, 1, false),
  };
  facadeCache.set(key, pair);
  return pair;
}

export function createStoneFacadeTexture(repeatX = 4, repeatY = 2): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#dfd5c3';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#cccccc';
  bctx.fillRect(0, 0, 512, 512);

  const rowH = 64;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 64;
    for (let x = -64; x < 512; x += 128) {
      const shift = (((r * 19 + x * 7) % 13) - 6);
      ctx.fillStyle = `rgb(${224 + shift}, ${213 + shift}, ${195 + shift})`;
      ctx.fillRect(x + offset + 2, y + 2, 124, rowH - 4);
      bctx.fillStyle = `rgb(${205 + shift}, ${205 + shift}, ${205 + shift})`;
      bctx.fillRect(x + offset + 2, y + 2, 124, rowH - 4);
    }
    ctx.fillStyle = 'rgba(92, 82, 68, 0.25)';
    ctx.fillRect(0, y, 512, 2);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 900; i++) {
    const gx = (i * 97) % 512;
    const gy = (i * 193) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(70,60,48,0.08)';
    ctx.fillRect(gx, gy, 3, 2);
  }
  return {
    map: toTexture(c, repeatX, repeatY, true),
    bumpMap: toTexture(bc, repeatX, repeatY, false),
  };
}

export function createBarkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#573d29';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    const d = ((x * 23) % 24) - 12;
    ctx.fillStyle = `rgb(${84 + d}, ${58 + Math.floor(d * 0.7)}, ${38 + Math.floor(d * 0.5)})`;
    ctx.fillRect(x, 0, 4, 256);
  }
  ctx.strokeStyle = 'rgba(24, 14, 8, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 38; i++) {
    const x = (i * 41) % 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, 85, x - 8, 170, x + 2, 256);
    ctx.stroke();
  }
  return toTexture(c, 2, 2, true);
}

export function createNoiseBumpTexture(
  contrast = 0.35,
  repeatX = 6,
  repeatY = 6
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = ((i * 2654435761) >>> 24) / 255;
    const v = Math.floor(128 + (n - 0.5) * 255 * contrast);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, repeatX, repeatY, false);
}

let cachedContactShadow: THREE.CanvasTexture | null = null;
export function createSoftShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadow) return cachedContactShadow;
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 10, 18, 0.58)');
  grad.addColorStop(0.55, 'rgba(6, 10, 18, 0.25)');
  grad.addColorStop(1, 'rgba(6, 10, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadow = new THREE.CanvasTexture(c);
  return cachedContactShadow;
}

let cachedBeamTex: THREE.CanvasTexture | null = null;
export function createHeadlightBeamTexture(): THREE.CanvasTexture {
  if (cachedBeamTex) return cachedBeamTex;
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createLinearGradient(64, 124, 64, 6);
  grad.addColorStop(0, 'rgba(255, 244, 200, 0.52)');
  grad.addColorStop(0.5, 'rgba(255, 232, 165, 0.22)');
  grad.addColorStop(1, 'rgba(255, 224, 140, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(46, 124);
  ctx.lineTo(82, 124);
  ctx.lineTo(122, 6);
  ctx.lineTo(6, 6);
  ctx.closePath();
  ctx.fill();
  cachedBeamTex = new THREE.CanvasTexture(c);
  cachedBeamTex.colorSpace = THREE.SRGBColorSpace;
  return cachedBeamTex;
}

export function createSignTexture(
  text: string,
  bgColor: string,
  fgColor: string,
  borderColor = '#f0c26b',
  width = 512,
  height = 128,
  subtext?: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(width, height);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  const borderPad = Math.max(4, Math.min(8, Math.round(height * 0.055)));
  const lineW = Math.max(3, Math.min(6, Math.round(height * 0.045)));
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = lineW;
  ctx.strokeRect(
    borderPad,
    borderPad,
    width - borderPad * 2,
    height - borderPad * 2
  );

  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxTextW = Math.max(24, width - (borderPad + lineW) * 2 - Math.max(20, width * 0.07));
  const fitFont = (label: string, targetPx: number, weight: string): number => {
    let size = targetPx;
    ctx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const measured = ctx.measureText(label).width;
    if (measured > maxTextW) {
      size = Math.max(10, Math.floor(size * (maxTextW / measured)));
      ctx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    }
    return size;
  };

  const mainFontSize = subtext ? Math.floor(height * 0.36) : Math.floor(height * 0.44);
  fitFont(text, mainFontSize, '700');
  ctx.fillText(text, width / 2, subtext ? height * 0.4 : height * 0.51, maxTextW);

  if (subtext) {
    ctx.fillStyle = borderColor;
    fitFont(subtext, Math.floor(height * 0.19), '600');
    ctx.fillText(subtext, width / 2, height * 0.74, maxTextW);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createPaintingTexture(variant: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 192);
  if (variant === 0) {
    // Sunset skyline painting
    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, '#1e2c52');
    grad.addColorStop(0.55, '#c9624c');
    grad.addColorStop(1, '#f4bc68');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#ffecae';
    ctx.beginPath();
    ctx.arc(178, 92, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#182032';
    const heights = [62, 95, 72, 120, 84, 108, 66, 90];
    heights.forEach((h, i) => {
      ctx.fillRect(i * 32 + 4, 192 - h, 26, h);
    });
  } else {
    // Abstract coastal horizon
    const grad = ctx.createLinearGradient(0, 0, 256, 192);
    grad.addColorStop(0, '#2a4d69');
    grad.addColorStop(0.5, '#63a3a8');
    grad.addColorStop(1, '#e8d3b3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = 'rgba(244, 198, 114, 0.85)';
    ctx.beginPath();
    ctx.arc(82, 74, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(24, 40, 56, 0.55)';
    ctx.fillRect(0, 126, 256, 66);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWalnutTexture(repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 10 + Math.sin(y * 0.13) * 4;
    const tone = Math.floor(wave);
    ctx.fillStyle = `rgb(${92 + tone}, ${60 + Math.floor(tone * 0.65)}, ${37 + Math.floor(tone * 0.45)})`;
    ctx.fillRect(0, y, 512, 2);
  }
  ctx.strokeStyle = 'rgba(28, 15, 7, 0.24)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 42; i++) {
    const y0 = (i * 19) % 512;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(
      170,
      y0 + Math.sin(i * 1.3) * 16,
      340,
      y0 - Math.cos(i * 0.9) * 16,
      512,
      y0 + Math.sin(i * 0.7) * 6
    );
    ctx.stroke();
  }
  return toTexture(c, repeatX, repeatY, true);
}

export function createSuiteRugTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven pile noise
  for (let i = 0; i < 3600; i++) {
    const x = (i * 97) % 512;
    const y = (i * 173) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Outer warm cream & gold hotel rug border
  ctx.strokeStyle = '#d9be8a';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.strokeStyle = 'rgba(235, 224, 200, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 428, 428);

  // Soft modern geometric medallions
  ctx.strokeStyle = 'rgba(217, 190, 138, 0.35)';
  ctx.lineWidth = 4;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = 112 + col * 144;
      const cy = 112 + row * 144;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 32);
      ctx.lineTo(cx + 32, cy);
      ctx.lineTo(cx, cy + 32);
      ctx.lineTo(cx - 32, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }
  return toTexture(c, 1, 1, true);
}

export function createAlarmClockTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#ffd584';
  ctx.font = '700 68px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('08:15', 128, 56);
  ctx.fillStyle = '#9aa8bd';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('AM  •  72°F SUNNY', 128, 102);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTvBroadcastTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, '#123a63');
  grad.addColorStop(0.65, '#3b82b8');
  grad.addColorStop(1, '#1e4a73');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Subtle city skyline silhouette on broadcast
  ctx.fillStyle = 'rgba(14, 30, 52, 0.5)';
  [44, 72, 58, 96, 68, 86, 52, 74, 48, 82].forEach((h, i) => {
    ctx.fillRect(i * 52, 232 - h, 46, h);
  });

  // Sun icon & weather readout
  ctx.fillStyle = '#ffd966';
  ctx.beginPath();
  ctx.arc(118, 118, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 76px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('72°', 196, 144);
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  ctx.fillText('AURELIA BAY • CLEAR SKIES', 198, 182);

  // News lower-third ticker bar
  ctx.fillStyle = '#c43131';
  ctx.fillRect(0, 232, 512, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('AURELIA NEWS 4  •  LIVE HARBOR WEATHER', 18, 255);
  ctx.fillStyle = '#111622';
  ctx.fillRect(0, 266, 512, 54);
  ctx.fillStyle = '#f0c26b';
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Golden sunset expected 6:15 PM • Rooftop lounge open till midnight', 18, 298);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLaptopKeyboardTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  // Dark anodized recessed key well
  ctx.fillStyle = '#1b1f27';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#383e4a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 248);

  const rows = [
    { count: 14, h: 28, y: 14 }, // function row
    { count: 14, h: 40, y: 48 }, // number row
    { count: 14, h: 40, y: 94 }, // QWERTY
    { count: 13, h: 40, y: 140 }, // ASDF
    { count: 12, h: 40, y: 186 }, // ZXCV
  ];

  const drawKey = (x: number, y: number, w: number, h: number, label = '') => {
    ctx.fillStyle = '#11141a';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = '#232833';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 1, w - 4, h - 4, 3);
    ctx.fill();
    if (label) {
      ctx.fillStyle = 'rgba(235, 240, 250, 0.72)';
      ctx.font = '600 10px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + h / 2 - 1);
    }
  };

  const labels = [
    ['esc', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '⌫'],
    ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
    ['caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", '⏎'],
    ['⇧', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', '⇧'],
  ];

  rows.forEach((row, rIdx) => {
    const gap = 4;
    const totalW = 492;
    const kw = (totalW - gap * (row.count - 1)) / row.count;
    for (let i = 0; i < row.count; i++) {
      drawKey(10 + i * (kw + gap), row.y, kw, row.h, labels[rIdx][i]);
    }
  });

  // Bottom modifier row + Spacebar
  drawKey(10, 231, 44, 18, 'fn');
  drawKey(58, 231, 44, 18, '^');
  drawKey(106, 231, 44, 18, '⌥');
  drawKey(154, 231, 52, 18, '⌘');
  drawKey(210, 231, 152, 18, '');
  drawKey(366, 231, 52, 18, '⌘');
  drawKey(422, 231, 80, 18, '← ↓ →');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createLaptopScreenTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);

  // Scenic Aurelia coastal dusk wallpaper gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#1e3c72');
  grad.addColorStop(0.52, '#3d7ba8');
  grad.addColorStop(0.82, '#e3a574');
  grad.addColorStop(1, '#f4d29c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Soft distant skyline silhouette
  ctx.fillStyle = 'rgba(18, 28, 48, 0.35)';
  [48, 86, 64, 118, 76, 98, 56, 72, 108, 60].forEach((h, i) => {
    ctx.fillRect(i * 52, 275 - h, 46, h + 45);
  });

  // Top translucent menu bar
  ctx.fillStyle = 'rgba(15, 22, 36, 0.55)';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('●  AureliaOS   File   Explore   Map   Weather', 10, 11);
  ctx.textAlign = 'right';
  ctx.fillText('8:15 AM  100%', 502, 11);

  // Open floating app window
  ctx.fillStyle = 'rgba(248, 250, 254, 0.94)';
  ctx.beginPath();
  ctx.roundRect(82, 48, 348, 200, 10);
  ctx.fill();
  // Window title bar & traffic lights
  ctx.fillStyle = '#e7ecf2';
  ctx.beginPath();
  ctx.roundRect(82, 48, 348, 26, [10, 10, 0, 0]);
  ctx.fill();
  ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(98 + i * 16, 61, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#334155';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Welcome to The Grand Meridian', 256, 61);

  // Window body text
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e293b';
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Suite 204 • Aurelia City', 102, 104);
  ctx.fillStyle = '#475569';
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('• Elevator (West) & Grand Stairs (East) → Lobby', 102, 134);
  ctx.fillText('• 8 Walk-In Downtown Shops across Meridian Ave', 102, 158);
  ctx.fillText('• Central Park Fountain & Aurelia Harbor Pier', 102, 182);
  ctx.fillText('• Rooftop Sky Lounge & Pool on Floor 3', 102, 206);
  ctx.fillStyle = '#c4832b';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Today: Clear 72°F  •  Golden Sunset 6:15 PM', 102, 232);

  // Glass bottom dock with crisp icons
  ctx.fillStyle = 'rgba(20, 28, 42, 0.52)';
  ctx.beginPath();
  ctx.roundRect(146, 276, 220, 34, 10);
  ctx.fill();
  const dockCols = ['#52a8ff', '#4ce08a', '#ffd052', '#ff7096', '#9d7aff', '#f0f4f8'];
  dockCols.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(160 + i * 33, 282, 22, 22, 6);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let cachedGlowTex: THREE.CanvasTexture | null = null;

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex;
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
  grad.addColorStop(0.28, 'rgba(255, 224, 160, 0.65)');
  grad.addColorStop(0.65, 'rgba(255, 196, 112, 0.16)');
  grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedGlowTex = new THREE.CanvasTexture(c);
  cachedGlowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedGlowTex;
}
