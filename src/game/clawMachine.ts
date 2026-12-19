import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SoundEngine } from './audio';
import { AABBCollider } from './types';

export type ClawPhase =
  | 'aiming'
  | 'lowering'
  | 'grabbing'
  | 'lifting'
  | 'returning'
  | 'releasing'
  | 'celebrating';

export type ClawCameraMode = 'front' | 'angle' | 'side';

export interface ClawPrizeInfo {
  id: string;
  name: string;
  rarity: 'Common' | 'Rare' | 'Ultra Rare';
  badge: string;
  accent: string;
}

export interface ClawHudState {
  phase: ClawPhase;
  statusText: string;
  lockedPrizeName: string | null;
  camMode: ClawCameraMode;
  remainingInBed: number;
  totalInBed: number;
  wonPrizes: ClawPrizeInfo[];
  canDrop: boolean;
  overChute: boolean;
}

export interface ClawInput {
  moveX: number;
  moveZ: number;
}

export interface ClawMachineCallbacks {
  onPrizeWon: (prize: ClawPrizeInfo, totalWon: number, remaining: number) => void;
  onToast: (speaker: string, text: string) => void;
}

type PrizeStatus = 'in_bed' | 'grabbed' | 'falling' | 'dropping_chute' | 'in_bin' | 'won';

interface PrizeEntity {
  info: ClawPrizeInfo;
  root: THREE.Group;
  homeX: number;
  homeZ: number;
  homeRotY: number;
  grabRadius: number;
  halfHeight: number;
  status: PrizeStatus;
  vy: number;
  spin: number;
  winAwarded: boolean;
  binTimer: number;
}

const BED_Y = 0.9;
const RAIL_Y = 2.0;
const CABLE_TOP_LOCAL = 1.96; // RAIL_Y - 0.04 trolley offset
const DROP_TOP = 0.16;
const DROP_FLOOR = 0.8;
const CLAW_MIN = -0.44;
const CLAW_MAX = 0.44;
const CHUTE_MIN_X = -0.58;
const CHUTE_MAX_X = -0.18;
const CHUTE_MIN_Z = 0.19;
const CHUTE_MAX_Z = 0.59;
const CHUTE_X = -0.38;
const CHUTE_Z = 0.39;
const BIN_FLOOR_Y = 0.18;

const PRIZE_SPECS: Array<{
  info: ClawPrizeInfo;
  x: number;
  z: number;
  rotY: number;
  grabRadius: number;
  halfHeight: number;
  build: () => THREE.Group;
}> = [
  {
    info: {
      id: 'shiba',
      name: 'Pixel Shiba Plushie',
      rarity: 'Common',
      badge: 'SHIBA',
      accent: '#ff9f43',
    },
    x: 0.34,
    z: 0.34,
    rotY: -0.45,
    grabRadius: 0.145,
    halfHeight: 0.125,
    build: buildShibaPlush,
  },
  {
    info: {
      id: 'teddy',
      name: 'Honey Teddy Bear',
      rarity: 'Common',
      badge: 'TEDDY',
      accent: '#d99a5b',
    },
    x: 0.06,
    z: 0.38,
    rotY: 0.22,
    grabRadius: 0.142,
    halfHeight: 0.125,
    build: buildTeddyBear,
  },
  {
    info: {
      id: 'cyber-cat',
      name: 'Neon Cyber Cat',
      rarity: 'Common',
      badge: 'CAT',
      accent: '#a27bff',
    },
    x: 0.36,
    z: 0.02,
    rotY: -0.8,
    grabRadius: 0.14,
    halfHeight: 0.125,
    build: buildCyberCat,
  },
  {
    info: {
      id: 'alien-octo',
      name: 'Starry Alien Octopus',
      rarity: 'Common',
      badge: 'OCTO',
      accent: '#ff5eb8',
    },
    x: 0.04,
    z: -0.02,
    rotY: 0.3,
    grabRadius: 0.142,
    halfHeight: 0.12,
    build: buildAlienOctopus,
  },
  {
    info: {
      id: 'dino',
      name: 'Emerald Dino Plush',
      rarity: 'Common',
      badge: 'DINO',
      accent: '#42e695',
    },
    x: -0.34,
    z: -0.04,
    rotY: 0.65,
    grabRadius: 0.142,
    halfHeight: 0.125,
    build: buildEmeraldDino,
  },
  {
    info: {
      id: 'console',
      name: 'Retro Pocket Console',
      rarity: 'Rare',
      badge: 'RETRO',
      accent: '#5ef2ff',
    },
    x: 0.34,
    z: -0.34,
    rotY: -0.2,
    grabRadius: 0.14,
    halfHeight: 0.115,
    build: buildRetroConsole,
  },
  {
    info: {
      id: 'trophy',
      name: 'Golden Arcade Trophy',
      rarity: 'Rare',
      badge: 'TROPHY',
      accent: '#ffd84d',
    },
    x: 0.0,
    z: -0.36,
    rotY: 0.1,
    grabRadius: 0.135,
    halfHeight: 0.135,
    build: buildGoldenTrophy,
  },
  {
    info: {
      id: 'crown',
      name: 'Royal Crown Cushion',
      rarity: 'Ultra Rare',
      badge: 'CROWN',
      accent: '#ff5c7c',
    },
    x: -0.36,
    z: -0.36,
    rotY: 0.45,
    grabRadius: 0.145,
    halfHeight: 0.115,
    build: buildCrownCushion,
  },
];

function createFeltBedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1d1233';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle felt speckles
  for (let i = 0; i < 2200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151 + Math.floor(i / 7) * 19) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle neon alignment grid lines
  ctx.strokeStyle = 'rgba(94, 242, 255, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const p = i * 64;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 77, 184, 0.26)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 504, 504);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMarqueeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 112);
  grad.addColorStop(0, '#140826');
  grad.addColorStop(0.5, '#2b1050');
  grad.addColorStop(1, '#140826');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 112);

  // Outer glowing border
  ctx.strokeStyle = '#ff4db8';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 100);
  ctx.strokeStyle = '#5ef2ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(13, 13, 486, 86);

  // Left claw emblem
  ctx.save();
  ctx.translate(58, 56);
  ctx.strokeStyle = '#5ef2ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(0, -10);
  ctx.moveTo(0, -10);
  ctx.lineTo(-22, 6);
  ctx.lineTo(-14, 24);
  ctx.moveTo(0, -10);
  ctx.lineTo(22, 6);
  ctx.lineTo(14, 24);
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 20);
  ctx.stroke();
  ctx.fillStyle = '#ffd84d';
  ctx.beginPath();
  ctx.arc(0, -10, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Right star burst emblem
  ctx.save();
  ctx.translate(454, 56);
  ctx.fillStyle = '#ffd84d';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 22 : 9;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Main Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ff4db8';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#fff5fc';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('CLAW MASTER', 256, 48);

  ctx.shadowColor = '#5ef2ff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#73f6ff';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('★  PRIZE CRANE • FREE PLAY  ★', 256, 84);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createSideMarqueeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#180c2e';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#5ef2ff';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 100);
  ctx.strokeStyle = '#ff4db8';
  ctx.lineWidth = 2;
  ctx.strokeRect(13, 13, 486, 86);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff8de0';
  ctx.font = '900 38px system-ui, -apple-system, sans-serif';
  ctx.fillText('PLAY • GRAB • WIN', 256, 58);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createDecalTexture(text: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#140c26';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#5ef2ff';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd84d';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(text, 128, 38);
  ctx.fillStyle = '#d9faff';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(sub, 128, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSideAccentTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 192);
  grad.addColorStop(0, '#181130');
  grad.addColorStop(1, '#261442');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 192);

  // Diagonal neon stripes
  ctx.fillStyle = '#ff4db8';
  ctx.beginPath();
  ctx.moveTo(0, 140);
  ctx.lineTo(140, 0);
  ctx.lineTo(166, 0);
  ctx.lineTo(0, 166);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5ef2ff';
  ctx.beginPath();
  ctx.moveTo(22, 192);
  ctx.lineTo(214, 0);
  ctx.lineTo(234, 0);
  ctx.lineTo(42, 192);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffd84d';
  ctx.font = '900 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('APEX PRIZES', 128, 162);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createConsoleScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c2336';
  ctx.fillRect(0, 0, 128, 96);
  ctx.fillStyle = '#38f2ff';
  ctx.fillRect(10, 62, 108, 22);
  ctx.fillStyle = '#ff5eb8';
  ctx.fillRect(28, 30, 22, 22);
  ctx.fillStyle = '#ffd84d';
  ctx.fillRect(78, 22, 14, 14);
  ctx.fillRect(60, 44, 12, 12);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================================
// 8 Distinct Sculpted Multi-Part 3D Prizes (resting base at local y = 0)
// =========================================================================

function addEyePair(
  parent: THREE.Group,
  y: number,
  z: number,
  spread: number,
  radius = 0.014,
  highlight = true
): void {
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#111218', roughness: 0.12, metalness: 0.35 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), eyeMat);
    eye.position.set(s * spread, y, z);
    parent.add(eye);
    if (highlight) {
      const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.34, 6, 6), glintMat);
      glint.position.set(s * spread + radius * 0.25, y + radius * 0.32, z + radius * 0.78);
      parent.add(glint);
    }
  }
}

function buildShibaPlush(): THREE.Group {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: '#f3983e', roughness: 0.86 });
  const cream = new THREE.MeshStandardMaterial({ color: '#fff3de', roughness: 0.88 });
  const pink = new THREE.MeshStandardMaterial({ color: '#ffa3b5', roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#e63956', roughness: 0.72 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#1e1717', roughness: 0.25 });

  // Seated body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), fur);
  body.scale.set(0.95, 1.0, 0.9);
  body.position.set(0, 0.085, 0);
  g.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), cream);
  belly.scale.set(0.86, 0.92, 0.55);
  belly.position.set(0, 0.075, 0.056);
  g.add(belly);

  // Cute stubby paws
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), cream);
    foot.scale.set(0.9, 0.7, 1.25);
    foot.position.set(s * 0.048, 0.022, 0.062);
    g.add(foot);
  }

  // Curled tail
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.015, 8, 14, Math.PI * 1.45), fur);
  tail.position.set(0, 0.095, -0.078);
  tail.rotation.y = Math.PI / 2;
  g.add(tail);

  // Red scarf collar
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.015, 8, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.145, 0);
  g.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.055, 0.014), scarfMat);
  scarfTail.position.set(0.038, 0.12, 0.068);
  scarfTail.rotation.z = 0.25;
  g.add(scarfTail);

  // Round Shiba head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), fur);
  head.scale.set(1.12, 0.96, 0.98);
  head.position.set(0, 0.195, 0.005);
  g.add(head);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), cream);
  muzzle.scale.set(1.15, 0.85, 0.92);
  muzzle.position.set(0, 0.175, 0.064);
  g.add(muzzle);

  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), cream);
    cheek.scale.set(1.2, 0.85, 0.65);
    cheek.position.set(s * 0.048, 0.176, 0.052);
    g.add(cheek);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.058, 10), fur);
    ear.position.set(s * 0.052, 0.268, 0.004);
    ear.rotation.z = -s * 0.24;
    g.add(ear);

    const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.036, 8), pink);
    innerEar.position.set(s * 0.052, 0.264, 0.019);
    innerEar.rotation.z = -s * 0.24;
    g.add(innerEar);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), noseMat);
  nose.scale.set(1.2, 0.85, 0.9);
  nose.position.set(0, 0.186, 0.098);
  g.add(nose);

  addEyePair(g, 0.205, 0.072, 0.033, 0.011);
  return g;
}

function buildTeddyBear(): THREE.Group {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: '#c4834b', roughness: 0.9 });
  const cream = new THREE.MeshStandardMaterial({ color: '#f5dfc2', roughness: 0.9 });
  const bowMat = new THREE.MeshStandardMaterial({ color: '#2b4fa8', roughness: 0.5 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.3 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), fur);
  body.scale.set(0.96, 1.04, 0.9);
  body.position.set(0, 0.086, 0);
  g.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), cream);
  belly.scale.set(0.88, 0.95, 0.45);
  belly.position.set(0, 0.085, 0.062);
  g.add(belly);

  // Arms & seated legs
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.042, 6, 10), fur);
    leg.rotation.x = Math.PI / 2 - 0.1;
    leg.position.set(s * 0.052, 0.032, 0.06);
    g.add(leg);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), cream);
    pad.scale.set(0.95, 0.95, 0.35);
    pad.position.set(s * 0.052, 0.03, 0.098);
    g.add(pad);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.048, 6, 10), fur);
    arm.position.set(s * 0.088, 0.115, 0.025);
    arm.rotation.z = s * 0.42;
    arm.rotation.x = -0.35;
    g.add(arm);
  }

  // Navy bow tie
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.036, 8), bowMat);
    wing.rotation.z = s * Math.PI / 2;
    wing.position.set(s * 0.022, 0.15, 0.068);
    g.add(wing);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), bowMat);
  knot.position.set(0, 0.15, 0.072);
  g.add(knot);

  // Head + round ears + snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), fur);
  head.position.set(0, 0.205, 0);
  g.add(head);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), fur);
    ear.position.set(s * 0.058, 0.26, -0.005);
    g.add(ear);
    const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), cream);
    earIn.position.set(s * 0.058, 0.26, 0.014);
    g.add(earIn);
  }

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 10), cream);
  snout.scale.set(1.15, 0.88, 0.88);
  snout.position.set(0, 0.188, 0.06);
  g.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), noseMat);
  nose.scale.set(1.2, 0.85, 0.8);
  nose.position.set(0, 0.197, 0.086);
  g.add(nose);

  addEyePair(g, 0.214, 0.064, 0.028, 0.01);
  return g;
}

function buildCyberCat(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#6b48c9', roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#5ef2ff',
    emissive: '#2bdcff',
    emissiveIntensity: 0.55,
    roughness: 0.22,
  });
  const pawMat = new THREE.MeshStandardMaterial({ color: '#ece6ff', roughness: 0.78 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.125, 14), bodyMat);
  body.position.set(0, 0.065, 0);
  g.add(body);

  // Chest badge
  const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), accentMat);
  badge.position.set(0, 0.095, 0.068);
  g.add(badge);

  // Little front paws
  for (const s of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), pawMat);
    paw.scale.set(0.95, 0.75, 1.3);
    paw.position.set(s * 0.036, 0.018, 0.066);
    g.add(paw);
  }

  // Upright cyber tail
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.11, 6, 8), bodyMat);
  tail.position.set(0, 0.1, -0.078);
  tail.rotation.x = -0.35;
  g.add(tail);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), accentMat);
  tailTip.position.set(0, 0.165, -0.105);
  g.add(tailTip);

  // Head + pointed ears with glowing inner triangle
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.074, 16, 12), bodyMat);
  head.scale.set(1.1, 0.94, 0.96);
  head.position.set(0, 0.188, 0);
  g.add(head);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.064, 4), bodyMat);
    ear.position.set(s * 0.052, 0.258, 0);
    ear.rotation.y = Math.PI / 4;
    ear.rotation.z = -s * 0.22;
    g.add(ear);
    const earGlow = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.038, 4), accentMat);
    earGlow.position.set(s * 0.052, 0.255, 0.014);
    earGlow.rotation.y = Math.PI / 4;
    earGlow.rotation.z = -s * 0.22;
    g.add(earGlow);
  }

  // Neon cyan visor sunglasses
  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.036, 0.036, 2, 0.008), accentMat);
  visor.position.set(0, 0.194, 0.064);
  g.add(visor);
  return g;
}

function buildAlienOctopus(): THREE.Group {
  const g = new THREE.Group();
  const pinkMat = new THREE.MeshStandardMaterial({ color: '#ff4fb0', roughness: 0.78 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#ff9ad6', roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#ffd84d',
    emissive: '#ffaa00',
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.5,
  });

  // 6 curled radial tentacles resting on bed
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI * 2) / 6;
    const tent = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.068, 6, 10), i % 2 === 0 ? pinkMat : lightMat);
    tent.position.set(Math.cos(angle) * 0.068, 0.028, Math.sin(angle) * 0.068);
    tent.rotation.y = -angle + Math.PI / 2;
    tent.rotation.x = Math.PI / 2 - 0.18;
    g.add(tent);
  }

  // Big plush dome head
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), pinkMat);
  dome.scale.set(1.0, 1.05, 1.0);
  dome.position.set(0, 0.118, 0);
  g.add(dome);

  // Twin golden star-tipped antennae
  for (const s of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.062, 6), lightMat);
    stem.position.set(s * 0.036, 0.215, 0);
    stem.rotation.z = -s * 0.3;
    g.add(stem);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.019, 0), goldMat);
    orb.position.set(s * 0.049, 0.246, 0);
    g.add(orb);
  }

  addEyePair(g, 0.12, 0.077, 0.036, 0.016);
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.018, 0.0045, 6, 12, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#42122e' })
  );
  smile.position.set(0, 0.098, 0.082);
  smile.rotation.z = Math.PI;
  g.add(smile);
  return g;
}

function buildEmeraldDino(): THREE.Group {
  const g = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: '#29b879', roughness: 0.8 });
  const lime = new THREE.MeshStandardMaterial({ color: '#d7ff5b', roughness: 0.72 });
  const cream = new THREE.MeshStandardMaterial({ color: '#e6ffe8', roughness: 0.84 });

  // Chunky seated body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), green);
  body.scale.set(0.95, 1.05, 1.08);
  body.position.set(0, 0.086, -0.01);
  g.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), cream);
  belly.scale.set(0.82, 0.92, 0.45);
  belly.position.set(0, 0.078, 0.064);
  g.add(belly);

  // Stubby tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 10), green);
  tail.position.set(0, 0.055, -0.095);
  tail.rotation.x = -Math.PI / 2 + 0.25;
  g.add(tail);

  // Feet
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.056), green);
    foot.position.set(s * 0.048, 0.016, 0.046);
    g.add(foot);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.028, 4, 8), green);
    arm.position.set(s * 0.068, 0.11, 0.045);
    arm.rotation.x = -0.8;
    g.add(arm);
  }

  // Head + rounded snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 12), green);
  head.position.set(0, 0.195, 0.012);
  g.add(head);
  const snout = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.054, 0.076, 2, 0.018), green);
  snout.position.set(0, 0.184, 0.064);
  g.add(snout);

  // 4 lime dorsal crest spikes
  const spikeCoords: Array<[number, number, number]> = [
    [0, 0.258, 0.008],
    [0, 0.236, -0.038],
    [0, 0.165, -0.074],
    [0, 0.105, -0.092],
  ];
  for (let i = 0; i < spikeCoords.length; i++) {
    const [sx, sy, sz] = spikeCoords[i];
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.044, 6), lime);
    spike.position.set(sx, sy, sz);
    spike.rotation.x = -0.45 - i * 0.24;
    g.add(spike);
  }

  addEyePair(g, 0.212, 0.066, 0.031, 0.011);
  return g;
}

function buildRetroConsole(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: '#e6ebf5', roughness: 0.34, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: '#262b38', roughness: 0.48 });
  const magenta = new THREE.MeshStandardMaterial({ color: '#ff4298', roughness: 0.3 });
  const standMat = new THREE.MeshStandardMaterial({ color: '#454a66', roughness: 0.5 });

  // Small display base stand
  const stand = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.025, 0.088, 2, 0.006), standMat);
  stand.position.set(0, 0.0125, -0.005);
  g.add(stand);

  // Handheld console body tilted slightly backward on stand
  const bodyWrap = new THREE.Group();
  bodyWrap.position.set(0, 0.118, 0.006);
  bodyWrap.rotation.x = -0.18;

  const caseMesh = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.21, 0.042, 3, 0.014), shell);
  bodyWrap.add(caseMesh);

  const bezel = new THREE.Mesh(new RoundedBoxGeometry(0.112, 0.088, 0.008, 2, 0.004), dark);
  bezel.position.set(0, 0.046, 0.021);
  bodyWrap.add(bezel);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.092, 0.068),
    new THREE.MeshBasicMaterial({ map: createConsoleScreenTexture() })
  );
  screen.position.set(0, 0.046, 0.026);
  bodyWrap.add(screen);

  // Cross D-pad
  const dH = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.009), dark);
  dH.position.set(-0.032, -0.038, 0.023);
  bodyWrap.add(dH);
  const dV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.009), dark);
  dV.position.set(-0.032, -0.038, 0.023);
  bodyWrap.add(dV);

  // A/B magenta buttons
  for (let b = 0; b < 2; b++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.01, 10), magenta);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0.022 + b * 0.024, -0.045 + b * 0.014, 0.023);
    bodyWrap.add(btn);
  }
  g.add(bodyWrap);
  return g;
}

function buildGoldenTrophy(): THREE.Group {
  const g = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: '#1b1d26', roughness: 0.25, metalness: 0.2 });
  const gold = new THREE.MeshStandardMaterial({
    color: '#ffd447',
    metalness: 0.9,
    roughness: 0.16,
    emissive: '#946200',
    emissiveIntensity: 0.18,
  });

  // Pedestal base
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.125, 0.052, 0.125, 2, 0.006), marble);
  plinth.position.set(0, 0.026, 0);
  g.add(plinth);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.02, 0.006), gold);
  plate.position.set(0, 0.026, 0.064);
  g.add(plate);

  // Stem & stepped foot
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.025, 16), gold);
  foot.position.set(0, 0.064, 0);
  g.add(foot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.065, 12), gold);
  stem.position.set(0, 0.105, 0);
  g.add(stem);

  // Chalice cup
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.034, 0.105, 20), gold);
  cup.position.set(0, 0.175, 0);
  g.add(cup);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 8, 24), gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.226, 0);
  g.add(rim);

  // Twin curved handles
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 8, 16, Math.PI * 1.15), gold);
    handle.position.set(s * 0.066, 0.18, 0);
    handle.rotation.z = s === 1 ? -Math.PI * 0.56 : Math.PI * 0.44;
    g.add(handle);
  }

  // Glowing star topper
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), gold);
  star.position.set(0, 0.252, 0);
  g.add(star);
  return g;
}

function buildCrownCushion(): THREE.Group {
  const g = new THREE.Group();
  const velvet = new THREE.MeshStandardMaterial({ color: '#b51e42', roughness: 0.92 });
  const trim = new THREE.MeshStandardMaterial({ color: '#ffd447', roughness: 0.35, metalness: 0.72 });
  const gemCyan = new THREE.MeshStandardMaterial({
    color: '#4ef5ff',
    emissive: '#14d8ff',
    emissiveIntensity: 0.6,
    roughness: 0.15,
  });
  const gemMint = new THREE.MeshStandardMaterial({
    color: '#5effa8',
    emissive: '#18db79',
    emissiveIntensity: 0.55,
    roughness: 0.15,
  });

  // Tufted velvet pillow
  const pillow = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.095, 0.22, 4, 0.034), velvet);
  pillow.position.set(0, 0.048, 0);
  g.add(pillow);

  // Corner gold tassels
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), trim);
      tassel.position.set(sx * 0.105, 0.048, sz * 0.105);
      g.add(tassel);
    }
  }

  // Royal gold crown resting on pillow
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.044, 18), trim);
  band.position.set(0, 0.118, 0);
  g.add(band);

  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.062, 8), trim);
    spike.position.set(Math.cos(a) * 0.056, 0.165, Math.sin(a) * 0.056);
    g.add(spike);
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), i % 2 === 0 ? gemCyan : gemMint);
    pearl.position.set(Math.cos(a) * 0.056, 0.198, Math.sin(a) * 0.056);
    g.add(pearl);
    const bandGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), i % 2 === 0 ? gemMint : gemCyan);
    bandGem.position.set(Math.cos(a) * 0.067, 0.118, Math.sin(a) * 0.067);
    g.add(bandGem);
  }
  return g;
}

export function createClawPrizeMesh(prizeId: string): THREE.Group {
  switch (prizeId) {
    case 'shiba':
      return buildShibaPlush();
    case 'teddy':
      return buildTeddyBear();
    case 'cyber-cat':
      return buildCyberCat();
    case 'alien-octo':
      return buildAlienOctopus();
    case 'dino':
      return buildEmeraldDino();
    case 'console':
      return buildRetroConsole();
    case 'trophy':
      return buildGoldenTrophy();
    case 'crown':
      return buildCrownCushion();
    default:
      return buildShibaPlush();
  }
}

export class ClawMachineController {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];

  private readonly sound: SoundEngine;
  private readonly callbacks: ClawMachineCallbacks;

  private readonly gantryBridge = new THREE.Group();
  private readonly clawTrolley = new THREE.Group();
  private readonly cableMesh: THREE.Mesh;
  private readonly clawHead = new THREE.Group();
  private readonly clawLedMat: THREE.MeshStandardMaterial;
  private readonly prongPivots: THREE.Group[] = [];

  private readonly joystickPivot = new THREE.Group();
  private readonly dropButtonMesh: THREE.Mesh;
  private readonly dropButtonMat: THREE.MeshStandardMaterial;
  private readonly flapPivot = new THREE.Group();
  private readonly neonPinkMat: THREE.MeshStandardMaterial;
  private readonly neonCyanMat: THREE.MeshStandardMaterial;
  private readonly showcaseLight: THREE.PointLight;

  private readonly aimReticle = new THREE.Group();
  private readonly reticleRingMat: THREE.MeshBasicMaterial;
  private readonly reticleBeam: THREE.Mesh;
  private readonly reticleBeamMat: THREE.MeshBasicMaterial;

  private readonly prizes: PrizeEntity[] = [];
  private readonly wonPrizes: ClawPrizeInfo[] = [];

  // Playable state machine
  private phase: ClawPhase = 'aiming';
  private camMode: ClawCameraMode = 'front';
  private clawX = 0.08;
  private clawZ = 0.06;
  private clawVelX = 0;
  private clawVelZ = 0;
  private dropLength = DROP_TOP;
  private targetDropLength = DROP_FLOOR;
  private openAmount = 0.55;
  private phaseTimer = 0;
  private buttonPress = 0;
  private flapAngle = 0;
  private flapVel = 0;
  private swayX = 0;
  private swayZ = 0;
  private winFlashTimer = 0;

  private grabbedPrize: PrizeEntity | null = null;
  private willSlip = false;
  private slipDropLength = 0.5;
  private lastSlipToast = false;
  private lockedPrize: PrizeEntity | null = null;
  private isPlaying = false;

  constructor(
    worldX: number,
    worldY: number,
    worldZ: number,
    rotY: number,
    sound: SoundEngine,
    callbacks: ClawMachineCallbacks
  ) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.group.position.set(worldX, worldY, worldZ);
    this.group.rotation.y = rotY;
    this.group.updateMatrixWorld(true);

    // Materials
    const cabinetMat = new THREE.MeshStandardMaterial({
      color: '#1b1433',
      roughness: 0.36,
      metalness: 0.18,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#110d20',
      roughness: 0.72,
      metalness: 0.12,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: '#cfd6e3',
      roughness: 0.22,
      metalness: 0.88,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#2b2540',
      roughness: 0.38,
      metalness: 0.55,
    });
    const gripTipMat = new THREE.MeshStandardMaterial({
      color: '#ff3b5c',
      roughness: 0.65,
      metalness: 0.05,
    });
    this.neonPinkMat = new THREE.MeshStandardMaterial({
      color: '#ff66c4',
      emissive: '#ff3db3',
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    this.neonCyanMat = new THREE.MeshStandardMaterial({
      color: '#6bf5ff',
      emissive: '#2be4ff',
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    this.clawLedMat = new THREE.MeshStandardMaterial({
      color: '#5ef2ff',
      emissive: '#38e8ff',
      emissiveIntensity: 1.3,
      roughness: 0.18,
    });
    this.dropButtonMat = new THREE.MeshStandardMaterial({
      color: '#ff425d',
      emissive: '#ff2442',
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });

    const addLocalBox = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      mat: THREE.Material
    ): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ),
        mat
      );
      m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };

    // 1. Recessed Base Plinth & Leveling Feet (y = 0.00..0.07)
    for (const sx of [-0.58, 0.58]) {
      for (const sz of [-0.58, 0.58]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.025, 10), plinthMat);
        foot.position.set(sx, 0.0125, sz);
        this.group.add(foot);
      }
    }
    addLocalBox(-0.63, 0.63, 0.025, 0.07, -0.63, 0.63, plinthMat);

    // 2. Lower Cabinet Body built strictly disjoint around open front-left prize bin (y = 0.07..0.86)
    addLocalBox(-0.66, 0.66, 0.07, 0.86, -0.66, 0.18, cabinetMat); // Back core
    addLocalBox(-0.16, 0.66, 0.07, 0.86, 0.18, 0.66, cabinetMat); // Right front wing
    addLocalBox(-0.66, -0.58, 0.07, 0.86, 0.18, 0.66, cabinetMat); // Left front pillar
    addLocalBox(-0.58, -0.16, 0.07, 0.16, 0.18, 0.66, plinthMat); // Bin floor sill
    addLocalBox(-0.58, -0.16, 0.58, 0.86, 0.6, 0.66, cabinetMat); // Front upper lintel

    // Interior dark chute rear/side backing pads (subtle liner inside open bin)
    addLocalBox(-0.578, -0.162, 0.16, 0.168, 0.182, 0.648, darkMetalMat);

    // Prize retrieval door brushed metal frame proud of z = 0.66
    addLocalBox(-0.6, -0.14, 0.58, 0.605, 0.66, 0.684, metalMat); // Top frame
    addLocalBox(-0.6, -0.14, 0.135, 0.16, 0.66, 0.684, metalMat); // Bottom frame
    addLocalBox(-0.6, -0.578, 0.16, 0.58, 0.66, 0.684, metalMat); // Left frame
    addLocalBox(-0.162, -0.14, 0.16, 0.58, 0.66, 0.684, metalMat); // Right frame

    // Hinged translucent acrylic PUSH flap pivoted at top edge of bin opening
    this.flapPivot.position.set(-0.37, 0.575, 0.65);
    const flapMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.4, 0.012),
      new THREE.MeshPhysicalMaterial({
        color: '#c9f3ff',
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.08,
      })
    );
    flapMesh.position.set(0, -0.205, 0);
    this.flapPivot.add(flapMesh);
    const pushDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.1),
      new THREE.MeshBasicMaterial({ map: createDecalTexture('PUSH', 'PRIZE BIN') })
    );
    pushDecal.position.set(0, -0.32, 0.008);
    this.flapPivot.add(pushDecal);
    this.group.add(this.flapPivot);

    // Front-right Coin Door & Free-Play Panel (proud of z = 0.66)
    const coinPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.46, 0.44, 0.022, 2, 0.008),
      darkMetalMat
    );
    coinPlate.position.set(0.27, 0.41, 0.672);
    this.group.add(coinPlate);
    const freePlayBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.12),
      new THREE.MeshBasicMaterial({ map: createDecalTexture('FREE PLAY', 'NO COINS NEEDED') })
    );
    freePlayBadge.position.set(0.27, 0.51, 0.686);
    this.group.add(freePlayBadge);
    // Recessed coin slots & return pocket
    for (const sx of [0.19, 0.35]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.012), metalMat);
      slot.position.set(sx, 0.35, 0.684);
      this.group.add(slot);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.042, 0.008), plinthMat);
      slit.position.set(sx, 0.35, 0.692);
      this.group.add(slit);
    }
    const coinRet = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.014), plinthMat);
    coinRet.position.set(0.27, 0.24, 0.685);
    this.group.add(coinRet);

    // Side cabinet accent graphics (proud by 4mm, never coplanar)
    const sideAccentTex = createSideAccentTexture();
    const sideAccentMat = new THREE.MeshStandardMaterial({ map: sideAccentTex, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.62), sideAccentMat);
      panel.position.set(s * 0.665, 0.46, 0);
      panel.rotation.y = s * (Math.PI / 2);
      this.group.add(panel);
    }
    // Lower cabinet neon corner strips
    addLocalBox(-0.672, -0.66, 0.09, 0.85, 0.648, 0.672, this.neonPinkMat);
    addLocalBox(0.66, 0.672, 0.09, 0.85, 0.648, 0.672, this.neonCyanMat);
    addLocalBox(-0.672, -0.66, 0.09, 0.85, -0.672, -0.648, this.neonCyanMat);
    addLocalBox(0.66, 0.672, 0.09, 0.85, -0.672, -0.648, this.neonPinkMat);

    // 3. Cantilevered Control Deck (z = 0.66..0.96, y = 0.77..0.90)
    const deck = new THREE.Mesh(new RoundedBoxGeometry(1.28, 0.13, 0.3, 3, 0.02), darkMetalMat);
    deck.position.set(0, 0.835, 0.81);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.group.add(deck);

    // Brushed aluminum front bumper bar & under-lip LED strip
    addLocalBox(-0.62, 0.62, 0.81, 0.84, 0.96, 0.974, metalMat);
    addLocalBox(-0.58, 0.58, 0.758, 0.772, 0.87, 0.892, this.neonPinkMat);

    // Live-tilting 3D arcade joystick at (-0.24, 0.90, 0.81)
    const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.008, 18), plinthMat);
    washer.position.set(-0.24, 0.904, 0.81);
    this.group.add(washer);
    const joyRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 8, 20), metalMat);
    joyRing.rotation.x = Math.PI / 2;
    joyRing.position.set(-0.24, 0.908, 0.81);
    this.group.add(joyRing);

    this.joystickPivot.position.set(-0.24, 0.908, 0.81);
    const joyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.088, 10), metalMat);
    joyShaft.position.set(0, 0.044, 0);
    this.joystickPivot.add(joyShaft);
    const joyBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 16, 12),
      new THREE.MeshStandardMaterial({
        color: '#ff2f78',
        emissive: '#ff1255',
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.1,
      })
    );
    joyBall.position.set(0, 0.098, 0);
    this.joystickPivot.add(joyBall);
    this.group.add(this.joystickPivot);

    // Pressable glowing DROP button at (+0.24, 0.90, 0.81)
    const btnBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.018, 20), metalMat);
    btnBezel.position.set(0.24, 0.909, 0.81);
    this.group.add(btnBezel);
    this.dropButtonMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.054, 0.026, 20),
      this.dropButtonMat
    );
    this.dropButtonMesh.position.set(0.24, 0.923, 0.81);
    this.group.add(this.dropButtonMesh);

    // Center deck decal
    const deckDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.11),
      new THREE.MeshBasicMaterial({ map: createDecalTexture('MOVE • DROP', 'WASD + SPACE') })
    );
    deckDecal.rotation.x = -Math.PI / 2;
    deckDecal.position.set(0, 0.903, 0.81);
    this.group.add(deckDecal);

    // 4. Open-Chute Prize Deck Floor (y = 0.86..0.90) — strictly disjoint slabs!
    const feltMat = new THREE.MeshStandardMaterial({
      map: createFeltBedTexture(),
      roughness: 0.84,
      metalness: 0.04,
    });
    // Outer perimeter cap frame around bed
    addLocalBox(-0.66, 0.66, 0.86, 0.9, -0.66, -0.62, darkMetalMat); // Back lip
    addLocalBox(-0.66, 0.66, 0.86, 0.9, 0.62, 0.66, darkMetalMat); // Front lip
    addLocalBox(-0.66, -0.62, 0.86, 0.9, -0.62, 0.62, darkMetalMat); // Left lip
    addLocalBox(0.62, 0.66, 0.86, 0.9, -0.62, 0.62, darkMetalMat); // Right lip

    // Inner bed slabs around open chute hole x ∈ [-0.58, -0.18], z ∈ [0.19, 0.59]
    addLocalBox(-0.18, 0.62, 0.86, 0.9, -0.62, 0.62, feltMat); // Right bed slab
    addLocalBox(-0.62, -0.18, 0.86, 0.9, -0.62, 0.19, feltMat); // Rear-left bed slab
    addLocalBox(-0.62, -0.58, 0.86, 0.9, 0.19, 0.62, feltMat); // Left rim strip
    addLocalBox(-0.58, -0.18, 0.86, 0.9, 0.59, 0.62, feltMat); // Front rim strip

    // Glowing chute rim collar & clear acrylic inner guard walls
    addLocalBox(CHUTE_MIN_X - 0.015, CHUTE_MAX_X + 0.015, 0.9, 0.916, CHUTE_MIN_Z - 0.015, CHUTE_MIN_Z + 0.004, this.neonCyanMat);
    addLocalBox(CHUTE_MAX_X - 0.004, CHUTE_MAX_X + 0.015, 0.9, 0.916, CHUTE_MIN_Z + 0.004, CHUTE_MAX_Z + 0.015, this.neonCyanMat);
    addLocalBox(CHUTE_MIN_X - 0.015, CHUTE_MIN_X + 0.004, 0.9, 0.916, CHUTE_MIN_Z + 0.004, CHUTE_MAX_Z + 0.015, this.neonPinkMat);
    addLocalBox(CHUTE_MIN_X + 0.004, CHUTE_MAX_X - 0.004, 0.9, 0.916, CHUTE_MAX_Z - 0.004, CHUTE_MAX_Z + 0.015, this.neonPinkMat);

    const guardMat = new THREE.MeshPhysicalMaterial({
      color: '#c4f5ff',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const guardBack = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.22, 0.012), guardMat);
    guardBack.position.set(-0.38, 1.01, CHUTE_MIN_Z);
    guardBack.renderOrder = 5;
    this.group.add(guardBack);
    const guardRight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, 0.4), guardMat);
    guardRight.position.set(CHUTE_MAX_X, 1.01, 0.39);
    guardRight.renderOrder = 5;
    this.group.add(guardRight);
    // Glowing top bevel rails on chute guard walls
    addLocalBox(-0.585, -0.175, 1.12, 1.136, CHUTE_MIN_Z - 0.009, CHUTE_MIN_Z + 0.009, this.neonCyanMat);
    addLocalBox(CHUTE_MAX_X - 0.009, CHUTE_MAX_X + 0.009, 1.12, 1.136, CHUTE_MIN_Z + 0.009, 0.595, this.neonCyanMat);

    // 5. Glass Showcase Frame, Neon Corner Tubes & Panes (y = 0.90..2.08)
    for (const sx of [-0.635, 0.635]) {
      for (const sz of [-0.635, 0.635]) {
        addLocalBox(sx - 0.028, sx + 0.028, 0.9, 2.08, sz - 0.028, sz + 0.028, darkMetalMat);
      }
    }
    const tubeCoords: Array<[number, number, THREE.Material]> = [
      [-0.592, 0.592, this.neonPinkMat],
      [0.592, 0.592, this.neonCyanMat],
      [-0.592, -0.592, this.neonCyanMat],
      [0.592, -0.592, this.neonPinkMat],
    ];
    for (const [tx, tz, tMat] of tubeCoords) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.16, 8), tMat);
      tube.position.set(tx, 1.49, tz);
      this.group.add(tube);
    }

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#d8f6ff',
      transparent: true,
      opacity: 0.11,
      roughness: 0.05,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const makePane = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
      pane.position.set(x, y, z);
      pane.rotation.y = ry;
      pane.renderOrder = 6;
      this.group.add(pane);
    };
    makePane(1.2, 1.18, 0, 1.49, 0.635, 0);
    makePane(1.2, 1.18, 0, 1.49, -0.635, Math.PI);
    makePane(1.2, 1.18, -0.635, 1.49, 0, -Math.PI / 2);
    makePane(1.2, 1.18, 0.635, 1.49, 0, Math.PI / 2);

    // Interior warm-bright showcase PointLight
    this.showcaseLight = new THREE.PointLight('#fff4fc', 4.2, 4.0, 1.5);
    this.showcaseLight.position.set(0, 1.94, 0.08);
    this.group.add(this.showcaseLight);

    // 6. Illuminated Top Marquee Canopy (y = 2.08..2.46)
    addLocalBox(-0.69, 0.69, 2.08, 2.44, -0.69, 0.69, cabinetMat);
    addLocalBox(-0.7, 0.7, 2.075, 2.1, -0.7, 0.7, this.neonPinkMat);
    addLocalBox(-0.7, 0.7, 2.44, 2.465, -0.7, 0.7, this.neonCyanMat);

    // White interior ceiling reflector under marquee
    const ceilRef = new THREE.Mesh(
      new THREE.PlaneGeometry(1.22, 1.22),
      new THREE.MeshBasicMaterial({ color: '#f2f7ff' })
    );
    ceilRef.rotation.x = Math.PI / 2;
    ceilRef.position.set(0, 2.072, 0);
    this.group.add(ceilRef);

    // Front & back marquee signs (1.24 × 0.27 matches 512×112 1:1!)
    const frontMarqueeMat = new THREE.MeshBasicMaterial({ map: createMarqueeTexture() });
    const fSign = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.27), frontMarqueeMat);
    fSign.position.set(0, 2.27, 0.694);
    this.group.add(fSign);
    const bSign = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.27), frontMarqueeMat);
    bSign.position.set(0, 2.27, -0.694);
    bSign.rotation.y = Math.PI;
    this.group.add(bSign);

    const sideMarqueeMat = new THREE.MeshBasicMaterial({ map: createSideMarqueeTexture() });
    for (const s of [-1, 1]) {
      const sSign = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.27), sideMarqueeMat);
      sSign.position.set(s * 0.694, 2.27, 0);
      sSign.rotation.y = s * (Math.PI / 2);
      this.group.add(sSign);
    }

    // 7. Overhead Dual Gantry Rails, Moving Bridge, Trolley, Steel Cable & 3-Prong Claw
    for (const sx of [-0.55, 0.55]) {
      const zRail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 12), metalMat);
      zRail.rotation.x = Math.PI / 2;
      zRail.position.set(sx, RAIL_Y, 0);
      this.group.add(zRail);
    }

    this.gantryBridge.position.set(0, RAIL_Y, this.clawZ);
    for (const sz of [-0.036, 0.036]) {
      const xBar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.12, 10), metalMat);
      xBar.rotation.z = Math.PI / 2;
      xBar.position.set(0, 0, sz);
      this.gantryBridge.add(xBar);
    }
    for (const sx of [-0.55, 0.55]) {
      const endBlock = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.056, 0.125, 2, 0.008), darkMetalMat);
      endBlock.position.set(sx, 0, 0);
      this.gantryBridge.add(endBlock);
    }
    this.group.add(this.gantryBridge);

    // Moving Trolley on Bridge
    this.clawTrolley.position.set(this.clawX, 0, 0);
    const trolleyBody = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.078, 0.11, 2, 0.01), darkMetalMat);
    this.clawTrolley.add(trolleyBody);
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 14), metalMat);
    pulley.rotation.x = Math.PI / 2;
    pulley.position.set(0, -0.022, 0);
    this.clawTrolley.add(pulley);
    const trolleyStripe = new THREE.Mesh(new THREE.BoxGeometry(0.144, 0.012, 0.114), this.neonCyanMat);
    trolleyStripe.position.set(0, 0.014, 0);
    this.clawTrolley.add(trolleyStripe);

    // Telescoping chrome steel cable
    this.cableMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 1, 8), metalMat);
    this.cableMesh.position.set(0, -0.04 - this.dropLength * 0.5, 0);
    this.cableMesh.scale.y = this.dropLength;
    this.clawTrolley.add(this.cableMesh);

    // Articulated 3-Prong Mechanical Steel Claw
    this.clawHead.position.set(0, -0.04 - this.dropLength, 0);
    const actuator = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.076, 16), metalMat);
    actuator.position.set(0, -0.016, 0);
    this.clawHead.add(actuator);
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0065, 8, 20), this.clawLedMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.set(0, 0.014, 0);
    this.clawHead.add(ledRing);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.026, 16), darkMetalMat);
    hub.position.set(0, -0.054, 0);
    this.clawHead.add(hub);

    // 3 Hinged Steel Prongs (0°, 120°, 240°)
    for (let i = 0; i < 3; i++) {
      const mount = new THREE.Group();
      mount.position.set(0, -0.058, 0);
      mount.rotation.y = (i * Math.PI * 2) / 3;

      const pivot = new THREE.Group();
      pivot.position.set(0.042, 0, 0);

      // Upper outward arm
      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.125, 0.015), metalMat);
      upperArm.position.set(0.028, -0.056, 0);
      upperArm.rotation.z = 0.48;
      pivot.add(upperArm);

      // Brass/steel elbow pin
      const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 10), darkMetalMat);
      elbow.rotation.x = Math.PI / 2;
      elbow.position.set(0.056, -0.11, 0);
      pivot.add(elbow);

      // Lower inward hooked blade
      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.128, 0.016), metalMat);
      lowerArm.position.set(0.028, -0.165, 0);
      lowerArm.rotation.z = -0.48;
      pivot.add(lowerArm);

      // Red rubber grip pad tip
      const grip = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.028, 0.022, 2, 0.005), gripTipMat);
      grip.position.set(-0.002, -0.214, 0);
      pivot.add(grip);

      mount.add(pivot);
      this.clawHead.add(mount);
      this.prongPivots.push(pivot);
    }

    this.clawTrolley.add(this.clawHead);
    this.gantryBridge.add(this.clawTrolley);

    // 8. Aiming Reticle & Vertical Laser Drop Guide
    this.reticleRingMat = new THREE.MeshBasicMaterial({
      color: '#5ef2ff',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.088, 0.116, 36), this.reticleRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 4;
    this.aimReticle.add(ring);

    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.014, 0.045), this.reticleRingMat);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = (i * Math.PI) / 2;
      tick.position.set(
        Math.sin((i * Math.PI) / 2) * 0.132,
        0.001,
        Math.cos((i * Math.PI) / 2) * 0.132
      );
      tick.renderOrder = 4;
      this.aimReticle.add(tick);
    }

    this.reticleBeamMat = new THREE.MeshBasicMaterial({
      color: '#5ef2ff',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.reticleBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 6), this.reticleBeamMat);
    this.reticleBeam.renderOrder = 4;
    this.aimReticle.add(this.reticleBeam);

    this.aimReticle.visible = false;
    this.group.add(this.aimReticle);

    // 9. Spawn 8 Sculpted 3D Prizes
    for (const spec of PRIZE_SPECS) {
      const root = spec.build();
      root.position.set(spec.x, BED_Y, spec.z);
      root.rotation.y = spec.rotY;
      this.group.add(root);
      this.prizes.push({
        info: spec.info,
        root,
        homeX: spec.x,
        homeZ: spec.z,
        homeRotY: spec.rotY,
        grabRadius: spec.grabRadius,
        halfHeight: spec.halfHeight,
        status: 'in_bed',
        vy: 0,
        spin: 0,
        winAwarded: false,
        binTimer: 0,
      });
    }

    // Compute conservative world-space AABB collider from local cabinet + control deck corners
    const localCorners = [
      new THREE.Vector3(-0.7, 0, -0.7),
      new THREE.Vector3(0.7, 0, -0.7),
      new THREE.Vector3(-0.7, 0, 0.98),
      new THREE.Vector3(0.7, 0, 0.98),
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const lc of localCorners) {
      const wc = lc.clone().applyMatrix4(this.group.matrixWorld);
      if (wc.x < minX) minX = wc.x;
      if (wc.x > maxX) maxX = wc.x;
      if (wc.z < minZ) minZ = wc.z;
      if (wc.z > maxZ) maxZ = wc.z;
    }
    this.colliders.push({
      id: 'arcade-claw-machine',
      minX,
      maxX,
      minY: 0,
      maxY: 2.5,
      minZ,
      maxZ,
      active: true,
    });

    this.applyVisualTransforms(0);
  }

  public enterPlay(): void {
    this.isPlaying = true;
    this.aimReticle.visible = this.phase === 'aiming';
  }

  public exitPlay(): void {
    this.isPlaying = false;
    this.aimReticle.visible = false;
    this.sound.updateClawMotor(false, false);
  }

  public cycleCamera(): ClawCameraMode {
    const order: ClawCameraMode[] = ['front', 'angle', 'side'];
    const idx = order.indexOf(this.camMode);
    this.camMode = order[(idx + 1) % order.length];
    return this.camMode;
  }

  public setCameraMode(mode: ClawCameraMode): void {
    this.camMode = mode;
  }

  public getCameraMode(): ClawCameraMode {
    return this.camMode;
  }

  public getPhase(): ClawPhase {
    return this.phase;
  }

  public getWonCount(): number {
    return this.wonPrizes.length;
  }

  public getWonPrizes(): ClawPrizeInfo[] {
    return [...this.wonPrizes];
  }

  public getRemainingCount(): number {
    let count = 0;
    for (const p of this.prizes) {
      if (p.status !== 'won' && p.status !== 'in_bin' && p.status !== 'dropping_chute') {
        count++;
      }
    }
    return count;
  }

  public getPrizePositions(): Array<{ name: string; x: number; z: number; status: PrizeStatus }> {
    return this.prizes.map((p) => ({
      name: p.info.name,
      x: p.root.position.x,
      z: p.root.position.z,
      status: p.status,
    }));
  }

  public setClawPositionForTest(x: number, z: number): void {
    this.clawX = THREE.MathUtils.clamp(x, CLAW_MIN, CLAW_MAX);
    this.clawZ = THREE.MathUtils.clamp(z, CLAW_MIN, CLAW_MAX);
    this.applyVisualTransforms(0);
  }

  public getCameraPose(outPos: THREE.Vector3, outLookAt: THREE.Vector3): void {
    this.group.updateMatrixWorld(true);
    let lp: THREE.Vector3;
    let ll: THREE.Vector3;
    if (this.camMode === 'angle') {
      lp = new THREE.Vector3(1.26, 1.74, 1.42);
      ll = new THREE.Vector3(-0.04, 1.28, 0.04);
    } else if (this.camMode === 'side') {
      lp = new THREE.Vector3(1.76, 1.56, 0.16);
      ll = new THREE.Vector3(0, 1.28, 0.04);
    } else {
      lp = new THREE.Vector3(0, 1.58, 1.88);
      ll = new THREE.Vector3(0, 1.32, 0.04);
    }
    outPos.copy(lp).applyMatrix4(this.group.matrixWorld);
    outLookAt.copy(ll).applyMatrix4(this.group.matrixWorld);
  }

  public getExitPose(outPos = new THREE.Vector3()): { pos: THREE.Vector3; yaw: number } {
    this.group.updateMatrixWorld(true);
    outPos.set(0, 0, 1.88).applyMatrix4(this.group.matrixWorld);
    return { pos: outPos, yaw: this.group.rotation.y };
  }

  public restock(): void {
    this.grabbedPrize = null;
    this.willSlip = false;
    this.lockedPrize = null;
    this.phase = 'aiming';
    this.phaseTimer = 0;
    this.dropLength = DROP_TOP;
    this.clawX = 0.08;
    this.clawZ = 0.06;
    this.clawVelX = 0;
    this.clawVelZ = 0;
    this.openAmount = 0.55;

    for (const p of this.prizes) {
      p.status = 'in_bed';
      p.vy = 0;
      p.spin = 0;
      p.winAwarded = false;
      p.binTimer = 0;
      p.root.visible = true;
      p.root.position.set(p.homeX, BED_Y, p.homeZ);
      p.root.rotation.set(0, p.homeRotY, 0);
    }

    this.sound.playShopBell();
    this.callbacks.onToast('Claw Master', 'Machine freshly restocked with all 8 prizes!');
    this.applyVisualTransforms(0);
  }

  public isOverChute(x = this.clawX, z = this.clawZ): boolean {
    return x < CHUTE_MAX_X + 0.01 && z > CHUTE_MIN_Z - 0.01;
  }

  public triggerDrop(): boolean {
    if (this.phase !== 'aiming') return false;
    if (this.isOverChute()) {
      this.sound.playSwitch();
      this.callbacks.onToast('Claw Master', 'Move the claw over a prize before dropping!');
      return false;
    }

    this.buttonPress = 1;
    this.lastSlipToast = false;
    this.sound.playSwitch();

    // Stop cleanly over prize crown when aligned within generous sweep radius
    let stopDepth = DROP_FLOOR;
    const under = this.findNearestPrize(0.175);
    if (under) {
      const crownY = BED_Y + under.halfHeight * 1.48;
      stopDepth = THREE.MathUtils.clamp(CABLE_TOP_LOCAL - crownY, DROP_TOP + 0.25, DROP_FLOOR);
    }

    this.targetDropLength = stopDepth;
    this.phase = 'lowering';
    this.phaseTimer = 0;
    return true;
  }

  public getHudState(): ClawHudState {
    const remaining = this.getRemainingCount();
    const overChute = this.isOverChute();
    let statusText = 'Move claw over a prize';
    if (remaining === 0 && this.phase === 'aiming') {
      statusText = 'All prizes won — press R to restock!';
    } else if (this.phase === 'aiming') {
      if (overChute) statusText = 'Over chute — move away to drop';
      else if (this.lockedPrize) statusText = 'Target lined up — press DROP!';
      else statusText = 'Aim ring with WASD / Arrows';
    } else if (this.phase === 'lowering') {
      statusText = 'Lowering claw...';
    } else if (this.phase === 'grabbing') {
      statusText = this.grabbedPrize ? `Grabbing ${this.grabbedPrize.info.name}!` : 'Missed! Closing empty...';
    } else if (this.phase === 'lifting') {
      statusText = this.grabbedPrize ? `Lifting ${this.grabbedPrize.info.name}...` : 'Raising claw...';
    } else if (this.phase === 'returning') {
      statusText = 'Carrying prize to chute!';
    } else if (this.phase === 'releasing') {
      const droppingNow = this.prizes.some((p) => p.status === 'dropping_chute' && !p.winAwarded);
      statusText = droppingNow ? 'Dropping prize into chute...' : 'PRIZE WON! Check the bin!';
    } else if (this.phase === 'celebrating') {
      statusText = 'Resetting crane...';
    }

    return {
      phase: this.phase,
      statusText,
      lockedPrizeName: this.phase === 'aiming' && this.lockedPrize ? this.lockedPrize.info.name : null,
      camMode: this.camMode,
      remainingInBed: remaining,
      totalInBed: this.prizes.length,
      wonPrizes: this.getWonPrizes(),
      canDrop: this.phase === 'aiming' && !overChute && remaining > 0,
      overChute,
    };
  }

  private findNearestPrize(maxDist: number): PrizeEntity | null {
    let best: PrizeEntity | null = null;
    let bestDist = maxDist;
    for (const p of this.prizes) {
      if (p.status !== 'in_bed') continue;
      const d = Math.hypot(this.clawX - p.root.position.x, this.clawZ - p.root.position.z);
      if (d <= bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  public update(dt: number, elapsed: number, input: ClawInput, playing: boolean): void {
    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.isPlaying = playing;

    let motorActive = false;
    let motorWinch = false;

    // Input damping for animated 3D joystick tilt
    const inX = playing && this.phase === 'aiming' ? THREE.MathUtils.clamp(input.moveX, -1, 1) : 0;
    const inZ = playing && this.phase === 'aiming' ? THREE.MathUtils.clamp(input.moveZ, -1, 1) : 0;

    // Smooth button spring-back
    this.buttonPress = Math.max(0, this.buttonPress - safeDt * 4.5);

    // State machine
    if (this.phase === 'aiming') {
      const speed = 0.62;
      const targetVx = inX * speed;
      const targetVz = -inZ * speed; // W (+1) moves toward -Z (deeper inside cabinet)
      this.clawVelX = THREE.MathUtils.lerp(this.clawVelX, targetVx, Math.min(1, safeDt * 12));
      this.clawVelZ = THREE.MathUtils.lerp(this.clawVelZ, targetVz, Math.min(1, safeDt * 12));
      if (playing && (Math.abs(inX) > 0.05 || Math.abs(inZ) > 0.05)) {
        motorActive = true;
      }
      this.clawX = THREE.MathUtils.clamp(this.clawX + this.clawVelX * safeDt, CLAW_MIN, CLAW_MAX);
      this.clawZ = THREE.MathUtils.clamp(this.clawZ + this.clawVelZ * safeDt, CLAW_MIN, CLAW_MAX);
      this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.56, Math.min(1, safeDt * 6));
      this.dropLength = THREE.MathUtils.lerp(this.dropLength, DROP_TOP, Math.min(1, safeDt * 8));
      this.lockedPrize = this.findNearestPrize(0.14);
    } else if (this.phase === 'lowering') {
      this.clawVelX = 0;
      this.clawVelZ = 0;
      motorActive = true;
      motorWinch = true;
      this.openAmount = THREE.MathUtils.lerp(this.openAmount, 1.0, Math.min(1, safeDt * 10));
      this.dropLength += 0.68 * safeDt;
      if (this.dropLength >= this.targetDropLength) {
        this.dropLength = this.targetDropLength;
        // Evaluate grab
        const candidate = this.findNearestPrize(0.19);
        if (candidate) {
          const dist = Math.hypot(
            this.clawX - candidate.root.position.x,
            this.clawZ - candidate.root.position.z
          );
          if (dist <= candidate.grabRadius * 0.85) {
            this.grabbedPrize = candidate;
            this.grabbedPrize.status = 'grabbed';
            this.willSlip = false;
            this.sound.playClawGrab(true);
          } else if (dist <= candidate.grabRadius * 1.28) {
            this.grabbedPrize = candidate;
            this.grabbedPrize.status = 'grabbed';
            const edgeT = (dist - candidate.grabRadius * 0.85) / (candidate.grabRadius * 0.43);
            const holdProb = 0.55 + 0.35 * (1 - THREE.MathUtils.clamp(edgeT, 0, 1));
            this.willSlip = Math.random() > holdProb;
            this.slipDropLength = 0.42 + Math.random() * 0.18;
            this.sound.playClawGrab(true);
          } else {
            this.grabbedPrize = null;
            this.sound.playClawGrab(false);
          }
        } else {
          this.grabbedPrize = null;
          this.sound.playClawGrab(false);
        }
        this.phase = 'grabbing';
        this.phaseTimer = 0.52;
      }
    } else if (this.phase === 'grabbing') {
      const targetOpen = this.grabbedPrize ? 0.34 : 0.0;
      this.openAmount = THREE.MathUtils.lerp(this.openAmount, targetOpen, Math.min(1, safeDt * 10));
      if (this.grabbedPrize) {
        const py = CABLE_TOP_LOCAL - this.dropLength - 0.17 - this.grabbedPrize.halfHeight * 1.42;
        this.grabbedPrize.root.position.x = THREE.MathUtils.lerp(
          this.grabbedPrize.root.position.x,
          this.clawX,
          Math.min(1, safeDt * 12)
        );
        this.grabbedPrize.root.position.z = THREE.MathUtils.lerp(
          this.grabbedPrize.root.position.z,
          this.clawZ,
          Math.min(1, safeDt * 12)
        );
        this.grabbedPrize.root.position.y = THREE.MathUtils.lerp(
          this.grabbedPrize.root.position.y,
          Math.max(BED_Y, py),
          Math.min(1, safeDt * 8)
        );
      }
      this.phaseTimer -= safeDt;
      if (this.phaseTimer <= 0) {
        this.phase = 'lifting';
      }
    } else if (this.phase === 'lifting') {
      motorActive = true;
      motorWinch = true;
      this.dropLength -= 0.6 * safeDt;
      if (this.grabbedPrize) {
        const py = CABLE_TOP_LOCAL - this.dropLength - 0.17 - this.grabbedPrize.halfHeight * 1.42;
        this.grabbedPrize.root.position.set(this.clawX, Math.max(BED_Y, py), this.clawZ);
        if (this.willSlip && this.dropLength <= this.slipDropLength) {
          this.grabbedPrize.status = 'falling';
          this.grabbedPrize.vy = 0;
          this.callbacks.onToast(
            'Claw Master',
            `So close! The ${this.grabbedPrize.info.name} slipped — center the glowing ring right over it!`
          );
          this.grabbedPrize = null;
          this.willSlip = false;
          this.lastSlipToast = true;
          this.openAmount = 0.65;
          this.sound.playClawMiss();
        }
      }
      if (this.dropLength <= DROP_TOP) {
        this.dropLength = DROP_TOP;
        if (this.grabbedPrize) {
          this.phase = 'returning';
        } else {
          if (!this.lastSlipToast) {
            this.sound.playClawMiss();
            this.callbacks.onToast('Claw Master', 'Missed! Use C to check depth and try again.');
          }
          this.phase = 'aiming';
        }
      }
    } else if (this.phase === 'returning') {
      motorActive = true;
      const dx = CHUTE_X - this.clawX;
      const dz = CHUTE_Z - this.clawZ;
      const dist = Math.hypot(dx, dz);
      const speed = 0.58;
      if (dist <= 0.008) {
        this.clawX = CHUTE_X;
        this.clawZ = CHUTE_Z;
        this.clawVelX = 0;
        this.clawVelZ = 0;
        if (this.grabbedPrize) {
          this.grabbedPrize.status = 'dropping_chute';
          this.grabbedPrize.vy = -0.35;
          this.grabbedPrize.spin = 2.6;
          this.grabbedPrize = null;
        }
        this.phase = 'releasing';
        this.phaseTimer = 0.95;
      } else {
        const step = Math.min(dist, speed * safeDt);
        this.clawVelX = (dx / dist) * speed;
        this.clawVelZ = (dz / dist) * speed;
        this.clawX += (dx / dist) * step;
        this.clawZ += (dz / dist) * step;
        if (this.grabbedPrize) {
          const py = CABLE_TOP_LOCAL - this.dropLength - 0.17 - this.grabbedPrize.halfHeight * 1.42;
          this.grabbedPrize.root.position.set(this.clawX, py, this.clawZ);
        }
      }
    } else if (this.phase === 'releasing') {
      this.openAmount = THREE.MathUtils.lerp(this.openAmount, 1.0, Math.min(1, safeDt * 12));
      this.phaseTimer -= safeDt;
      if (this.phaseTimer <= 0) {
        this.phase = 'celebrating';
        this.phaseTimer = 0.72;
      }
    } else if (this.phase === 'celebrating') {
      const dx = 0.04 - this.clawX;
      const dz = 0.04 - this.clawZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01) {
        const step = Math.min(dist, 0.72 * safeDt);
        this.clawX += (dx / dist) * step;
        this.clawZ += (dz / dist) * step;
        this.clawVelX = (dx / dist) * 0.72;
        this.clawVelZ = (dz / dist) * 0.72;
      } else {
        this.clawVelX = 0;
        this.clawVelZ = 0;
      }
      this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.56, Math.min(1, safeDt * 6));
      this.phaseTimer -= safeDt;
      if (this.phaseTimer <= 0) {
        this.phase = 'aiming';
      }
    }

    // Update falling (slipped) & chute-dropping prizes
    for (const p of this.prizes) {
      if (p.status === 'falling') {
        p.vy -= 8.8 * safeDt;
        p.root.position.y += p.vy * safeDt;
        if (p.root.position.y <= BED_Y) {
          p.root.position.y = BED_Y;
          if (Math.abs(p.vy) > 1.2) {
            p.vy = -p.vy * 0.34;
          } else {
            p.vy = 0;
            // Clamp cleanly outside chute guard walls if nudged near rim
            if (p.root.position.x < CHUTE_MAX_X + 0.08 && p.root.position.z > CHUTE_MIN_Z - 0.08) {
              p.root.position.x = CHUTE_MAX_X + 0.14;
            }
            p.root.position.x = THREE.MathUtils.clamp(p.root.position.x, -0.44, 0.44);
            p.root.position.z = THREE.MathUtils.clamp(p.root.position.z, -0.44, 0.44);
            p.status = 'in_bed';
          }
        }
      } else if (p.status === 'dropping_chute') {
        p.vy -= 8.5 * safeDt;
        p.root.position.y += p.vy * safeDt;
        p.root.rotation.y += p.spin * safeDt;
        p.root.rotation.x = Math.sin(elapsed * 8) * 0.18;
        if (!p.winAwarded && p.root.position.y < 0.72) {
          p.winAwarded = true;
          this.flapVel = 4.2;
          this.winFlashTimer = 1.2;
          this.wonPrizes.push(p.info);
          this.sound.playClawWin();
          this.callbacks.onPrizeWon(p.info, this.wonPrizes.length, this.getRemainingCount());
        }
        if (p.root.position.y <= BIN_FLOOR_Y) {
          p.root.position.y = BIN_FLOOR_Y;
          p.root.rotation.set(0, 0.2, 0);
          p.vy = 0;
          p.status = 'in_bin';
          p.binTimer = 1.1;
        }
      } else if (p.status === 'in_bin') {
        p.binTimer -= safeDt;
        if (p.binTimer <= 0) {
          p.root.visible = false;
          p.status = 'won';
        }
      }
    }

    // Damped spring physics for lower acrylic retrieval flap
    this.flapVel += (-18 * this.flapAngle - 5.2 * this.flapVel) * safeDt;
    this.flapAngle = THREE.MathUtils.clamp(this.flapAngle + this.flapVel * safeDt, -0.1, 0.85);

    // Subtle pendulum sway on claw
    const targetSwayX = THREE.MathUtils.clamp(-this.clawVelZ * 0.16, -0.14, 0.14);
    const targetSwayZ = THREE.MathUtils.clamp(this.clawVelX * 0.16, -0.14, 0.14);
    this.swayX = THREE.MathUtils.lerp(this.swayX, targetSwayX, Math.min(1, safeDt * 7));
    this.swayZ = THREE.MathUtils.lerp(this.swayZ, targetSwayZ, Math.min(1, safeDt * 7));

    // Animated 3D joystick tilt matching inputs
    const targetJoyZ = -inX * 0.34;
    const targetJoyX = -inZ * 0.34;
    this.joystickPivot.rotation.z = THREE.MathUtils.lerp(
      this.joystickPivot.rotation.z,
      targetJoyZ,
      Math.min(1, safeDt * 14)
    );
    this.joystickPivot.rotation.x = THREE.MathUtils.lerp(
      this.joystickPivot.rotation.x,
      targetJoyX,
      Math.min(1, safeDt * 14)
    );

    if (this.winFlashTimer > 0) {
      this.winFlashTimer = Math.max(0, this.winFlashTimer - safeDt);
    }

    if (playing) {
      this.sound.updateClawMotor(motorActive, motorWinch);
    } else {
      this.sound.updateClawMotor(false, false);
    }

    this.applyVisualTransforms(elapsed);
  }

  private applyVisualTransforms(elapsed: number): void {
    this.gantryBridge.position.set(0, RAIL_Y, this.clawZ);
    this.clawTrolley.position.set(this.clawX, 0, 0);

    const len = Math.max(0.08, this.dropLength);
    this.cableMesh.scale.y = len;
    this.cableMesh.position.y = -0.04 - len * 0.5;
    this.clawHead.position.y = -0.04 - len;
    this.clawHead.rotation.x = this.swayX;
    this.clawHead.rotation.z = this.swayZ;

    // Articulated 3 prongs open/close
    const spread = THREE.MathUtils.lerp(-0.14, 0.46, THREE.MathUtils.clamp(this.openAmount, 0, 1));
    for (const pivot of this.prongPivots) {
      pivot.rotation.z = spread;
    }

    // Flap swing outward toward +Z (local negative X rotation swings bottom toward +Z!)
    this.flapPivot.rotation.x = -this.flapAngle;

    // Physical DROP button depression & pulse
    this.dropButtonMesh.position.y = 0.923 - this.buttonPress * 0.014;
    const btnPulse =
      this.phase === 'aiming' ? 0.8 + Math.sin(elapsed * 4.5) * 0.35 : 0.3;
    this.dropButtonMat.emissiveIntensity = this.isOverChute() ? 0.25 : btnPulse;

    // Claw actuator LED color reflects phase
    if (this.winFlashTimer > 0 || this.phase === 'releasing') {
      this.clawLedMat.color.set('#6bffad');
      this.clawLedMat.emissive.set('#28ff88');
    } else if (this.phase === 'lowering' || this.phase === 'grabbing' || this.phase === 'lifting') {
      this.clawLedMat.color.set('#ffd84d');
      this.clawLedMat.emissive.set('#ffa600');
    } else {
      this.clawLedMat.color.set('#5ef2ff');
      this.clawLedMat.emissive.set('#28dfff');
    }

    // Celebration neon pulse
    if (this.winFlashTimer > 0) {
      const flash = 1.2 + Math.abs(Math.sin(elapsed * 18)) * 1.4;
      this.neonPinkMat.emissiveIntensity = flash;
      this.neonCyanMat.emissiveIntensity = flash;
      this.showcaseLight.intensity = 6.2;
      this.showcaseLight.color.set('#e8fff2');
    } else {
      this.neonPinkMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 2.4) * 0.14;
      this.neonCyanMat.emissiveIntensity = 1.05 + Math.cos(elapsed * 2.4) * 0.14;
      this.showcaseLight.intensity = 4.2;
      this.showcaseLight.color.set('#fff4fc');
    }

    // Aiming reticle visibility & dynamic lock feedback
    const showReticle = this.isPlaying && this.phase === 'aiming';
    this.aimReticle.visible = showReticle;
    if (showReticle) {
      this.aimReticle.position.set(this.clawX, BED_Y + 0.009, this.clawZ);
      const beamTopY = CABLE_TOP_LOCAL - len - 0.12;
      const beamLen = Math.max(0.05, beamTopY - (BED_Y + 0.01));
      this.reticleBeam.scale.y = beamLen;
      this.reticleBeam.position.y = beamLen * 0.5;

      let retColor = '#5ef2ff';
      let retScale = 1;
      if (this.isOverChute()) {
        retColor = '#ff6b8b';
      } else if (this.lockedPrize) {
        retColor = '#6bffad';
        retScale = 1.0 + Math.sin(elapsed * 9) * 0.07;
      }
      this.reticleRingMat.color.set(retColor);
      this.reticleBeamMat.color.set(retColor);
      this.aimReticle.scale.set(retScale, 1, retScale);
    }
  }
}
