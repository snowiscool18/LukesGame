import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable } from './types';
import { SoundEngine } from './audio';

export interface SuiteBathroomResult {
  colliders: AABBCollider[];
  interactables: Interactable[];
  setFaucetRunning: (on: boolean) => void;
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function createCalacattaSlabTexture(repX = 1, repY = 1): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);
  ctx.fillStyle = '#f3eee5';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#d8d8d8';
  bctx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 16; i++) {
    const isGold = i % 5 === 0;
    ctx.strokeStyle = isGold
      ? `rgba(196, 166, 108, ${0.14 + rand() * 0.14})`
      : `rgba(128, 134, 144, ${0.1 + rand() * 0.2})`;
    ctx.lineWidth = isGold ? 1.5 + rand() * 1.4 : 1.5 + rand() * 4.5;
    ctx.beginPath();
    const x0 = -30 + rand() * size * 0.4;
    const y0 = rand() * size;
    const cx1 = size * (0.2 + rand() * 0.35);
    const cy1 = rand() * size;
    const cx2 = size * (0.55 + rand() * 0.35);
    const cy2 = rand() * size;
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(cx1, cy1, cx2, cy2, size + 30, rand() * size);
    ctx.stroke();

    bctx.strokeStyle = 'rgba(110,110,110,0.22)';
    bctx.lineWidth = ctx.lineWidth * 0.8;
    bctx.beginPath();
    bctx.moveTo(x0, y0);
    bctx.bezierCurveTo(cx1, cy1, cx2, cy2, size + 30, y0);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repX, repY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repX, repY);
  bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

function createBotanicalWallPrintTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(384, 480);
  // Warm linen mat
  ctx.fillStyle = '#f3eee2';
  ctx.fillRect(0, 0, 384, 480);
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(36, 44, 312, 392);
  ctx.strokeStyle = '#c4baa8';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 44, 312, 392);

  // Soft sage minimalist stem & olive/eucalyptus leaves
  ctx.strokeStyle = '#3b5241';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(192, 396);
  ctx.bezierCurveTo(180, 290, 214, 196, 186, 98);
  ctx.stroke();

  const leaves: [number, number, number, number, number][] = [
    [152, 326, 36, 18, -0.55],
    [228, 304, 38, 18, 0.52],
    [146, 260, 42, 20, -0.48],
    [238, 238, 40, 19, 0.45],
    [154, 194, 36, 17, -0.6],
    [228, 174, 36, 17, 0.58],
    [164, 134, 28, 14, -0.5],
    [214, 126, 28, 14, 0.5],
    [186, 94, 18, 32, -0.08],
  ];
  for (const [lx, ly, rx, ry, rot] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = rx > 32 ? '#617d67' : '#739178';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 240, 230, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.7, 0);
    ctx.lineTo(rx * 0.7, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#4c463d';
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EUCALYPTUS • SUITE 204', 192, 418);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMiniBottleLabelTexture(title: string, bandHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#ede4d2';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = bandHex;
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 110, 256, 18);
  ctx.strokeStyle = '#a4813d';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 26, 236, 76);
  ctx.fillStyle = '#33291e';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MERIDIAN SPA', 128, 52);
  ctx.fillStyle = '#14110e';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title, 128, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildLuxurySuiteBathroom(
  parent: THREE.Group,
  y0: number,
  sound: SoundEngine,
  onShowToast: (speaker: string, text: string) => void
): SuiteBathroomResult {
  const g = new THREE.Group();
  parent.add(g);

  const colliders: AABBCollider[] = [];
  const interactables: Interactable[] = [];

  const addCol = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) => {
    colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface: 'marble' });
  };

  // === MATERIALS ===
  const marbleTex = createCalacattaSlabTexture(1.6, 1.0);
  const marbleMat = new THREE.MeshPhysicalMaterial({
    map: marbleTex.map,
    bumpMap: marbleTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.14,
    clearcoat: 0.82,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.25,
  });
  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: '#fafaf7',
    roughness: 0.1,
    clearcoat: 0.96,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.3,
  });
  const walnutMat = new THREE.MeshPhysicalMaterial({
    color: '#6b472d',
    roughness: 0.36,
    clearcoat: 0.3,
    clearcoatRoughness: 0.24,
  });
  const darkWalnutMat = new THREE.MeshPhysicalMaterial({
    color: '#462c1c',
    roughness: 0.34,
    clearcoat: 0.32,
  });
  const brushedBrass = new THREE.MeshStandardMaterial({
    color: '#d8ad56',
    metalness: 0.92,
    roughness: 0.2,
    envMapIntensity: 1.5,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#dce3eb',
    metalness: 0.94,
    roughness: 0.16,
    envMapIntensity: 1.45,
  });
  const towelMat = new THREE.MeshStandardMaterial({
    color: '#f8f6f2',
    roughness: 0.94,
  });
  const sconceGlassMat = new THREE.MeshStandardMaterial({
    color: '#fff4da',
    emissive: new THREE.Color('#ffd38a'),
    emissiveIntensity: 0.88,
    roughness: 0.34,
  });
  const waterDiscMat = new THREE.MeshPhysicalMaterial({
    color: '#6ec4dc',
    transparent: true,
    opacity: 0.85,
    roughness: 0.04,
    clearcoat: 1.0,
  });

  // =========================================================================
  // A) SCULPTED LUXURY PORCELAIN TOILET & ALCOVE (X = -4.42, Z = 1.08, +Z)
  // =========================================================================
  const toilet = new THREE.Group();
  toilet.position.set(-4.42, y0, 0.76);
  g.add(toilet);

  // Subtle floor sealant gasket matching porcelain cleanly
  const gasket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.188, 0.194, 0.014, 24),
    new THREE.MeshStandardMaterial({ color: '#f0ede7', roughness: 0.45 })
  );
  gasket.scale.set(0.88, 1, 1.32);
  gasket.position.set(0, 0.007, 0.36);
  toilet.add(gasket);

  // Curved skirted 1-piece porcelain pedestal base (vertical lower skirt avoids dark floor normal edge)
  const baseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.182, 0.0),
      new THREE.Vector2(0.186, 0.04),
      new THREE.Vector2(0.19, 0.14),
      new THREE.Vector2(0.182, 0.28),
      new THREE.Vector2(0.205, 0.37),
      new THREE.Vector2(0.21, 0.395),
      new THREE.Vector2(0.16, 0.395),
      new THREE.Vector2(0.125, 0.28),
      new THREE.Vector2(0.01, 0.24),
    ],
    28
  );
  const baseMesh = new THREE.Mesh(baseGeo, porcelainMat);
  baseMesh.scale.set(0.88, 1, 1.24);
  baseMesh.position.set(0, 0, 0.38);
  toilet.add(baseMesh);

  // Solid rear skirt connector joining pedestal cleanly to cistern tank
  const rearSkirt = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.39, 0.28, 3, 0.05), porcelainMat);
  rearSkirt.position.set(0, 0.195, 0.16);
  toilet.add(rearSkirt);

  // Contoured oval porcelain bowl rim & glossy seat ring
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 12, 28), porcelainMat);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.89, 1.22, 1);
  rim.position.set(0, 0.396, 0.38);
  toilet.add(rim);

  const seatRing = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.022, 12, 28), porcelainMat);
  seatRing.rotation.x = Math.PI / 2;
  seatRing.scale.set(0.9, 1.2, 1);
  seatRing.position.set(0, 0.422, 0.38);
  toilet.add(seatRing);

  // Shimmering bowl water disc + animated flush swirl ring
  const bowlWater = new THREE.Mesh(new THREE.CircleGeometry(0.145, 24), waterDiscMat);
  bowlWater.rotation.x = -Math.PI / 2;
  bowlWater.scale.set(0.85, 1.15, 1);
  bowlWater.position.set(0, 0.29, 0.38);
  toilet.add(bowlWater);

  const flushSwirlMat = new THREE.MeshBasicMaterial({
    color: '#e6f7ff',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const flushSwirl = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.11, 24), flushSwirlMat);
  flushSwirl.rotation.x = -Math.PI / 2;
  flushSwirl.position.set(0, 0.298, 0.38);
  toilet.add(flushSwirl);

  // Dual brushed-brass rear hinge brackets
  for (const hx of [-0.085, 0.085]) {
    const hinge = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.028, 0.04, 2, 0.008), brushedBrass);
    hinge.position.set(hx, 0.425, 0.185);
    toilet.add(hinge);
  }

  // Sculpted upright oval porcelain lid leaning gently against cistern tank
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.024, 26), porcelainMat);
  lid.scale.set(0.92, 1, 1.22);
  lid.rotation.x = Math.PI / 2 - 0.13;
  lid.position.set(0, 0.655, 0.2);
  toilet.add(lid);

  // Sculpted cistern tank & beveled overhanging porcelain lid (back at world Z = 0.745, clear of baseboard!)
  const tank = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.38, 0.19, 4, 0.045), porcelainMat);
  tank.position.set(0, 0.59, 0.08);
  toilet.add(tank);

  const tankLid = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.042, 0.22, 3, 0.016), porcelainMat);
  tankLid.position.set(0, 0.79, 0.08);
  toilet.add(tankLid);

  // Curved brushed-brass side flush lever (dips cleanly when flushed!)
  const flushLeverPivot = new THREE.Group();
  flushLeverPivot.position.set(-0.215, 0.71, 0.105);
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.02, 14), brushedBrass);
  fBase.rotation.z = Math.PI / 2;
  flushLeverPivot.add(fBase);
  const fArm = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.018, 0.082, 2, 0.006), brushedBrass);
  fArm.position.set(-0.018, 0, 0.032);
  flushLeverPivot.add(fArm);
  toilet.add(flushLeverPivot);

  // Chrome wall water-supply shutoff valve & curved braided supply hose
  const supplyValve = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.04, 14), chromeMat);
  supplyValve.rotation.x = Math.PI / 2;
  supplyValve.position.set(-0.22, 0.2, -0.055);
  toilet.add(supplyValve);
  const supplyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.2, -0.035),
    new THREE.Vector3(-0.22, 0.28, 0.03),
    new THREE.Vector3(-0.18, 0.36, 0.06),
    new THREE.Vector3(-0.14, 0.42, 0.075),
  ]);
  toilet.add(new THREE.Mesh(new THREE.TubeGeometry(supplyCurve, 14, 0.007, 8, false), chromeMat));

  addCol(-4.68, -4.16, y0, y0 + 0.84, 0.7, 1.48);

  let flushTimer = 0;
  interactables.push({
    id: 'suite-toilet-flush',
    label: () => 'Flush Luxury Toilet',
    position: new THREE.Vector3(-4.42, y0 + 0.72, 1.05),
    radius: 2.35,
    onInteract: () => {
      flushTimer = 2.2;
      sound.playToiletFlush();
      onShowToast('Grand Meridian Bath', 'Whisper-quiet vortex flush activated.');
    },
  });

  // Wall-mounted brushed-brass toilet paper holder on East wall (X = -3.64, Z = 1.24)
  const tpGroup = new THREE.Group();
  tpGroup.position.set(-3.64, y0 + 0.64, 1.24);
  g.add(tpGroup);
  const tpPlate = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.068, 0.068, 2, 0.014), brushedBrass);
  tpGroup.add(tpPlate);
  const tpArm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.095, 10), brushedBrass);
  tpArm.rotation.z = Math.PI / 2;
  tpArm.position.set(-0.045, 0, -0.01);
  tpGroup.add(tpArm);
  const tpBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.145, 10), brushedBrass);
  tpBar.rotation.x = Math.PI / 2;
  tpBar.position.set(-0.09, 0, 0.055);
  tpGroup.add(tpBar);
  const tpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.108, 20), towelMat);
  tpRoll.rotation.x = Math.PI / 2;
  tpRoll.position.set(-0.09, 0, 0.055);
  tpGroup.add(tpRoll);
  const tpCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: '#6b5a47', roughness: 0.9 })
  );
  tpCore.rotation.x = Math.PI / 2;
  tpCore.position.set(-0.09, 0, 0.055);
  tpGroup.add(tpCore);
  const tpTail = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.13, 0.106), towelMat);
  tpTail.position.set(-0.141, -0.065, 0.055);
  tpGroup.add(tpTail);

  // Floating walnut & marble over-toilet shelf (X = -4.42, y0 + 1.32, Z = 0.80)
  const shelf = new THREE.Group();
  shelf.position.set(-4.42, y0 + 1.32, 0.78);
  g.add(shelf);
  const shelfWood = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.032, 0.18, 2, 0.008), walnutMat);
  shelf.add(shelfWood);
  const shelfTop = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.018, 0.18, 2, 0.006), marbleMat);
  shelfTop.position.y = 0.022;
  shelf.add(shelfTop);
  for (const bx of [-0.26, 0.26]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.12), brushedBrass);
    br.position.set(bx, -0.048, -0.02);
    shelf.add(br);
  }
  // 2 neatly stacked spare toilet paper rolls
  for (let i = 0; i < 2; i++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.104, 18), towelMat);
    roll.position.set(-0.23, 0.082 + i * 0.105, 0);
    shelf.add(roll);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.106, 12),
      new THREE.MeshStandardMaterial({ color: '#6b5a47', roughness: 0.9 })
    );
    core.position.set(-0.23, 0.082 + i * 0.105, 0);
    shelf.add(core);
  }
  // Ceramic reed diffuser with dark rattan sticks
  const diffBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.044, 0.095, 16),
    new THREE.MeshStandardMaterial({ color: '#dcd5c7', roughness: 0.5 })
  );
  diffBottle.position.set(0.04, 0.078, 0);
  shelf.add(diffBottle);
  const stickMat = new THREE.MeshStandardMaterial({ color: '#3b2b1d', roughness: 0.85 });
  for (const [angX, angZ] of [
    [0.24, 0.16],
    [-0.2, 0.22],
    [0.12, -0.25],
    [-0.18, -0.14],
  ]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.18, 6), stickMat);
    st.position.set(0.04, 0.15, 0);
    st.rotation.set(angX, 0, angZ);
    shelf.add(st);
  }
  // Mini potted eucalyptus sprig
  const miniPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.034, 0.076, 14),
    porcelainMat
  );
  miniPot.position.set(0.24, 0.068, 0);
  shelf.add(miniPot);
  const eucMat = new THREE.MeshStandardMaterial({ color: '#56785e', roughness: 0.65 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), eucMat);
    leaf.scale.set(1.2, 0.35, 0.8);
    leaf.position.set(0.24 + Math.cos(a) * 0.032, 0.13 + (i % 2) * 0.025, Math.sin(a) * 0.032);
    shelf.add(leaf);
  }

  // Framed minimalist botanical print above toilet shelf
  const artGroup = new THREE.Group();
  artGroup.position.set(-4.42, y0 + 2.02, 0.705);
  const artFrame = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.74, 0.028, 2, 0.008), brushedBrass);
  artGroup.add(artFrame);
  const artFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.68),
    new THREE.MeshStandardMaterial({ map: createBotanicalWallPrintTexture(), roughness: 0.62 })
  );
  artFace.position.z = 0.016;
  artGroup.add(artFace);
  g.add(artGroup);

  // Brushed-brass & porcelain toilet brush caddy in NE corner (-3.84, y0, 0.90)
  const brushCaddy = new THREE.Group();
  brushCaddy.position.set(-3.84, y0, 0.9);
  const bcBase = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.19, 18), porcelainMat);
  bcBase.position.y = 0.095;
  brushCaddy.add(bcBase);
  const bcRim = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.016, 18), brushedBrass);
  bcRim.position.y = 0.192;
  brushCaddy.add(bcRim);
  const bcStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 10), brushedBrass);
  bcStem.position.y = 0.29;
  brushCaddy.add(bcStem);
  g.add(brushCaddy);

  // Sleek cylindrical brushed-brass pedal trash bin (-5.18, y0, 0.94)
  const bin = new THREE.Group();
  bin.position.set(-5.18, y0, 0.94);
  const binBody = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.108, 0.3, 22), brushedBrass);
  binBody.position.y = 0.15;
  bin.add(binBody);
  const binLid = new THREE.Mesh(new THREE.SphereGeometry(0.114, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), brushedBrass);
  binLid.scale.set(1, 0.42, 1);
  binLid.position.y = 0.3;
  bin.add(binLid);
  const pedal = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.018, 0.05, 2, 0.005), darkWalnutMat);
  pedal.position.set(0, 0.018, 0.115);
  bin.add(pedal);
  g.add(bin);

  // Heated brushed-brass multi-bar towel warmer on solid East wall (Z ∈ [1.85, 2.65])
  const warmer = new THREE.Group();
  warmer.position.set(-3.64, y0 + 1.54, 2.25);
  g.add(warmer);
  for (const rz of [-0.32, 0.32]) {
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.94, 12), brushedBrass);
    riser.position.set(-0.075, 0, rz);
    warmer.add(riser);
    for (const sy of [-0.42, 0.42]) {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.078, 12), brushedBrass);
      mount.rotation.z = Math.PI / 2;
      mount.position.set(-0.036, sy, rz);
      warmer.add(mount);
    }
  }
  for (let i = 0; i < 5; i++) {
    const by = -0.34 + i * 0.17;
    const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.64, 12), brushedBrass);
    hBar.rotation.x = Math.PI / 2;
    hBar.position.set(-0.075, by, 0);
    warmer.add(hBar);
  }
  // Draped plush white towel on bar #3
  const wFold = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 16), towelMat);
  wFold.rotation.x = Math.PI / 2;
  wFold.position.set(-0.078, 0.008, 0);
  warmer.add(wFold);
  const wFront = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.36, 0.42, 3, 0.01), towelMat);
  wFront.position.set(-0.104, -0.175, 0);
  warmer.add(wFront);
  const wBack = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.31, 0.42, 3, 0.01), towelMat);
  wBack.position.set(-0.056, -0.15, 0);
  warmer.add(wBack);

  // =========================================================================
  // B) REBUILT FLOATING WALNUT VANITY & DETAILED SINK AREA (-5.95, y0, 2.15)
  // =========================================================================
  const vanity = new THREE.Group();
  vanity.position.set(-5.95, y0, 2.15);
  g.add(vanity);

  // Floating fluted walnut cabinet (y = 0.14 .. 0.85)
  const vCab = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.71, 1.66, 4, 0.035), walnutMat);
  vCab.position.y = 0.495;
  vanity.add(vCab);

  // Warm recessed under-vanity LED toe-kick glow strip
  const underLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.012, 1.54),
    new THREE.MeshBasicMaterial({ color: '#ffe3b0' })
  );
  underLed.position.set(0.24, 0.135, 0);
  vanity.add(underLed);

  // Exposed polished brass P-trap plumbing peeking underneath center
  const trapDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 12), brushedBrass);
  trapDrop.position.set(-0.06, 0.08, 0);
  vanity.add(trapDrop);
  const trapElbow = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.018, 10, 16, Math.PI), brushedBrass);
  trapElbow.rotation.z = Math.PI;
  trapElbow.position.set(-0.095, 0.05, 0);
  vanity.add(trapElbow);

  // 4 crisp beveled cabinet/drawer fronts + dark reveal seams + brushed-brass bar pulls
  const drawFronts: [number, number, number, number, number, number][] = [
    // [py, pz, h, zW, pullY, pullLen]
    [0.65, 0, 0.25, 0.72, 0.65, 0.24],
    [0.34, 0, 0.29, 0.72, 0.34, 0.24],
    [0.495, -0.58, 0.6, 0.39, 0.56, 0.14],
    [0.495, 0.58, 0.6, 0.39, 0.56, 0.14],
  ];
  for (const [py, pz, h, zw, pullY, pullLen] of drawFronts) {
    const face = new THREE.Mesh(new RoundedBoxGeometry(0.028, h, zw, 2, 0.008), darkWalnutMat);
    face.position.set(0.376, py, pz);
    vanity.add(face);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, pullLen, 10), brushedBrass);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.415, pullY, pz);
    vanity.add(bar);
    for (const off of [-pullLen * 0.4, pullLen * 0.4]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.028, 8), brushedBrass);
      stand.rotation.z = Math.PI / 2;
      stand.position.set(0.399, pullY, pz + off);
      vanity.add(stand);
    }
  }

  // Veined Calacatta marble countertop (top at y = 0.91) & matching tall backsplash
  const vTop = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.06, 1.72, 3, 0.022), marbleMat);
  vTop.position.y = 0.88;
  vTop.receiveShadow = true;
  vanity.add(vTop);

  const backsplash = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 1.72), marbleMat);
  backsplash.position.set(-0.395, 1.03, 0);
  vanity.add(backsplash);
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 1.72), brushedBrass);
  backTrim.position.set(-0.392, 1.155, 0);
  vanity.add(backTrim);

  // Sculpted porcelain vessel sink bowl + brass pop-up drain + animated running water
  const sinkBowl = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.18, 0),
        new THREE.Vector2(0.24, 0.09),
        new THREE.Vector2(0.25, 0.14),
        new THREE.Vector2(0.243, 0.151),
        new THREE.Vector2(0.227, 0.151),
        new THREE.Vector2(0.22, 0.14),
        new THREE.Vector2(0.16, 0.032),
        new THREE.Vector2(0.01, 0.032),
      ],
      28
    ),
    porcelainMat
  );
  sinkBowl.position.set(0.05, 0.91, 0);
  vanity.add(sinkBowl);

  // Recessed brushed-brass pop-up drain ring & cap inside bowl bottom
  const sinkDrainRing = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.032, 20), brushedBrass);
  sinkDrainRing.rotation.x = -Math.PI / 2;
  sinkDrainRing.position.set(0.05, 0.943, 0);
  vanity.add(sinkDrainRing);
  const sinkDrainCap = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 18), brushedBrass);
  sinkDrainCap.position.set(0.05, 0.946, 0);
  vanity.add(sinkDrainCap);

  // Animated basin water level & splash ripple
  const sinkFillMat = new THREE.MeshPhysicalMaterial({
    color: '#a8e2f4',
    transparent: true,
    opacity: 0,
    roughness: 0.04,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const sinkFill = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24), sinkFillMat);
  sinkFill.rotation.x = -Math.PI / 2;
  sinkFill.position.set(0.05, 0.955, 0);
  vanity.add(sinkFill);

  // Upgraded brushed-brass gooseneck faucet + deck escutcheon + Hot/Cold valve levers
  const faucetDeckRing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.016, 18), brushedBrass);
  faucetDeckRing.position.set(-0.24, 0.918, 0);
  vanity.add(faucetDeckRing);
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.92, 0),
    new THREE.Vector3(-0.24, 1.24, 0),
    new THREE.Vector3(-0.1, 1.32, 0),
    new THREE.Vector3(0.02, 1.21, 0),
  ]);
  vanity.add(new THREE.Mesh(new THREE.TubeGeometry(faucetCurve, 20, 0.016, 12, false), brushedBrass));
  const aerator = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.026, 14), brushedBrass);
  aerator.position.set(0.02, 1.198, 0);
  vanity.add(aerator);

  // Flanking Hot (red) & Cold (blue) brushed-brass lever valve handles
  const hotPivot = new THREE.Group();
  hotPivot.position.set(-0.24, 0.965, -0.165);
  const coldPivot = new THREE.Group();
  coldPivot.position.set(-0.24, 0.965, 0.165);
  for (const [pv, dotColor, zSign] of [
    [hotPivot, '#cf3434', -1],
    [coldPivot, '#2b76cf', 1],
  ] as [THREE.Group, string, number][]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.048, 16), brushedBrass);
    pv.add(base);
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.014, 0.072, 2, 0.005), brushedBrass);
    arm.position.set(0.012, 0.028, zSign * 0.026);
    pv.add(arm);
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.006, 10),
      new THREE.MeshBasicMaterial({ color: dotColor })
    );
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(0, 0.036, 0);
    pv.add(dot);
    vanity.add(pv);
  }

  // Animated shimmering faucet water stream (aerator -> bowl drain!)
  const streamMat = new THREE.MeshBasicMaterial({
    color: '#bde8ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const faucetStream = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.009, 0.24, 10), streamMat);
  faucetStream.position.set(0.02, 1.07, 0);
  vanity.add(faucetStream);

  // North side accessories (amenity tray, hand wash, body lotion, toothbrush tumbler, tissue box)
  const tray = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.016, 0.36, 2, 0.006), marbleMat);
  tray.position.set(0.08, 0.918, -0.45);
  vanity.add(tray);
  const trayRail = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.012, 0.37, 2, 0.004), brushedBrass);
  trayRail.position.set(0.08, 0.916, -0.45);
  vanity.add(trayRail);

  const addMiniPumpBottle = (bz: number, glassHex: string, title: string, bandHex: string) => {
    const bg = new THREE.Group();
    bg.position.set(0.07, 0.926, bz);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.035, 0.13, 18),
      new THREE.MeshPhysicalMaterial({ color: glassHex, roughness: 0.12, clearcoat: 1.0 })
    );
    body.position.y = 0.065;
    bg.add(body);
    const lbl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0358, 0.0358, 0.064, 16, 1, true, Math.PI * 0.05, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({ map: createMiniBottleLabelTexture(title, bandHex), roughness: 0.6 })
    );
    lbl.position.y = 0.064;
    bg.add(lbl);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.024, 12),
      new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.45 })
    );
    neck.position.y = 0.14;
    bg.add(neck);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.024, 10), brushedBrass);
    head.position.y = 0.162;
    bg.add(head);
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.008), brushedBrass);
    spout.position.set(0.016, 0.168, 0);
    bg.add(spout);
    vanity.add(bg);
  };
  addMiniPumpBottle(-0.36, '#6b3818', 'HAND WASH', '#3d2211');
  addMiniPumpBottle(-0.46, '#1b4d3a', 'LOTION', '#123326');

  // Fluted porcelain tumbler + 2 toothbrushes + mint toothpaste tube
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.027, 0.095, 16), porcelainMat);
  cup.position.set(0.08, 0.974, -0.56);
  vanity.add(cup);
  for (const [col, rotZ, offZ] of [
    ['#4f95b8', 0.22, -0.01],
    ['#e07b6e', -0.18, 0.01],
  ] as [string, number, number][]) {
    const brush = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.004, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })
    );
    brush.position.set(0.08, 1.03, -0.56 + offZ);
    brush.rotation.z = rotZ;
    vanity.add(brush);
  }
  const paste = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.008, 0.125, 10),
    new THREE.MeshStandardMaterial({ color: '#e6f5f0', roughness: 0.38 })
  );
  paste.position.set(0.092, 1.02, -0.55);
  paste.rotation.x = 0.2;
  vanity.add(paste);

  // Brushed-brass & marble tissue box cover clearly separated on north side
  const tissueBox = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.12, 0.14, 2, 0.012), marbleMat);
  tissueBox.position.set(-0.02, 0.97, -0.74);
  vanity.add(tissueBox);
  const tissueRim = new THREE.Mesh(new RoundedBoxGeometry(0.146, 0.014, 0.146, 2, 0.006), brushedBrass);
  tissueRim.position.set(-0.02, 0.916, -0.74);
  vanity.add(tissueRim);
  for (const [rx, ry, oz] of [
    [0.14, 0.2, -0.008],
    [-0.18, -0.16, 0.008],
  ]) {
    const tissueSheet = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.075), towelMat);
    tissueSheet.position.set(-0.02, 1.055, -0.74 + oz);
    tissueSheet.rotation.set(rx, ry, 0.12);
    tissueSheet.material.side = THREE.DoubleSide;
    vanity.add(tissueSheet);
  }

  // South side accessories (hollow walnut/brass rail basket + 3 rolled towels + magnifying mirror + candle)
  const basket = new THREE.Group();
  basket.position.set(0.08, 0.91, 0.62);
  const bFloor = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.016, 0.36, 2, 0.006), darkWalnutMat);
  bFloor.position.y = 0.008;
  basket.add(bFloor);
  // 4 perimeter brass rails + corner posts (hollow interior so towels nestle cleanly inside!)
  const railEW = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.36, 8), brushedBrass);
  railEW.rotation.x = Math.PI / 2;
  for (const rx of [-0.182, 0.182]) {
    const r = railEW.clone();
    r.position.set(rx, 0.072, 0);
    basket.add(r);
  }
  const railNS = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.364, 8), brushedBrass);
  railNS.rotation.z = Math.PI / 2;
  for (const rz of [-0.174, 0.174]) {
    const r = railNS.clone();
    r.position.set(0, 0.072, rz);
    basket.add(r);
  }
  const postGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.068, 8);
  for (const rx of [-0.182, 0.182]) {
    for (const rz of [-0.174, 0.174]) {
      const p = new THREE.Mesh(postGeo, brushedBrass);
      p.position.set(rx, 0.04, rz);
      basket.add(p);
    }
  }
  for (let i = 0; i < 3; i++) {
    const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.31, 16), towelMat);
    towel.rotation.z = Math.PI / 2;
    towel.position.set(0, 0.078 + (i === 2 ? 0.106 : 0), -0.068 + (i === 1 ? 0.136 : i === 2 ? 0.068 : 0));
    basket.add(towel);
  }
  vanity.add(basket);

  // Articulated brushed-brass magnifying vanity mirror
  const mirrorPaneMat = new THREE.MeshStandardMaterial({
    color: '#d2e4ee',
    emissive: new THREE.Color('#7a90a0'),
    emissiveIntensity: 0.34,
    metalness: 0.72,
    roughness: 0.06,
    envMapIntensity: 1.5,
  });
  const magMirror = new THREE.Group();
  magMirror.position.set(-0.12, 0.91, 0.35);
  magMirror.rotation.y = -0.35;
  const mBase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.018, 18), brushedBrass);
  mBase.position.y = 0.009;
  magMirror.add(mBase);
  const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.19, 10), brushedBrass);
  mStem.position.y = 0.105;
  magMirror.add(mStem);
  const mRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.01, 10, 24), brushedBrass);
  mRing.rotation.y = Math.PI / 2;
  mRing.position.y = 0.255;
  magMirror.add(mRing);
  const mGlass = new THREE.Mesh(new THREE.CircleGeometry(0.084, 22), mirrorPaneMat);
  mGlass.rotation.y = Math.PI / 2;
  mGlass.position.set(0.004, 0.255, 0);
  magMirror.add(mGlass);
  vanity.add(magMirror);

  // Frosted amber scented candle with warm flickering flame
  const candleJar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.04, 0.092, 18),
    new THREE.MeshPhysicalMaterial({ color: '#d49a58', transparent: true, opacity: 0.85, roughness: 0.2 })
  );
  candleJar.position.set(0.14, 0.956, 0.34);
  vanity.add(candleJar);
  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.039, 0.014, 16),
    new THREE.MeshStandardMaterial({ color: '#fbf4e6', roughness: 0.8 })
  );
  wax.position.set(0.14, 0.992, 0.34);
  vanity.add(wax);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.008, 0.026, 8),
    new THREE.MeshBasicMaterial({ color: '#ffcf6e' })
  );
  flame.position.set(0.14, 1.014, 0.34);
  vanity.add(flame);

  // Wall-mounted brushed-brass hand-towel ring north of vanity (-6.34, y0 + 1.15, 0.98)
  const ringGroup = new THREE.Group();
  ringGroup.position.set(-6.34, y0 + 1.15, 0.98);
  const rMount = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.026, 14), brushedBrass);
  rMount.rotation.z = Math.PI / 2;
  ringGroup.add(rMount);
  const rTorus = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.009, 10, 24), brushedBrass);
  rTorus.rotation.y = Math.PI / 2;
  rTorus.position.set(0.028, -0.075, 0);
  ringGroup.add(rTorus);
  const handTowel = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.28, 0.14, 2, 0.01), towelMat);
  handTowel.position.set(0.032, -0.22, 0);
  ringGroup.add(handTowel);
  g.add(ringGroup);

  // Duplex GFCI wall electrical outlet (-6.36, y0 + 1.25, 2.95)
  const outletPlate = new THREE.Mesh(
    new RoundedBoxGeometry(0.012, 0.115, 0.074, 2, 0.004),
    new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.45 })
  );
  outletPlate.position.set(-6.385, y0 + 1.25, 2.95);
  g.add(outletPlate);
  for (const oy of [y0 + 1.225, y0 + 1.275]) {
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.022, 0.028),
      new THREE.MeshStandardMaterial({ color: '#2b2e35', roughness: 0.7 })
    );
    slot.position.set(-6.383, oy, 2.95);
    g.add(slot);
  }

  // Brushed-brass framed backlit vanity mirror + twin fluted-glass sconces
  const mirrorHalo = new THREE.Mesh(
    new RoundedBoxGeometry(0.036, 1.44, 1.38, 4, 0.12),
    new THREE.MeshBasicMaterial({ color: '#ffecd0' })
  );
  mirrorHalo.position.set(-6.378, y0 + 1.86, 2.15);
  g.add(mirrorHalo);
  const mirrorFrame = new THREE.Mesh(
    new RoundedBoxGeometry(0.044, 1.36, 1.28, 4, 0.1),
    brushedBrass
  );
  mirrorFrame.position.set(-6.364, y0 + 1.86, 2.15);
  g.add(mirrorFrame);
  const mirrorGlass = new THREE.Mesh(
    new RoundedBoxGeometry(0.048, 1.28, 1.2, 4, 0.08),
    mirrorPaneMat
  );
  mirrorGlass.position.set(-6.358, y0 + 1.86, 2.15);
  g.add(mirrorGlass);

  // Twin Art-Deco brushed-brass & frosted-glass sconces flanking mirror
  for (const sz of [1.3, 3.0]) {
    const sg = new THREE.Group();
    sg.position.set(-6.37, y0 + 1.88, sz);
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.22, 0.09, 2, 0.016), brushedBrass);
    sg.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 10), brushedBrass);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(0.052, -0.02, 0);
    sg.add(arm);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.26, 14), sconceGlassMat);
    shade.position.set(0.095, 0.04, 0);
    sg.add(shade);
    for (const cy of [-0.092, 0.172]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 14), brushedBrass);
      cap.position.set(0.095, cy, 0);
      sg.add(cap);
    }
    g.add(sg);
  }

  const vanityLight = new THREE.PointLight('#fff1da', 3.6, 5.2, 1.5);
  vanityLight.position.set(-5.35, y0 + 2.35, 2.05);
  g.add(vanityLight);

  addCol(-6.36, -5.52, y0, y0 + 0.96, 1.28, 3.02);

  // Interactive sink faucet toggle
  let faucetRunning = false;
  let faucetFlow = 0;

  interactables.push({
    id: 'suite-sink-faucet',
    label: () => (faucetRunning ? 'Turn Off Sink Faucet' : 'Turn On Sink Faucet'),
    position: new THREE.Vector3(-5.82, y0 + 1.15, 2.15),
    radius: 2.35,
    onInteract: () => {
      faucetRunning = !faucetRunning;
      sound.playSwitch();
    },
  });

  const setFaucetRunning = (on: boolean) => {
    faucetRunning = on;
  };

  const update = (dt: number, elapsed: number, playerPos: THREE.Vector3) => {
    // 1. Scented candle subtle warm flicker
    const flk = 1 + Math.sin(elapsed * 11.3) * 0.12 + Math.sin(elapsed * 19.7) * 0.06;
    flame.scale.set(1, flk, 1);

    // 2. Sink faucet water stream & valve handles
    faucetFlow = THREE.MathUtils.lerp(faucetFlow, faucetRunning ? 1 : 0, Math.min(1, dt * 6));
    hotPivot.rotation.y = faucetFlow * 0.55;
    coldPivot.rotation.y = -faucetFlow * 0.55;
    streamMat.opacity = faucetFlow * 0.68;
    faucetStream.visible = faucetFlow > 0.02;
    sinkFillMat.opacity = faucetFlow * 0.55;
    sinkFill.position.y = 0.946 + faucetFlow * 0.045;
    sinkFill.scale.setScalar(0.85 + faucetFlow * 0.25 + Math.sin(elapsed * 9) * 0.015 * faucetFlow);

    const distToSink = Math.hypot(playerPos.x + 5.88, playerPos.y - (y0 + 1.0), playerPos.z - 2.15);
    sound.updateFaucet(faucetRunning && faucetFlow > 0.05, distToSink);

    // 3. Toilet flush lever dip & swirling bowl water animation
    if (flushTimer > 0) {
      flushTimer = Math.max(0, flushTimer - dt);
      const t = 2.2 - flushTimer; // 0 .. 2.2
      const leverDip = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.52 : 0;
      flushLeverPivot.rotation.x = leverDip;
      flushSwirl.rotation.z = t * 8.5;
      const swirlAlpha = Math.sin((flushTimer / 2.2) * Math.PI) * 0.68;
      flushSwirlMat.opacity = swirlAlpha;
      bowlWater.position.y = 0.29 - Math.sin((flushTimer / 2.2) * Math.PI) * 0.032;
    } else {
      flushLeverPivot.rotation.x = 0;
      flushSwirlMat.opacity = 0;
      bowlWater.position.y = 0.29;
    }
  };

  return { colliders, interactables, setFaucetRunning, update };
}
