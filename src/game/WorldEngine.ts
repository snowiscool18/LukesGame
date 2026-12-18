import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SoundEngine } from './audio';
import { SkySystem } from './sky';
import { PlayerController } from './physics';
import { HotelBuilder } from './hotel';
import { CityBuilder } from './city';
import { MinimapRenderer } from './minimap';
import { AABBCollider, DiscoveryItem, Interactable, ZoneInfo } from './types';

export class WorldEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly sound: SoundEngine;
  private readonly sky: SkySystem;
  private readonly player: PlayerController;
  private readonly hotel: HotelBuilder;
  private readonly city: CityBuilder;
  private readonly minimap: MinimapRenderer;

  private readonly allColliders: AABBCollider[];
  private readonly allInteractables: Interactable[];

  private started = false;
  private paused = false;
  private minimapVisible = true;
  private activeInteractable: Interactable | null = null;
  private currentZoneId = '';
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hudTimer = 0;
  private bannerTimeout: number | null = null;
  private toastTimeout: number | null = null;

  private readonly discoveries: DiscoveryItem[] = [
    { id: 'suite-204', title: 'Wake up in Suite 204', unlocked: false },
    { id: 'lobby', title: 'Visit The Grand Meridian Lobby', unlocked: false },
    { id: 'city-street', title: 'Step outside into Aurelia City', unlocked: false },
    { id: 'downtown-shop', title: 'Step inside one of Aurelia’s 8 downtown shops', unlocked: false },
    { id: 'central-park', title: 'Explore Central Meridian Park Fountain', unlocked: false },
    { id: 'harbor-pier', title: 'Walk out onto Aurelia Harbor Pier', unlocked: false },
    { id: 'rooftop', title: 'Watch the skyline from the Rooftop Lounge', unlocked: false },
  ];

  // Cached DOM references
  private readonly dom = {
    eyelid: document.getElementById('eyelid-overlay')!,
    hudTopLeft: document.getElementById('hud-top-left')!,
    hudZone: document.getElementById('hud-zone')!,
    hudFloor: document.getElementById('hud-floor')!,
    hudTime: document.getElementById('hud-time')!,
    hudPeriod: document.getElementById('hud-period')!,
    hudDiscoveries: document.getElementById('hud-discoveries')!,
    minimapWrap: document.getElementById('minimap-wrap')!,
    minimapCanvas: document.getElementById('minimap-canvas') as HTMLCanvasElement,
    zoneBanner: document.getElementById('zone-banner')!,
    zoneBannerKicker: document.getElementById('zone-banner-kicker')!,
    zoneBannerTitle: document.getElementById('zone-banner-title')!,
    zoneBannerSub: document.getElementById('zone-banner-sub')!,
    crosshair: document.getElementById('crosshair')!,
    interactPrompt: document.getElementById('interact-prompt')!,
    interactKey: document.getElementById('interact-key')!,
    interactLabel: document.getElementById('interact-label')!,
    elevatorHud: document.getElementById('elevator-hud')!,
    toastBanner: document.getElementById('toast-banner')!,
    toastSpeaker: document.getElementById('toast-speaker')!,
    toastText: document.getElementById('toast-text')!,
    controlsBar: document.getElementById('controls-bar')!,
    titleOverlay: document.getElementById('title-overlay')!,
    pauseOverlay: document.getElementById('pause-overlay')!,
    discoveryList: document.getElementById('discovery-list')!,
    btnWakeUp: document.getElementById('btn-wake-up')!,
    btnLookBed: document.getElementById('btn-look-bed')!,
    btnResume: document.getElementById('btn-resume')!,
    btnReturnRoom: document.getElementById('btn-return-room')!,
    btnToggleAudio: document.getElementById('btn-toggle-audio')!,
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / window.innerHeight,
      0.1,
      620
    );

    // Subtle cinematic post-processing: crisp high-threshold bloom for sun, neon, headlights & chandelier
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.18, // tasteful strength
      0.42, // crisp tight radius
      0.92  // only bright highlights bloom
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.sound = new SoundEngine();
    this.sky = new SkySystem(this.scene, this.renderer);

    this.player = new PlayerController(
      canvas,
      (surface, sprinting) => this.sound.playFootstep(surface, sprinting),
      () => {
        this.unlockDiscovery('suite-204', true);
        this.showZoneBanner({
          id: 'suite-204',
          name: 'Suite 204',
          kicker: 'THE GRAND MERIDIAN • FLOOR 2',
          subtitle: 'Open your room door and head down via the elevator or grand stairs to explore Aurelia City',
          floorLabel: 'Floor 2',
          indoor: true,
        });
      }
    );

    this.hotel = new HotelBuilder(this.scene, this.sound, {
      onShowToast: (speaker, text) => this.showToast(speaker, text),
      onSleepInBed: () => this.sleepInBed(),
      onSitOnRooftop: (eyePos, retPos, yaw) => {
        this.player.sitAt(eyePos, retPos, yaw);
        this.showToast('Sky Lounge', 'Relaxing above Aurelia City. Press SPACE or move to stand up.');
      },
      onGrabCoffee: () => {
        this.player.coffeeBoostTimer = 25;
        this.showToast('Meridian Espresso', 'Fresh double espresso! You feel energized (+28% movement speed for 25s).');
      },
    });

    this.city = new CityBuilder(this.scene, this.sound, {
      onShowToast: (speaker, text) => this.showToast(speaker, text),
      onSitBench: (eyePos, retPos, yaw) => {
        this.player.sitAt(eyePos, retPos, yaw);
        this.showToast('Taking a Break', 'Enjoying the view. Press SPACE or move to stand up.');
      },
      onSpeedBoost: (seconds, label, detail) => {
        this.player.coffeeBoostTimer = Math.max(this.player.coffeeBoostTimer, seconds);
        this.showToast(label, detail);
      },
    });

    this.allColliders = [...this.hotel.colliders, ...this.city.colliders];
    this.allInteractables = [...this.hotel.interactables, ...this.city.interactables];
    this.minimap = new MinimapRenderer(
      this.dom.minimapCanvas,
      this.city.buildingFootprints,
      this.city.shops.shopZones
    );

    this.bindUI();
    this.renderDiscoveryList();
    this.animate();
  }

  private bindUI(): void {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
    });

    this.dom.btnWakeUp.addEventListener('click', () => {
      this.beginFromTitle(true);
    });

    this.dom.btnLookBed.addEventListener('click', () => {
      this.beginFromTitle(false);
    });

    this.canvas.addEventListener('click', () => {
      if (this.started && !this.paused) {
        this.sound.unlock();
        this.player.requestPointerLock();
      }
    });

    this.dom.btnResume.addEventListener('click', () => {
      this.setPaused(false);
    });

    this.dom.btnReturnRoom.addEventListener('click', () => {
      this.setPaused(false);
      this.player.placeInBed();
      this.dom.eyelid.classList.remove('awake');
      setTimeout(() => this.dom.eyelid.classList.add('awake'), 350);
      this.showToast('Suite 204', 'Back in your king bed at The Grand Meridian. Press SPACE to get up.');
    });

    this.dom.btnToggleAudio.addEventListener('click', () => {
      const on = this.sound.toggle();
      this.dom.btnToggleAudio.textContent = `Sound: ${on ? 'On' : 'Off'}`;
    });

    // Time of day preset buttons in Pause Menu
    document.querySelectorAll<HTMLButtonElement>('.pill-btn[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = Number(btn.dataset.time);
        this.sky.setTime(t);
        this.sky.applyTime(this.player.position);
        this.showToast('Time Updated', `Switched to ${btn.textContent?.trim()}.`);
      });
    });

    // Elevator floor buttons (clickable AND hotkeys 1/2/3)
    document.querySelectorAll<HTMLButtonElement>('.elev-btn[data-floor]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const floor = Number(btn.dataset.floor);
        this.hotel.sendElevatorTo(floor);
      });
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (!this.started) {
        if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
          e.preventDefault();
          this.beginFromTitle(true);
        }
        return;
      }

      if (e.code === 'KeyH' || e.code === 'KeyP') {
        e.preventDefault();
        this.setPaused(!this.paused);
        return;
      }

      if (e.code === 'Escape' && this.paused) {
        e.preventDefault();
        this.setPaused(false);
        return;
      }

      if (this.paused) return;

      // Getting out of bed if still relaxing in bed
      if (this.player.mode === 'bed') {
        if (
          e.code === 'Space' ||
          e.code === 'KeyE' ||
          e.code === 'KeyW' ||
          e.code === 'ArrowUp'
        ) {
          e.preventDefault();
          this.dom.eyelid.classList.add('awake');
          this.player.startGettingUp();
        }
        return;
      }

      // Interact key
      if (e.code === 'KeyE') {
        if (this.player.mode === 'sitting') {
          this.player.standUpFromSeat();
        } else if (this.activeInteractable) {
          this.activeInteractable.onInteract();
        }
      }

      // Elevator floor hotkeys when inside elevator cab
      if (this.hotel.isPlayerInElevator(this.player.position)) {
        if (e.code === 'Digit1') this.hotel.sendElevatorTo(1);
        if (e.code === 'Digit2') this.hotel.sendElevatorTo(2);
        if (e.code === 'Digit3') this.hotel.sendElevatorTo(3);
      }

      // Cycle time of day
      if (e.code === 'KeyT') {
        const label = this.sky.cyclePreset();
        this.showToast('Time of Day', `Now experiencing ${label} in Aurelia City.`);
      }

      // Mute toggle
      if (e.code === 'KeyM') {
        const on = this.sound.toggle();
        this.dom.btnToggleAudio.textContent = `Sound: ${on ? 'On' : 'Off'}`;
        this.showToast('Audio', on ? 'Sound effects & city ambience enabled.' : 'Audio muted.');
      }

      // Toggle minimap
      if (e.code === 'Tab') {
        e.preventDefault();
        this.minimapVisible = !this.minimapVisible;
        this.dom.minimapWrap.classList.toggle('hidden', !this.minimapVisible);
      }
    });
  }

  private beginFromTitle(getUpImmediately: boolean): void {
    this.started = true;
    this.sound.unlock();
    this.dom.titleOverlay.classList.add('hidden');
    this.dom.hudTopLeft.classList.remove('hidden');
    this.dom.minimapWrap.classList.remove('hidden');
    this.dom.crosshair.classList.remove('hidden');
    this.dom.controlsBar.classList.remove('hidden');
    this.dom.eyelid.classList.add('awake');
    this.player.requestPointerLock();

    if (getUpImmediately) {
      this.player.startGettingUp();
    } else {
      this.showToast('Suite 204', 'Look around your hotel room or out the window. Press SPACE whenever you want to get out of bed.');
    }
  }

  private setPaused(value: boolean): void {
    this.paused = value;
    this.dom.pauseOverlay.classList.toggle('hidden', !value);
    if (value) {
      this.player.clearKeys();
      this.player.exitPointerLock();
      this.renderDiscoveryList();
    } else {
      this.player.requestPointerLock();
    }
  }

  private sleepInBed(): void {
    this.dom.eyelid.classList.remove('awake');
    this.player.placeInBed();
    const label = this.sky.cyclePreset();
    this.sound.playDiscovery();
    setTimeout(() => {
      this.dom.eyelid.classList.add('awake');
      this.showToast('Well Rested', `You wake up in Suite 204 to ${label} over Aurelia City. Press SPACE to get out of bed.`);
    }, 650);
  }

  private detectZone(pos: THREE.Vector3): ZoneInfo {
    const inHotelXZ = pos.x >= -16.2 && pos.x <= 16.2 && pos.z >= -16.2 && pos.z <= 10.2;

    if (inHotelXZ) {
      if (pos.y >= 9.0) {
        return {
          id: 'rooftop',
          name: 'Rooftop Sky Lounge',
          kicker: 'THE GRAND MERIDIAN • FLOOR 3',
          subtitle: '360° skyline pool terrace above downtown Aurelia',
          floorLabel: 'Floor 3 (Rooftop)',
          indoor: false,
          discoveryId: 'rooftop',
        };
      }
      if (pos.y >= 4.0) {
        if (pos.x >= -6.5 && pos.x <= 6.5 && pos.z >= 0.5) {
          return {
            id: 'suite-204',
            name: 'Suite 204',
            kicker: 'THE GRAND MERIDIAN • FLOOR 2',
            subtitle: 'Your hotel residence overlooking downtown Aurelia',
            floorLabel: 'Floor 2',
            indoor: true,
            discoveryId: 'suite-204',
          };
        }
        return {
          id: 'corridor',
          name: '2nd Floor Corridor',
          kicker: 'THE GRAND MERIDIAN • FLOOR 2',
          subtitle: 'Take the brass elevator (West) or grand stairs (East) down to the lobby',
          floorLabel: 'Floor 2',
          indoor: true,
        };
      }
      return {
        id: 'lobby',
        name: 'Grand Meridian Lobby',
        kicker: 'THE GRAND MERIDIAN • FLOOR 1',
        subtitle: 'Walk south through the glass doors to step out into Aurelia City',
        floorLabel: 'Floor 1 (Lobby)',
        indoor: true,
        discoveryId: 'lobby',
      };
    }

    // Inside any of Aurelia's 8 walk-in downtown shops!
    const shopZone = this.city.shops.detectShopZone(pos);
    if (shopZone) {
      return {
        id: `shop-${shopZone.id}`,
        name: shopZone.name,
        kicker: shopZone.kicker,
        subtitle: shopZone.subtitle,
        floorLabel: 'Inside Shop',
        indoor: true,
        discoveryId: 'downtown-shop',
      };
    }

    // Outside in Aurelia City!
    if (pos.z >= 158) {
      return {
        id: 'harbor-pier',
        name: pos.z >= 168 ? 'Aurelia Harbor Pier' : 'Harborfront Promenade',
        kicker: 'AURELIA WATERFRONT',
        subtitle: 'Ocean breeze, sailboats, and sweeping skyline views across the bay',
        floorLabel: 'Waterfront',
        indoor: false,
        discoveryId: 'harbor-pier',
      };
    }
    if (pos.x >= -24 && pos.x <= 24 && pos.z >= 28 && pos.z <= 82) {
      return {
        id: 'central-park',
        name: 'Central Meridian Park',
        kicker: 'DOWNTOWN AURELIA',
        subtitle: 'Lush green oasis with the Grand Fountain right across from your hotel',
        floorLabel: 'Street Level',
        indoor: false,
        discoveryId: 'central-park',
      };
    }
    if (pos.x < -36 && pos.z >= 26 && pos.z <= 84) {
      return {
        id: 'arts-quarter',
        name: 'Arts & Cafe Quarter',
        kicker: 'WEST DOWNTOWN',
        subtitle: 'Luna Coffee Roasters, Metro Books & neighborhood bistros',
        floorLabel: 'Street Level',
        indoor: false,
        discoveryId: 'city-street',
      };
    }
    if (pos.x > 36 && pos.z >= 26 && pos.z <= 84) {
      return {
        id: 'neon-midtown',
        name: 'Neon Midtown Plaza',
        kicker: 'EAST DOWNTOWN',
        subtitle: 'Apex Arcade, Midnight Ramen & Starlight Cinema',
        floorLabel: 'Street Level',
        indoor: false,
        discoveryId: 'city-street',
      };
    }
    return {
      id: 'city-street',
      name: 'Meridian Avenue',
      kicker: 'DOWNTOWN AURELIA CITY',
      subtitle: 'Skyscrapers, yellow cabs, shops, park & harborfront await',
      floorLabel: 'Street Level',
      indoor: false,
      discoveryId: 'city-street',
    };
  }

  private unlockDiscovery(id: string, silent = false): void {
    const item = this.discoveries.find((d) => d.id === id);
    if (!item || item.unlocked) return;
    item.unlocked = true;
    const count = this.discoveries.filter((d) => d.unlocked).length;
    this.dom.hudDiscoveries.textContent = `Discovered ${count} / ${this.discoveries.length}`;
    if (!silent) {
      this.sound.playDiscovery();
    }
    this.renderDiscoveryList();
  }

  private renderDiscoveryList(): void {
    this.dom.discoveryList.innerHTML = this.discoveries
      .map(
        (d) =>
          `<li class="${d.unlocked ? 'done' : ''}"><span>${d.unlocked ? '✓' : '○'}</span><span>${d.title}</span></li>`
      )
      .join('');
  }

  private showZoneBanner(zone: ZoneInfo): void {
    this.dom.zoneBannerKicker.textContent = zone.kicker;
    this.dom.zoneBannerTitle.textContent = zone.name;
    this.dom.zoneBannerSub.textContent = zone.subtitle;
    this.dom.zoneBanner.classList.add('visible');

    if (this.bannerTimeout !== null) {
      window.clearTimeout(this.bannerTimeout);
    }
    this.bannerTimeout = window.setTimeout(() => {
      this.dom.zoneBanner.classList.remove('visible');
    }, 3400);
  }

  private showToast(speaker: string, text: string): void {
    this.dom.toastSpeaker.textContent = speaker;
    this.dom.toastText.textContent = text;
    this.dom.toastBanner.classList.remove('hidden');

    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.dom.toastBanner.classList.add('hidden');
    }, 4600);
  }

  private updateInteractables(): void {
    if (!this.started || this.paused) {
      this.dom.interactPrompt.classList.add('hidden');
      this.dom.crosshair.classList.remove('interactive');
      return;
    }

    if (this.player.mode === 'bed') {
      this.dom.interactKey.textContent = 'SPACE';
      this.dom.interactLabel.textContent = 'Get Out of Bed';
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.remove('interactive');
      this.activeInteractable = null;
      return;
    }

    if (this.player.mode === 'sitting') {
      this.dom.interactKey.textContent = 'SPACE';
      this.dom.interactLabel.textContent = 'Stand Up';
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.remove('interactive');
      this.activeInteractable = null;
      return;
    }

    if (this.player.mode !== 'walking') {
      this.dom.interactPrompt.classList.add('hidden');
      this.activeInteractable = null;
      return;
    }

    const camPos = this.camera.position;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const toTarget = new THREE.Vector3();

    let best: Interactable | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.allInteractables.length; i++) {
      const it = this.allInteractables[i];
      if (it.enabled && !it.enabled()) continue;
      const dist = camPos.distanceTo(it.position);
      if (dist > it.radius) continue;
      if (Math.abs(it.position.y - camPos.y) > 2.3) continue;

      toTarget.subVectors(it.position, camPos).normalize();
      const dot = camDir.dot(toTarget);
      if (dot < 0.25 && dist > 1.75) continue;

      const score = dist - dot * 1.4;
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }

    this.activeInteractable = best;
    if (best) {
      this.dom.interactKey.textContent = best.keyHint ?? 'E';
      this.dom.interactLabel.textContent = best.label();
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.add('interactive');
    } else {
      this.dom.interactPrompt.classList.add('hidden');
      this.dom.crosshair.classList.remove('interactive');
    }
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Update sky, hotel, city, and player
    this.sky.update(dt, this.player.position);
    this.player.update(
      dt,
      this.camera,
      this.allColliders,
      this.hotel.ramps,
      !this.started || this.paused,
      this.elapsed
    );
    this.hotel.update(dt, this.elapsed, this.player.position, this.sky.nightFactor);
    this.hotel.updateWater(
      this.elapsed,
      this.sky.sunDir,
      this.sky.sunColor,
      this.sky.horizonColor,
      this.sky.zenithColor,
      this.sky.nightFactor
    );
    this.city.update(dt, this.elapsed, this.player.position, this.sky.nightFactor);
    this.city.updateWater(
      this.elapsed,
      this.sky.sunDir,
      this.sky.sunColor,
      this.sky.horizonColor,
      this.sky.zenithColor,
      this.sky.nightFactor
    );

    // Zone detection & ambient sound crossfade
    const zone = this.detectZone(this.player.position);
    const distFountain = this.player.position.distanceTo(this.city.fountainCenter);
    this.sound.updateAmbience(zone.indoor, distFountain, this.hotel.elevatorMoving);

    if (this.started && this.player.mode === 'walking' && zone.id !== this.currentZoneId) {
      const prevId = this.currentZoneId;
      this.currentZoneId = zone.id;
      this.dom.hudZone.textContent = zone.name;
      this.dom.hudFloor.textContent = zone.floorLabel;
      if (zone.discoveryId) {
        this.unlockDiscovery(zone.discoveryId);
      }
      if (prevId !== '') {
        this.showZoneBanner(zone);
      }
    }

    // Elevator floor picker visibility
    const inElev =
      this.started &&
      !this.paused &&
      this.player.mode === 'walking' &&
      this.hotel.isPlayerInElevator(this.player.position);
    this.dom.elevatorHud.classList.toggle('hidden', !inElev);
    if (inElev) {
      document.querySelectorAll<HTMLButtonElement>('.elev-btn[data-floor]').forEach((btn) => {
        const fl = Number(btn.dataset.floor);
        btn.classList.toggle('active', fl === this.hotel.elevatorTargetFloor);
      });
    }

    this.updateInteractables();

    // Update HUD clock & minimap at ~15Hz for efficiency
    this.hudTimer += dt;
    if (this.hudTimer >= 0.07) {
      this.hudTimer = 0;
      const { clock, period } = this.sky.getFormattedClock();
      this.dom.hudTime.textContent = clock;
      this.dom.hudPeriod.textContent = period;
      if (this.started && this.minimapVisible) {
        this.minimap.render(
          this.player.position.x,
          this.player.position.z,
          this.player.yaw,
          this.city.getVehiclePositions()
        );
      }
    }

    this.composer.render();
  };
}
