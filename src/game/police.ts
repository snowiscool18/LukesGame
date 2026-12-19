import * as THREE from 'three';
import { BuildingFootprint, MinimapVehicle } from './types';
import {
  BuiltVehicleMesh,
  createDrivableVehicleMesh,
  DrivableVehicle,
  getVehicleSpec,
} from './vehicles';
import { getRoadSpeedLimitAt } from './roadSigns';
import { SoundEngine } from './audio';

export type WantedPhase = 'clear' | 'chasing' | 'evading' | 'busted';

export interface PoliceHudState {
  phase: WantedPhase;
  stars: 0 | 1 | 2;
  activeCruisers: number;
  nearestDist: number;
  carIntegrity: number;
  arrestProgress: number; // 0..1
  evadeProgress: number; // 0..1
  statusText: string;
  peakMph: number;
  limitMph: number;
}

export interface PoliceCallbacks {
  onPursuitStarted: (stars: 1 | 2, mph: number, limitMph: number, roadName: string) => void;
  onWantedEscalated: (stars: 2) => void;
  onPoliceRam: (
    carDamage: number,
    intensity: number,
    carIntegrity: number,
    rollDir: number
  ) => void;
  onPursuitEvaded: () => void;
  onBusted: (reason: string, peakMph: number, limitMph: number) => void;
}

interface ActiveCruiser {
  idx: number;
  mesh: BuiltVehicleMesh;
  active: boolean;
  x: number;
  z: number;
  heading: number;
  speed: number;
  velX: number;
  velZ: number;
  ramCooldown: number;
  stuckTimer: number;
  reverseTimer: number;
  hasLos: boolean;
  flankSide: -1 | 1;
}

interface Particle {
  mesh: THREE.Mesh;
  active: boolean;
  kind: 'spark' | 'smoke';
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

const EW_ROADS = [-27, 21, 89, 151];
const NS_ROADS = [-93, -31, 31, 93];

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function segmentIntersectsAABB(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  b: { minX: number; maxX: number; minZ: number; maxZ: number }
): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  let t0 = 0;
  let t1 = 1;

  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-8) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  return (
    clip(-dx, x0 - b.minX) &&
    clip(dx, b.maxX - x0) &&
    clip(-dz, z0 - b.minZ) &&
    clip(dz, b.maxZ - z0)
  );
}

export class PoliceSystem {
  public readonly group = new THREE.Group();
  public phase: WantedPhase = 'clear';
  public stars: 0 | 1 | 2 = 0;
  public carIntegrity = 100;
  public peakMph = 0;
  public triggerLimitMph = 25;

  private readonly cruisers: ActiveCruiser[] = [];
  private readonly particles: Particle[] = [];
  private readonly flashLight: THREE.PointLight;
  private readonly sound: SoundEngine;
  private readonly callbacks: PoliceCallbacks;
  private readonly solidBoxes: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private readonly sedanSpec = getVehicleSpec('sedan');

  private speedingAccum = 0;
  private pursuitTimer = 0;
  private arrestProgress = 0;
  private evadeTimer = 0;
  private escapeGraceTimer = 0;
  private wreckedTimer = 0;
  private smokeAccum = 0;
  private heavyRamCount = 0;
  private nearestDist = Infinity;
  private lastStatusText = '';

  constructor(
    scene: THREE.Scene,
    sound: SoundEngine,
    buildingFootprints: BuildingFootprint[],
    callbacks: PoliceCallbacks
  ) {
    this.sound = sound;
    this.callbacks = callbacks;

    // Obstacle boxes for building avoidance & line-of-sight
    for (const f of buildingFootprints) {
      this.solidBoxes.push({ minX: f.minX, maxX: f.maxX, minZ: f.minZ, maxZ: f.maxZ });
    }
    // Hotel + Aurelia Police Precinct + Park Fountain
    this.solidBoxes.push(
      { minX: -16.2, maxX: 16.2, minZ: -16.2, maxZ: 10.2 },
      { minX: -61.2, maxX: -42.8, minZ: 101.8, maxZ: 124.2 },
      { minX: -4.8, maxX: 4.8, minZ: 50.2, maxZ: 59.8 }
    );

    // Pre-allocate 3 Aurelia PD interceptors (hidden until chase begins — zero stutter!)
    for (let i = 0; i < 3; i++) {
      const built = createDrivableVehicleMesh('#121620', 'sedan', { isPolice: true });
      built.group.visible = false;
      built.group.position.set(0, -10, 0);
      this.group.add(built.group);
      this.cruisers.push({
        idx: i,
        mesh: built,
        active: false,
        x: 0,
        z: 0,
        heading: 0,
        speed: 0,
        velX: 0,
        velZ: 0,
        ramCooldown: 0,
        stuckTimer: 0,
        reverseTimer: 0,
        hasLos: false,
        flankSide: i % 2 === 0 ? -1 : 1,
      });
    }

    // Single shared flashing red/blue point light following nearest cruiser
    this.flashLight = new THREE.PointLight('#2979ff', 0, 22, 1.4);
    this.flashLight.position.set(0, 2.5, 0);
    this.group.add(this.flashLight);

    // Pooled sparks (14) & smoke puffs (14) for rams and smoking damaged cars
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.28);
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffcf5c' });
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      this.group.add(m);
      this.particles.push({
        mesh: m,
        active: false,
        kind: 'spark',
        life: 0,
        maxLife: 0.35,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }

    const smokeGeo = new THREE.SphereGeometry(0.32, 7, 6);
    for (let i = 0; i < 14; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#424752' : '#6c727d',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const m = new THREE.Mesh(smokeGeo, sMat);
      m.visible = false;
      this.group.add(m);
      this.particles.push({
        mesh: m,
        active: false,
        kind: 'smoke',
        life: 0,
        maxLife: 1.0,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }

    scene.add(this.group);
  }

  public onVehicleEntered(): void {
    if (this.phase === 'clear') {
      this.carIntegrity = 100;
      this.wreckedTimer = 0;
    }
  }

  public grantEscapeGrace(seconds: number): void {
    this.escapeGraceTimer = Math.max(this.escapeGraceTimer, seconds);
  }

  public notifyPlayerCarCrash(impactSpeed: number): void {
    if (this.phase !== 'chasing' && this.phase !== 'evading') return;
    if (impactSpeed < 9.5) return;
    const dmg = Math.min(18, Math.max(6, Math.round((impactSpeed - 7) * 1.15)));
    this.carIntegrity = Math.max(0, this.carIntegrity - dmg);
  }

  public reset(keepBustedPhase = false): void {
    this.phase = keepBustedPhase ? 'busted' : 'clear';
    this.stars = 0;
    this.speedingAccum = 0;
    this.pursuitTimer = 0;
    this.arrestProgress = 0;
    this.evadeTimer = 0;
    this.wreckedTimer = 0;
    this.heavyRamCount = 0;
    this.nearestDist = Infinity;
    this.lastStatusText = '';
    if (!keepBustedPhase) {
      this.carIntegrity = 100;
      this.peakMph = 0;
    }
    for (const c of this.cruisers) {
      c.active = false;
      c.speed = 0;
      c.velX = 0;
      c.velZ = 0;
      c.ramCooldown = 0;
      c.stuckTimer = 0;
      c.reverseTimer = 0;
      c.mesh.group.visible = false;
      c.mesh.group.position.set(0, -10, 0);
    }
    this.flashLight.intensity = 0;
    this.sound.updatePoliceSiren(false, 0, false, 0);
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  public forceStartPursuitForTest(
    playerPos: THREE.Vector3,
    playerHeading: number,
    mph: number,
    limitMph: number,
    roadName = 'Meridian Ave'
  ): void {
    this.startPursuit(playerPos, playerHeading, mph, limitMph, roadName);
  }

  private hasLineOfSight(x0: number, z0: number, x1: number, z1: number): boolean {
    for (let i = 0; i < this.solidBoxes.length; i++) {
      if (segmentIntersectsAABB(x0, z0, x1, z1, this.solidBoxes[i])) {
        return false;
      }
    }
    return true;
  }

  private hitsSolidBox(x: number, z: number, pad = 1.25): boolean {
    if (x < -148 || x > 148 || z < -92 || z > 162) return true;
    for (let i = 0; i < this.solidBoxes.length; i++) {
      const b = this.solidBoxes[i];
      if (x + pad > b.minX && x - pad < b.maxX && z + pad > b.minZ && z - pad < b.maxZ) {
        return true;
      }
    }
    return false;
  }

  private findSpawnPose(
    playerPos: THREE.Vector3,
    playerHeading: number,
    preferAhead: boolean,
    index: number
  ): { x: number; z: number; heading: number } {
    const pFwdX = Math.sin(playerHeading);
    const pFwdZ = Math.cos(playerHeading);

    // Search road grid segments 28..44m from player
    const candidates: { x: number; z: number; score: number }[] = [];
    for (const rz of EW_ROADS) {
      for (let x = -132; x <= 132; x += 12) {
        const d = Math.hypot(x - playerPos.x, rz - playerPos.z);
        if (d < 26 || d > 54) continue;
        if (this.hitsSolidBox(x, rz, 1.5)) continue;
        const along = (x - playerPos.x) * pFwdX + (rz - playerPos.z) * pFwdZ;
        const pref = preferAhead ? along : -along;
        const distScore = -Math.abs(d - 36);
        candidates.push({ x, z: rz + (index % 2 === 0 ? -2.2 : 2.2), score: pref * 0.4 + distScore });
      }
    }
    for (const rx of NS_ROADS) {
      for (let z = -72; z <= 152; z += 12) {
        const d = Math.hypot(rx - playerPos.x, z - playerPos.z);
        if (d < 26 || d > 54) continue;
        if (this.hitsSolidBox(rx, z, 1.5)) continue;
        const along = (rx - playerPos.x) * pFwdX + (z - playerPos.z) * pFwdZ;
        const pref = preferAhead ? along : -along;
        const distScore = -Math.abs(d - 36);
        candidates.push({ x: rx + (index % 2 === 0 ? -2.2 : 2.2), z, score: pref * 0.4 + distScore });
      }
    }

    // Avoid spawning on top of another active cruiser
    candidates.sort((a, b) => b.score - a.score);
    for (const cand of candidates) {
      if (this.hitsSolidBox(cand.x, cand.z, 1.4)) continue;
      let clear = true;
      for (const other of this.cruisers) {
        if (other.active && Math.hypot(other.x - cand.x, other.z - cand.z) < 8) {
          clear = false;
          break;
        }
      }
      if (clear) {
        return {
          x: cand.x,
          z: cand.z,
          heading: Math.atan2(playerPos.x - cand.x, playerPos.z - cand.z),
        };
      }
    }

    // Safe fallback along Meridian Ave
    const fx = THREE.MathUtils.clamp(playerPos.x + (preferAhead ? 32 : -32), -140, 140);
    return {
      x: fx,
      z: 21,
      heading: Math.atan2(playerPos.x - fx, playerPos.z - 21),
    };
  }

  private activateCruiser(c: ActiveCruiser, playerPos: THREE.Vector3, playerHeading: number, ahead: boolean): void {
    const pose = this.findSpawnPose(playerPos, playerHeading, ahead, c.idx);
    c.active = true;
    c.x = pose.x;
    c.z = pose.z;
    c.heading = pose.heading;
    c.speed = 11.5;
    c.velX = Math.sin(c.heading) * c.speed;
    c.velZ = Math.cos(c.heading) * c.speed;
    c.ramCooldown = 0.6;
    c.stuckTimer = 0;
    c.reverseTimer = 0;
    c.mesh.group.position.set(c.x, -0.12, c.z);
    c.mesh.group.rotation.y = c.heading;
    c.mesh.group.visible = true;
  }

  private startPursuit(
    playerPos: THREE.Vector3,
    playerHeading: number,
    mph: number,
    limitMph: number,
    roadName: string
  ): void {
    this.phase = 'chasing';
    this.stars = 1;
    this.speedingAccum = 0;
    this.pursuitTimer = 0;
    this.evadeTimer = 0;
    this.arrestProgress = 0;
    this.wreckedTimer = 0;
    this.heavyRamCount = 0;
    this.peakMph = Math.max(this.peakMph, Math.round(mph));
    this.triggerLimitMph = limitMph;
    this.carIntegrity = 100;

    this.activateCruiser(this.cruisers[0], playerPos, playerHeading, false);
    this.activateCruiser(this.cruisers[1], playerPos, playerHeading, true);
    this.cruisers[2].active = false;
    this.cruisers[2].mesh.group.visible = false;

    this.callbacks.onPursuitStarted(1, Math.round(mph), limitMph, roadName);
  }

  private escalateToTwoStars(playerPos: THREE.Vector3, playerHeading: number): void {
    if (this.stars === 2) return;
    this.stars = 2;
    if (!this.cruisers[2].active) {
      this.activateCruiser(this.cruisers[2], playerPos, playerHeading, true);
    }
    this.callbacks.onWantedEscalated(2);
  }

  private computeRoadWaypoint(cx: number, cz: number, px: number, pz: number): { tx: number; tz: number } {
    // Pick nearest EW and NS road centerlines to cruiser and player
    let bestC_EW = EW_ROADS[0];
    for (const r of EW_ROADS) if (Math.abs(cz - r) < Math.abs(cz - bestC_EW)) bestC_EW = r;
    let bestC_NS = NS_ROADS[0];
    for (const r of NS_ROADS) if (Math.abs(cx - r) < Math.abs(cx - bestC_NS)) bestC_NS = r;

    let bestP_EW = EW_ROADS[0];
    for (const r of EW_ROADS) if (Math.abs(pz - r) < Math.abs(pz - bestP_EW)) bestP_EW = r;
    let bestP_NS = NS_ROADS[0];
    for (const r of NS_ROADS) if (Math.abs(px - r) < Math.abs(px - bestP_NS)) bestP_NS = r;

    const onEW = Math.abs(cz - bestC_EW) < 7.5;
    const onNS = Math.abs(cx - bestC_NS) < 7.5;

    if (onEW && Math.abs(pz - bestC_EW) < 10) {
      return { tx: px, tz: bestC_EW };
    }
    if (onNS && Math.abs(px - bestC_NS) < 10) {
      return { tx: bestC_NS, tz: pz };
    }

    // Choose intersection corner reducing Manhattan distance to player's nearest road
    if (onEW) {
      let bestIntX = bestC_NS;
      let bestScore = Infinity;
      for (const ix of NS_ROADS) {
        const s = Math.abs(ix - cx) + Math.abs(ix - px) + Math.abs(bestC_EW - bestP_EW) * 0.4;
        if (s < bestScore) {
          bestScore = s;
          bestIntX = ix;
        }
      }
      if (Math.abs(cx - bestIntX) < 6.5) {
        return { tx: bestIntX, tz: bestP_EW };
      }
      return { tx: bestIntX, tz: bestC_EW };
    }

    let bestIntZ = bestC_EW;
    let bestScore = Infinity;
    for (const iz of EW_ROADS) {
      const s = Math.abs(iz - cz) + Math.abs(iz - pz) + Math.abs(bestC_NS - bestP_NS) * 0.4;
      if (s < bestScore) {
        bestScore = s;
        bestIntZ = iz;
      }
    }
    if (Math.abs(cz - bestIntZ) < 6.5) {
      return { tx: bestP_NS, tz: bestIntZ };
    }
    return { tx: bestC_NS, tz: bestIntZ };
  }

  private emitBurst(x: number, y: number, z: number, count: number, kind: 'spark' | 'smoke'): void {
    let emitted = 0;
    for (let i = 0; i < this.particles.length && emitted < count; i++) {
      const p = this.particles[i];
      if (p.active || p.kind !== kind) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = kind === 'spark' ? 0.25 + Math.random() * 0.2 : 0.7 + Math.random() * 0.55;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      const a = Math.random() * Math.PI * 2;
      const spd = kind === 'spark' ? 4.5 + Math.random() * 6.5 : 0.6 + Math.random() * 1.4;
      p.vx = Math.cos(a) * spd;
      p.vy = kind === 'spark' ? 2.5 + Math.random() * 4.5 : 1.8 + Math.random() * 2.2;
      p.vz = Math.sin(a) * spd;
      p.mesh.scale.setScalar(kind === 'spark' ? 1 : 0.55);
      p.mesh.visible = true;
      emitted++;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const u = p.life / p.maxLife;
      if (p.kind === 'spark') {
        p.vy -= 14 * dt;
      } else {
        p.vx *= Math.exp(-1.5 * dt);
        p.vz *= Math.exp(-1.5 * dt);
        p.mesh.scale.setScalar(0.55 + u * 1.75);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.55;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerHeading: number,
    drivenVehicle: DrivableVehicle | null,
    isDriving: boolean,
    isInsideBuilding: boolean,
    paused: boolean,
    isBusted: boolean
  ): void {
    const safeDt = Math.min(dt, 0.05);
    this.updateParticles(safeDt);

    if (paused || isBusted) {
      this.sound.updatePoliceSiren(false, 0, false, elapsed);
      return;
    }

    if (this.escapeGraceTimer > 0) {
      this.escapeGraceTimer = Math.max(0, this.escapeGraceTimer - safeDt);
    }

    const mph = drivenVehicle ? Math.round(Math.abs(drivenVehicle.curSpeed) * 2.237) : 0;
    const limitInfo = getRoadSpeedLimitAt(playerPos.x, playerPos.z);
    const activeLimit = limitInfo?.limitMph ?? 35;
    const roadName = limitInfo?.roadName ?? 'Aurelia Streets';
    const isSpeeding = isDriving && mph > activeLimit + 6;

    // 1. Trigger pursuit when speeding persistently
    if (this.phase === 'clear') {
      if (isSpeeding && this.escapeGraceTimer <= 0) {
        this.peakMph = Math.max(this.peakMph, mph);
        const rate = mph > activeLimit + 18 ? 1.65 : 1.0;
        this.speedingAccum += safeDt * rate;
        if (this.speedingAccum >= 1.35) {
          this.startPursuit(playerPos, playerHeading, mph, activeLimit, roadName);
        }
      } else {
        this.speedingAccum = Math.max(0, this.speedingAccum - safeDt * 0.9);
      }
      this.sound.updatePoliceSiren(false, 0, false, elapsed);
      return;
    }

    // Active chase / evade loop
    if (isSpeeding) {
      this.peakMph = Math.max(this.peakMph, mph);
    }
    this.pursuitTimer += safeDt;

    if (
      this.stars === 1 &&
      ((this.pursuitTimer > 10 && isSpeeding) || this.heavyRamCount >= 2)
    ) {
      this.escalateToTwoStars(playerPos, playerHeading);
    }

    // 2. Wrecked vehicle check & continuous hood smoke
    if (drivenVehicle && this.carIntegrity < 50) {
      this.smokeAccum += safeDt * (this.carIntegrity < 25 ? 10 : 5);
      if (this.smokeAccum >= 1) {
        this.smokeAccum -= 1;
        const hx = drivenVehicle.group.position.x + Math.sin(drivenVehicle.heading) * (drivenVehicle.length * 0.34);
        const hz = drivenVehicle.group.position.z + Math.cos(drivenVehicle.heading) * (drivenVehicle.length * 0.34);
        this.emitBurst(hx, drivenVehicle.group.position.y + 1.05, hz, 1, 'smoke');
      }
    }

    if (this.carIntegrity <= 0) {
      if (drivenVehicle) {
        drivenVehicle.velX *= Math.exp(-6 * safeDt);
        drivenVehicle.velZ *= Math.exp(-6 * safeDt);
        drivenVehicle.curSpeed *= Math.exp(-6 * safeDt);
      }
      this.wreckedTimer += safeDt;
      if (this.wreckedTimer >= 0.65) {
        this.callbacks.onBusted(
          'Your car was wrecked by Aurelia PD during a high-speed pursuit!',
          this.peakMph,
          this.triggerLimitMph
        );
        return;
      }
    }

    // 3. Drive each active police cruiser
    const maxChaseSpeed = this.stars === 2 ? 29.5 : 24.5;
    let nearestCruiser: ActiveCruiser | null = null;
    let nearestDist = Infinity;
    let anyLos = false;

    const pVelX = drivenVehicle ? drivenVehicle.velX : 0;
    const pVelZ = drivenVehicle ? drivenVehicle.velZ : 0;

    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active) continue;
      if (c.ramCooldown > 0) c.ramCooldown -= safeDt;

      const dxP = playerPos.x - c.x;
      const dzP = playerPos.z - c.z;
      const distP = Math.hypot(dxP, dzP);
      if (distP < nearestDist) {
        nearestDist = distP;
        nearestCruiser = c;
      }

      // Re-stage lost cruisers so chase stays exciting across the whole map
      if (distP > 115) {
        this.activateCruiser(c, playerPos, playerHeading, true);
        continue;
      }

      c.hasLos = !isInsideBuilding && distP < 48 && this.hasLineOfSight(c.x, c.z, playerPos.x, playerPos.z);
      if (c.hasLos) anyLos = true;

      // Determine steering target: Direct Ram Intercept vs Road-Grid Navigation
      let targetX = playerPos.x;
      let targetZ = playerPos.z;
      let desiredSpeed = maxChaseSpeed;

      if (c.hasLos && distP < 40) {
        if (isDriving && drivenVehicle) {
          // Lead-intercept point with slight flank angle to PIT-ram!
          const leadT = Math.min(0.45, distP / 45);
          targetX = playerPos.x + pVelX * leadT + -Math.cos(drivenVehicle.heading) * c.flankSide * 0.65;
          targetZ = playerPos.z + pVelZ * leadT + Math.sin(drivenVehicle.heading) * c.flankSide * 0.65;
          desiredSpeed = Math.max(maxChaseSpeed, Math.abs(drivenVehicle.curSpeed) + 5.5);
        } else {
          // On-foot arrest: pull up neatly 3.6m beside player and stop!
          const stopDist = 3.6;
          if (distP <= stopDist + 0.6) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(16, (distP - stopDist) * 1.9);
          }
        }
      } else {
        const wp = this.computeRoadWaypoint(c.x, c.z, playerPos.x, playerPos.z);
        targetX = wp.tx;
        targetZ = wp.tz;
        desiredSpeed = maxChaseSpeed * 0.88;
      }

      let desiredHeading = Math.atan2(targetX - c.x, targetZ - c.z);

      // Whisker obstacle avoidance (left & right forward rays)
      const fwdProbe = 5.4;
      const sideAngle = 0.52;
      const leftHit = this.hitsSolidBox(
        c.x + Math.sin(c.heading + sideAngle) * fwdProbe,
        c.z + Math.cos(c.heading + sideAngle) * fwdProbe,
        1.1
      );
      const rightHit = this.hitsSolidBox(
        c.x + Math.sin(c.heading - sideAngle) * fwdProbe,
        c.z + Math.cos(c.heading - sideAngle) * fwdProbe,
        1.1
      );
      if (leftHit && !rightHit) desiredHeading -= 0.7;
      else if (rightHit && !leftHit) desiredHeading += 0.7;

      // Cruiser-to-cruiser separation force
      for (let j = 0; j < this.cruisers.length; j++) {
        if (i === j || !this.cruisers[j].active) continue;
        const o = this.cruisers[j];
        const sdx = c.x - o.x;
        const sdz = c.z - o.z;
        const sd = Math.hypot(sdx, sdz);
        if (sd > 0.01 && sd < 4.2) {
          desiredHeading += normalizeAngle(Math.atan2(sdx, sdz) - desiredHeading) * 0.35;
        }
      }

      // Reverse-unstuck recovery if jammed against a building
      if (Math.abs(c.speed) < 1.2 && distP > 6.5 && desiredSpeed > 2) {
        c.stuckTimer += safeDt;
        if (c.stuckTimer > 0.85) {
          c.reverseTimer = 0.75;
          c.stuckTimer = 0;
        }
      } else {
        c.stuckTimer = Math.max(0, c.stuckTimer - safeDt);
      }

      if (c.reverseTimer > 0) {
        c.reverseTimer -= safeDt;
        c.heading = normalizeAngle(c.heading + 1.35 * c.flankSide * safeDt);
        c.speed = -6.5;
      } else {
        const diff = normalizeAngle(desiredHeading - c.heading);
        const turnRate = 3.2;
        c.heading = normalizeAngle(c.heading + THREE.MathUtils.clamp(diff, -turnRate * safeDt, turnRate * safeDt));
        const cornerScale = Math.abs(diff) > 1.0 ? 0.58 : 1.0;
        const targetSpd = desiredSpeed * cornerScale;
        if (c.speed < targetSpd) c.speed = Math.min(targetSpd, c.speed + 16.5 * safeDt);
        else c.speed = Math.max(targetSpd, c.speed - 22.0 * safeDt);
      }

      c.velX = Math.sin(c.heading) * c.speed;
      c.velZ = Math.cos(c.heading) * c.speed;
      const nx = c.x + c.velX * safeDt;
      const nz = c.z + c.velZ * safeDt;

      if (!this.hitsSolidBox(nx, nz, 1.15)) {
        c.x = nx;
        c.z = nz;
      } else if (!this.hitsSolidBox(nx, c.z, 1.15)) {
        c.x = nx;
        c.speed *= 0.65;
      } else if (!this.hitsSolidBox(c.x, nz, 1.15)) {
        c.z = nz;
        c.speed *= 0.65;
      } else {
        c.speed = -4.0;
      }

      // 4. Cruiser-to-Player-Vehicle 3-point spine ramming physics!
      if (isDriving && drivenVehicle) {
        const cFwdX = Math.sin(c.heading);
        const cFwdZ = Math.cos(c.heading);
        const pFwdX = Math.sin(drivenVehicle.heading);
        const pFwdZ = Math.cos(drivenVehicle.heading);
        const cRad = this.sedanSpec.width * 0.44;
        const pRad = drivenVehicle.width * 0.44;
        const fracs = [-0.34, 0, 0.34];

        let collided = false;
        let hitX = 0;
        let hitZ = 0;
        let sepNx = 0;
        let sepNz = 0;
        let maxPen = 0;

        for (const cf of fracs) {
          const cxPt = c.x + cFwdX * (this.sedanSpec.length * cf);
          const czPt = c.z + cFwdZ * (this.sedanSpec.length * cf);
          for (const pf of fracs) {
            const pxPt = drivenVehicle.group.position.x + pFwdX * (drivenVehicle.length * pf);
            const pzPt = drivenVehicle.group.position.z + pFwdZ * (drivenVehicle.length * pf);
            const sdx = pxPt - cxPt;
            const sdz = pzPt - czPt;
            const d = Math.hypot(sdx, sdz);
            const minSep = cRad + pRad;
            if (d < minSep) {
              const pen = minSep - d;
              if (pen > maxPen) {
                maxPen = pen;
                collided = true;
                hitX = (cxPt + pxPt) * 0.5;
                hitZ = (czPt + pzPt) * 0.5;
                sepNx = d > 0.001 ? sdx / d : cFwdX;
                sepNz = d > 0.001 ? sdz / d : cFwdZ;
              }
            }
          }
        }

        if (collided) {
          // Separate cleanly so cruiser never clips inside player's car
          c.x -= sepNx * maxPen * 0.65;
          c.z -= sepNz * maxPen * 0.65;
          drivenVehicle.group.position.x += sepNx * maxPen * 0.35;
          drivenVehicle.group.position.z += sepNz * maxPen * 0.35;

          const relSpd = Math.hypot(c.velX - drivenVehicle.velX, c.velZ - drivenVehicle.velZ);
          if (c.ramCooldown <= 0 && relSpd > 1.8) {
            c.ramCooldown = 0.85;
            const massScale = 1 / Math.sqrt(Math.max(1, drivenVehicle.mass));
            const rawDmg = THREE.MathUtils.clamp((16 + relSpd * 0.95) * massScale, 18, 34);
            const carDmg = Math.round(rawDmg);
            this.carIntegrity = Math.max(0, this.carIntegrity - carDmg);
            if (relSpd > 9) this.heavyRamCount++;

            // Apply ram impulse & PIT spin!
            const push = THREE.MathUtils.clamp(relSpd * 0.52, 4.5, 11.5) * massScale;
            drivenVehicle.velX += sepNx * push;
            drivenVehicle.velZ += sepNz * push;
            const sideSign = sepNx * -Math.cos(drivenVehicle.heading) + sepNz * Math.sin(drivenVehicle.heading);
            drivenVehicle.yawRate += (sideSign >= 0 ? 1 : -1) * Math.min(2.6, 1.15 * massScale);
            drivenVehicle.bodyPitch = Math.min(0.085, drivenVehicle.bodyPitch + 0.055);
            drivenVehicle.bodyRoll = THREE.MathUtils.clamp(
              drivenVehicle.bodyRoll + (sideSign >= 0 ? 0.08 : -0.08),
              -0.12,
              0.12
            );
            c.speed *= 0.42;

            this.emitBurst(hitX, 0.72, hitZ, 7, 'spark');
            this.emitBurst(hitX, 0.88, hitZ, 3, 'smoke');

            this.callbacks.onPoliceRam(
              carDmg,
              Math.min(1, rawDmg / 32),
              this.carIntegrity,
              sideSign >= 0 ? 1 : -1
            );
          }
        }
      }

      // Sync visual cruiser transform, wheels & flashing LED lightbar
      c.mesh.group.position.set(c.x, -0.12, c.z);
      c.mesh.group.rotation.y = c.heading;
      const wDelta = (c.speed / this.sedanSpec.wheelRadius) * safeDt;
      for (let w = 0; w < c.mesh.wheelMeshes.length; w++) {
        c.mesh.wheelMeshes[w].rotation.x += wDelta;
      }

      const lb = c.mesh.policeLightbar;
      if (lb) {
        const strobe = Math.sin(elapsed * 16 + c.idx * 2.1);
        const redOn = strobe > 0;
        lb.redMat.color.setRGB(redOn ? 3.2 : 0.25, redOn ? 0.14 : 0.03, redOn ? 0.2 : 0.04);
        lb.blueMat.color.setRGB(redOn ? 0.04 : 0.18, redOn ? 0.08 : 0.72, redOn ? 0.35 : 3.4);
        const whiteFlash = distP < 24 && Math.sin(elapsed * 26 + c.idx) > 0.75;
        lb.whiteMat.color.setRGB(whiteFlash ? 2.6 : 0.7, whiteFlash ? 2.6 : 0.75, whiteFlash ? 2.8 : 0.85);
        (lb.redSprite.material as THREE.SpriteMaterial).opacity = redOn ? 0.82 : 0.08;
        (lb.blueSprite.material as THREE.SpriteMaterial).opacity = redOn ? 0.08 : 0.82;
      }
    }

    this.nearestDist = nearestDist;

    // 5. Update shared flashing police PointLight & siren audio
    if (nearestCruiser && nearestDist < 58) {
      const redPhase = Math.sin(elapsed * 16) > 0;
      this.flashLight.position.set(nearestCruiser.x, 2.3, nearestCruiser.z);
      this.flashLight.color.set(redPhase ? '#ff2438' : '#2979ff');
      this.flashLight.intensity = THREE.MathUtils.lerp(4.0, 0.4, Math.min(1, nearestDist / 58));
      const sirenInt = Math.max(0.08, 1 - nearestDist / 68);
      this.sound.updatePoliceSiren(true, sirenInt, nearestDist < 18, elapsed);
    } else {
      this.flashLight.intensity = 0;
      this.sound.updatePoliceSiren(this.phase === 'chasing', 0.12, false, elapsed);
    }

    // 6. Arrest meter (Boxed-in / Pinned or On-foot Apprehension) vs Evasion meter
    const pinnedDriving =
      isDriving && drivenVehicle !== null && Math.abs(drivenVehicle.curSpeed) < 2.4 && nearestDist < 6.2;
    const caughtOnFoot = !isDriving && !isInsideBuilding && nearestDist < 6.8;

    if (pinnedDriving) {
      this.arrestProgress = Math.min(1, this.arrestProgress + safeDt / 2.2);
      this.evadeTimer = 0;
      this.phase = 'chasing';
      this.lastStatusText = 'BOXED IN! Gas it to break free!';
      if (this.arrestProgress >= 1) {
        this.callbacks.onBusted(
          'Boxed in and arrested by Aurelia PD!',
          this.peakMph,
          this.triggerLimitMph
        );
      }
    } else if (caughtOnFoot) {
      this.arrestProgress = Math.min(1, this.arrestProgress + safeDt / 1.8);
      this.evadeTimer = 0;
      this.phase = 'chasing';
      this.lastStatusText = 'SURROUNDED ON FOOT! Run!';
      if (this.arrestProgress >= 1) {
        this.callbacks.onBusted(
          'Apprehended on foot by Aurelia PD!',
          this.peakMph,
          this.triggerLimitMph
        );
      }
    } else {
      this.arrestProgress = Math.max(0, this.arrestProgress - safeDt * 0.7);
      const canEvade = !isSpeeding && nearestDist > 64 && !anyLos;
      if (canEvade) {
        this.phase = 'evading';
        this.evadeTimer += safeDt;
        this.lastStatusText = 'Out of sight — hold steady to shake the cops!';
        if (this.evadeTimer >= 8.0) {
          this.reset(false);
          this.callbacks.onPursuitEvaded();
        }
      } else {
        this.phase = 'chasing';
        this.evadeTimer = Math.max(0, this.evadeTimer - safeDt * 0.5);
        this.lastStatusText =
          this.stars === 2
            ? 'Unit backup closing in! Lose sight >64m!'
            : 'Cruisers pursuing — evade or slow down out of sight!';
      }
    }
  }

  public getHudState(): PoliceHudState {
    let activeCount = 0;
    for (const c of this.cruisers) if (c.active) activeCount++;
    return {
      phase: this.phase,
      stars: this.stars,
      activeCruisers: activeCount,
      nearestDist: this.nearestDist,
      carIntegrity: Math.round(this.carIntegrity),
      arrestProgress: this.arrestProgress,
      evadeProgress: Math.min(1, this.evadeTimer / 8.0),
      statusText: this.lastStatusText,
      peakMph: this.peakMph,
      limitMph: this.triggerLimitMph,
    };
  }

  public getMinimapVehicles(elapsed: number): MinimapVehicle[] {
    if (this.phase === 'clear' || this.phase === 'busted') return [];
    const red = Math.sin(elapsed * 14) > 0;
    const out: MinimapVehicle[] = [];
    for (const c of this.cruisers) {
      if (!c.active) continue;
      out.push({
        x: c.x,
        z: c.z,
        color: red ? '#ff2c42' : '#2f82ff',
        isPolice: true,
      });
    }
    return out;
  }
}
