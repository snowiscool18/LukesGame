import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable } from './types';
import {
  createGlowSpriteTexture,
  createNoiseBumpTexture,
  createPaintingTexture,
  createSignTexture,
  createWalnutTexture,
} from './textures';
import { SoundEngine } from './audio';

export interface Floor2HallwayResult {
  colliders: AABBCollider[];
  interactables: Interactable[];
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function createNewspaperTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 192);
  ctx.fillStyle = '#ece6d6';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#1b1d21';
  ctx.fillRect(10, 12, 236, 3);
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA CHRONICLE', 128, 36);
  ctx.fillRect(10, 44, 236, 1.5);
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HARBOR REGATTA THIS WEEKEND', 14, 66);
  // Mini photo block
  ctx.fillStyle = '#5c7288';
  ctx.fillRect(14, 76, 108, 66);
  ctx.fillStyle = '#d8b46b';
  ctx.beginPath();
  ctx.arc(88, 98, 12, 0, Math.PI * 2);
  ctx.fill();
  // Text lines
  ctx.fillStyle = '#5e5c57';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(132, 78 + i * 11, 106 - (i % 3) * 14, 3);
  }
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(14, 154 + i * 11, 224 - (i % 2) * 28, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createDndHangerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#5d1b28';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#dfb866';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 112, 240);
  // Hook cutout silhouette near top
  ctx.fillStyle = '#2d1c15';
  ctx.beginPath();
  ctx.arc(64, 48, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dfb866';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8e6b8';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('DO NOT', 64, 124);
  ctx.fillText('DISTURB', 64, 152);
  ctx.strokeStyle = '#dfb866';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 174);
  ctx.lineTo(100, 174);
  ctx.stroke();
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#e5cf9c';
  ctx.fillText('GRAND', 64, 204);
  ctx.fillText('MERIDIAN', 64, 222);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createArtDecoSkylinePaintingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 280);
  const bg = ctx.createLinearGradient(0, 0, 0, 280);
  bg.addColorStop(0, '#121d38');
  bg.addColorStop(0.65, '#1f3358');
  bg.addColorStop(1, '#3b4a64');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 280);

  // Art-Deco sunburst rays
  ctx.save();
  ctx.translate(256, 200);
  for (let i = -8; i <= 8; i++) {
    ctx.rotate(0.14);
    ctx.fillStyle = 'rgba(226, 184, 96, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -260);
    ctx.lineTo(10, -260);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Golden moon
  ctx.fillStyle = '#f0cc7a';
  ctx.beginPath();
  ctx.arc(256, 146, 52, 0, Math.PI * 2);
  ctx.fill();

  // Layered gold & navy geometric skyline
  const towers: [number, number, number, string][] = [
    [16, 130, 48, '#0f1629'],
    [72, 95, 42, '#16203a'],
    [122, 118, 50, '#0d1426'],
    [180, 72, 46, '#1a2744'],
    [232, 46, 48, '#10182d'],
    [286, 68, 44, '#182440'],
    [338, 110, 54, '#0f1629'],
    [400, 88, 42, '#16213c'],
    [450, 128, 46, '#0d1426'],
  ];
  for (const [x, y, w, col] of towers) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, 280 - y);
    ctx.strokeStyle = 'rgba(226, 184, 96, 0.52)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 3, w - 6, 280 - y);
    // Warm lit window dots
    ctx.fillStyle = 'rgba(248, 212, 132, 0.72)';
    for (let wy = y + 16; wy < 252; wy += 16) {
      for (let wx = x + 10; wx < x + w - 10; wx += 11) {
        if ((wx * 7 + wy * 3) % 5 !== 0) {
          ctx.fillRect(wx, wy, 4, 7);
        }
      }
    }
  }
  // Golden water reflection band
  ctx.fillStyle = 'rgba(240, 204, 122, 0.25)';
  ctx.fillRect(0, 250, 512, 30);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createBotanicalCoastalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(384, 288);
  const bg = ctx.createLinearGradient(0, 0, 0, 288);
  bg.addColorStop(0, '#dfe6e4');
  bg.addColorStop(0.58, '#b8ccc8');
  bg.addColorStop(0.62, '#5c8b99');
  bg.addColorStop(1, '#2d5263');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 288);

  // Soft golden horizon glow
  ctx.fillStyle = 'rgba(248, 224, 172, 0.55)';
  ctx.beginPath();
  ctx.arc(276, 138, 38, 0, Math.PI * 2);
  ctx.fill();

  // Coastal headland hills
  ctx.fillStyle = '#3e5e57';
  ctx.beginPath();
  ctx.moveTo(0, 176);
  ctx.quadraticCurveTo(90, 118, 198, 176);
  ctx.lineTo(0, 176);
  ctx.fill();

  // Crisp sailboats on bay
  ctx.fillStyle = '#f8f4ea';
  for (const [bx, by, s] of [
    [232, 184, 1.0],
    [296, 198, 0.72],
    [164, 206, 0.6],
  ]) {
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + 18 * s, by);
    ctx.lineTo(bx + 3 * s, by - 36 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Fine water shimmer lines
  ctx.fillStyle = 'rgba(255, 240, 202, 0.36)';
  for (let i = 0; i < 14; i++) {
    ctx.fillRect(230 - i * 4, 190 + i * 6, 86 - i * 3, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildFloor2Hallway(
  parent: THREE.Group,
  y0: number,
  sound: SoundEngine,
  onShowToast: (speaker: string, text: string) => void
): Floor2HallwayResult {
  const g = new THREE.Group();
  parent.add(g);

  const colliders: AABBCollider[] = [];
  const interactables: Interactable[] = [];

  const walnutTex = createWalnutTexture(2, 2);
  const walnutBump = createNoiseBumpTexture(0.24, 6, 6);
  const walnut = new THREE.MeshPhysicalMaterial({
    map: walnutTex,
    bumpMap: walnutBump,
    bumpScale: 0.012,
    roughness: 0.42,
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
  });
  const darkWalnut = new THREE.MeshStandardMaterial({
    color: '#342217',
    bumpMap: walnutBump,
    bumpScale: 0.01,
    roughness: 0.46,
  });
  const wainscotPanelMat = new THREE.MeshStandardMaterial({
    color: '#dcd4c6',
    roughness: 0.72,
    metalness: 0.02,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: '#d8ad56',
    metalness: 0.9,
    roughness: 0.24,
    envMapIntensity: 1.45,
  });
  const marble = new THREE.MeshPhysicalMaterial({
    color: '#f2ece1',
    roughness: 0.16,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.2,
  });
  const travertine = new THREE.MeshStandardMaterial({
    color: '#dfd5c5',
    roughness: 0.42,
    metalness: 0.04,
  });
  const darkGlass = new THREE.MeshPhysicalMaterial({
    color: '#11161e',
    roughness: 0.1,
    metalness: 0.4,
    clearcoat: 1.0,
  });
  const sconceGlassMat = new THREE.MeshStandardMaterial({
    color: '#fff4da',
    emissive: new THREE.Color('#ffd38a'),
    emissiveIntensity: 0.92,
    roughness: 0.34,
  });
  const emeraldVelvet = new THREE.MeshStandardMaterial({
    color: '#1d4f43',
    bumpMap: createNoiseBumpTexture(0.45, 10, 10),
    bumpScale: 0.018,
    roughness: 0.88,
  });
  const glowTex = createGlowSpriteTexture();

  // Helper to place box colliders cleanly
  const addCol = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) => {
    colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface: 'wood' });
  };

  // === 1. COMPLETE LUXURY SUITE DOORS (201, 202, 203, 205, 206) + SUITE 204 CASING ===
  const dndTex = createDndHangerTexture();
  const newspaperTex = createNewspaperTexture();

  const guestResponses: Record<string, string[]> = {
    '201': [
      'A muffled voice calls out: "Housekeeping? Please leave the extra towels outside!"',
      'Soft jazz plays quietly from behind the walnut door.',
    ],
    '202': [
      'A Do Not Disturb card hangs on the brass handle — better let the guest sleep in.',
      'No answer. You hear faint espresso steaming inside Suite 202.',
    ],
    '203': [
      'A crisp copy of the Aurelia Chronicle sits right on the carpet outside Suite 203.',
      '"Be right out — just finishing my morning tie!"',
    ],
    '205': [
      'The Do Not Disturb hanger gently sways on the brass lever handle.',
      'Quiet footsteps fade down the foyer inside Suite 205.',
    ],
    '206': [
      '"Hello? Oh — tell Arthur we will be down for Rooftop cocktails at sunset!"',
      'Warm laughter drifts softly under the brass threshold.',
    ],
  };
  const knockCounts: Record<string, number> = {};

  const addDoorCasing = (group: THREE.Group, innerW: number, innerH: number) => {
    const jambW = 0.11;
    const jambD = 0.092;
    // Left & right carved walnut jambs
    for (const sx of [-(innerW * 0.5 + jambW * 0.5), innerW * 0.5 + jambW * 0.5]) {
      const jamb = new THREE.Mesh(new RoundedBoxGeometry(jambW, innerH + 0.08, jambD, 2, 0.012), darkWalnut);
      jamb.position.set(sx, (innerH + 0.08) * 0.5, 0.036);
      group.add(jamb);
    }
    // Stepped walnut crown architrave header + brass inlay strip
    const headerW = innerW + jambW * 2 + 0.08;
    const header = new THREE.Mesh(new RoundedBoxGeometry(headerW, 0.15, 0.112, 2, 0.016), darkWalnut);
    header.position.set(0, innerH + 0.085, 0.044);
    group.add(header);
    const crownCap = new THREE.Mesh(new RoundedBoxGeometry(headerW + 0.08, 0.055, 0.136, 2, 0.012), darkWalnut);
    crownCap.position.set(0, innerH + 0.175, 0.055);
    group.add(crownCap);
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(headerW - 0.04, 0.016, 0.01), brass);
    inlay.position.set(0, innerH + 0.058, 0.102);
    group.add(inlay);

    // Polished brass floor threshold strip
    const threshold = new THREE.Mesh(new RoundedBoxGeometry(innerW + 0.06, 0.012, 0.15, 2, 0.004), brass);
    threshold.position.set(0, 0.006, 0.06);
    group.add(threshold);
  };

  const addLuxuryDoor = (
    dx: number,
    dz: number,
    num: string,
    rotY: number,
    opts: { dnd?: boolean; newspaper?: boolean } = {}
  ) => {
    const dg = new THREE.Group();
    dg.position.set(dx, y0, dz);
    dg.rotation.y = rotY;
    g.add(dg);

    addDoorCasing(dg, 1.32, 2.46);

    // Beveled walnut door leaf
    const leaf = new THREE.Mesh(new RoundedBoxGeometry(1.32, 2.46, 0.06, 3, 0.015), walnut);
    leaf.position.set(0, 1.23, 0.028);
    dg.add(leaf);

    // Two recessed molded dark-walnut door panels with matching beveled walnut insets
    for (const [py, ph] of [
      [0.68, 0.84],
      [1.72, 0.96],
    ]) {
      const panel = new THREE.Mesh(new RoundedBoxGeometry(0.92, ph, 0.022, 2, 0.01), darkWalnut);
      panel.position.set(0, py, 0.058);
      dg.add(panel);
      const inner = new THREE.Mesh(new RoundedBoxGeometry(0.84, ph - 0.08, 0.008, 1, 0.003), walnut);
      inner.position.set(0, py, 0.066);
      dg.add(inner);
    }

    // Brushed-brass bottom kickplate
    const kickplate = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.19, 0.008), brass);
    kickplate.position.set(0, 0.105, 0.06);
    dg.add(kickplate);

    // Detailed Brushed-Brass Door Handle & Electronic RFID Keycard Lock
    const escutcheon = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.25, 0.012, 2, 0.012), brass);
    escutcheon.position.set(0.5, 1.13, 0.062);
    dg.add(escutcheon);

    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.018, 16), brass);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(0.5, 1.07, 0.072);
    dg.add(rose);

    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.036, 12), brass);
    spindle.rotation.x = Math.PI / 2;
    spindle.position.set(0.5, 1.07, 0.09);
    dg.add(spindle);

    const lever = new THREE.Mesh(new RoundedBoxGeometry(0.148, 0.024, 0.024, 3, 0.009), brass);
    lever.position.set(0.44, 1.07, 0.108);
    dg.add(lever);

    // Modern dark-glass RFID reader pad + glowing emerald status dot
    const rfid = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.078, 0.014, 2, 0.008), darkGlass);
    rfid.position.set(0.5, 1.21, 0.068);
    dg.add(rfid);
    const led = new THREE.Mesh(
      new THREE.CircleGeometry(0.0055, 10),
      new THREE.MeshBasicMaterial({ color: opts.dnd ? '#e0584a' : '#58f2a2' })
    );
    led.position.set(0.5, 1.23, 0.076);
    dg.add(led);

    // Brass optical peephole cleanly proud of the upper woodgrain panel
    const peepRing = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.012, 16), brass);
    peepRing.rotation.x = Math.PI / 2;
    peepRing.position.set(0, 1.56, 0.072);
    dg.add(peepRing);
    const peepLens = new THREE.Mesh(new THREE.CircleGeometry(0.01, 14), darkGlass);
    peepLens.position.set(0, 1.56, 0.079);
    dg.add(peepLens);

    // Framed brass room number plaque
    const plaqueBacking = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.25, 0.016, 2, 0.01), brass);
    plaqueBacking.position.set(0, 1.84, 0.071);
    dg.add(plaqueBacking);
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.21),
      new THREE.MeshBasicMaterial({ map: createSignTexture(num, '#1d1612', '#ffe3a2', '#d8ad56', 160, 96) })
    );
    plaqueFace.position.set(0, 1.84, 0.081);
    dg.add(plaqueFace);

    // Optional Do Not Disturb door hanger looped on handle
    if (opts.dnd) {
      const hanger = new THREE.Mesh(
        new RoundedBoxGeometry(0.085, 0.175, 0.006, 2, 0.003),
        new THREE.MeshStandardMaterial({ map: dndTex, roughness: 0.62 })
      );
      hanger.position.set(0.435, 0.99, 0.112);
      hanger.rotation.z = 0.05;
      dg.add(hanger);
    }

    // Optional folded morning newspaper resting on corridor carpet clear of brass threshold
    if (opts.newspaper) {
      const paper = new THREE.Mesh(
        new RoundedBoxGeometry(0.3, 0.022, 0.22, 2, 0.005),
        new THREE.MeshStandardMaterial({ map: newspaperTex, roughness: 0.9 })
      );
      paper.position.set(-0.34, 0.011, 0.35);
      paper.rotation.y = 0.16;
      dg.add(paper);
    }

    interactables.push({
      id: `door-${num}`,
      label: () => `Knock on Suite ${num}`,
      position: new THREE.Vector3(dx, y0 + 1.3, dz + (rotY === 0 ? 0.25 : -0.25)),
      radius: 2.35,
      onInteract: () => {
        playDoorKnock(sound);
        const list = guestResponses[num] || ['Do Not Disturb — a guest is resting inside.'];
        const count = knockCounts[num] || 0;
        knockCounts[num] = count + 1;
        onShowToast(`Suite ${num}`, list[count % list.length]);
      },
    });
  };

  // Neighbor Suite Doors (all complete with handles, locks, plaques & moldings!)
  addLuxuryDoor(-7.2, -3.95, '201', 0);
  addLuxuryDoor(0.0, -3.95, '203', 0, { newspaper: true });
  addLuxuryDoor(6.8, -3.95, '205', 0, { dnd: true });
  addLuxuryDoor(-9.2, 0.35, '202', Math.PI, { dnd: true });
  addLuxuryDoor(9.2, 0.35, '206', Math.PI);

  // Matching outer hallway doorway casing & threshold for Suite 204's open hinged door
  const s204Frame = new THREE.Group();
  s204Frame.position.set(3.4, y0, 0.35);
  s204Frame.rotation.y = Math.PI;
  addDoorCasing(s204Frame, 1.42, 2.55);
  g.add(s204Frame);

  // === 2. WAINSCOTING, BASEBOARDS, CHAIR RAIL, CROWN MOLDING, PILASTERS & CARPET BORDER ===
  const addWainscotBay = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    normalX: number,
    normalZ: number
  ) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.2) return;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const isEW = Math.abs(normalZ) > 0.5; // runs along X axis
    const rotY = isEW ? (normalZ > 0 ? 0 : Math.PI) : normalX > 0 ? Math.PI / 2 : -Math.PI / 2;

    const bg = new THREE.Group();
    bg.position.set(cx, y0, cz);
    bg.rotation.y = rotY;
    g.add(bg);

    // Baseboard
    const base = new THREE.Mesh(new RoundedBoxGeometry(len, 0.16, 0.042, 2, 0.008), darkWalnut);
    base.position.set(0, 0.08, 0.02);
    bg.add(base);

    // Lower raised wainscot backing strip
    const wainscotBack = new THREE.Mesh(new THREE.BoxGeometry(len, 0.92, 0.024), darkWalnut);
    wainscotBack.position.set(0, 0.62, 0.012);
    bg.add(wainscotBack);

    // Cream-stone inset framed panels evenly spaced across the bay
    const panelCount = Math.max(1, Math.round(len / 1.15));
    const slotW = len / panelCount;
    for (let i = 0; i < panelCount; i++) {
      const px = -len * 0.5 + (i + 0.5) * slotW;
      const pw = Math.max(0.14, slotW - 0.14);
      const inset = new THREE.Mesh(new RoundedBoxGeometry(pw, 0.72, 0.018, 2, 0.006), wainscotPanelMat);
      inset.position.set(px, 0.62, 0.026);
      bg.add(inset);
    }

    // Molded walnut chair rail
    const chairRail = new THREE.Mesh(new RoundedBoxGeometry(len, 0.075, 0.068, 2, 0.012), darkWalnut);
    chairRail.position.set(0, 1.115, 0.032);
    bg.add(chairRail);

    // Thin brass accent picture rail
    const picRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.026, 0.032), brass);
    picRail.position.set(0, 3.92, 0.016);
    bg.add(picRail);

    // Stepped crown molding near ceiling
    const crown = new THREE.Mesh(new RoundedBoxGeometry(len, 0.16, 0.11, 2, 0.015), darkWalnut);
    crown.position.set(0, 4.56, 0.052);
    bg.add(crown);
  };

  // North clear wall bays (Z = -3.95, normal +Z)
  addWainscotBay(-11.88, -3.95, -8.02, -3.95, 0, 1);
  addWainscotBay(-6.38, -3.95, -0.82, -3.95, 0, 1);
  addWainscotBay(0.82, -3.95, 5.98, -3.95, 0, 1);
  addWainscotBay(7.62, -3.95, 10.35, -3.95, 0, 1);

  // South clear wall bays (Z = +0.35, normal -Z)
  addWainscotBay(-11.88, 0.35, -10.02, 0.35, 0, -1);
  addWainscotBay(-8.38, 0.35, 2.5, 0.35, 0, -1);
  addWainscotBay(4.3, 0.35, 8.38, 0.35, 0, -1);
  addWainscotBay(10.02, 0.35, 15.55, 0.35, 0, -1);

  // West clear wall segments flanking elevator portal (X = -11.92, normal +X)
  addWainscotBay(-11.92, -3.92, -11.92, -2.92, 1, 0);
  addWainscotBay(-11.92, -0.68, -11.92, 0.32, 1, 0);

  // East end wall (X = 15.65, normal -X)
  addWainscotBay(15.65, -3.95, 15.65, 0.35, -1, 0);

  // Fluted decorative wall pilasters framing major bays (zero overlap with doors/sconces!)
  const addPilaster = (px: number, pz: number, rotY: number) => {
    const pg = new THREE.Group();
    pg.position.set(px, y0, pz);
    pg.rotation.y = rotY;
    const shaft = new THREE.Mesh(new RoundedBoxGeometry(0.18, 4.38, 0.085, 2, 0.012), darkWalnut);
    shaft.position.set(0, 2.26, 0.04);
    pg.add(shaft);
    const baseBlock = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.22, 0.11, 2, 0.014), darkWalnut);
    baseBlock.position.set(0, 0.11, 0.05);
    pg.add(baseBlock);
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.12, 2, 0.014), brass);
    cap.position.set(0, 4.42, 0.055);
    pg.add(cap);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 3.85, 0.008), brass);
    stripe.position.set(0, 2.26, 0.084);
    pg.add(stripe);
    g.add(pg);
  };
  for (const px of [-11.6, -5.8, -1.05, 1.0, 5.8, 10.3]) {
    addPilaster(px, -3.95, 0);
  }
  for (const px of [-11.6, -6.45, -1.6, 4.65, 8.05, 10.55, 15.25]) {
    addPilaster(px, 0.35, Math.PI);
  }

  // Tailored gold-piped carpet runner border strips
  for (const rz of [-3.38, -0.22]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(26.6, 0.006, 0.065),
      new THREE.MeshStandardMaterial({ color: '#c8a256', roughness: 0.72 })
    );
    trim.position.set(1.8, y0 + 0.003, rz);
    g.add(trim);
  }

  // === 3. COFFERED CEILING, 5 ART-DECO CHANDELIERS & SPRINKLERS/DETECTORS ===
  for (const bx of [-9.6, -4.4, 0.8, 6.0, 10.6]) {
    const beam = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.18, 4.32, 2, 0.018), darkWalnut);
    beam.position.set(bx, y0 + 4.56, -1.8);
    g.add(beam);
    const beamTrim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.018, 4.32), brass);
    beamTrim.position.set(bx, y0 + 4.465, -1.8);
    g.add(beamTrim);
  }

  const chandelierGlassMat = new THREE.MeshStandardMaterial({
    color: '#fff6e4',
    emissive: new THREE.Color('#ffdca0'),
    emissiveIntensity: 0.85,
    roughness: 0.28,
  });

  for (const cx of [-7.0, -1.8, 3.4, 8.3, 13.0]) {
    const cg = new THREE.Group();
    cg.position.set(cx, y0 + 4.63, -1.8);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 18), brass);
    canopy.position.y = -0.02;
    cg.add(canopy);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 10), brass);
    stem.position.y = -0.3;
    cg.add(stem);
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.024, 10, 28), brass);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = -0.62;
    cg.add(ringOuter);
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 10, 24), brass);
    ringInner.rotation.x = Math.PI / 2;
    ringInner.position.y = -0.78;
    cg.add(ringInner);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.24, 24), chandelierGlassMat);
    shade.position.y = -0.64;
    cg.add(shade);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), brass);
    finial.position.y = -0.82;
    cg.add(finial);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ffe0a2',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    halo.position.y = -0.66;
    halo.scale.set(2.2, 2.2, 1);
    cg.add(halo);
    g.add(cg);
  }

  // Balanced warm corridor point lights (no washed-out hotspots!)
  for (const lx of [-6.8, 3.4, 11.8]) {
    const pt = new THREE.PointLight('#ffe0a8', 10.5, 18, 1.45);
    pt.position.set(lx, y0 + 3.55, -1.8);
    g.add(pt);
  }

  // Subtle ceiling smoke detectors & sprinkler rosettes between chandeliers
  const detectorMat = new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.55 });
  for (const sx of [-4.4, 0.8, 6.0, 10.6]) {
    const spr = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.018, 12), brass);
    spr.position.set(sx + 0.65, y0 + 4.635, -1.8);
    g.add(spr);
    const det = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.036, 16), detectorMat);
    det.position.set(sx - 0.65, y0 + 4.628, -1.8);
    g.add(det);
  }

  // === 4. UPGRADED ART-DECO BRASS WALL SCONCES (NORTH, SOUTH & EAST WALLS!) ===
  const addSconce = (sx: number, sz: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(sx, y0 + 2.02, sz);
    sg.rotation.y = rotY;
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.24, 0.028, 3, 0.02), brass);
    plate.position.set(0, 0, 0.016);
    sg.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 10), brass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, -0.02, 0.068);
    sg.add(arm);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.26, 14), sconceGlassMat);
    shade.position.set(0, 0.06, 0.115);
    sg.add(shade);
    for (const cy of [-0.075, 0.195]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.022, 14), brass);
      cap.position.set(0, cy, 0.115);
      sg.add(cap);
    }
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ffd994',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    halo.position.set(0, 0.06, 0.22);
    halo.scale.set(0.95, 0.95, 1);
    sg.add(halo);
    g.add(sg);
  };

  for (const sx of [-9.6, -5.2, -2.0, 1.35, 5.45, 9.0]) {
    addSconce(sx, -3.95, 0);
  }
  for (const sx of [-10.85, -7.25, -3.95, -0.95, 1.45, 5.25, 7.45, 11.4, 14.35]) {
    addSconce(sx, 0.35, Math.PI);
  }
  for (const sz of [-2.75, -0.75]) {
    addSconce(15.65, sz, -Math.PI / 2);
  }

  // Helper for gilt-framed gallery paintings + brushed-brass picture light bar
  const addFramedArt = (
    ax: number,
    ay: number,
    az: number,
    w: number,
    h: number,
    rotY: number,
    texture: THREE.CanvasTexture
  ) => {
    const ag = new THREE.Group();
    ag.position.set(ax, ay, az);
    ag.rotation.y = rotY;
    const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.12, h + 0.12, 0.048, 2, 0.012), brass);
    frame.position.z = 0.024;
    ag.add(frame);
    const matBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 0.04, h + 0.04),
      new THREE.MeshStandardMaterial({ color: '#f3eee4', roughness: 0.85 })
    );
    matBoard.position.z = 0.05;
    ag.add(matBoard);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55 })
    );
    art.position.z = 0.053;
    ag.add(art);
    // Miniature brass picture light bar above frame
    const plBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, w * 0.42, 10), brass);
    plBar.rotation.z = Math.PI / 2;
    plBar.position.set(0, h * 0.5 + 0.11, 0.14);
    ag.add(plBar);
    const plArm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), brass);
    plArm.rotation.x = Math.PI / 2;
    plArm.position.set(0, h * 0.5 + 0.11, 0.075);
    ag.add(plArm);
    g.add(ag);
  };

  // === 5. WAYFINDING SIGN & GRAND CONSOLE TABLE DIRECTLY ACROSS FROM SUITE 204 ===
  const wayfindFrame = new THREE.Mesh(new RoundedBoxGeometry(4.64, 0.72, 0.06, 3, 0.025), brass);
  wayfindFrame.position.set(3.4, y0 + 2.94, -3.91);
  g.add(wayfindFrame);
  const wayfind = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 0.58),
    new THREE.MeshBasicMaterial({
      map: createSignTexture(
        '← ELEVATOR  |  STAIRS TO LOBBY & ROOFTOP →',
        '#141a28',
        '#ffe5a8',
        '#d8b062',
        920,
        116
      ),
    })
  );
  wayfind.position.set(3.4, y0 + 2.94, -3.876);
  g.add(wayfind);

  // Bespoke Art-Deco Aurelia Skyline panoramic painting cleanly BELOW wayfinding sign
  addFramedArt(3.4, y0 + 1.82, -3.95, 1.56, 0.84, 0, createArtDecoSkylinePaintingTexture());

  // Walnut & Marble-Top Console Table beneath painting (X = 3.4, Z = -3.62)
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(3.4, y0, -3.62);
  g.add(consoleGroup);

  const cTop = new THREE.Mesh(new RoundedBoxGeometry(1.88, 0.055, 0.48, 3, 0.018), marble);
  cTop.position.y = 0.82;
  consoleGroup.add(cTop);
  const cApron = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.11, 0.42, 2, 0.014), darkWalnut);
  cApron.position.y = 0.74;
  consoleGroup.add(cApron);
  const cShelf = new THREE.Mesh(new RoundedBoxGeometry(1.68, 0.036, 0.36, 2, 0.01), walnut);
  cShelf.position.y = 0.24;
  consoleGroup.add(cShelf);
  for (const lx of [-0.82, 0.82]) {
    for (const lz of [-0.16, 0.16]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.72, 12), darkWalnut);
      leg.position.set(lx, 0.36, lz);
      consoleGroup.add(leg);
      const sabot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.019, 0.08, 12), brass);
      sabot.position.set(lx, 0.04, lz);
      consoleGroup.add(sabot);
    }
  }
  // Twin Brass & Linen Table Lamps flanking centerpiece vase
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: '#fbf4e6',
    emissive: new THREE.Color('#ffdca2'),
    emissiveIntensity: 0.48,
    roughness: 0.82,
  });
  for (const lx of [-0.68, 0.68]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.03, 18), brass);
    base.position.set(lx, 0.86, 0);
    consoleGroup.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.32, 12), brass);
    stem.position.set(lx, 1.03, 0);
    consoleGroup.add(stem);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.2, 20), lampShadeMat);
    shade.position.set(lx, 1.24, 0);
    consoleGroup.add(shade);
  }
  // Centerpiece porcelain vase with blush & gold floral arrangement
  const vase = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.075, 0),
        new THREE.Vector2(0.125, 0.13),
        new THREE.Vector2(0.09, 0.24),
        new THREE.Vector2(0.055, 0.28),
        new THREE.Vector2(0.068, 0.31),
      ],
      20
    ),
    marble
  );
  vase.position.set(0, 0.848, 0);
  consoleGroup.add(vase);
  const flowerColors = ['#f0d6cf', '#e8c499', '#d88fa0', '#f7f1e6'];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 10, 8),
      new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.78 })
    );
    bloom.position.set(Math.cos(a) * 0.085, 1.21 + (i % 3) * 0.032, Math.sin(a) * 0.085);
    consoleGroup.add(bloom);
  }
  // Small brass key/directory dish
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.065, 0.022, 18), brass);
  dish.position.set(0.32, 0.858, 0.06);
  consoleGroup.add(dish);
  addCol(2.44, 4.36, y0, y0 + 0.9, -3.9, -3.34);

  // === 6. EAST CORRIDOR FOCAL VISTA (HALF-CONSOLE, ORCHID & TALL ARCHED BRASS MIRROR) ===
  const eastConsole = new THREE.Group();
  eastConsole.position.set(15.32, y0, -1.75);
  eastConsole.rotation.y = -Math.PI / 2;
  g.add(eastConsole);
  const ecTop = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.055, 0.46, 3, 0.018), marble);
  ecTop.position.y = 0.82;
  eastConsole.add(ecTop);
  const ecApron = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.1, 0.4, 2, 0.014), darkWalnut);
  ecApron.position.y = 0.74;
  eastConsole.add(ecApron);
  for (const lx of [-0.64, 0.64]) {
    for (const lz of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.72, 12), darkWalnut);
      leg.position.set(lx, 0.36, lz);
      eastConsole.add(leg);
    }
  }
  const brassBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.06, 18), brass);
  brassBowl.position.set(-0.32, 0.88, 0);
  eastConsole.add(brassBowl);
  const orchidPot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.16, 16), marble);
  orchidPot.position.set(0.28, 0.93, 0);
  eastConsole.add(orchidPot);
  const orchidStem = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28, 1.0, 0),
    new THREE.Vector3(0.32, 1.24, 0.02),
    new THREE.Vector3(0.4, 1.4, 0.04),
  ]);
  eastConsole.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(orchidStem, 10, 0.008, 8, false),
      new THREE.MeshStandardMaterial({ color: '#38633d', roughness: 0.72 })
    )
  );
  for (let i = 0; i < 4; i++) {
    const petal = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#faf6ef', roughness: 0.65 })
    );
    petal.position.set(0.34 + i * 0.025, 1.26 + i * 0.042, 0.035);
    eastConsole.add(petal);
  }
  addCol(15.05, 15.65, y0, y0 + 0.9, -2.52, -0.98);

  // Tall arched brushed-brass wall mirror on East end wall
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(15.58, y0 + 1.98, -1.75);
  mirrorGroup.rotation.y = -Math.PI / 2;
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: '#c8dbe6',
    metalness: 0.94,
    roughness: 0.06,
    envMapIntensity: 1.55,
  });
  const mRectFrame = new THREE.Mesh(new RoundedBoxGeometry(1.18, 1.54, 0.042, 2, 0.015), brass);
  mRectFrame.position.y = -0.26;
  mirrorGroup.add(mRectFrame);
  const mRectPane = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.46), mirrorMat);
  mRectPane.position.set(0, -0.24, 0.024);
  mirrorGroup.add(mRectPane);
  const mArchFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.59, 0.042, 28, 1, false, 0, Math.PI), brass);
  mArchFrame.rotation.z = Math.PI / 2;
  mArchFrame.rotation.y = Math.PI / 2;
  mArchFrame.position.y = 0.51;
  mirrorGroup.add(mArchFrame);
  const mArchPane = new THREE.Mesh(new THREE.CircleGeometry(0.53, 28, 0, Math.PI), mirrorMat);
  mArchPane.position.set(0, 0.51, 0.024);
  mirrorGroup.add(mArchPane);
  g.add(mirrorGroup);

  // === 7. GALLERY ARTWORK, ICE STATION, VELVET BENCH, BELLHOP CART, ELEVATOR PORTAL & PALMS ===
  addFramedArt(-3.6, y0 + 2.02, -3.95, 1.65, 1.15, 0, createBotanicalCoastalTexture());
  addFramedArt(-5.4, y0 + 2.02, 0.35, 1.5, 1.08, Math.PI, createPaintingTexture(0));
  addFramedArt(0.0, y0 + 2.02, 0.35, 1.5, 1.08, Math.PI, createPaintingTexture(1));
  addFramedArt(6.3, y0 + 2.02, 0.35, 1.25, 0.96, Math.PI, createArtDecoSkylinePaintingTexture());

  // Luxury Hotel Ice & Chilled Water Station (Bay S2: X = -2.8, Z = 0.04, facing -Z)
  const iceGroup = new THREE.Group();
  iceGroup.position.set(-2.8, y0, 0.04);
  iceGroup.rotation.y = Math.PI;
  g.add(iceGroup);
  const credenza = new THREE.Mesh(new RoundedBoxGeometry(1.24, 0.9, 0.48, 3, 0.02), darkWalnut);
  credenza.position.y = 0.45;
  iceGroup.add(credenza);
  const credTop = new THREE.Mesh(new RoundedBoxGeometry(1.28, 0.055, 0.52, 3, 0.015), marble);
  credTop.position.y = 0.93;
  iceGroup.add(credTop);
  const stainless = new THREE.MeshStandardMaterial({ color: '#d5dde5', metalness: 0.9, roughness: 0.22 });
  const iceBody = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.62, 0.34, 3, 0.025), stainless);
  iceBody.position.set(-0.24, 1.27, -0.02);
  iceGroup.add(iceBody);
  const alcove = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.26, 0.08),
    new THREE.MeshStandardMaterial({ color: '#171c24', roughness: 0.45 })
  );
  alcove.position.set(-0.24, 1.15, 0.14);
  iceGroup.add(alcove);
  const dripTray = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.022, 0.1), brass);
  dripTray.position.set(-0.24, 1.01, 0.16);
  iceGroup.add(dripTray);
  const iceLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.016, 0.01),
    new THREE.MeshBasicMaterial({ color: '#6ee7ff' })
  );
  iceLed.position.set(-0.24, 1.49, 0.155);
  iceGroup.add(iceLed);
  // Brass serving tray + silver ice bucket + 2 glass tumblers
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.018, 22), brass);
  tray.position.set(0.3, 0.968, 0.02);
  iceGroup.add(tray);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.17, 18), stainless);
  bucket.position.set(0.28, 1.06, -0.02);
  iceGroup.add(bucket);
  const bucketKnob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), brass);
  bucketKnob.position.set(0.28, 1.16, -0.02);
  iceGroup.add(bucketKnob);
  const glassCupMat = new THREE.MeshPhysicalMaterial({
    color: '#dceefa',
    transparent: true,
    opacity: 0.48,
    roughness: 0.06,
  });
  for (const gx of [0.39, 0.22]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.09, 14), glassCupMat);
    cup.position.set(gx, 1.02, 0.09);
    iceGroup.add(cup);
  }
  addCol(-3.45, -2.15, y0, y0 + 1.55, -0.22, 0.34);

  interactables.push({
    id: 'floor2-ice-machine',
    label: () => 'Dispense Chilled Ice & Sparkling Water',
    position: new THREE.Vector3(-2.8, y0 + 1.15, -0.28),
    radius: 2.35,
    onInteract: () => {
      sound.playSwitch();
      onShowToast('Refreshment Station', 'Crisp filtered ice and chilled sparkling water dispensed into a glass tumbler.');
    },
  });

  // Tufted Emerald Velvet Corridor Bench (Bay S3: X = 6.3, Z = 0.02)
  const bench = new THREE.Group();
  bench.position.set(6.3, y0, 0.02);
  g.add(bench);
  const seatBase = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.09, 0.46, 2, 0.02), darkWalnut);
  seatBase.position.y = 0.29;
  bench.add(seatBase);
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.16, 0.44, 4, 0.055), emeraldVelvet);
  cushion.position.y = 0.41;
  bench.add(cushion);
  for (const bx of [-0.6, 0.6]) {
    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.38, 16), emeraldVelvet);
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(bx, 0.51, 0);
    bench.add(bolster);
  }
  for (const lx of [-0.6, 0.6]) {
    for (const lz of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.016, 0.26, 12), brass);
      leg.position.set(lx, 0.13, lz);
      bench.add(leg);
    }
  }
  addCol(5.56, 7.04, y0, y0 + 0.58, -0.24, 0.3);

  // Iconic Brass Birdcage Bellhop Luggage Cart (Bay S4: X = 12.6, Z = -0.08)
  const cart = new THREE.Group();
  cart.position.set(12.6, y0, -0.08);
  g.add(cart);
  const deck = new THREE.Mesh(
    new RoundedBoxGeometry(1.16, 0.075, 0.64, 2, 0.018),
    new THREE.MeshStandardMaterial({ color: '#7a1f2d', roughness: 0.88 })
  );
  deck.position.y = 0.16;
  cart.add(deck);
  const bumper = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.045, 0.7, 2, 0.018), brass);
  bumper.position.y = 0.14;
  cart.add(bumper);
  for (const wx of [-0.48, 0.48]) {
    for (const wz of [-0.24, 0.24]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.036, 16),
        new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.75 })
      );
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.06, wz);
      cart.add(wheel);
    }
  }
  // Birdcage arched brass frame
  for (const wz of [-0.22, 0.22]) {
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.5, 0.19, wz),
      new THREE.Vector3(-0.5, 1.32, wz),
      new THREE.Vector3(-0.28, 1.62, wz * 0.45),
      new THREE.Vector3(0, 1.72, 0),
      new THREE.Vector3(0.28, 1.62, wz * 0.45),
      new THREE.Vector3(0.5, 1.32, wz),
      new THREE.Vector3(0.5, 0.19, wz),
    ]);
    cart.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 28, 0.02, 10, false), brass));
  }
  const cartFinial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), brass);
  cartFinial.position.set(0, 1.77, 0);
  cart.add(cartFinial);
  const hangBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.92, 10), brass);
  hangBar.rotation.z = Math.PI / 2;
  hangBar.position.set(0, 1.48, 0);
  cart.add(hangBar);

  // Two leather suitcases + ribbon-tied hotel gift box
  const bag1 = new THREE.Mesh(
    new RoundedBoxGeometry(0.52, 0.34, 0.24, 3, 0.03),
    new THREE.MeshPhysicalMaterial({ color: '#8f4f28', roughness: 0.46, clearcoat: 0.22 })
  );
  bag1.position.set(-0.2, 0.37, 0.02);
  bag1.rotation.y = 0.08;
  cart.add(bag1);
  const bag2 = new THREE.Mesh(
    new RoundedBoxGeometry(0.42, 0.26, 0.2, 3, 0.026),
    new THREE.MeshPhysicalMaterial({ color: '#3b281c', roughness: 0.44, clearcoat: 0.25 })
  );
  bag2.position.set(-0.18, 0.67, -0.02);
  bag2.rotation.y = -0.1;
  cart.add(bag2);
  const giftBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 0.22, 0.28, 2, 0.012),
    new THREE.MeshStandardMaterial({ color: '#f3ebd8', roughness: 0.65 })
  );
  giftBox.position.set(0.28, 0.31, 0.03);
  giftBox.rotation.y = 0.24;
  cart.add(giftBox);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.286, 0.226, 0.028), brass);
  ribbon.position.copy(giftBox.position);
  ribbon.rotation.y = 0.24;
  cart.add(ribbon);
  addCol(11.98, 13.22, y0, y0 + 1.8, -0.44, 0.28);

  interactables.push({
    id: 'floor2-luggage-cart',
    label: () => 'Inspect Bellhop Luggage Cart',
    position: new THREE.Vector3(12.6, y0 + 1.0, -0.48),
    radius: 2.35,
    onInteract: () => {
      sound.playSwitch();
      onShowToast('Bellhop Trolley', 'Monogrammed leather trunks awaiting check-in for the Penthouse Suite.');
    },
  });

  // Carved Travertine Marble Elevator Portal Surround (West wall X = -11.92, clear of call button Z = -0.52!)
  for (const pz of [-2.8, -0.8]) {
    const pier = new THREE.Mesh(new RoundedBoxGeometry(0.16, 2.86, 0.16, 2, 0.015), travertine);
    pier.position.set(-11.88, y0 + 1.43, pz);
    g.add(pier);
  }
  const elevLintel = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.2, 2.18, 2, 0.016), travertine);
  elevLintel.position.set(-11.88, y0 + 2.83, -1.8);
  g.add(elevLintel);
  const elevReveal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.024, 1.86), brass);
  elevReveal.position.set(-11.85, y0 + 2.74, -1.8);
  g.add(elevReveal);

  // 3 Sculpted Ceramic Potted Corridor Palms
  const addPalm = (px: number, pz: number, scale = 0.92) => {
    const pg = new THREE.Group();
    pg.position.set(px, y0, pz);
    const pot = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, 0),
          new THREE.Vector2(0.18 * scale, 0),
          new THREE.Vector2(0.24 * scale, 0.28 * scale),
          new THREE.Vector2(0.21 * scale, 0.48 * scale),
          new THREE.Vector2(0.17 * scale, 0.48 * scale),
        ],
        18
      ),
      marble
    );
    pg.add(pot);
    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(0.17 * scale, 16),
      new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.95 })
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.45 * scale;
    pg.add(soil);
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#2e663d',
      roughness: 0.56,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.016, 0.8 * scale, 6),
        new THREE.MeshStandardMaterial({ color: '#355c37', roughness: 0.72 })
      );
      stem.position.set(Math.cos(a) * 0.14 * scale, 0.78 * scale, Math.sin(a) * 0.14 * scale);
      stem.rotation.z = -Math.cos(a) * 0.4;
      stem.rotation.x = Math.sin(a) * 0.4;
      pg.add(stem);
      const blade = new THREE.Mesh(new THREE.SphereGeometry(0.19 * scale, 10, 8), leafMat);
      blade.scale.set(1.55, 0.18, 0.65);
      blade.position.set(Math.cos(a) * 0.34 * scale, 1.12 * scale, Math.sin(a) * 0.34 * scale);
      blade.rotation.y = -a;
      pg.add(blade);
    }
    g.add(pg);
  };
  addPalm(-11.4, -3.45, 0.94);
  addPalm(-11.4, -0.05, 0.94);
  addPalm(15.18, -0.15, 0.88);

  // Illuminated hanging double-sided EXIT sign near stairwell (X = 10.6, Z = -1.8)
  const exitGroup = new THREE.Group();
  exitGroup.position.set(10.6, y0 + 3.92, -1.8);
  exitGroup.rotation.y = Math.PI / 2;
  const exitTex = createSignTexture('EXIT →', '#101c1a', '#6ef5ae', '#d8ad56', 256, 96);
  const exitBox = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.3, 0.05, 2, 0.01), brass);
  exitGroup.add(exitBox);
  const exitFaceMat = new THREE.MeshBasicMaterial({ map: exitTex });
  for (const sz of [0.028, -0.028]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), exitFaceMat);
    face.position.z = sz;
    if (sz < 0) face.rotation.y = Math.PI;
    exitGroup.add(face);
  }
  for (const rx of [-0.24, 0.24]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.56, 8), brass);
    rod.position.set(rx, 0.42, 0);
    exitGroup.add(rod);
  }
  g.add(exitGroup);

  // Brass-framed Fire Extinguisher Cabinet (Bay N4: X = 9.0, y0 + 1.26, Z = -3.91)
  const extCab = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.62, 0.08, 2, 0.012), brass);
  extCab.position.set(9.0, y0 + 1.26, -3.91);
  g.add(extCab);
  const extInterior = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.52, 0.02),
    new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7 })
  );
  extInterior.position.set(9.0, y0 + 1.26, -3.868);
  g.add(extInterior);
  const extCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.38, 16),
    new THREE.MeshStandardMaterial({ color: '#c42b2b', roughness: 0.32, metalness: 0.35 })
  );
  extCyl.position.set(9.0, y0 + 1.2, -3.84);
  g.add(extCyl);
  const extGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.52),
    new THREE.MeshPhysicalMaterial({ color: '#dff0fa', transparent: true, opacity: 0.26, roughness: 0.05 })
  );
  extGlass.position.set(9.0, y0 + 1.26, -3.822);
  g.add(extGlass);

  return { colliders, interactables };
}

function playDoorKnock(sound: SoundEngine): void {
  sound.playDoor(false);
}
