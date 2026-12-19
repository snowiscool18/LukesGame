import * as THREE from 'three';
import { AABBCollider, RampCollider, SurfaceType } from './types';

export type PlayerMode = 'bed' | 'getting_up' | 'walking' | 'sitting' | 'driving' | 'claw' | 'waterslide' | 'vent_crawl';

export interface BedPose {
  eyePos: THREE.Vector3;
  yaw: number;
  pitch: number;
  standPos: THREE.Vector3;
  standYaw: number;
  standPitch: number;
}

export class PlayerController {
  public readonly position = new THREE.Vector3(0.9, 5.0, 2.6);
  public readonly velocity = new THREE.Vector3();
  public yaw = Math.PI - 0.14;
  public pitch = -0.05;
  public mode: PlayerMode = 'bed';
  public grounded = true;
  public currentSurface: SurfaceType = 'wood';
  public isSprinting = false;
  public coffeeBoostTimer = 0;

  // Driving camera look state
  public driveLookYaw = 0;
  public driveLookPitch = -0.04;
  public driveLookIdleTime = 0;
  public driveCamMode: 'cockpit' | 'chase' = 'cockpit';

  private readonly radius = 0.36;
  private readonly height = 1.72;
  private readonly eyeHeight = 1.58;
  private readonly stepUp = 0.38;

  private readonly keys = new Set<string>();
  private pointerLocked = false;
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private getUpProgress = 0;
  private bobTimer = 0;
  private stepAccum = 0;
  private airborne = false;
  private fallPeakY = 5.0;
  private suppressFallOnce = false;
  private hitShake = 0;
  private hitRoll = 0;
  private hitPitch = 0;

  private sitEyePos = new THREE.Vector3();
  private sitReturnPos = new THREE.Vector3();
  private sitYaw = 0;

  public readonly bedPose: BedPose = {
    eyePos: new THREE.Vector3(-0.85, 5.0 + 1.08, 1.85),
    yaw: Math.PI - 0.06,
    pitch: -0.06,
    standPos: new THREE.Vector3(0.95, 5.0, 2.65),
    standYaw: Math.PI - 0.25,
    standPitch: -0.04,
  };

  private readonly canvas: HTMLCanvasElement;
  private readonly onFootstep: (surface: SurfaceType, sprinting: boolean) => void;
  private readonly onWakeComplete: () => void;
  private readonly onHardLanding?: (
    fallDist: number,
    impactSpeed: number,
    landPos: THREE.Vector3
  ) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onFootstep: (surface: SurfaceType, sprinting: boolean) => void,
    onWakeComplete: () => void,
    onHardLanding?: (
      fallDist: number,
      impactSpeed: number,
      landPos: THREE.Vector3
    ) => void
  ) {
    this.canvas = canvas;
    this.onFootstep = onFootstep;
    this.onWakeComplete = onWakeComplete;
    this.onHardLanding = onHardLanding;
    this.placeInBed();
    this.bindInputs();
  }

  public isKeyDown(code: string): boolean {
    return this.keys.has(code);
  }

  public resetFallTracking(): void {
    this.airborne = false;
    this.fallPeakY = this.position.y;
    this.suppressFallOnce = false;
  }

  public applyKnockback(vx: number, vy: number, vz: number): void {
    this.velocity.set(vx, vy, vz);
    this.grounded = false;
    this.airborne = false;
    this.fallPeakY = this.position.y;
    this.suppressFallOnce = true;
  }

  public triggerCameraHit(strength: number, rollDir = 1): void {
    const s = THREE.MathUtils.clamp(strength, 0, 1);
    this.hitShake = Math.max(this.hitShake, s);
    this.hitRoll = rollDir * s * 0.14;
    this.hitPitch = -s * 0.11;
  }

  public enterDriving(): void {
    this.mode = 'driving';
    this.velocity.set(0, 0, 0);
    this.resetFallTracking();
    this.driveLookYaw = 0;
    this.driveLookPitch = -0.04;
    this.driveLookIdleTime = 0;
  }

  public exitDriving(pos: THREE.Vector3, yaw: number): void {
    this.mode = 'walking';
    this.position.copy(pos);
    this.yaw = yaw;
    this.pitch = -0.04;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
  }

  public enterClaw(): void {
    this.mode = 'claw';
    this.velocity.set(0, 0, 0);
    this.resetFallTracking();
    this.clearKeys();
    this.exitPointerLock();
  }

  public exitClaw(pos: THREE.Vector3, yaw: number): void {
    this.mode = 'walking';
    this.position.copy(pos);
    this.yaw = yaw;
    this.pitch = -0.05;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
  }

  public enterWaterslide(): void {
    this.mode = 'waterslide';
    this.velocity.set(0, 0, 0);
    this.resetFallTracking();
    this.clearKeys();
    this.exitPointerLock();
  }

  public exitWaterslide(pos: THREE.Vector3, yaw: number): void {
    this.mode = 'walking';
    this.position.copy(pos);
    this.yaw = yaw;
    this.pitch = 0.08;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
  }

  public teleportTo(pos: THREE.Vector3, yaw: number, pitch = -0.04): void {
    this.mode = 'walking';
    this.position.copy(pos);
    this.yaw = yaw;
    this.pitch = pitch;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
    this.clearKeys();
  }

  public enterVentCrawl(): void {
    this.mode = 'vent_crawl';
    this.velocity.set(0, 0, 0);
    this.resetFallTracking();
    this.clearKeys();
  }

  public exitVentCrawl(pos: THREE.Vector3, yaw: number): void {
    this.teleportTo(pos, yaw, -0.02);
  }

  public canStandAt(x: number, z: number, y: number, colliders: AABBCollider[]): boolean {
    return !this.collidesHorizontal(x, z, y, colliders);
  }

  public placeInBed(): void {
    this.mode = 'bed';
    this.position.copy(this.bedPose.standPos);
    this.velocity.set(0, 0, 0);
    this.yaw = this.bedPose.yaw;
    this.pitch = this.bedPose.pitch;
    this.getUpProgress = 0;
    this.grounded = true;
    this.resetFallTracking();
    this.hitShake = 0;
    this.hitRoll = 0;
    this.hitPitch = 0;
  }

  public startGettingUp(): void {
    if (this.mode !== 'bed') return;
    this.mode = 'getting_up';
    this.getUpProgress = 0;
    this.position.copy(this.bedPose.standPos);
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
  }

  public sitAt(eyePos: THREE.Vector3, returnPos: THREE.Vector3, yaw: number): void {
    this.mode = 'sitting';
    this.sitEyePos.copy(eyePos);
    this.sitReturnPos.copy(returnPos);
    this.sitYaw = yaw;
    this.yaw = yaw;
    this.pitch = 0.02;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
  }

  public standUpFromSeat(): void {
    if (this.mode !== 'sitting') return;
    this.mode = 'walking';
    this.position.copy(this.sitReturnPos);
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.resetFallTracking();
  }

  public requestPointerLock(): void {
    try {
      if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag-look works seamlessly when pointer lock isn't available
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public clearKeys(): void {
    this.keys.clear();
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dragging = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    // Pointer lock mouse look
    document.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.applyLookDelta(e.movementX, e.movementY, 0.0022);
      } else if (this.dragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.applyLookDelta(dx, dy, 0.0038);
      }
    });

    // Fallback mouse drag look when pointer lock isn't active
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.dragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
  }

  public applyLookDelta(dx: number, dy: number, sensitivity: number): void {
    if (this.mode === 'claw' || this.mode === 'waterslide') {
      return;
    }

    if (this.mode === 'driving') {
      this.driveLookYaw -= dx * sensitivity;
      this.driveLookPitch -= dy * sensitivity;
      this.driveLookIdleTime = 0;
      if (this.driveCamMode === 'cockpit') {
        this.driveLookYaw = THREE.MathUtils.clamp(this.driveLookYaw, -1.65, 1.65);
      } else {
        // Wrap smoothly around the car in chase cam
        while (this.driveLookYaw > Math.PI) this.driveLookYaw -= Math.PI * 2;
        while (this.driveLookYaw < -Math.PI) this.driveLookYaw += Math.PI * 2;
      }
      this.driveLookPitch = THREE.MathUtils.clamp(this.driveLookPitch, -0.38, 0.55);
      return;
    }

    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;

    if (this.mode === 'bed') {
      const minYaw = this.bedPose.yaw - 1.05;
      const maxYaw = this.bedPose.yaw + 1.05;
      this.yaw = THREE.MathUtils.clamp(this.yaw, minYaw, maxYaw);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.35, 0.65);
    } else if (this.mode === 'sitting') {
      this.yaw = THREE.MathUtils.clamp(this.yaw, this.sitYaw - 1.5, this.sitYaw + 1.5);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.5, 0.85);
    } else {
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.35, 1.35);
    }
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    colliders: AABBCollider[],
    ramps: RampCollider[],
    paused: boolean,
    elapsed: number
  ): void {
    const safeDt = Math.min(dt, 0.05);
    if (this.coffeeBoostTimer > 0) {
      this.coffeeBoostTimer = Math.max(0, this.coffeeBoostTimer - safeDt);
    }
    if (this.hitShake > 0 || Math.abs(this.hitRoll) > 0.0005 || Math.abs(this.hitPitch) > 0.0005) {
      const decay = Math.exp(-8.5 * safeDt);
      this.hitShake *= decay;
      this.hitRoll *= decay;
      this.hitPitch *= decay;
      if (this.hitShake < 0.005) this.hitShake = 0;
    }

    if (this.mode === 'driving') {
      if (!paused) {
        this.driveLookIdleTime += safeDt;
      }
      return;
    }

    if (this.mode === 'claw' || this.mode === 'waterslide' || this.mode === 'vent_crawl') {
      return;
    }

    if (paused) {
      this.syncCamera(camera, elapsed, 0);
      return;
    }

    // Keyboard turn fallback (ArrowLeft / ArrowRight when not using mouse)
    const turnSpeed = 1.9;
    if (this.keys.has('KeyQ')) this.applyLookDelta(-turnSpeed * safeDt * 220, 0, 0.004);
    if (this.keys.has('KeyR')) this.applyLookDelta(turnSpeed * safeDt * 220, 0, 0.004);

    if (this.mode === 'bed') {
      // Pressing WASD or Space while awake in bed smoothly gets up
      this.syncCamera(camera, elapsed, 0);
      return;
    }

    if (this.mode === 'getting_up') {
      this.getUpProgress = Math.min(1, this.getUpProgress + safeDt / 1.15);
      const t = 1 - Math.pow(1 - this.getUpProgress, 3);
      const targetEye = new THREE.Vector3(
        this.bedPose.standPos.x,
        this.bedPose.standPos.y + this.eyeHeight,
        this.bedPose.standPos.z
      );
      // Arc gently up & over the side of the bed
      const pos = new THREE.Vector3().lerpVectors(this.bedPose.eyePos, targetEye, t);
      pos.y += Math.sin(t * Math.PI) * 0.22;
      camera.position.copy(pos);

      const curYaw = THREE.MathUtils.lerp(this.bedPose.yaw, this.bedPose.standYaw, t);
      const curPitch = THREE.MathUtils.lerp(this.bedPose.pitch, this.bedPose.standPitch, t);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = curYaw;
      camera.rotation.x = curPitch;
      camera.rotation.z = Math.sin(t * Math.PI) * -0.06;

      if (this.getUpProgress >= 1) {
        this.mode = 'walking';
        this.yaw = this.bedPose.standYaw;
        this.pitch = this.bedPose.standPitch;
        camera.rotation.z = 0;
        this.onWakeComplete();
      }
      return;
    }

    if (this.mode === 'sitting') {
      if (
        this.keys.has('KeyW') ||
        this.keys.has('KeyS') ||
        this.keys.has('KeyA') ||
        this.keys.has('KeyD') ||
        this.keys.has('Space')
      ) {
        this.standUpFromSeat();
      } else {
        this.syncCamera(camera, elapsed, 0);
        return;
      }
    }

    // Walking & Physics
    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    const moving = moveForward !== 0 || moveRight !== 0;
    this.isSprinting =
      moving && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));

    const boostMult = this.coffeeBoostTimer > 0 ? 1.28 : 1.0;
    const baseSpeed = (this.isSprinting ? 8.8 : 4.8) * boostMult;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wishDir = new THREE.Vector3()
      .addScaledVector(forward, moveForward)
      .addScaledVector(right, moveRight);

    if (wishDir.lengthSq() > 0) {
      wishDir.normalize();
    }

    const accel = this.grounded ? 16 : 5;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, wishDir.x * baseSpeed, Math.min(1, accel * safeDt));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, wishDir.z * baseSpeed, Math.min(1, accel * safeDt));

    if (this.grounded && this.keys.has('Space')) {
      this.velocity.y = 6.2;
      this.grounded = false;
    }

    // Gravity
    this.velocity.y -= 18.5 * safeDt;
    if (this.velocity.y < -24) this.velocity.y = -24;

    // Resolve Horizontal X
    const nextX = this.position.x + this.velocity.x * safeDt;
    if (!this.collidesHorizontal(nextX, this.position.z, this.position.y, colliders)) {
      this.position.x = nextX;
    } else {
      this.velocity.x = 0;
    }

    // Resolve Horizontal Z
    const nextZ = this.position.z + this.velocity.z * safeDt;
    if (!this.collidesHorizontal(this.position.x, nextZ, this.position.y, colliders)) {
      this.position.z = nextZ;
    } else {
      this.velocity.z = 0;
    }

    // Keep inside explorable city & out of deep bay water
    this.position.x = THREE.MathUtils.clamp(this.position.x, -152, 152);
    const onPier = Math.abs(this.position.x) < 7.4;
    const maxZ = onPier ? 186.5 : 167.2;
    this.position.z = THREE.MathUtils.clamp(this.position.z, -98, maxZ);

    // Resolve Vertical + Floor + Ramp support
    const prevY = this.position.y;
    const wasGrounded = this.grounded;
    const preLandVelY = this.velocity.y;
    if (!wasGrounded) {
      if (!this.airborne) {
        this.airborne = true;
        this.fallPeakY = prevY;
      } else {
        this.fallPeakY = Math.max(this.fallPeakY, prevY);
      }
    }
    let nextY = prevY + this.velocity.y * safeDt;

    // Ceiling check if moving upward
    if (this.velocity.y > 0) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.active) continue;
        if (this.overlapsXZ(this.position.x, this.position.z, c, this.radius * 0.85)) {
          if (prevY + this.height <= c.minY + 0.08 && nextY + this.height > c.minY) {
            nextY = c.minY - this.height;
            this.velocity.y = 0;
          }
        }
      }
    }

    // Floor & Ramp support detection
    const support = this.findSupportHeight(this.position.x, this.position.z, prevY, colliders, ramps);
    let landedNow = false;
    if (nextY <= support.y) {
      nextY = support.y;
      this.velocity.y = 0;
      this.grounded = true;
      this.currentSurface = support.surface;
      landedNow = true;
    } else if (this.grounded && this.velocity.y <= 0 && nextY - support.y <= 0.34 && support.fromRamp) {
      // Stick smoothly to stairs while walking downward
      nextY = support.y;
      this.velocity.y = 0;
      this.grounded = true;
      this.currentSurface = support.surface;
      landedNow = true;
    } else {
      this.grounded = false;
      if (!this.airborne) {
        this.airborne = true;
        this.fallPeakY = Math.max(prevY, nextY);
      }
    }

    if (landedNow) {
      if (!wasGrounded && this.airborne) {
        const fallDist = this.fallPeakY - nextY;
        const impactSpeed = Math.abs(preLandVelY);
        if (!this.suppressFallOnce && fallDist >= 3.4 && impactSpeed >= 10.2) {
          this.onHardLanding?.(
            fallDist,
            impactSpeed,
            new THREE.Vector3(this.position.x, nextY, this.position.z)
          );
        }
      }
      this.airborne = false;
      this.fallPeakY = nextY;
      this.suppressFallOnce = false;
    }

    this.position.y = nextY;

    // Head bob & footsteps
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && horizSpeed > 0.45) {
      const freq = this.isSprinting ? 12.2 : 8.5;
      this.bobTimer += safeDt * freq;
      this.stepAccum += horizSpeed * safeDt;
      const stepDist = this.isSprinting ? 2.4 : 1.85;
      if (this.stepAccum >= stepDist) {
        this.stepAccum = 0;
        this.onFootstep(this.currentSurface, this.isSprinting);
      }
    } else {
      this.bobTimer = 0;
    }

    // Dynamic FOV sprint feel
    const targetFov = this.isSprinting ? 74 : 68;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, safeDt * 8));
      camera.updateProjectionMatrix();
    }

    this.syncCamera(camera, elapsed, this.grounded ? horizSpeed : 0);
  }

  private overlapsXZ(x: number, z: number, c: AABBCollider, r: number): boolean {
    return x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ;
  }

  private collidesHorizontal(x: number, z: number, y: number, colliders: AABBCollider[]): boolean {
    const footClearance = y + this.stepUp;
    const headTop = y + this.height - 0.08;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active) continue;
      if (c.maxY <= footClearance || c.minY >= headTop) continue;
      if (this.overlapsXZ(x, z, c, this.radius)) {
        return true;
      }
    }
    return false;
  }

  private findSupportHeight(
    x: number,
    z: number,
    curY: number,
    colliders: AABBCollider[],
    ramps: RampCollider[]
  ): { y: number; surface: SurfaceType; fromRamp: boolean } {
    let bestY = -0.12; // street asphalt baseline
    let bestSurface: SurfaceType = 'asphalt';
    let fromRamp = false;

    const footR = this.radius * 0.72;
    const maxReachable = curY + this.stepUp + 0.12;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active) continue;
      if (!this.overlapsXZ(x, z, c, footR)) continue;
      if (c.maxY <= maxReachable && c.maxY > bestY) {
        bestY = c.maxY;
        bestSurface = c.surface ?? 'marble';
        fromRamp = false;
      }
    }

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (!r.active) continue;
      if (x + footR > r.minX && x - footR < r.maxX && z + footR > r.minZ && z - footR < r.maxZ) {
        const tz = THREE.MathUtils.clamp((z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ), 0, 1);
        const ry = THREE.MathUtils.lerp(r.yAtMinZ, r.yAtMaxZ, tz);
        // Only snap to ramps near the player's current elevation so stacked flights never conflict
        if (ry <= curY + 0.75 && ry >= curY - 1.35 && ry >= bestY - 0.05) {
          bestY = ry;
          bestSurface = r.surface ?? 'marble';
          fromRamp = true;
        }
      }
    }

    return { y: bestY, surface: bestSurface, fromRamp };
  }

  private syncCamera(camera: THREE.PerspectiveCamera, elapsed: number, horizSpeed: number): void {
    camera.rotation.order = 'YXZ';
    camera.rotation.y = this.yaw;
    camera.rotation.x = this.pitch + this.hitPitch;
    camera.rotation.z = this.hitRoll;

    if (this.mode === 'bed') {
      const breathe = Math.sin(elapsed * 1.3) * 0.014;
      camera.position.set(
        this.bedPose.eyePos.x,
        this.bedPose.eyePos.y + breathe,
        this.bedPose.eyePos.z
      );
      return;
    }

    if (this.mode === 'sitting') {
      camera.position.copy(this.sitEyePos);
      return;
    }

    const bobAmp = Math.min(1, horizSpeed / 5.5) * (this.isSprinting ? 0.062 : 0.038);
    const bobY = Math.sin(this.bobTimer) * bobAmp;
    const bobX = Math.cos(this.bobTimer * 0.5) * bobAmp * 0.4;
    const shakeAmp = this.hitShake > 0.01 ? this.hitShake * 0.095 : 0;
    const shakeX = shakeAmp * Math.sin(elapsed * 58);
    const shakeY = shakeAmp * Math.cos(elapsed * 71);

    camera.position.set(
      this.position.x + Math.cos(this.yaw) * bobX + shakeX,
      this.position.y + this.eyeHeight + bobY + shakeY,
      this.position.z - Math.sin(this.yaw) * bobX
    );
  }
}
