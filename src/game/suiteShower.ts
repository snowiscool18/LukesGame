import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable } from './types';
import { SoundEngine } from './audio';

export interface SuiteShowerResult {
  colliders: AABBCollider[];
  interactables: Interactable[];
  setRunning: (on: boolean) => void;
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(canvas: HTMLCanvasElement, repX: number, repY: number, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createCalacattaTileTexture(repX = 1, repY = 1): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  // Grout background
  ctx.fillStyle = '#c8c3ba';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#555555';
  bctx.fillRect(0, 0, size, size);

  const cols = 2;
  const rows = 4;
  const tw = size / cols;
  const th = size / rows;
  const grout = 4;

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? tw * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const tx = col * tw + offset;
      const ty = r * th;

      // Subtle warm ivory variation per tile
      const v = Math.floor((rand() - 0.5) * 10);
      const baseR = 246 + v;
      const baseG = 242 + v;
      const baseB = 235 + v;

      ctx.save();
      ctx.beginPath();
      ctx.rect(tx + grout * 0.5, ty + grout * 0.5, tw - grout, th - grout);
      ctx.clip();

      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(tx, ty, tw, th);

      // Soft natural clouding
      const grad = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
      grad.addColorStop(0, 'rgba(205, 198, 188, 0.14)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
      grad.addColorStop(1, 'rgba(182, 178, 172, 0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx, ty, tw, th);

      // Flowing Calacatta grey & whisper-gold veins
      const veinCount = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < veinCount; k++) {
        const isGold = k === veinCount - 1 && rand() > 0.35;
        ctx.strokeStyle = isGold
          ? `rgba(196, 168, 114, ${0.14 + rand() * 0.16})`
          : `rgba(128, 132, 140, ${0.12 + rand() * 0.22})`;
        ctx.lineWidth = isGold ? 1.2 + rand() * 1.4 : 1.5 + rand() * 3.8;
        ctx.beginPath();
        const x0 = tx - 20 + rand() * tw * 0.45;
        const y0v = ty + rand() * th;
        const cx1 = tx + tw * (0.25 + rand() * 0.35);
        const cy1 = ty + rand() * th;
        const cx2 = tx + tw * (0.6 + rand() * 0.35);
        const cy2 = ty + rand() * th;
        const x1 = tx + tw + 20;
        const y1v = ty + rand() * th;
        ctx.moveTo(x0, y0v);
        ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1v);
        ctx.stroke();

        // Delicate secondary branch
        if (!isGold && rand() > 0.4) {
          ctx.lineWidth = 0.8 + rand() * 1.2;
          ctx.beginPath();
          ctx.moveTo(cx1, cy1);
          ctx.quadraticCurveTo(cx1 + 35, cy1 + (rand() - 0.5) * 60, cx2 + 25, cy2 + (rand() - 0.5) * 45);
          ctx.stroke();
        }
      }

      ctx.restore();

      // Raised tile face in bump map
      bctx.fillStyle = '#efefef';
      bctx.fillRect(tx + grout * 0.5, ty + grout * 0.5, tw - grout, th - grout);
    }
  }

  return {
    map: finalizeTex(c, repX, repY, true),
    bumpMap: finalizeTex(b, repX, repY, false),
  };
}

function createHexMosaicTexture(repX = 3, repY = 3): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#8b9098';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#424242';
  bctx.fillRect(0, 0, size, size);

  // Exact integer counts (even cols!) so periodic wrap aligns with ZERO overlap
  const cols = 8;
  const rows = 7;
  const dx = size / cols; // 64
  const dy = size / rows; // ~73.14
  const rx = dx / 1.5; // ~42.67
  const ry = dy / Math.sqrt(3); // ~42.22 (within 1% of regular hexagon!)

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const traceHex = (target: CanvasRenderingContext2D, cx: number, cy: number, gx: number, gy: number) => {
    target.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = cx + Math.cos(a) * gx;
      const py = cy + Math.sin(a) * gy;
      if (i === 0) target.moveTo(px, py);
      else target.lineTo(px, py);
    }
    target.closePath();
  };

  const grout = 3.2;
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      const tone = 228 + Math.floor((rand() - 0.5) * 24);
      const cool = Math.floor(rand() * 8);
      const fill = `rgb(${tone}, ${Math.round(tone - cool * 0.25)}, ${Math.round(tone + cool * 0.25)})`;
      const drawVein = rand() > 0.25;
      const v0 = (rand() - 0.5) * 0.6;
      const v1 = (rand() - 0.5) * 0.6;

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px < -rx || px > size + rx || py < -ry || py > size + ry) continue;

          ctx.fillStyle = fill;
          traceHex(ctx, px, py, rx - grout, ry - grout);
          ctx.fill();

          if (drawVein) {
            ctx.save();
            traceHex(ctx, px, py, rx - grout, ry - grout);
            ctx.clip();
            ctx.strokeStyle = 'rgba(116, 124, 134, 0.22)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(px - rx * 0.65, py + v0 * ry);
            ctx.quadraticCurveTo(px, py - v0 * 0.4 * ry, px + rx * 0.65, py + v1 * ry);
            ctx.stroke();
            ctx.restore();
          }

          bctx.fillStyle = '#efefef';
          traceHex(bctx, px, py, rx - grout, ry - grout);
          bctx.fill();
        }
      }
    }
  }

  return {
    map: finalizeTex(c, repX, repY, true),
    bumpMap: finalizeTex(b, repX, repY, false),
  };
}

function createApothecaryLabelTexture(title: string, sub: string, bandHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#e7ddc8';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = bandHex;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 112, 256, 16);

  ctx.strokeStyle = '#9e7c38';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(10, 22, 236, 84);

  ctx.fillStyle = '#2d241b';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MERIDIAN SPA', 128, 46);

  ctx.fillStyle = '#120f0c';
  ctx.font = 'bold 27px sans-serif';
  ctx.fillText(title, 128, 76);

  ctx.fillStyle = '#534a3e';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(sub, 128, 96);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createSteamPuffTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(244, 250, 255, 0.85)');
  g.addColorStop(0.45, 'rgba(224, 239, 252, 0.42)');
  g.addColorStop(1, 'rgba(218, 234, 248, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Adjust BoxGeometry UVs in world space so tile courses align seamlessly across wall panels. */
function makeWorldTiledBox(
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  tileMeters = 0.85
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const wx = cx + pos.getX(i);
    const wy = cy + pos.getY(i);
    const wz = cz + pos.getZ(i);
    if (nx > 0.5) {
      uv.setXY(i, wz / tileMeters, wy / tileMeters);
    } else if (ny > 0.5) {
      uv.setXY(i, wx / tileMeters, wz / tileMeters);
    } else {
      uv.setXY(i, wx / tileMeters, wy / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function buildLuxurySuiteShower(
  parent: THREE.Group,
  y0: number,
  sound: SoundEngine,
  onShowToast: (speaker: string, text: string) => void
): SuiteShowerResult {
  const g = new THREE.Group();
  parent.add(g);

  const colliders: AABBCollider[] = [];
  const interactables: Interactable[] = [];

  // === MATERIALS ===
  const calacattaTex = createCalacattaTileTexture(1, 1);
  const wallMarbleMat = new THREE.MeshPhysicalMaterial({
    map: calacattaTex.map,
    bumpMap: calacattaTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.2,
    metalness: 0.03,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.15,
  });

  const nicheBackMat = new THREE.MeshPhysicalMaterial({
    color: '#d9d3c9',
    map: calacattaTex.map,
    bumpMap: calacattaTex.bumpMap,
    bumpScale: 0.009,
    roughness: 0.28,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
  });

  const curbMarbleMat = new THREE.MeshPhysicalMaterial({
    color: '#f4efe6',
    roughness: 0.14,
    metalness: 0.03,
    clearcoat: 0.78,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.25,
  });

  const hexTex = createHexMosaicTexture(3.4, 3.1);
  const mosaicPanMat = new THREE.MeshPhysicalMaterial({
    map: hexTex.map,
    bumpMap: hexTex.bumpMap,
    bumpScale: 0.014,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.2,
  });

  const brushedBrass = new THREE.MeshStandardMaterial({
    color: '#d8ad56',
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 1.5,
  });

  const darkChrome = new THREE.MeshStandardMaterial({
    color: '#2e343d',
    metalness: 0.85,
    roughness: 0.28,
  });

  const siliconeNozzleMat = new THREE.MeshStandardMaterial({
    color: '#484f59',
    roughness: 0.65,
    metalness: 0.1,
  });

  const towelMat = new THREE.MeshStandardMaterial({
    color: '#f7f5f0',
    roughness: 0.94,
    bumpMap: hexTex.bumpMap,
    bumpScale: 0.004,
  });

  const teakMat = new THREE.MeshStandardMaterial({
    color: '#8e5d38',
    roughness: 0.58,
    metalness: 0.03,
  });

  // === 1. WATERPROOF HEX-MOSAIC SHOWER PAN (Y: y0 + 0.002 .. y0 + 0.036) ===
  const pan = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.034, 1.52), mosaicPanMat);
  pan.position.set(-5.53, y0 + 0.019, 4.5);
  pan.receiveShadow = true;
  g.add(pan);

  // === 2. BEVELED CALACATTA MARBLE SHOWER CURBS ===
  const northCurb = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.095, 0.1, 3, 0.018), curbMarbleMat);
  northCurb.position.set(-5.52, y0 + 0.048, 3.72);
  northCurb.receiveShadow = true;
  g.add(northCurb);

  // Low walk-in East threshold curb (visual only — zero blocking collider)
  const eastCurb = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.068, 1.58, 3, 0.018), curbMarbleMat);
  eastCurb.position.set(-4.68, y0 + 0.034, 4.5);
  eastCurb.receiveShadow = true;
  g.add(eastCurb);

  // === 3. DETAILED SLOTTED BRUSHED-BRASS FLOOR DRAIN ===
  const drainX = -5.58;
  const drainZ = 4.5;
  const drainGroup = new THREE.Group();
  drainGroup.position.set(drainX, y0, drainZ);
  g.add(drainGroup);

  // Dark wet recessed drain sump well
  const drainSump = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.002, 0.15),
    new THREE.MeshStandardMaterial({ color: '#0d1117', roughness: 0.18, metalness: 0.45 })
  );
  drainSump.position.y = 0.0372;
  drainGroup.add(drainSump);

  // 4 outer beveled brushed-brass frame rails (0.185m x 0.185m perimeter)
  const frameOuter = 0.185;
  const railW = 0.018;
  const railH = 0.0065;
  const frameOffset = frameOuter * 0.5 - railW * 0.5;
  const railNSGeo = new RoundedBoxGeometry(frameOuter, railH, railW, 2, 0.002);
  const railEWGeo = new RoundedBoxGeometry(railW, railH, frameOuter - railW * 2, 2, 0.002);
  for (const sz of [-frameOffset, frameOffset]) {
    const r = new THREE.Mesh(railNSGeo, brushedBrass);
    r.position.set(0, 0.0395, sz);
    drainGroup.add(r);
  }
  for (const sx of [-frameOffset, frameOffset]) {
    const r = new THREE.Mesh(railEWGeo, brushedBrass);
    r.position.set(sx, 0.0395, 0);
    drainGroup.add(r);
  }

  // 4 tiny corner brass screw heads
  const screwGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 0.0018, 10);
  for (const sx of [-frameOffset, frameOffset]) {
    for (const sz of [-frameOffset, frameOffset]) {
      const screw = new THREE.Mesh(screwGeo, darkChrome);
      screw.position.set(sx, 0.0432, sz);
      drainGroup.add(screw);
    }
  }

  // 6 precision parallel metallic grate slats + central spine bar over dark cavity
  const slatCount = 6;
  const slatGeo = new THREE.BoxGeometry(0.146, 0.003, 0.0075);
  for (let i = 0; i < slatCount; i++) {
    const zPos = -0.06 + (i / (slatCount - 1)) * 0.12;
    const slat = new THREE.Mesh(slatGeo, brushedBrass);
    slat.position.set(0, 0.0402, zPos);
    drainGroup.add(slat);
  }
  const drainSpine = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0032, 0.148), brushedBrass);
  drainSpine.position.set(0, 0.0403, 0);
  drainGroup.add(drainSpine);

  // Subtle concentric water ripple rings around drain (animated when running)
  const rippleMats: THREE.MeshBasicMaterial[] = [];
  const ripples: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: '#dff4ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.118, 32), rm);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.0376 + i * 0.0005, 0);
    drainGroup.add(ring);
    ripples.push(ring);
    rippleMats.push(rm);
  }

  // === 4. FULL-HEIGHT CALACATTA MARBLE TILE WALLS + RECESSED SHAMPOO NICHE ===
  const addTiledWall = (x0: number, x1: number, wy0: number, wy1: number, z0: number, z1: number, mat: THREE.Material) => {
    const w = x1 - x0;
    const h = wy1 - wy0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cy = (wy0 + wy1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const m = new THREE.Mesh(makeWorldTiledBox(w, h, d, cx, cy, cz, 0.85), mat);
    m.position.set(cx, cy, cz);
    m.receiveShadow = true;
    g.add(m);
  };

  // West plumbing wall slab (inner face at X = -6.345)
  addTiledWall(-6.395, -6.345, y0, y0 + 4.49, 3.71, 5.29, wallMarbleMat);

  // South back wall built as 4 seamless marble panels framing recessed niche [-5.96, -5.18] x [y0 + 1.14, y0 + 1.66]
  addTiledWall(-6.35, -5.96, y0, y0 + 4.49, 5.235, 5.295, wallMarbleMat);
  addTiledWall(-5.18, -4.66, y0, y0 + 4.49, 5.235, 5.295, wallMarbleMat);
  addTiledWall(-5.96, -5.18, y0, y0 + 1.14, 5.235, 5.295, wallMarbleMat);
  addTiledWall(-5.96, -5.18, y0 + 1.66, y0 + 4.49, 5.235, 5.295, wallMarbleMat);

  // Vertical brushed-brass Schluter edge trim rails capping exposed marble tile edges
  const schluterWest = new THREE.Mesh(new THREE.BoxGeometry(0.056, 4.49, 0.014), brushedBrass);
  schluterWest.position.set(-6.37, y0 + 2.245, 3.706);
  g.add(schluterWest);
  const schluterEast = new THREE.Mesh(new THREE.BoxGeometry(0.014, 4.49, 0.064), brushedBrass);
  schluterEast.position.set(-4.656, y0 + 2.245, 5.265);
  g.add(schluterEast);

  // Recessed niche stone backing & jamb slabs
  addTiledWall(-5.96, -5.18, y0 + 1.14, y0 + 1.66, 5.284, 5.298, nicheBackMat);
  // Niche top & side jambs
  addTiledWall(-5.96, -5.18, y0 + 1.644, y0 + 1.662, 5.225, 5.29, curbMarbleMat);
  addTiledWall(-5.964, -5.946, y0 + 1.14, y0 + 1.66, 5.225, 5.29, curbMarbleMat);
  addTiledWall(-5.194, -5.176, y0 + 1.14, y0 + 1.66, 5.225, 5.29, curbMarbleMat);

  // Beveled protruding marble sill at bottom of niche (top at y0 + 1.154)
  const nicheSill = new THREE.Mesh(new RoundedBoxGeometry(0.81, 0.024, 0.095, 2, 0.006), curbMarbleMat);
  nicheSill.position.set(-5.57, y0 + 1.142, 5.252);
  g.add(nicheSill);

  // Hidden warm recessed LED strip at top of niche + gentle local fill light
  const ledStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.01, 0.018),
    new THREE.MeshBasicMaterial({ color: '#ffe4b8' })
  );
  ledStrip.position.set(-5.57, y0 + 1.642, 5.256);
  g.add(ledStrip);

  const nicheLight = new THREE.PointLight('#ffe4b8', 1.05, 2.4, 1.5);
  nicheLight.position.set(-5.57, y0 + 1.52, 5.17);
  g.add(nicheLight);

  // Luxury Apothecary Pump Bottles sitting on niche sill (y0 + 1.154)
  const sillY = y0 + 1.154;
  const bottleSpecs = [
    { x: -5.84, glass: '#6b3818', title: 'SHAMPOO', sub: 'Cedar & Bergamot', band: '#3a2110' },
    { x: -5.69, glass: '#1a4c3a', title: 'CONDITION', sub: 'Eucalyptus Silk', band: '#123327' },
    { x: -5.54, glass: '#262b33', title: 'BODY WASH', sub: 'Mineral Vetiver', band: '#161a20' },
  ];
  const bottleProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.032, 0),
    new THREE.Vector2(0.034, 0.008),
    new THREE.Vector2(0.034, 0.13),
    new THREE.Vector2(0.03, 0.155),
    new THREE.Vector2(0.014, 0.175),
    new THREE.Vector2(0.014, 0.195),
    new THREE.Vector2(0.001, 0.195),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottleProfile, 18);
  for (const bs of bottleSpecs) {
    const bg = new THREE.Group();
    bg.position.set(bs.x, sillY, 5.252);
    const body = new THREE.Mesh(
      bottleGeo,
      new THREE.MeshPhysicalMaterial({
        color: bs.glass,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.9,
      })
    );
    bg.add(body);

    // Printed wrap label facing into shower (-Z)
    const labelTex = createApothecaryLabelTexture(bs.title, bs.sub, bs.band);
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0348, 0.0348, 0.072, 18, 1, true, Math.PI * 0.55, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.65 })
    );
    label.position.y = 0.072;
    bg.add(label);

    // Matte-black collar + brushed-brass pump nozzle
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.022, 14),
      new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.45 })
    );
    collar.position.y = 0.198;
    bg.add(collar);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.028, 10), brushedBrass);
    stem.position.y = 0.218;
    bg.add(stem);
    const pumpHead = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 12), brushedBrass);
    pumpHead.position.y = 0.232;
    bg.add(pumpHead);
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 0.034), brushedBrass);
    spout.position.set(0, 0.232, -0.018);
    spout.rotation.x = 0.18;
    bg.add(spout);

    g.add(bg);
  }

  // Slatted teakwood soap tray + sculpted cream soap bar
  const trayGroup = new THREE.Group();
  trayGroup.position.set(-5.34, sillY, 5.25);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.01, 0.012, 2, 0.002), teakMat);
    slat.position.set(0, 0.012, -0.024 + i * 0.016);
    trayGroup.add(slat);
  }
  for (const lx of [-0.04, 0.04]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.064), teakMat);
    rail.position.set(lx, 0.004, 0);
    trayGroup.add(rail);
  }
  const soap = new THREE.Mesh(
    new RoundedBoxGeometry(0.072, 0.024, 0.046, 3, 0.01),
    new THREE.MeshStandardMaterial({ color: '#f3ece0', roughness: 0.42 })
  );
  soap.position.set(0, 0.028, 0);
  soap.rotation.y = 0.14;
  trayGroup.add(soap);
  g.add(trayGroup);

  // Textured natural sea sponge cluster
  const spongeMat = new THREE.MeshStandardMaterial({ color: '#d7b67b', roughness: 0.96 });
  for (const [ox, oy, oz, r] of [
    [-5.23, sillY + 0.028, 5.252, 0.028],
    [-5.215, sillY + 0.04, 5.242, 0.018],
    [-5.246, sillY + 0.022, 5.244, 0.016],
  ]) {
    const sp = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), spongeMat);
    sp.position.set(ox, oy, oz);
    g.add(sp);
  }

  // === 5. CANTILEVERED MARBLE CORNER SPA BENCH (SE corner) ===
  const benchPlinth = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.385, 0.33, 2, 0.014), curbMarbleMat);
  benchPlinth.position.set(-5.01, y0 + 0.193, 5.065);
  benchPlinth.receiveShadow = true;
  g.add(benchPlinth);

  const benchSlab = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.065, 0.39, 3, 0.018), curbMarbleMat);
  benchSlab.position.set(-5.01, y0 + 0.418, 5.035);
  benchSlab.receiveShadow = true;
  g.add(benchSlab);

  // Neatly folded white cotton spa washcloths stacked on bench corner
  const cloth1 = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.032, 0.2, 3, 0.012), towelMat);
  cloth1.position.set(-4.88, y0 + 0.466, 5.04);
  cloth1.rotation.y = -0.1;
  g.add(cloth1);
  const cloth2 = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.028, 0.18, 3, 0.011), towelMat);
  cloth2.position.set(-4.885, y0 + 0.494, 5.042);
  cloth2.rotation.y = 0.06;
  g.add(cloth2);

  colliders.push({
    minX: -5.3,
    maxX: -4.72,
    minY: y0,
    maxY: y0 + 0.45,
    minZ: 4.84,
    maxZ: 5.23,
    active: true,
    surface: 'marble',
  });

  // === 6. MULTI-PIECE BRUSHED-BRASS PLUMBING HARDWARE (West wall X = -6.345) ===
  // 6a. Oversized Rainfall Showerhead
  const headX = -5.6;
  const headZ = 4.5;
  const armEscutcheon = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.018, 22), brushedBrass);
  armEscutcheon.rotation.z = Math.PI / 2;
  armEscutcheon.position.set(-6.34, y0 + 2.34, headZ);
  g.add(armEscutcheon);

  const showerArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.34, y0 + 2.34, headZ),
    new THREE.Vector3(-5.9, y0 + 2.34, headZ),
    new THREE.Vector3(-5.67, y0 + 2.32, headZ),
    new THREE.Vector3(headX, y0 + 2.24, headZ),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(showerArmCurve, 18, 0.018, 12, false), brushedBrass));

  // Swivel ball-joint knuckle
  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), brushedBrass);
  knuckle.position.set(headX, y0 + 2.242, headZ);
  g.add(knuckle);

  // Domed sculpted brass rainfall head (0.26m diameter)
  const rainDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.132, 0.028, 28),
    brushedBrass
  );
  rainDome.position.set(headX, y0 + 2.226, headZ);
  g.add(rainDome);

  const nozzleFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.122, 0.122, 0.006, 28),
    darkChrome
  );
  nozzleFace.position.set(headX, y0 + 2.212, headZ);
  g.add(nozzleFace);

  // 3 concentric rings (30 mini silicone spray jets)
  const jetGeo = new THREE.CylinderGeometry(0.004, 0.0032, 0.008, 6);
  const jetPositions: [number, number][] = [];
  for (const [r, count] of [
    [0.032, 6],
    [0.068, 10],
    [0.104, 14],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const jx = headX + Math.cos(a) * r;
      const jz = headZ + Math.sin(a) * r;
      const jet = new THREE.Mesh(jetGeo, siliconeNozzleMat);
      jet.position.set(jx, y0 + 2.207, jz);
      g.add(jet);
      jetPositions.push([jx, jz]);
    }
  }

  // 6b. Thermostatic Mixer Valve & Diverter at (-6.34, y0 + 1.22, 4.50)
  const valvePlate = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.28, 0.135, 3, 0.024), brushedBrass);
  valvePlate.position.set(-6.338, y0 + 1.22, headZ);
  g.add(valvePlate);

  // Hot (red) & Cold (blue) ceramic temperature dots
  const dotGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.006, 12);
  const hotDot = new THREE.Mesh(dotGeo, new THREE.MeshStandardMaterial({ color: '#cf3434', roughness: 0.25 }));
  hotDot.rotation.z = Math.PI / 2;
  hotDot.position.set(-6.325, y0 + 1.16, headZ - 0.044);
  g.add(hotDot);
  const coldDot = new THREE.Mesh(dotGeo, new THREE.MeshStandardMaterial({ color: '#2b76cf', roughness: 0.25 }));
  coldDot.rotation.z = Math.PI / 2;
  coldDot.position.set(-6.325, y0 + 1.16, headZ + 0.044);
  g.add(coldDot);

  // Upper knurled cylindrical diverter dial with indicator fin
  const diverterDial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.045, 18), brushedBrass);
  diverterDial.rotation.z = Math.PI / 2;
  diverterDial.position.set(-6.31, y0 + 1.3, headZ);
  g.add(diverterDial);
  const diverterFin = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.012, 0.046, 2, 0.004), brushedBrass);
  diverterFin.position.set(-6.286, y0 + 1.3, headZ);
  g.add(diverterFin);

  // Lower cylindrical valve hub + rotating temperature lever (swings in Y-Z plane around X!)
  const valveHub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.052, 18), brushedBrass);
  valveHub.rotation.z = Math.PI / 2;
  valveHub.position.set(-6.308, y0 + 1.16, headZ);
  g.add(valveHub);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(-6.282, y0 + 1.16, headZ);
  const leverArm = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.095, 0.022, 2, 0.006), brushedBrass);
  leverArm.position.set(0.004, -0.042, 0);
  leverPivot.add(leverArm);
  const leverCap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 14), brushedBrass);
  leverCap.rotation.z = Math.PI / 2;
  leverPivot.add(leverCap);
  g.add(leverPivot);

  // 6c. Handheld Shower Wand, Slide Bar & Hanging Flexible Hose (Z = 4.94)
  const railZ = 4.94;
  const slideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.8, 12), brushedBrass);
  slideRail.position.set(-6.28, y0 + 1.46, railZ);
  g.add(slideRail);
  for (const by of [y0 + 1.08, y0 + 1.84]) {
    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.068, 12), brushedBrass);
    bracket.rotation.z = Math.PI / 2;
    bracket.position.set(-6.312, by, railZ);
    g.add(bracket);
  }
  const cradle = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.05, 0.052, 2, 0.01), brushedBrass);
  cradle.position.set(-6.272, y0 + 1.5, railZ);
  g.add(cradle);

  // Sculpted angled handheld wand sitting inside cradle
  const wandGroup = new THREE.Group();
  wandGroup.position.set(-6.238, y0 + 1.5, railZ);
  wandGroup.rotation.z = -0.34;
  const wandHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.2, 12), brushedBrass);
  wandHandle.position.y = -0.02;
  wandGroup.add(wandHandle);
  const wandHead = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.022, 20), brushedBrass);
  wandHead.rotation.z = Math.PI / 2;
  wandHead.position.set(0.012, 0.1, 0);
  wandGroup.add(wandHead);
  const wandFace = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.005, 18), siliconeNozzleMat);
  wandFace.rotation.z = Math.PI / 2;
  wandFace.position.set(0.022, 0.1, 0);
  wandGroup.add(wandFace);
  g.add(wandGroup);

  // Wall supply elbow + realistic drooping catenary metallic hose
  const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.048, 12), brushedBrass);
  elbow.rotation.z = Math.PI / 2;
  elbow.position.set(-6.322, y0 + 0.98, railZ);
  g.add(elbow);

  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.304, y0 + 0.98, railZ),
    new THREE.Vector3(-6.27, y0 + 0.8, railZ + 0.03),
    new THREE.Vector3(-6.25, y0 + 0.72, railZ + 0.015),
    new THREE.Vector3(-6.245, y0 + 0.92, railZ - 0.01),
    new THREE.Vector3(-6.275, y0 + 1.385, railZ),
  ]);
  const hoseMat = new THREE.MeshStandardMaterial({
    color: '#c9a359',
    metalness: 0.88,
    roughness: 0.34,
  });
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 28, 0.0085, 10, false), hoseMat));

  // === 7. FRAMELESS TEMPERED GLASS ENCLOSURE, CLAMPS, STABILIZER & EXTERIOR TOWEL BAR ===
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#cde9f5',
    transparent: true,
    opacity: 0.24,
    roughness: 0.04,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.45,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(new THREE.BoxGeometry(1.67, 2.275, 0.016), glassMat);
  glassPane.position.set(-5.515, y0 + 1.2225, 3.72);
  g.add(glassPane);

  // Subtle pale low-iron polished glass edge strips
  const glassEdgeMat = new THREE.MeshBasicMaterial({
    color: '#9ad0cb',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const topEdge = new THREE.Mesh(new THREE.BoxGeometry(1.67, 0.009, 0.016), glassEdgeMat);
  topEdge.position.set(-5.515, y0 + 2.362, 3.72);
  g.add(topEdge);
  const eastEdge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 2.275, 0.016), glassEdgeMat);
  eastEdge.position.set(-4.68, y0 + 1.2225, 3.72);
  g.add(eastEdge);

  colliders.push({
    minX: -6.36,
    maxX: -4.66,
    minY: y0,
    maxY: y0 + 2.4,
    minZ: 3.66,
    maxZ: 3.78,
    active: true,
    surface: 'marble',
  });

  // 4 heavy brushed-brass glass mounting U-clamps
  const clampWallGeo = new RoundedBoxGeometry(0.055, 0.075, 0.048, 2, 0.008);
  for (const cy of [y0 + 0.45, y0 + 1.98]) {
    const c = new THREE.Mesh(clampWallGeo, brushedBrass);
    c.position.set(-6.322, cy, 3.72);
    g.add(c);
  }
  const clampCurbGeo = new RoundedBoxGeometry(0.075, 0.055, 0.048, 2, 0.008);
  for (const cx of [-6.05, -4.96]) {
    const c = new THREE.Mesh(clampCurbGeo, brushedBrass);
    c.position.set(cx, y0 + 0.105, 3.72);
    g.add(c);
  }

  // Diagonal brushed-brass top stabilizing support bar
  const stabStart = new THREE.Vector3(-4.75, y0 + 2.365, 3.72);
  const stabEnd = new THREE.Vector3(-6.345, y0 + 2.365, 4.34);
  const stabVec = stabEnd.clone().sub(stabStart);
  const stabBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, stabVec.length(), 10),
    brushedBrass
  );
  stabBar.position.copy(stabStart).addScaledVector(stabVec, 0.5);
  stabBar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stabVec.clone().normalize());
  g.add(stabBar);

  const stabClip = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.042, 0.048, 2, 0.006), brushedBrass);
  stabClip.position.copy(stabStart);
  g.add(stabClip);
  const stabFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.018, 16), brushedBrass);
  stabFlange.rotation.z = Math.PI / 2;
  stabFlange.position.copy(stabEnd);
  g.add(stabFlange);

  // Exterior brushed-brass towel bar on North face of glass + draped hotel bath towel
  const tBar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.82, 12), brushedBrass);
  tBar.rotation.z = Math.PI / 2;
  tBar.position.set(-5.47, y0 + 1.12, 3.63);
  g.add(tBar);
  for (const tx of [-5.88, -5.06]) {
    const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.088, 12), brushedBrass);
    standoff.rotation.x = Math.PI / 2;
    standoff.position.set(tx, y0 + 1.12, 3.672);
    g.add(standoff);
  }
  const towelFold = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.46, 16), towelMat);
  towelFold.rotation.z = Math.PI / 2;
  towelFold.position.set(-5.47, y0 + 1.125, 3.628);
  g.add(towelFold);
  const towelFront = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.4, 0.024, 3, 0.01), towelMat);
  towelFront.position.set(-5.47, y0 + 0.92, 3.602);
  g.add(towelFront);
  const towelBack = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.36, 0.022, 3, 0.01), towelMat);
  towelBack.position.set(-5.47, y0 + 0.94, 3.652);
  g.add(towelBack);

  // === 8. OVERHEAD WATERPROOF CANOPY LIGHT & EXTERIOR BATH MAT ===
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 10, 24), brushedBrass);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(-5.58, y0 + 4.62, 4.5);
  g.add(bezel);
  const diffuser = new THREE.Mesh(
    new THREE.CircleGeometry(0.115, 24),
    new THREE.MeshBasicMaterial({ color: '#fff3da' })
  );
  diffuser.rotation.x = Math.PI / 2;
  diffuser.position.set(-5.58, y0 + 4.618, 4.5);
  g.add(diffuser);

  const ceilingLight = new THREE.PointLight('#fff0d8', 5.2, 6.2, 1.5);
  ceilingLight.position.set(-5.52, y0 + 4.2, 4.46);
  g.add(ceilingLight);

  // Plush woven cream cotton bath mat outside East threshold curb
  const bathMat = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.02, 0.86, 3, 0.008), towelMat);
  bathMat.position.set(-4.2, y0 + 0.011, 4.5);
  bathMat.receiveShadow = true;
  g.add(bathMat);
  const matBorderMat = new THREE.MeshStandardMaterial({ color: '#dfd8ca', roughness: 0.92 });
  const matBorder = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.023, 0.74, 2, 0.006), matBorderMat);
  matBorder.position.set(-4.2, y0 + 0.011, 4.5);
  g.add(matBorder);

  // === 9. INTERACTIVE WATER STREAMS, DRAIN RIPPLES & RISING STEAM ===
  const waterGroup = new THREE.Group();
  waterGroup.visible = false;
  g.add(waterGroup);

  const dropGeo = new THREE.CylinderGeometry(0.0036, 0.0054, 0.34, 6);
  const waterMat = new THREE.MeshBasicMaterial({
    color: '#9fd8ff',
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });

  interface WaterDrop {
    mesh: THREE.Mesh;
    bx: number;
    bz: number;
    dirX: number;
    dirZ: number;
    phase: number;
    speed: number;
  }
  const drops: WaterDrop[] = [];
  for (let i = 0; i < 44; i++) {
    const [jx, jz] = jetPositions[i % jetPositions.length];
    const drop = new THREE.Mesh(dropGeo, waterMat);
    const dx = (jx - headX) * 0.45;
    const dz = (jz - headZ) * 0.45;
    waterGroup.add(drop);
    drops.push({
      mesh: drop,
      bx: jx,
      bz: jz,
      dirX: dx,
      dirZ: dz,
      phase: (i * 0.27) % 1,
      speed: 2.3 + (i % 5) * 0.28,
    });
  }

  // Rising warm translucent steam sprites
  const steamTex = createSteamPuffTexture();
  interface SteamPuff {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    bx: number;
    bz: number;
    phase: number;
    speed: number;
  }
  const steamPuffs: SteamPuff[] = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: steamTex,
      color: '#e8f3ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    g.add(sprite);
    steamPuffs.push({
      sprite,
      mat,
      bx: -5.56 + Math.sin(i * 1.9) * 0.48,
      bz: 4.5 + Math.cos(i * 2.3) * 0.42,
      phase: i / 12,
      speed: 0.16 + (i % 3) * 0.04,
    });
  }

  let running = false;
  let flow = 0;

  const setRunning = (on: boolean) => {
    running = on;
  };

  interactables.push({
    id: 'suite-shower-valve',
    label: () => (running ? 'Turn Off Rain Shower' : 'Turn On Luxury Rain Shower'),
    position: new THREE.Vector3(-6.1, y0 + 1.25, 4.5),
    radius: 2.65,
    onInteract: () => {
      running = !running;
      sound.playSwitch();
      if (running) {
        onShowToast('Meridian Rain Shower', 'Warm rainfall pouring from the brushed-brass canopy. Steam fills the glass enclosure.');
      }
    },
  });

  const update = (dt: number, elapsed: number, playerPos: THREE.Vector3) => {
    const targetFlow = running ? 1 : 0;
    flow = THREE.MathUtils.lerp(flow, targetFlow, Math.min(1, dt * 4.5));

    // Rotate temperature lever smoothly in the Y-Z plane around X
    leverPivot.rotation.x = flow * 0.68;

    // Shower pan gleams wetter when running
    mosaicPanMat.roughness = THREE.MathUtils.lerp(0.32, 0.08, flow);

    // Falling water streams
    waterGroup.visible = flow > 0.02;
    waterMat.opacity = flow * 0.68;
    if (waterGroup.visible) {
      const topY = y0 + 2.19;
      const botY = y0 + 0.06;
      const span = topY - botY;
      for (const d of drops) {
        const t = (d.phase + elapsed * d.speed) % 1;
        d.mesh.position.set(d.bx + d.dirX * t, topY - t * span, d.bz + d.dirZ * t);
      }
    }

    // Expanding drain splash ripples
    for (let i = 0; i < ripples.length; i++) {
      const rt = (elapsed * 0.9 + i * 0.5) % 1;
      const s = 1 + rt * 3.1;
      ripples[i].scale.set(s, s, 1);
      rippleMats[i].opacity = flow * Math.sin(rt * Math.PI) * 0.58;
    }

    // Rising steam wisps
    for (let i = 0; i < steamPuffs.length; i++) {
      const st = steamPuffs[i];
      const lt = (st.phase + elapsed * st.speed) % 1;
      st.sprite.position.set(
        st.bx + Math.sin(elapsed * 0.6 + i) * 0.14,
        y0 + 0.6 + lt * 2.4,
        st.bz + Math.cos(elapsed * 0.5 + i * 1.4) * 0.12
      );
      const scale = 0.72 + lt * 1.25;
      st.sprite.scale.set(scale, scale, 1);
      st.mat.opacity = flow * Math.sin(lt * Math.PI) * 0.36;
    }

    const distToShower = Math.hypot(playerPos.x + 5.58, playerPos.y - (y0 + 1.0), playerPos.z - 4.5);
    sound.updateShower(running && flow > 0.05, distToShower);
  };

  return { colliders, interactables, setRunning, update };
}
