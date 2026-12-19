import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createGlowSpriteTexture } from './textures';

/**
 * Shared procedural textures, architectural trim, and rounded 3D prop builders
 * used to finish all 8 walk-in downtown shops in Aurelia City.
 */

const texCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export interface ShopTrimConfig {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  openFace: 'north' | 'south' | 'east' | 'west';
  doorCenter: number;
  trimColor: string;
  accentColor: string;
  lightColor: string;
  matColor: string;
  shopHeight: number;
}

/**
 * Adds interior baseboards, upper crown molding, doorway welcome mat,
 * hanging brass pendant lamps, and subtle corner potted plants.
 */
export function addShopArchitecturalTrim(group: THREE.Group, cfg: ShopTrimConfig): void {
  const { minX, maxX, minZ, maxZ, openFace, doorCenter, shopHeight } = cfg;
  const trimMat = new THREE.MeshStandardMaterial({ color: cfg.trimColor, roughness: 0.45, metalness: 0.25 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d8b062', metalness: 0.85, roughness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: cfg.lightColor });
  const glowTex = createGlowSpriteTexture();

  const t = 0.24;
  const addRail = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), trimMat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    group.add(m);
  };

  // Baseboards (0.04..0.18) & crown molding (H-0.30..H-0.16) on 3 solid walls
  if (openFace !== 'north') {
    addRail(minX + t, maxX - t, 0.04, 0.18, minZ + t, minZ + t + 0.06);
    addRail(minX + t, maxX - t, shopHeight - 0.30, shopHeight - 0.16, minZ + t, minZ + t + 0.08);
  }
  if (openFace !== 'south') {
    addRail(minX + t, maxX - t, 0.04, 0.18, maxZ - t - 0.06, maxZ - t);
    addRail(minX + t, maxX - t, shopHeight - 0.30, shopHeight - 0.16, maxZ - t - 0.08, maxZ - t);
  }
  if (openFace !== 'west') {
    addRail(minX + t, minX + t + 0.06, 0.04, 0.18, minZ + t, maxZ - t);
    addRail(minX + t, minX + t + 0.08, shopHeight - 0.30, shopHeight - 0.16, minZ + t, maxZ - t);
  }
  if (openFace !== 'east') {
    addRail(maxX - t - 0.06, maxX - t, 0.04, 0.18, minZ + t, maxZ - t);
    addRail(maxX - t - 0.08, maxX - t, shopHeight - 0.30, shopHeight - 0.16, minZ + t, maxZ - t);
  }

  // Welcome Mat right inside the automatic sliding glass doorway
  const matMat = new THREE.MeshStandardMaterial({ color: cfg.matColor, roughness: 0.94 });
  const matMesh = new THREE.Mesh(
    new RoundedBoxGeometry(openFace === 'north' || openFace === 'south' ? 3.2 : 1.4, 0.025, openFace === 'north' || openFace === 'south' ? 1.4 : 3.2, 2, 0.008),
    matMat
  );
  if (openFace === 'north') matMesh.position.set(doorCenter, 0.052, minZ + 1.15);
  else if (openFace === 'south') matMesh.position.set(doorCenter, 0.052, maxZ - 1.15);
  else if (openFace === 'west') matMesh.position.set(minX + 1.15, 0.052, doorCenter);
  else matMesh.position.set(maxX - 1.15, 0.052, doorCenter);
  group.add(matMesh);

  // Two Hanging Pendant Lamps along the shop centerline
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const pts: [number, number][] =
    maxX - minX > maxZ - minZ
      ? [
          [cx - 3.6, cz],
          [cx + 3.6, cz],
        ]
      : [
          [cx, cz - 3.6],
          [cx, cz + 3.6],
        ];
  for (const [lx, lz] of pts) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 6), brassMat);
    cord.position.set(lx, shopHeight - 0.62, lz);
    group.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 16, 1, true), trimMat);
    shade.position.set(lx, shopHeight - 1.08, lz);
    shade.material.side = THREE.DoubleSide;
    group.add(shade);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.015, 6, 20), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(lx, shopHeight - 1.19, lz);
    group.add(rim);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bulbMat);
    bulb.position.set(lx, shopHeight - 1.14, lz);
    group.add(bulb);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: cfg.lightColor,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    halo.position.set(lx, shopHeight - 1.16, lz);
    halo.scale.set(1.6, 1.6, 1);
    group.add(halo);
  }
}

/** Crisp readable menu board texture with aligned titles and prices */
export function createMenuBoardTexture(
  title: string,
  items: [string, string][],
  bg: string,
  fg: string,
  accent: string
): THREE.CanvasTexture {
  const key = `menu:${title}:${bg}:${items.length}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = accent;
  ctx.font = '800 28px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 52);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 66);
  ctx.lineTo(468, 66);
  ctx.stroke();

  const rowStep = Math.min(34, 160 / Math.max(1, items.length));
  items.forEach(([name, price], i) => {
    const y = 98 + i * rowStep;
    ctx.fillStyle = fg;
    ctx.font = '600 20px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(name, 38, y);

    ctx.fillStyle = accent;
    ctx.font = '700 20px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(price, 474, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** Detailed multi-colored vertical book spine shelf texture */
export function createBookSpineRowTexture(seed = 0): THREE.CanvasTexture {
  const key = `books:${seed}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#211610';
  ctx.fillRect(0, 0, 512, 128);

  const palette = ['#8f2d38', '#2a4d72', '#c28d38', '#286146', '#613c75', '#ba5832', '#d8cdb8', '#3c485e'];
  let x = 2;
  let i = seed * 17;
  while (x < 508) {
    const bw = 12 + ((i * 7 + 3) % 14);
    const bh = 86 + ((i * 11) % 34);
    const col = palette[i % palette.length];
    ctx.fillStyle = col;
    ctx.fillRect(x, 126 - bh, bw - 2, bh);

    // Gold stamped title bands on spine
    ctx.fillStyle = i % 3 === 0 ? 'rgba(240, 200, 110, 0.72)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 2, 126 - bh + 12, bw - 6, 4);
    ctx.fillRect(x + 2, 126 - bh + 20, bw - 6, 2);
    if (i % 2 === 0) {
      ctx.fillRect(x + 2, 110, bw - 6, 3);
    }

    x += bw;
    i++;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** Authentic retro pixel-art arcade cabinet screen textures */
export function createArcadeScreenTexture(variant: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const key = `arcade:${variant}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 192);
  ctx.fillStyle = '#09061a';
  ctx.fillRect(0, 0, 256, 192);

  if (variant === 0) {
    // NEON DRIFT outrun highway
    const sky = ctx.createLinearGradient(0, 0, 0, 100);
    sky.addColorStop(0, '#140836');
    sky.addColorStop(1, '#c42e8a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 100);
    ctx.fillStyle = '#ffd257';
    ctx.beginPath();
    ctx.arc(128, 78, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#140d2e';
    ctx.fillRect(0, 100, 256, 92);
    ctx.fillStyle = '#2d234d';
    ctx.beginPath();
    ctx.moveTo(108, 100);
    ctx.lineTo(148, 100);
    ctx.lineTo(240, 192);
    ctx.lineTo(16, 192);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ff63c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(108, 100);
    ctx.lineTo(16, 192);
    ctx.moveTo(148, 100);
    ctx.lineTo(240, 192);
    ctx.stroke();
    ctx.fillStyle = '#5ef2ff';
    ctx.fillRect(108, 152, 40, 18);
    ctx.fillStyle = '#ff425e';
    ctx.fillRect(110, 158, 10, 6);
    ctx.fillRect(136, 158, 10, 6);
  } else if (variant === 1) {
    // STAR BLASTER space shooter
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#6cf5ff' : '#ffffff';
      ctx.fillRect((i * 53) % 256, (i * 41) % 192, 2, 2);
    }
    ctx.fillStyle = '#ff5ec4';
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 6; col++) {
        ctx.fillRect(42 + col * 30, 28 + r * 24, 18, 12);
      }
    }
    ctx.fillStyle = '#70ff8b';
    ctx.beginPath();
    ctx.moveTo(128, 148);
    ctx.lineTo(144, 174);
    ctx.lineTo(112, 174);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe56b';
    ctx.fillRect(126, 98, 4, 42);
  } else if (variant === 2) {
    // MAZE CHASER
    ctx.strokeStyle = '#3c6bff';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 22, 220, 148);
    ctx.strokeRect(52, 52, 60, 32);
    ctx.strokeRect(144, 52, 60, 32);
    ctx.strokeRect(52, 112, 152, 30);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(82, 98, 10, 0.4, Math.PI * 2 - 0.4);
    ctx.lineTo(82, 98);
    ctx.fill();
    ctx.fillStyle = '#ff5c8a';
    ctx.beginPath();
    ctx.arc(178, 98, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let dx = 104; dx <= 156; dx += 14) {
      ctx.fillRect(dx, 96, 4, 4);
    }
  } else {
    // CYBER FIGHTER
    ctx.fillStyle = '#1c1238';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#ffcf4d';
    ctx.fillRect(18, 18, 90, 14);
    ctx.fillRect(148, 18, 90, 14);
    ctx.fillStyle = '#5ef2ff';
    ctx.fillRect(62, 82, 34, 78);
    ctx.fillStyle = '#ff5ec4';
    ctx.fillRect(160, 82, 34, 78);
    ctx.fillStyle = '#70ff8b';
    ctx.fillRect(96, 104, 62, 12);
    ctx.fillStyle = '#332459';
    ctx.fillRect(0, 160, 256, 32);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '800 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS START • FREE PLAY', 128, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** 3 atmospheric widescreen cinema movie frame textures */
export function createMovieStillTexture(reelIdx: 0 | 1 | 2): THREE.CanvasTexture {
  const key = `movie:${reelIdx}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (reelIdx === 0) {
    // Midnight Over Aurelia
    grad.addColorStop(0, '#0f1b38');
    grad.addColorStop(0.55, '#3b2c5c');
    grad.addColorStop(1, '#e89d6b');
  } else if (reelIdx === 1) {
    // Harbor Noir
    grad.addColorStop(0, '#0b141c');
    grad.addColorStop(0.6, '#1e3845');
    grad.addColorStop(1, '#6f8b96');
  } else {
    // Neon Horizon 2099
    grad.addColorStop(0, '#180c2e');
    grad.addColorStop(0.5, '#6b1d6b');
    grad.addColorStop(1, '#26d0ce');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Moon / Sun disk
  ctx.fillStyle = reelIdx === 2 ? '#ff63c8' : '#ffe9b8';
  ctx.beginPath();
  ctx.arc(reelIdx === 1 ? 140 : 256, 128, 52, 0, Math.PI * 2);
  ctx.fill();

  // Skyline silhouette
  ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
  [44, 78, 120, 62, 146, 98, 72, 134, 88, 56].forEach((h, i) => {
    ctx.fillRect(i * 52, 224 - h, 46, h + 32);
  });

  // Letterbox cinematic bars & title
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillRect(0, 234, 512, 22);
  ctx.fillStyle = '#fff5dd';
  ctx.font = '800 22px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const titles = ['MIDNIGHT OVER AURELIA', 'HARBOR NOIR (1954)', 'NEON HORIZON 2099'];
  ctx.fillText(titles[reelIdx], 256, 204);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** Framed poster / album art / fashion lookbook print */
export function createPosterTexture(
  title: string,
  sub: string,
  bg: string,
  accent: string
): THREE.CanvasTexture {
  const key = `poster:${title}:${bg}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 360);
  const grad = ctx.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#12151e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 360);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 232, 336);

  // Stylized graphic sun/circle motif
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(128, 152, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bg;
  ctx.fillRect(58, 178, 140, 36);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 26px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 272);
  ctx.fillStyle = accent;
  ctx.font = '600 14px -apple-system, sans-serif';
  ctx.fillText(sub, 128, 302);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** Rounded countertop POS cash register with angled screen & card terminal */
export function createCashRegister(): THREE.Group {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.35, metalness: 0.3 });
  const screenMat = new THREE.MeshBasicMaterial({ color: '#6cc5ff' });

  const base = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.14, 0.42, 2, 0.02), dark);
  base.position.y = 0.07;
  g.add(base);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), dark);
  stand.position.set(0, 0.22, -0.06);
  g.add(stand);
  const monitor = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.24, 0.04, 2, 0.01), dark);
  monitor.position.set(0, 0.36, -0.02);
  monitor.rotation.x = -0.25;
  g.add(monitor);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.18), screenMat);
  display.position.set(0, 0.36, 0.004);
  display.rotation.x = -0.25;
  g.add(display);
  const cardPad = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.04, 0.18, 2, 0.01), dark);
  cardPad.position.set(0.28, 0.06, 0.08);
  cardPad.rotation.x = 0.25;
  g.add(cardPad);
  return g;
}

/** Sculpted cafe bistro chair with 4 tapered legs, rounded seat, and curved backrest */
export function createBistroChair(woodMat: THREE.Material, seatMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.026, 0.02, 0.44, 8);
  for (const lx of [-0.18, 0.18]) {
    for (const lz of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, 0.22, lz);
      g.add(leg);
    }
  }
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.07, 0.44, 3, 0.025), seatMat);
  seat.position.set(0, 0.46, 0);
  g.add(seat);
  for (const sx of [-0.18, 0.18]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.42, 8), woodMat);
    post.position.set(sx, 0.68, -0.18);
    post.rotation.x = -0.12;
    g.add(post);
  }
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.22, 0.06, 3, 0.022), seatMat);
  back.position.set(0, 0.80, -0.21);
  back.rotation.x = -0.14;
  g.add(back);
  return g;
}

/** Plush rounded cinema seat with velvet cushions, armrests & cupholder */
export function createTheaterSeat(velvetMat: THREE.Material, woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.26, 0.62, 3, 0.04), woodMat);
  base.position.set(0, 0.13, 0);
  g.add(base);
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.18, 0.66, 4, 0.06), velvetMat);
  cushion.position.set(0, 0.36, 0.04);
  g.add(cushion);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.72, 0.18, 4, 0.06), velvetMat);
  back.position.set(0, 0.74, -0.26);
  back.rotation.x = -0.15;
  g.add(back);
  for (const ax of [-0.42, 0.42]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.26, 0.62, 3, 0.04), woodMat);
    arm.position.set(ax, 0.48, 0.02);
    g.add(arm);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12),
      new THREE.MeshStandardMaterial({ color: '#11141c', roughness: 0.4 })
    );
    cup.position.set(ax, 0.62, 0.22);
    g.add(cup);
  }
  return g;
}

/** Sculpted boutique dress-form mannequin on brass tripod pedestal */
export function createDressMannequin(topHex: string, skirtHex: string, standMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.85, 10), standMat);
  pole.position.y = 0.42;
  g.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 18), standMat);
  base.position.y = 0.02;
  g.add(base);

  const skirtMat = new THREE.MeshStandardMaterial({ color: skirtHex, roughness: 0.75 });
  const topMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.65 });
  const formMat = new THREE.MeshStandardMaterial({ color: '#e6dccb', roughness: 0.6 });

  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.36, 16), skirtMat);
  hips.position.y = 0.94;
  g.add(hips);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.24, 16), topMat);
  waist.position.y = 1.22;
  g.add(waist);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), topMat);
  chest.scale.set(1.06, 0.82, 0.76);
  chest.position.y = 1.38;
  g.add(chest);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 0.14, 10), formMat);
  neck.position.y = 1.54;
  g.add(neck);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), standMat);
  finial.position.y = 1.63;
  g.add(finial);
  return g;
}

/** Rounded ceramic potted tropical plant for shop corners */
export function createIndoorPlant(scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const potMat = new THREE.MeshStandardMaterial({ color: '#efe8dc', roughness: 0.35 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2f7041', roughness: 0.78 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 16), potMat);
  pot.position.y = 0.21;
  g.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 14), soilMat);
  soil.position.y = 0.41;
  g.add(soil);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.48, 6), leafMat);
    stem.position.set(Math.cos(a) * 0.08, 0.62, Math.sin(a) * 0.08);
    stem.rotation.z = -Math.cos(a) * 0.4;
    stem.rotation.x = Math.sin(a) * 0.4;
    g.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), leafMat);
    leaf.scale.set(1.5, 0.18, 0.72);
    leaf.position.set(Math.cos(a) * 0.22, 0.84 + (i % 2) * 0.12, Math.sin(a) * 0.22);
    leaf.rotation.y = -a;
    leaf.rotation.z = -0.35;
    g.add(leaf);
  }
  return g;
}
