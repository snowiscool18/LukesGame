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

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  const cols = style === 'glass' ? 8 : 6;
  const rows = style === 'glass' ? 10 : 8;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  const padX = style === 'glass' ? 5 : 10;
  const padY = style === 'glass' ? 7 : 10;

  // Architectural horizontal floor bands
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * cellH, 512, style === 'glass' ? 5 : 8);
  }

  let rng = seed * 9301 + 49297;
  const nextRand = () => {
    rng = (rng * 9301 + 49297) % 233280;
    return rng / 233280;
  };

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cellW + padX;
      const y = r * cellH + padY;
      const w = cellW - padX * 2;
      const h = cellH - padY * 2;

      const litRoll = nextRand();
      const isLit = litRoll > 0.42;

      // Daytime window glass gradient
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, windowHex);
      grad.addColorStop(1, '#1d2d44');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Subtle diagonal sky highlight on glass
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.6, y);
      ctx.lineTo(x, y + h * 0.65);
      ctx.closePath();
      ctx.fill();

      // Window frame
      ctx.strokeStyle = 'rgba(15, 20, 30, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      if (isLit) {
        const warmPick = nextRand();
        const litColor =
          warmPick < 0.65
            ? '#ffd996'
            : warmPick < 0.88
            ? '#ffe9be'
            : '#9cd8ff';
        ectx.fillStyle = litColor;
        ectx.fillRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
  }

  const pair: BuildingFacadePair = {
    map: toTexture(c, 1, 1, true),
    emissiveMap: toTexture(ec, 1, 1, true),
  };
  facadeCache.set(key, pair);
  return pair;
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

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const mainFontSize = subtext ? Math.floor(height * 0.36) : Math.floor(height * 0.44);
  ctx.font = `700 ${mainFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(text, width / 2, subtext ? height * 0.4 : height * 0.52);

  if (subtext) {
    ctx.fillStyle = borderColor;
    ctx.font = `600 ${Math.floor(height * 0.19)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(subtext, width / 2, height * 0.74);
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
