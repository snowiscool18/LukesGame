import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AABBCollider, Interactable } from './types';
import {
  createAlarmClockTexture,
  createDuvetTexture,
  createGlowSpriteTexture,
  createLaptopKeyboardTexture,
  createLaptopScreenTexture,
  createNoiseBumpTexture,
  createPaintingTexture,
  createSuiteRugTexture,
  createTvBroadcastTexture,
  createWalnutTexture,
} from './textures';
import { SoundEngine } from './audio';
import { buildLuxurySuiteShower } from './suiteShower';

export interface SuiteFurnitureResult {
  colliders: AABBCollider[];
  interactables: Interactable[];
  lampShadeMats: THREE.MeshStandardMaterial[];
  bulbGlowSprites: THREE.Sprite[];
  tvScreenMat: THREE.MeshBasicMaterial;
  tvBroadcastTex: THREE.CanvasTexture;
  curtainL: THREE.Group;
  curtainR: THREE.Group;
  suiteLight: THREE.PointLight;
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
  setShowerRunning: (on: boolean) => void;
}

export interface SuiteFurnitureCallbacks {
  onSleepInBed: () => void;
  onShowToast: (speaker: string, text: string) => void;
  onToggleLamps: () => boolean;
  onToggleTv: () => boolean;
}

function makeRoundedPillGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.5, 22, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);
    // Slightly flatten bottom & plump center like a real feather hotel pillow
    if (vy < 0) vy *= 0.72;
    const edge = Math.max(Math.abs(vx), Math.abs(vz)) * 2;
    const pinch = 1.0 - Math.pow(edge, 3) * 0.25;
    pos.setXYZ(i, vx * w, vy * h * pinch, vz * d);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildRoundedSuite204Furniture(
  parent: THREE.Group,
  y0: number,
  sound: SoundEngine,
  callbacks: SuiteFurnitureCallbacks
): SuiteFurnitureResult {
  const g = new THREE.Group();
  parent.add(g);

  const colliders: AABBCollider[] = [];
  const interactables: Interactable[] = [];
  const lampShadeMats: THREE.MeshStandardMaterial[] = [];
  const bulbGlowSprites: THREE.Sprite[] = [];

  const addCol = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) => {
    colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, active: true, surface: 'wood' });
  };

  // === RICH TACTILE PBR MATERIALS ===
  const walnutMap = createWalnutTexture(2, 2);
  const walnutBump = createNoiseBumpTexture(0.24, 6, 6);
  const fabricBump = createNoiseBumpTexture(0.42, 10, 10);

  const walnutMat = new THREE.MeshPhysicalMaterial({
    map: walnutMap,
    bumpMap: walnutBump,
    bumpScale: 0.014,
    roughness: 0.36,
    clearcoat: 0.32,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.95,
  });
  const darkWalnutMat = new THREE.MeshPhysicalMaterial({
    map: walnutMap,
    color: '#a38068',
    bumpMap: walnutBump,
    bumpScale: 0.012,
    roughness: 0.32,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#ddb462',
    metalness: 0.92,
    roughness: 0.2,
    envMapIntensity: 1.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e0e6ed',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });
  const marbleMat = new THREE.MeshPhysicalMaterial({
    color: '#f2ece1',
    roughness: 0.14,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.25,
  });
  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: '#fafaf7',
    roughness: 0.12,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.2,
  });
  const boucleMat = new THREE.MeshStandardMaterial({
    color: '#e8e0d2',
    bumpMap: fabricBump,
    bumpScale: 0.025,
    roughness: 0.95,
  });
  const velvetHeadboardMat = new THREE.MeshStandardMaterial({
    color: '#344257',
    bumpMap: fabricBump,
    bumpScale: 0.022,
    roughness: 0.88,
  });
  const cognacLeatherMat = new THREE.MeshPhysicalMaterial({
    color: '#b86a3b',
    bumpMap: fabricBump,
    bumpScale: 0.014,
    roughness: 0.44,
    clearcoat: 0.22,
    clearcoatRoughness: 0.35,
  });
  const duvetMat = new THREE.MeshStandardMaterial({
    map: createDuvetTexture(),
    bumpMap: fabricBump,
    bumpScale: 0.018,
    roughness: 0.92,
  });
  const blanketMat = new THREE.MeshStandardMaterial({
    color: '#254a5c',
    bumpMap: fabricBump,
    bumpScale: 0.024,
    roughness: 0.9,
  });
  const pillowMat = new THREE.MeshStandardMaterial({
    color: '#fbfaf7',
    bumpMap: fabricBump,
    bumpScale: 0.014,
    roughness: 0.88,
  });
  const accentPillowMat = new THREE.MeshStandardMaterial({
    color: '#c98842',
    bumpMap: fabricBump,
    bumpScale: 0.02,
    roughness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#f5efe3',
    roughness: 0.6,
  });
  const glowTex = createGlowSpriteTexture();

  // === ARCHITECTURAL BASEBOARD & CROWN MOLDING TRIM ===
  const addMolding = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.015), trimMat);
    m.position.set(x, y, z);
    g.add(m);
  };
  // West, East & North room baseboards + crown molding (skip West marble shower wall Z ∈ [3.70, 5.32])
  addMolding(-6.36, y0 + 0.08, 2.19, 0.05, 0.16, 3.02);
  addMolding(-6.36, y0 + 0.08, 7.54, 0.05, 0.16, 4.12);
  addMolding(6.36, y0 + 0.08, 5.1, 0.05, 0.16, 9.0);
  addMolding(-1.9, y0 + 0.08, 0.7, 8.9, 0.16, 0.05);
  addMolding(5.25, y0 + 0.08, 0.7, 2.25, 0.16, 0.05);
  // Crown molding strips near ceiling
  addMolding(-6.34, y0 + 4.56, 5.1, 0.1, 0.14, 9.0);
  addMolding(6.34, y0 + 4.56, 5.1, 0.1, 0.14, 9.0);
  addMolding(0, y0 + 4.56, 0.74, 12.8, 0.14, 0.1);
  addMolding(0, y0 + 4.56, 9.6, 12.8, 0.14, 0.1);

  // Subtle ceiling recessed downlight trims
  const downlightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.12, 0.96) });
  for (const [lx, lz] of [
    [-0.85, 4.2],
    [3.8, 3.8],
    [3.8, 7.2],
    [-2.5, 7.2],
  ]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 20), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(lx, y0 + 4.62, lz);
    g.add(ring);
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), downlightMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(lx, y0 + 4.615, lz);
    g.add(bulb);
  }

  // === ROUNDED FRAMED ARTWORK ===
  const addRoundedFrameArt = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    variant: number
  ) => {
    const frameGroup = new THREE.Group();
    frameGroup.position.set(x, y, z);
    frameGroup.rotation.y = rotY;
    const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.12, h + 0.12, 0.055, 3, 0.025), brassMat);
    frameGroup.add(frame);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: createPaintingTexture(variant) })
    );
    art.position.z = 0.031;
    frameGroup.add(art);
    g.add(frameGroup);
  };
  addRoundedFrameArt(-0.85, y0 + 2.52, 0.72, 0, 1.78, 1.24, 0);
  addRoundedFrameArt(-3.39, y0 + 2.15, 1.85, Math.PI / 2, 1.38, 1.02, 1);

  // === PLUSH ROUNDED AREA RUG ===
  const rug = new THREE.Mesh(
    new RoundedBoxGeometry(4.4, 0.03, 4.3, 3, 0.015),
    new THREE.MeshStandardMaterial({
      map: createSuiteRugTexture(),
      bumpMap: fabricBump,
      bumpScale: 0.03,
      roughness: 0.96,
    })
  );
  rug.position.set(-0.85, y0 + 0.015, 3.25);
  rug.receiveShadow = true;
  g.add(rug);

  // === SCULPTED LUXURY KING BED (Curved Channel-Tufted Headboard, Rounded Mattress, Plush Pillows & Draped Throw) ===
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-0.85, y0, 2.2);
  g.add(bedGroup);

  // 4 Tapered Turned Walnut Legs with Brass Ferrules
  const legGeo = new THREE.CylinderGeometry(0.055, 0.038, 0.18, 12);
  const ferruleGeo = new THREE.CylinderGeometry(0.04, 0.036, 0.05, 12);
  for (const lx of [-1.05, 1.05]) {
    for (const lz of [-1.08, 1.1]) {
      const leg = new THREE.Mesh(legGeo, darkWalnutMat);
      leg.position.set(lx, 0.09, lz);
      bedGroup.add(leg);
      const fer = new THREE.Mesh(ferruleGeo, brassMat);
      fer.position.set(lx, 0.025, lz);
      bedGroup.add(fer);
    }
  }

  // Softly Rounded Upholstered Bed Base Frame
  const bedFrame = new THREE.Mesh(
    new RoundedBoxGeometry(2.38, 0.28, 2.52, 4, 0.08),
    darkWalnutMat
  );
  bedFrame.position.set(0, 0.28, 0.0);
  bedFrame.castShadow = true;
  bedFrame.receiveShadow = true;
  bedGroup.add(bedFrame);

  // Channel-Tufted Arched Velvet Headboard (vertical plush rounded ribs!)
  const hbBack = new THREE.Mesh(
    new RoundedBoxGeometry(2.58, 1.38, 0.12, 4, 0.05),
    darkWalnutMat
  );
  hbBack.position.set(0, 0.88, -1.36);
  bedGroup.add(hbBack);

  const channelCount = 9;
  const chW = 2.42 / channelCount;
  for (let i = 0; i < channelCount; i++) {
    const cx = -1.21 + (i + 0.5) * chW;
    // Graceful gentle arch peak in the center!
    const distCenter = Math.abs(i - (channelCount - 1) / 2) / ((channelCount - 1) / 2);
    const chH = 1.18 + (1 - distCenter * distCenter) * 0.18;
    const rib = new THREE.Mesh(
      new RoundedBoxGeometry(chW - 0.015, chH, 0.14, 4, 0.055),
      velvetHeadboardMat
    );
    rib.position.set(cx, 0.26 + chH / 2, -1.26);
    bedGroup.add(rib);
  }
  // Brass accent inlay strip beneath headboard arch
  const hbBrass = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.04, 0.04, 2, 0.015), brassMat);
  hbBrass.position.set(0, 1.6, -1.35);
  bedGroup.add(hbBrass);

  // Plush Beveled Mattress + Quilted Overhanging Rounded Duvet
  const mattress = new THREE.Mesh(
    new RoundedBoxGeometry(2.22, 0.26, 2.34, 5, 0.08),
    pillowMat
  );
  mattress.position.set(0, 0.5, -0.02);
  bedGroup.add(mattress);

  const duvet = new THREE.Mesh(
    new RoundedBoxGeometry(2.34, 0.24, 1.88, 6, 0.1),
    duvetMat
  );
  duvet.position.set(0, 0.62, 0.26);
  duvet.receiveShadow = true;
  bedGroup.add(duvet);

  // Draped Folded Duvet Turn-Down Cuff
  const cuff = new THREE.Mesh(
    new RoundedBoxGeometry(2.3, 0.11, 0.34, 5, 0.05),
    pillowMat
  );
  cuff.position.set(0, 0.72, -0.58);
  cuff.rotation.x = 0.14;
  bedGroup.add(cuff);

  // Sculpted Velvet Throw Blanket draped smoothly across foot of bed & curving down both sides!
  const throwTop = new THREE.Mesh(
    new RoundedBoxGeometry(2.4, 0.12, 0.78, 5, 0.055),
    blanketMat
  );
  throwTop.position.set(0, 0.71, 0.76);
  bedGroup.add(throwTop);
  for (const sx of [-1.18, 1.18]) {
    const drape = new THREE.Mesh(
      new RoundedBoxGeometry(0.11, 0.38, 0.74, 4, 0.05),
      blanketMat
    );
    drape.position.set(sx, 0.53, 0.76);
    bedGroup.add(drape);
  }

  // 2 Plump Rear Euro Pillows + 2 Standard Sleeping Pillows + 2 Accent Lumbar Cushions
  const euroGeo = makeRoundedPillGeo(0.76, 0.52, 0.22);
  for (const px of [-0.52, 0.52]) {
    const euro = new THREE.Mesh(euroGeo, duvetMat);
    euro.position.set(px, 0.86, -1.04);
    euro.rotation.x = -0.28;
    bedGroup.add(euro);
  }
  const stdPillowGeo = makeRoundedPillGeo(0.84, 0.26, 0.52);
  for (const px of [-0.52, 0.52]) {
    const p = new THREE.Mesh(stdPillowGeo, pillowMat);
    p.position.set(px, 0.79, -0.78);
    p.rotation.x = 0.22;
    bedGroup.add(p);
  }
  const lumbarGeo = makeRoundedPillGeo(0.54, 0.24, 0.22);
  const lumbarL = new THREE.Mesh(lumbarGeo, accentPillowMat);
  lumbarL.position.set(-0.42, 0.8, -0.52);
  lumbarL.rotation.set(0.18, 0.12, -0.04);
  bedGroup.add(lumbarL);

  const lumbarR = new THREE.Mesh(lumbarGeo, blanketMat);
  lumbarR.position.set(0.42, 0.8, -0.5);
  lumbarR.rotation.set(0.2, -0.1, 0.05);
  bedGroup.add(lumbarR);

  // Upholstered End-of-Bed Bench (rounded boucle seat + brass sled base)
  const benchSeat = new THREE.Mesh(new RoundedBoxGeometry(1.65, 0.16, 0.46, 5, 0.07), boucleMat);
  benchSeat.position.set(0, 0.42, 1.62);
  bedGroup.add(benchSeat);
  for (const bx of [-0.66, 0.66]) {
    const bLeg = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.36, 0.38, 3, 0.015), brassMat);
    bLeg.position.set(bx, 0.18, 1.62);
    bedGroup.add(bLeg);
  }

  // Bed Collider & Interaction
  addCol(-2.05, 0.35, y0, y0 + 1.5, 0.72, 3.5);
  addCol(-1.7, 0.0, y0, y0 + 0.55, 3.58, 4.08);
  interactables.push({
    id: 'suite-bed',
    label: () => 'Rest in Bed (Advance Time of Day)',
    position: new THREE.Vector3(-0.85, y0 + 0.85, 2.3),
    radius: 2.7,
    onInteract: () => callbacks.onSleepInBed(),
  });

  // === ROUNDED WALNUT NIGHTSTANDS, SCULPTED LATHE LAMPS & DIGITAL CLOCK ===
  const lampBaseProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.11, 0.025),
    new THREE.Vector2(0.06, 0.06),
    new THREE.Vector2(0.115, 0.16),
    new THREE.Vector2(0.09, 0.27),
    new THREE.Vector2(0.028, 0.33),
    new THREE.Vector2(0.028, 0.44),
  ];
  const lampBaseGeo = new THREE.LatheGeometry(lampBaseProfile, 24);
  const shadeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.22, 0.0),
      new THREE.Vector2(0.16, 0.27),
    ],
    24
  );

  for (const nx of [-2.45, 0.75]) {
    const ns = new THREE.Group();
    ns.position.set(nx, y0, 1.12);
    g.add(ns);

    // Tapered rounded legs
    for (const lx of [-0.22, 0.22]) {
      for (const lz of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.2, 10), darkWalnutMat);
        leg.position.set(lx, 0.1, lz);
        ns.add(leg);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.04, 10), brassMat);
        cap.position.set(lx, 0.02, lz);
        ns.add(cap);
      }
    }

    // Softly rounded walnut drawer cabinet + rounded marble top
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.38, 0.54, 4, 0.055), walnutMat);
    body.position.y = 0.38;
    ns.add(body);
    const nsTop = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.045, 0.58, 3, 0.02), marbleMat);
    nsTop.position.y = 0.59;
    ns.add(nsTop);

    // Dual drawer seams & curved brass drawer pulls
    for (const dy of [0.3, 0.47]) {
      const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 8), brassMat);
      pull.rotation.z = Math.PI / 2;
      pull.position.set(0, dy, 0.285);
      ns.add(pull);
    }

    // Sculpted ceramic/brass bedside lamp with warm glowing shade
    const lampBase = new THREE.Mesh(lampBaseGeo, brassMat);
    lampBase.position.set(0, 0.61, -0.02);
    ns.add(lampBase);

    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#fff4dc',
      emissive: new THREE.Color('#ffcb75'),
      emissiveIntensity: 1.05,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    lampShadeMats.push(shadeMat);
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.set(0, 0.94, -0.02);
    ns.add(shade);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ffd78c',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    halo.position.set(0, 1.08, -0.02);
    halo.scale.set(1.15, 1.15, 1);
    ns.add(halo);
    bulbGlowSprites.push(halo);

    addCol(nx - 0.34, nx + 0.34, y0, y0 + 0.68, 0.82, 1.44);
  }

  // Sleek rounded digital alarm clock on right nightstand
  const clockBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.11, 0.1, 3, 0.025),
    new THREE.MeshStandardMaterial({ color: '#171b24', roughness: 0.3, metalness: 0.4 })
  );
  clockBody.position.set(0.54, y0 + 0.67, 1.3);
  clockBody.rotation.y = -0.35;
  g.add(clockBody);
  const clockFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.085),
    new THREE.MeshBasicMaterial({ map: createAlarmClockTexture() })
  );
  clockFace.position.set(0.522, y0 + 0.67, 1.349);
  clockFace.rotation.y = -0.35;
  g.add(clockFace);

  // Small ceramic water carafe + glass on left nightstand
  const carafeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.055, 0.0),
      new THREE.Vector2(0.062, 0.08),
      new THREE.Vector2(0.032, 0.18),
      new THREE.Vector2(0.04, 0.22),
    ],
    18
  );
  const glassCarafe = new THREE.Mesh(
    carafeGeo,
    new THREE.MeshPhysicalMaterial({ color: '#d7eef7', roughness: 0.06, transparent: true, opacity: 0.58 })
  );
  glassCarafe.position.set(-2.24, y0 + 0.615, 1.28);
  g.add(glassCarafe);

  const suiteLight = new THREE.PointLight('#ffdca3', 14, 18, 1.4);
  suiteLight.position.set(0.6, y0 + 3.05, 4.5);
  g.add(suiteLight);

  interactables.push({
    id: 'suite-lamps',
    label: () => 'Toggle Bedside Lamps',
    position: new THREE.Vector3(0.75, y0 + 1.0, 1.12),
    radius: 2.5,
    onInteract: () => {
      const on = callbacks.onToggleLamps();
      suiteLight.intensity = on ? 14 : 2.5;
      lampShadeMats.forEach((m) => (m.emissiveIntensity = on ? 1.05 : 0.05));
      bulbGlowSprites.forEach((s) => ((s.material as THREE.SpriteMaterial).opacity = on ? 0.42 : 0));
      sound.playSwitch();
    },
  });

  // === ROUNDED WORK DESK, ERGONOMIC CHAIR, LAPTOP, COFFEE MUG & ARCHED DESK LAMP ===
  const deskGroup = new THREE.Group();
  deskGroup.position.set(5.86, y0, 6.6);
  g.add(deskGroup);

  // Softly beveled walnut desk surface
  const deskTop = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.06, 2.38, 4, 0.025), walnutMat);
  deskTop.position.set(0, 0.77, 0);
  deskTop.castShadow = true;
  deskGroup.add(deskTop);
  // 4 Tapered desk legs with brass feet
  for (const lx of [-0.32, 0.32]) {
    for (const lz of [-1.04, 1.04]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 0.74, 10), darkWalnutMat);
      leg.position.set(lx, 0.37, lz);
      deskGroup.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.08, 10), brassMat);
      foot.position.set(lx, 0.04, lz);
      deskGroup.add(foot);
    }
  }
  // Rounded drawer unit under south end
  const deskDrawer = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.14, 0.78, 3, 0.03), darkWalnutMat);
  deskDrawer.position.set(0.02, 0.67, 0.68);
  deskGroup.add(deskDrawer);

  // === REALISTIC HINGED UNIBODY ALUMINUM LAPTOP (Keyboard, Trackpad, Dark Bezel, AureliaOS Screen) ===
  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(-0.04, 0.802, -0.1);
  deskGroup.add(laptopGroup);

  const laptopAlumMat = new THREE.MeshStandardMaterial({
    color: '#c8ced8',
    metalness: 0.86,
    roughness: 0.24,
    envMapIntensity: 1.25,
  });
  const laptopFootMat = new THREE.MeshStandardMaterial({ color: '#181b21', roughness: 0.9 });
  const laptopBezelMat = new THREE.MeshPhysicalMaterial({
    color: '#101319',
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.8,
    clearcoatRoughness: 0.08,
  });

  // 4 Tiny rubber feet resting cleanly on walnut desk top
  for (const fx of [-0.125, 0.125]) {
    for (const fz of [-0.185, 0.185]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 10), laptopFootMat);
      foot.position.set(fx, 0.002, fz);
      laptopGroup.add(foot);
    }
  }

  // Rounded aluminum lower chassis (front edge at -X facing the desk chair!)
  const laptopBase = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.014, 0.43, 3, 0.005), laptopAlumMat);
  laptopBase.position.set(0, 0.01, 0);
  laptopGroup.add(laptopBase);

  // Full QWERTY keyboard deck recessed cleanly on top of base (facing chair at -X)
  const kbMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.365, 0.155),
    new THREE.MeshStandardMaterial({ map: createLaptopKeyboardTexture(), roughness: 0.65 })
  );
  kbMesh.rotation.x = -Math.PI / 2;
  kbMesh.rotation.z = -Math.PI / 2;
  kbMesh.position.set(0.032, 0.0176, 0);
  laptopGroup.add(kbMesh);

  // Subtle glass trackpad in front of keyboard (-X palmrest)
  const trackpad = new THREE.Mesh(
    new RoundedBoxGeometry(0.086, 0.002, 0.135, 2, 0.001),
    new THREE.MeshStandardMaterial({ color: '#aeb6c2', metalness: 0.55, roughness: 0.18 })
  );
  trackpad.position.set(-0.095, 0.0172, 0);
  laptopGroup.add(trackpad);

  // Precision dark hinge cylinder connecting base & lid at rear (+X edge)
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.31, 14), laptopFootMat);
  hinge.rotation.x = Math.PI / 2;
  hinge.position.set(0.146, 0.017, 0);
  laptopGroup.add(hinge);

  // Shared hinged lid pivot group — lid shell, glass bezel, screen & webcam all rotate together cleanly!
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0.146, 0.018, 0);
  lidPivot.rotation.z = -0.26; // Open ~105° toward the desk chair!
  laptopGroup.add(lidPivot);

  const lidW = 0.011;
  const lidH = 0.275;
  const lidD = 0.425;

  const lidShell = new THREE.Mesh(new RoundedBoxGeometry(lidW, lidH, lidD, 3, 0.004), laptopAlumMat);
  lidShell.position.set(0, lidH / 2, 0);
  lidPivot.add(lidShell);

  // Dark glass display bezel mounted flush on local -X inner face
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(lidD - 0.018, lidH - 0.018), laptopBezelMat);
  bezel.rotation.y = -Math.PI / 2;
  bezel.position.set(-lidW / 2 - 0.0008, lidH / 2, 0);
  lidPivot.add(bezel);

  // Crisp glowing AureliaOS desktop screen flush just inside the bezel (zero clipping!)
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(lidD - 0.036, lidH - 0.044),
    new THREE.MeshBasicMaterial({ map: createLaptopScreenTexture() })
  );
  scr.rotation.y = -Math.PI / 2;
  scr.position.set(-lidW / 2 - 0.0018, lidH / 2 + 0.004, 0);
  lidPivot.add(scr);

  // Tiny centered FaceTime camera lens in top bezel
  const webcam = new THREE.Mesh(
    new THREE.CircleGeometry(0.0038, 10),
    new THREE.MeshBasicMaterial({ color: '#1f4f38' })
  );
  webcam.rotation.y = -Math.PI / 2;
  webcam.position.set(-lidW / 2 - 0.0019, lidH - 0.014, 0);
  lidPivot.add(webcam);

  // Sculpted Ceramic Coffee Mug with Dark Coffee Inside & Curved Handle
  const mugGroup = new THREE.Group();
  mugGroup.position.set(-0.14, 0.8, 0.34);
  deskGroup.add(mugGroup);
  const mug = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.044, 0),
        new THREE.Vector2(0.047, 0.092),
        new THREE.Vector2(0.041, 0.096),
        new THREE.Vector2(0.037, 0.072),
      ],
      20
    ),
    porcelainMat
  );
  mugGroup.add(mug);
  const coffee = new THREE.Mesh(
    new THREE.CircleGeometry(0.039, 18),
    new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.12 })
  );
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.082;
  mugGroup.add(coffee);
  const mugHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.044, 0.074, 0),
    new THREE.Vector3(0.072, 0.068, 0),
    new THREE.Vector3(0.072, 0.028, 0),
    new THREE.Vector3(0.042, 0.02, 0),
  ]);
  mugGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mugHandleCurve, 14, 0.008, 8, false), porcelainMat));

  // Curved Brass Gooseneck Desk Lamp
  const deskLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.026, 16), brassMat);
  deskLampBase.position.set(0.18, 0.812, -0.82);
  deskGroup.add(deskLampBase);
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.82, -0.82),
    new THREE.Vector3(0.24, 1.12, -0.82),
    new THREE.Vector3(0.08, 1.32, -0.68),
    new THREE.Vector3(-0.08, 1.24, -0.58),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 18, 0.012, 8, false), brassMat);
  deskGroup.add(neck);
  const domeShade = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    brassMat
  );
  domeShade.position.set(-0.08, 1.22, -0.58);
  deskGroup.add(domeShade);

  // === DESIGNER MID-CENTURY SWIVEL DESK CHAIR (Connected 5-star caster base + curved spine + armrests) ===
  const dChair = new THREE.Group();
  dChair.position.set(4.85, y0, 6.45);
  dChair.rotation.y = Math.PI / 2 - 0.18;
  g.add(dChair);

  const casterMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.72, metalness: 0.15 });
  const mechMat = new THREE.MeshStandardMaterial({ color: '#22262e', roughness: 0.45, metalness: 0.65 });

  // Central chrome hub + pneumatic gas lift cylinder + under-seat tilt mechanism plate
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.085, 20), chromeMat);
  hub.position.y = 0.115;
  dChair.add(hub);

  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), chromeMat);
  hubCap.position.y = 0.155;
  dChair.add(hubCap);

  const stemLower = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.14, 16), mechMat);
  stemLower.position.y = 0.21;
  dChair.add(stemLower);

  const stemUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.2, 16), chromeMat);
  stemUpper.position.y = 0.34;
  dChair.add(stemUpper);

  const underPlate = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.045, 0.28, 3, 0.014), mechMat);
  underPlate.position.set(0, 0.42, -0.01);
  dChair.add(underPlate);

  // Height adjustment lever under right side of seat
  const leverStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 8), chromeMat);
  leverStem.rotation.z = Math.PI / 2;
  leverStem.position.set(0.18, 0.415, 0.04);
  dChair.add(leverStem);
  const leverKnob = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.018, 0.032, 2, 0.007), mechMat);
  leverKnob.position.set(0.26, 0.415, 0.04);
  dChair.add(leverKnob);

  // Clean 5-star base using per-spoke Y rotation (every spoke joins cleanly inside central hub!)
  const spokeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.118, 0.032),
    new THREE.Vector3(0, 0.106, 0.16),
    new THREE.Vector3(0, 0.068, 0.285),
  ]);
  const spokeGeo = new THREE.TubeGeometry(spokeCurve, 14, 0.017, 10, false);
  const casterWheelGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.032, 14);
  casterWheelGeo.rotateZ(Math.PI / 2);

  for (let i = 0; i < 5; i++) {
    const legGroup = new THREE.Group();
    legGroup.rotation.y = (i / 5) * Math.PI * 2;
    dChair.add(legGroup);

    const spoke = new THREE.Mesh(spokeGeo, chromeMat);
    legGroup.add(spoke);

    const casterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.042, 10), chromeMat);
    casterStem.position.set(0, 0.048, 0.285);
    legGroup.add(casterStem);

    const casterHood = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 12), mechMat);
    casterHood.position.set(0, 0.035, 0.285);
    legGroup.add(casterHood);

    const wheel = new THREE.Mesh(casterWheelGeo, casterMat);
    wheel.position.set(0, 0.026, 0.285);
    legGroup.add(wheel);
  }

  // Ergonomic Rounded Seat Cushion (with front waterfall edge & subtle walnut bottom shell)
  const seatPan = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.045, 0.5, 4, 0.02), darkWalnutMat);
  seatPan.position.set(0, 0.452, 0.01);
  dChair.add(seatPan);

  const dSeat = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.085, 0.49, 5, 0.038), cognacLeatherMat);
  dSeat.position.set(0, 0.505, 0.015);
  dSeat.castShadow = true;
  dChair.add(dSeat);

  // Curved Chrome Support Spine joining under-seat plate solidly into rear of backrest
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.42, -0.06),
    new THREE.Vector3(0, 0.42, -0.29),
    new THREE.Vector3(0, 0.52, -0.34),
    new THREE.Vector3(0, 0.72, -0.31),
  ]);
  dChair.add(new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 22, 0.022, 12, false), chromeMat));

  const spineBracket = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.08, 0.035, 3, 0.012), chromeMat);
  spineBracket.position.set(0, 0.72, -0.305);
  spineBracket.rotation.x = -0.14;
  dChair.add(spineBracket);

  // Sculpted Bentwood Rear Shell + Tufted Reclined Cognac Backrest Cushion
  const backAssembly = new THREE.Group();
  backAssembly.position.set(0, 0.75, -0.255);
  backAssembly.rotation.x = -0.14;
  dChair.add(backAssembly);

  const backWood = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.42, 0.042, 4, 0.02), darkWalnutMat);
  backWood.position.set(0, 0, -0.026);
  backAssembly.add(backWood);

  for (let r = 0; r < 3; r++) {
    const ry = -0.125 + r * 0.125;
    const rib = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.12, 0.072, 4, 0.034), cognacLeatherMat);
    rib.position.set(0, ry, 0.012);
    backAssembly.add(rib);
  }

  // Curved Chrome Loop Armrests with Padded Cognac Leather Caps
  for (const side of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.23, 0.46, 0.05),
      new THREE.Vector3(side * 0.31, 0.49, 0.05),
      new THREE.Vector3(side * 0.31, 0.67, 0.04),
      new THREE.Vector3(side * 0.31, 0.67, -0.18),
      new THREE.Vector3(side * 0.25, 0.66, -0.25),
    ]);
    dChair.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 22, 0.013, 10, false), chromeMat));

    const armPad = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.028, 0.24, 3, 0.012), cognacLeatherMat);
    armPad.position.set(side * 0.31, 0.688, -0.065);
    dChair.add(armPad);
  }

  addCol(5.42, 6.32, y0, y0 + 0.88, 5.38, 7.82);

  // === ROUNDED BOUCLÉ READING ARMCHAIR, ROUND MARBLE TABLE, CERAMIC VASE & ARCHED FLOOR LAMP ===
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-4.55, y0, 7.55);
  chairGroup.rotation.y = 0.55;
  g.add(chairGroup);

  // Tapered angled walnut legs with brass feet
  for (const lx of [-0.32, 0.32]) {
    for (const lz of [-0.3, 0.3]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 0.28, 10), walnutMat);
      leg.position.set(lx, 0.14, lz);
      leg.rotation.z = -lx * 0.22;
      chairGroup.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.05, 10), brassMat);
      foot.position.set(lx - Math.sign(lx) * 0.008, 0.025, lz);
      chairGroup.add(foot);
    }
  }
  // Plush curved seat & wrap-around rounded backrest + sculpted armrests
  const seatCushion = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.2, 0.78, 5, 0.085), cognacLeatherMat);
  seatCushion.position.set(0, 0.36, 0.03);
  chairGroup.add(seatCushion);

  const armBackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.4, 0.56, 0.28),
    new THREE.Vector3(-0.42, 0.64, -0.05),
    new THREE.Vector3(-0.3, 0.74, -0.34),
    new THREE.Vector3(0, 0.78, -0.38),
    new THREE.Vector3(0.3, 0.74, -0.34),
    new THREE.Vector3(0.42, 0.64, -0.05),
    new THREE.Vector3(0.4, 0.56, 0.28),
  ]);
  chairGroup.add(new THREE.Mesh(new THREE.TubeGeometry(armBackCurve, 32, 0.105, 14, false), cognacLeatherMat));

  const lowerBack = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.42, 0.15, 5, 0.07), cognacLeatherMat);
  lowerBack.position.set(0, 0.55, -0.34);
  chairGroup.add(lowerBack);

  for (const sx of [-0.41, 0.41]) {
    const sidePanel = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.3, 0.62, 4, 0.065), cognacLeatherMat);
    sidePanel.position.set(sx, 0.44, 0.02);
    chairGroup.add(sidePanel);
  }

  const backPillow = new THREE.Mesh(makeRoundedPillGeo(0.66, 0.46, 0.18), boucleMat);
  backPillow.position.set(0, 0.62, -0.2);
  backPillow.rotation.x = -0.22;
  chairGroup.add(backPillow);
  addCol(-5.15, -3.95, y0, y0 + 1.0, 6.95, 8.15);

  // Round Fluted Walnut & Marble Side Table
  const stGroup = new THREE.Group();
  stGroup.position.set(-3.35, y0, 7.75);
  g.add(stGroup);
  const stBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 24), brassMat);
  stBase.position.y = 0.02;
  stGroup.add(stBase);
  const stPed = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.52, 20), walnutMat);
  stPed.position.y = 0.28;
  stGroup.add(stPed);
  const stTop = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.38, 0.045, 28), marbleMat);
  stTop.position.y = 0.56;
  stGroup.add(stTop);

  // Ceramic Sculpted Vase with Botanical Stems
  const vaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.08, 0),
      new THREE.Vector2(0.115, 0.1),
      new THREE.Vector2(0.09, 0.22),
      new THREE.Vector2(0.045, 0.28),
      new THREE.Vector2(0.055, 0.31),
    ],
    22
  );
  const vase = new THREE.Mesh(vaseGeo, porcelainMat);
  vase.position.set(0, 0.58, 0);
  stGroup.add(vase);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#3b6e44', roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.36, 6), stemMat);
    twig.position.set(Math.cos(a) * 0.05, 0.96, Math.sin(a) * 0.05);
    twig.rotation.z = -Math.cos(a) * 0.28;
    twig.rotation.x = Math.sin(a) * 0.28;
    stGroup.add(twig);
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 10, 10),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#f7d6be' : '#fff5e6', roughness: 0.7 })
    );
    blossom.position.set(Math.cos(a) * 0.1, 1.12 + (i % 2) * 0.05, Math.sin(a) * 0.1);
    stGroup.add(blossom);
  }
  addCol(-3.75, -2.95, y0, y0 + 0.65, 7.35, 8.15);

  // Sculptural Arched Brass Floor Lamp over Reading Chair
  const arcBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.08, 22), marbleMat);
  arcBase.position.set(-5.65, y0 + 0.04, 7.9);
  g.add(arcBase);
  const arcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-5.65, y0 + 0.08, 7.9),
    new THREE.Vector3(-5.65, y0 + 1.55, 7.9),
    new THREE.Vector3(-5.35, y0 + 2.25, 7.72),
    new THREE.Vector3(-4.62, y0 + 2.02, 7.52),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 26, 0.022, 10, false), brassMat));
  const arcGlobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 14),
    new THREE.MeshStandardMaterial({
      color: '#fff4da',
      emissive: '#ffd285',
      emissiveIntensity: 0.95,
    })
  );
  arcGlobe.position.set(-4.62, y0 + 1.9, 7.52);
  g.add(arcGlobe);
  lampShadeMats.push(arcGlobe.material as THREE.MeshStandardMaterial);

  // === SLEEK ROUNDED CREDENZA & WALL-MOUNTED TV ===
  const credenza = new THREE.Group();
  credenza.position.set(6.05, y0, 3.3);
  g.add(credenza);
  const credBody = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.44, 2.35, 4, 0.05), darkWalnutMat);
  credBody.position.y = 0.42;
  credenza.add(credBody);
  const credTop = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.04, 2.4, 3, 0.018), marbleMat);
  credTop.position.y = 0.66;
  credenza.add(credTop);
  for (const lz of [-0.96, 0.96]) {
    for (const lx of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.22, 10), brassMat);
      leg.position.set(lx, 0.11, lz);
      credenza.add(leg);
    }
  }
  addCol(5.76, 6.36, y0, y0 + 0.7, 2.08, 4.52);

  // Sleek Beveled Flatscreen TV with Soundbar & Live Broadcast Texture
  const tvFrame = new THREE.Mesh(
    new RoundedBoxGeometry(0.06, 1.06, 1.76, 3, 0.025),
    new THREE.MeshStandardMaterial({ color: '#14171f', roughness: 0.25, metalness: 0.6 })
  );
  tvFrame.position.set(6.32, y0 + 1.66, 3.3);
  g.add(tvFrame);

  const tvBroadcastTex = createTvBroadcastTexture();
  const tvScreenMat = new THREE.MeshBasicMaterial({ color: '#0d111a' });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.96), tvScreenMat);
  tvScreen.position.set(6.286, y0 + 1.66, 3.3);
  tvScreen.rotation.y = -Math.PI / 2;
  g.add(tvScreen);

  const soundbar = new THREE.Mesh(
    new RoundedBoxGeometry(0.11, 0.08, 1.15, 3, 0.03),
    new THREE.MeshStandardMaterial({ color: '#1b1e26', roughness: 0.5 })
  );
  soundbar.position.set(6.02, y0 + 0.72, 3.3);
  g.add(soundbar);

  interactables.push({
    id: 'suite-tv',
    label: () => 'Toggle Aurelia Weather TV',
    position: new THREE.Vector3(6.1, y0 + 1.5, 3.3),
    radius: 3.1,
    onInteract: () => {
      const on = callbacks.onToggleTv();
      if (on) {
        tvScreenMat.map = tvBroadcastTex;
        tvScreenMat.color.set('#ffffff');
        callbacks.onShowToast('Aurelia News 4', 'Clear skies over Aurelia Bay today — ideal weather for Central Park and Harbor Pier!');
      } else {
        tvScreenMat.map = null;
        tvScreenMat.color.set('#0d111a');
      }
      tvScreenMat.needsUpdate = true;
      sound.playSwitch();
    },
  });

  // === REALISTIC EN-SUITE BATHROOM (Curved Vanity, Vessel Sink, Gooseneck Brass Faucet, Backlit Arched Mirror) ===
  const vanity = new THREE.Group();
  vanity.position.set(-5.95, y0, 2.15);
  g.add(vanity);
  const vCab = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.82, 1.66, 4, 0.05), walnutMat);
  vCab.position.y = 0.44;
  vanity.add(vCab);
  const vTop = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.06, 1.72, 3, 0.025), marbleMat);
  vTop.position.y = 0.88;
  vanity.add(vTop);

  // Curved Ceramic Vessel Sink Bowl
  const sinkBowl = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.18, 0),
        new THREE.Vector2(0.24, 0.09),
        new THREE.Vector2(0.25, 0.14),
        new THREE.Vector2(0.22, 0.14),
        new THREE.Vector2(0.16, 0.03),
        new THREE.Vector2(0.01, 0.03),
      ],
      26
    ),
    porcelainMat
  );
  sinkBowl.position.set(0.05, 0.91, 0);
  vanity.add(sinkBowl);

  // Curved Brass Gooseneck Faucet
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.91, 0),
    new THREE.Vector3(-0.24, 1.24, 0),
    new THREE.Vector3(-0.1, 1.32, 0),
    new THREE.Vector3(0.02, 1.2, 0),
  ]);
  vanity.add(new THREE.Mesh(new THREE.TubeGeometry(faucetCurve, 18, 0.016, 10, false), brassMat));

  // Rolled Plush White Bath Towels
  for (let i = 0; i < 3; i++) {
    const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 14), pillowMat);
    towel.rotation.z = Math.PI / 2;
    towel.position.set(0.08, 0.97 + (i === 2 ? 0.11 : 0), 0.56 + (i === 1 ? 0.14 : i === 2 ? 0.07 : 0));
    vanity.add(towel);
  }

  // Backlit Rounded Capsule Vanity Mirror
  const mirrorHalo = new THREE.Mesh(
    new RoundedBoxGeometry(0.04, 1.28, 1.44, 4, 0.14),
    new THREE.MeshBasicMaterial({ color: '#ffecd0' })
  );
  mirrorHalo.position.set(-6.37, y0 + 1.82, 2.15);
  g.add(mirrorHalo);
  const mirrorGlass = new THREE.Mesh(
    new RoundedBoxGeometry(0.05, 1.18, 1.34, 4, 0.12),
    new THREE.MeshStandardMaterial({ color: '#c4d9e6', metalness: 0.95, roughness: 0.04, envMapIntensity: 1.6 })
  );
  mirrorGlass.position.set(-6.36, y0 + 1.82, 2.15);
  g.add(mirrorGlass);

  // === LUXURY WALK-IN MARBLE RAIN SHOWER ===
  const shower = buildLuxurySuiteShower(g, y0, sound, callbacks.onShowToast);
  colliders.push(...shower.colliders);
  interactables.push(...shower.interactables);

  addCol(-6.36, -5.52, y0, y0 + 0.95, 1.28, 3.02);

  // === DRAPED PLEATED FLOOR-TO-CEILING CURTAINS WITH BRASS ROD & FINIALS ===
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 12.2, 12), brassMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, y0 + 4.42, 9.52);
  g.add(rod);
  for (const fx of [-6.12, 6.12]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), brassMat);
    finial.position.set(fx, y0 + 4.42, 9.52);
    g.add(finial);
  }

  const makePleatedCurtain = (centerX: number): THREE.Group => {
    const cg = new THREE.Group();
    cg.position.set(centerX, y0 + 2.25, 9.5);
    const cMat = new THREE.MeshStandardMaterial({
      color: '#f2eadc',
      bumpMap: fabricBump,
      bumpScale: 0.015,
      roughness: 0.92,
    });
    const folds = 6;
    for (let i = 0; i < folds; i++) {
      const fx = -0.68 + (i / (folds - 1)) * 1.36;
      const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 4.35, 12), cMat);
      fold.position.set(fx, 0, i % 2 === 0 ? 0.03 : -0.03);
      cg.add(fold);
    }
    g.add(cg);
    return cg;
  };
  const curtainL = makePleatedCurtain(-5.48);
  const curtainR = makePleatedCurtain(5.48);

  return {
    colliders,
    interactables,
    lampShadeMats,
    bulbGlowSprites,
    tvScreenMat,
    tvBroadcastTex,
    curtainL,
    curtainR,
    suiteLight,
    update: shower.update,
    setShowerRunning: shower.setRunning,
  };
}
