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
import { DrivableVehicle } from './vehicles';
import { getItemSvgIcon, HeldItemRenderer, InventoryManager } from './inventory';
import { PoliceSystem } from './police';
import { preloadRocketboxHumans, updateAllRocketboxHumans } from './humans';

const WALK_CONTROLS_HTML =
  '<span><kbd>WASD</kbd> Move</span><span><kbd>Shift</kbd> Sprint</span><span><kbd>E</kbd> Interact</span><span><kbd>1-9</kbd> Hotbar</span><span><kbd>F</kbd> Use Item</span><span><kbd>T</kbd> Time</span><span><kbd>H</kbd> Menu</span>';
const DRIVE_CONTROLS_HTML =
  '<span><kbd>WASD</kbd> Drive</span><span><kbd>Shift</kbd> Turbo</span><span><kbd>Space</kbd> Brake</span><span><kbd>C</kbd> Camera</span><span><kbd>F</kbd> Horn</span><span><kbd>E</kbd> Exit Car</span>';
const CLAW_CONTROLS_HTML =
  '<span><kbd>WASD</kbd> Move Claw</span><span><kbd>Space</kbd> / <kbd>Click</kbd> Drop</span><span><kbd>C</kbd> Camera</span><span><kbd>R</kbd> Restock</span><span><kbd>E</kbd> / <kbd>Esc</kbd> Exit</span>';
const SLIDE_CONTROLS_HTML =
  '<span><kbd>A</kbd><kbd>D</kbd> Carve Walls</span><span><kbd>W</kbd>/<kbd>Shift</kbd> Tuck Boost</span><span><kbd>C</kbd> Camera</span><span><kbd>E</kbd>/<kbd>Esc</kbd> Exit</span>';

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
  private readonly police: PoliceSystem;
  private readonly minimap: MinimapRenderer;
  private readonly inventory: InventoryManager;
  private readonly heldItem: HeldItemRenderer;

  private readonly allColliders: AABBCollider[];
  private readonly allInteractables: Interactable[];

  private started = false;
  private paused = false;
  private minimapVisible = true;
  private activeInteractable: Interactable | null = null;
  private activeVehicle: DrivableVehicle | null = null;
  private pendingVehiclePrompt: DrivableVehicle | null = null;
  private playingClaw = false;
  private readonly clawCamPos = new THREE.Vector3();
  private readonly clawCamLook = new THREE.Vector3();
  private clawHudSig = '';
  private ridingSlide = false;
  private readonly slideCamPos = new THREE.Vector3();
  private readonly slideCamLook = new THREE.Vector3();
  private readonly chaseCamPos = new THREE.Vector3();
  private currentZoneId = '';
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hudTimer = 0;
  private bannerTimeout: number | null = null;
  private toastTimeout: number | null = null;
  private readonly maxHealth = 100;
  private health = 100;
  private hurtCooldown = 0;
  private damageFlash = 0;
  private knockedOut = false;
  private knockoutReadyAt = 0;
  private healthDeltaTimeout: number | null = null;
  private sittingHealAccum = 0;
  private busted = false;
  private bustedReadyAt = 0;
  private isJailed = false;
  private ventCrawling = false;
  private ventCrawlProgress = 0;

  private readonly discoveries: DiscoveryItem[] = [
    { id: 'suite-204', title: 'Wake up in Suite 204', unlocked: false },
    { id: 'lobby', title: 'Visit The Grand Meridian Lobby', unlocked: false },
    { id: 'city-street', title: 'Step outside into Aurelia City', unlocked: false },
    { id: 'downtown-shop', title: 'Step inside one of Aurelia’s 8 downtown shops', unlocked: false },
    { id: 'drive-car', title: 'Drive a car through Aurelia City', unlocked: false },
    { id: 'claw-prize', title: 'Win a prize from the Apex Arcade Claw Machine', unlocked: false },
    { id: 'waterslide', title: 'Ride the Giant Rooftop Waterslide into the pool', unlocked: false },
    { id: 'central-park', title: 'Explore Central Meridian Park Fountain', unlocked: false },
    { id: 'harbor-pier', title: 'Walk out onto Aurelia Harbor Pier', unlocked: false },
    { id: 'rooftop', title: 'Watch the skyline from the Rooftop Lounge', unlocked: false },
    { id: 'jailbreak', title: 'Escape from the Aurelia Police Jail Cell', unlocked: false },
  ];

  // Cached DOM references
  private readonly dom = {
    eyelid: document.getElementById('eyelid-overlay')!,
    splashOverlay: document.getElementById('splash-overlay')!,
    damageOverlay: document.getElementById('damage-overlay')!,
    policeOverlay: document.getElementById('police-overlay')!,
    hudTopLeft: document.getElementById('hud-top-left')!,
    hudZone: document.getElementById('hud-zone')!,
    hudFloor: document.getElementById('hud-floor')!,
    hudTime: document.getElementById('hud-time')!,
    hudPeriod: document.getElementById('hud-period')!,
    hudDiscoveries: document.getElementById('hud-discoveries')!,
    healthRow: document.getElementById('health-row')!,
    healthBarFill: document.getElementById('health-bar-fill')!,
    healthValue: document.getElementById('health-value')!,
    healthDelta: document.getElementById('health-delta')!,
    policeHud: document.getElementById('police-hud')!,
    policeBeacon: document.getElementById('police-beacon')!,
    policeStars: document.getElementById('police-stars')!,
    policeStatus: document.getElementById('police-status')!,
    policeProgressFill: document.getElementById('police-progress-fill')!,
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
    hotbarWrap: document.getElementById('hotbar-wrap')!,
    hotbarCaption: document.getElementById('hotbar-caption')!,
    hotbarSlots: document.getElementById('hotbar-slots')!,
    drivingHud: document.getElementById('driving-hud')!,
    driveCarName: document.getElementById('drive-car-name')!,
    driveCamBadge: document.getElementById('drive-cam-badge')!,
    driveSpeed: document.getElementById('drive-speed')!,
    driveGear: document.getElementById('drive-gear')!,
    driveLimitSign: document.getElementById('drive-limit-sign')!,
    driveLimitVal: document.getElementById('drive-limit-val')!,
    driveSpeedBar: document.getElementById('drive-speed-bar')!,
    driveHealthRow: document.getElementById('drive-health-row')!,
    driveHealthFill: document.getElementById('drive-health-fill')!,
    driveHealthVal: document.getElementById('drive-health-val')!,
    clawHud: document.getElementById('claw-hud')!,
    clawCamBadge: document.getElementById('claw-cam-badge')!,
    clawStatusDot: document.getElementById('claw-status-dot')!,
    clawStatusText: document.getElementById('claw-status-text')!,
    clawTargetChip: document.getElementById('claw-target-chip')!,
    clawBtnDrop: document.getElementById('claw-btn-drop') as HTMLButtonElement,
    clawBtnView: document.getElementById('claw-btn-view') as HTMLButtonElement,
    clawBtnRestock: document.getElementById('claw-btn-restock') as HTMLButtonElement,
    clawBtnExit: document.getElementById('claw-btn-exit') as HTMLButtonElement,
    clawWonCount: document.getElementById('claw-won-count')!,
    clawRemainingCount: document.getElementById('claw-remaining-count')!,
    clawPrizeShelf: document.getElementById('claw-prize-shelf')!,
    slideHud: document.getElementById('slide-hud')!,
    slideCamBadge: document.getElementById('slide-cam-badge')!,
    slideSpeed: document.getElementById('slide-speed')!,
    slideStatus: document.getElementById('slide-status')!,
    slideProgressBar: document.getElementById('slide-progress-bar')!,
    elevatorHud: document.getElementById('elevator-hud')!,
    toastBanner: document.getElementById('toast-banner')!,
    toastSpeaker: document.getElementById('toast-speaker')!,
    toastText: document.getElementById('toast-text')!,
    controlsBar: document.getElementById('controls-bar')!,
    titleOverlay: document.getElementById('title-overlay')!,
    pauseOverlay: document.getElementById('pause-overlay')!,
    knockoutOverlay: document.getElementById('knockout-overlay')!,
    knockoutReason: document.getElementById('knockout-reason')!,
    btnRecover: document.getElementById('btn-recover') as HTMLButtonElement,
    bustedOverlay: document.getElementById('busted-overlay')!,
    bustedReason: document.getElementById('busted-reason')!,
    bustedCharge: document.getElementById('busted-charge')!,
    btnEnterJail: document.getElementById('btn-enter-jail') as HTMLButtonElement,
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
    this.scene.add(this.camera);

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

    this.inventory = new InventoryManager(this.sound, {
      onShowToast: (speaker, text) => this.showToast(speaker, text),
      onSpeedBoost: (seconds) => {
        this.player.coffeeBoostTimer = Math.max(this.player.coffeeBoostTimer, seconds);
      },
      onHeal: (amount) => this.healPlayer(amount),
      onChanged: () => this.renderHotbar(),
    });
    this.heldItem = new HeldItemRenderer();
    this.camera.add(this.heldItem.root);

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
      },
      (fallDist, impactSpeed, landPos) => this.handleHardLanding(fallDist, impactSpeed, landPos)
    );

    this.hotel = new HotelBuilder(this.scene, this.sound, {
      onShowToast: (speaker, text) => this.showToast(speaker, text),
      onSleepInBed: () => this.sleepInBed(),
      onSitOnRooftop: (eyePos, retPos, yaw) => {
        this.player.sitAt(eyePos, retPos, yaw);
        this.showToast('Sky Lounge', 'Relaxing above Aurelia City. Press SPACE or move to stand up.');
      },
      onGrabCoffee: () => {
        this.giveHotbarItem('meridian-espresso');
      },
      onStartWaterslide: () => this.enterWaterslide(),
      onWaterslideSplashdown: (peakMph) => {
        this.unlockDiscovery('waterslide');
        this.showToast(
          'SPLASHDOWN!',
          `Peak speed ${peakMph} MPH! What a plunge into the Rooftop Sky Pool!`
        );
      },
      onWaterslideFinish: () => this.exitWaterslide(),
      onGiveItem: (itemId) => this.giveHotbarItem(itemId),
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
      onPlayClawMachine: () => this.enterClawMachine(),
      onClawPrizeWon: (prize, totalWon, remaining) => {
        this.unlockDiscovery('claw-prize');
        this.inventory.addItem(`prize-${prize.id}`, true);
        this.showToast(
          'CLAW MASTER • PRIZE WON!',
          remaining === 0
            ? `Added ${prize.name} to your hotbar! Machine cleared (${totalWon} won) — press R to restock!`
            : `Added ${prize.name} to your hotbar! (${totalWon} collected, ${remaining} left inside)`
        );
      },
      onGiveItem: (itemId) => this.giveHotbarItem(itemId),
      onStartVentCrawl: () => this.startVentCrawl(),
      onPlayerHitByCar: (damage, vehicleName, knockback, intensity) => {
        if (!this.started || this.paused || this.knockedOut || this.busted || this.hurtCooldown > 0) return;
        this.player.applyKnockback(knockback.x, knockback.y, knockback.z);
        this.player.triggerCameraHit(intensity, knockback.x >= 0 ? 1 : -1);
        this.sound.playCarHit(intensity);
        this.applyDamage(
          damage,
          `Hit by ${vehicleName}!`,
          `Struck by ${vehicleName} (-${damage} HP). Check crosswalks and speed limits!`,
          0.95
        );
      },
    });

    this.police = new PoliceSystem(
      this.scene,
      this.sound,
      this.city.buildingFootprints,
      {
        onPursuitStarted: (_stars, mph, limitMph, roadName) => {
          this.showToast(
            'AURELIA PD • WANTED ★',
            `Clocked at ${mph} MPH in a ${limitMph} MPH zone on ${roadName}! Cruisers are intercepting — lose sight >64m or get sent to jail!`
          );
        },
        onWantedEscalated: () => {
          this.showToast(
            'AURELIA PD • WANTED ★★',
            'Backup unit dispatched! Cruisers are clearing to PIT-ram your car!'
          );
        },
        onPoliceRam: (carDamage, intensity, carIntegrity, rollDir) => {
          this.sound.playPoliceRam(intensity);
          this.player.triggerCameraHit(Math.min(1, intensity * 0.9), rollDir);
          const whiplash = Math.max(4, Math.min(8, Math.round(carDamage * 0.25)));
          if (this.health > 10) {
            this.health = Math.max(10, this.health - whiplash);
            this.damageFlash = Math.min(0.85, this.damageFlash + 0.32);
            this.showHealthDelta(-whiplash);
            this.updateHealthHud();
          }
          if (carIntegrity > 0 && carIntegrity <= 35) {
            this.showToast(
              'CAR CRITICAL!',
              `Cruiser rammed you (-${carDamage}% car integrity). Engine smoking!`
            );
          }
        },
        onPursuitEvaded: () => {
          this.sound.playDiscovery();
          this.showToast('ESCAPED PURSUIT!', 'You lost Aurelia PD! Stay near the posted speed limits.');
        },
        onBusted: (reason, peakMph, limitMph) => {
          this.triggerBusted(reason, peakMph, limitMph);
        },
      }
    );

    this.allColliders = [...this.hotel.colliders, ...this.city.colliders];
    this.allInteractables = [...this.hotel.interactables, ...this.city.interactables];
    this.minimap = new MinimapRenderer(
      this.dom.minimapCanvas,
      this.city.buildingFootprints,
      this.city.shops.shopZones
    );

    this.bindUI();
    this.renderHotbar();
    this.updateHealthHud();
    this.renderDiscoveryList();
    preloadRocketboxHumans();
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
        if (this.playingClaw) {
          this.city.shops.clawMachine.triggerDrop();
          return;
        }
        this.player.requestPointerLock();
      }
    });

    this.dom.clawBtnDrop.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.city.shops.clawMachine.triggerDrop();
    });
    this.dom.clawBtnView.addEventListener('click', (e) => {
      e.stopPropagation();
      this.city.shops.clawMachine.cycleCamera();
    });
    this.dom.clawBtnRestock.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.city.shops.clawMachine.restock();
    });
    this.dom.clawBtnExit.addEventListener('click', (e) => {
      e.stopPropagation();
      this.exitClawMachine();
    });

    this.dom.btnResume.addEventListener('click', () => {
      this.setPaused(false);
    });

    this.dom.btnReturnRoom.addEventListener('click', () => {
      if (this.ridingSlide) {
        this.exitWaterslide();
      }
      if (this.playingClaw) {
        this.exitClawMachine();
      }
      if (this.activeVehicle) {
        this.exitVehicle();
      }
      this.knockedOut = false;
      this.busted = false;
      this.isJailed = false;
      this.ventCrawling = false;
      this.police.reset(false);
      this.dom.knockoutOverlay.classList.add('hidden');
      this.dom.bustedOverlay.classList.add('hidden');
      this.dom.policeHud.classList.add('hidden');
      this.dom.policeOverlay.style.opacity = '0';
      this.health = this.maxHealth;
      this.damageFlash = 0;
      this.hurtCooldown = 0;
      this.sittingHealAccum = 0;
      this.updateHealthHud();
      this.setPaused(false);
      this.player.placeInBed();
      this.dom.eyelid.classList.remove('awake');
      setTimeout(() => this.dom.eyelid.classList.add('awake'), 350);
      this.showToast('Suite 204', 'Back in your king bed at The Grand Meridian (100 HP). Press SPACE to get up.');
    });

    this.dom.btnRecover.addEventListener('click', () => {
      this.recoverFromKnockout();
    });

    this.dom.btnEnterJail.addEventListener('click', () => {
      this.enterJailCell();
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

    // Hotbar slot clicks (select slot 0..8)
    this.dom.hotbarSlots.querySelectorAll<HTMLButtonElement>('.hotbar-slot[data-slot]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.started || this.paused) return;
        this.sound.unlock();
        const idx = Number(btn.dataset.slot);
        this.inventory.selectSlot(idx);
      });
    });

    // Scroll wheel cycles hotbar slots smoothly when walking or sitting
    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.started || this.paused || this.knockedOut || this.busted || this.ventCrawling || this.playingClaw || this.ridingSlide || this.activeVehicle) {
          return;
        }
        if (this.player.mode !== 'walking' && this.player.mode !== 'sitting') return;
        if (Math.abs(e.deltaY) < 2) return;
        this.inventory.cycleSlot(e.deltaY > 0 ? 1 : -1);
      },
      { passive: true }
    );

    // Right-click uses active hotbar item (drink/eat/read/squeeze/admire)
    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.started && !this.paused && !this.knockedOut && !this.busted && !this.ventCrawling && !this.playingClaw && !this.ridingSlide && !this.activeVehicle) {
        if (this.player.mode === 'walking' || this.player.mode === 'sitting') {
          e.preventDefault();
          this.sound.unlock();
          this.useHeldItem();
        }
      }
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

      if (this.busted) {
        if (
          (e.code === 'Space' || e.code === 'Enter') &&
          this.elapsed >= this.bustedReadyAt
        ) {
          e.preventDefault();
          this.enterJailCell();
        }
        return;
      }

      if (this.knockedOut) {
        if (
          (e.code === 'Space' || e.code === 'Enter') &&
          this.elapsed >= this.knockoutReadyAt
        ) {
          e.preventDefault();
          this.recoverFromKnockout();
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

      // Waterslide ride controls
      if (this.ridingSlide) {
        if (e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault();
          this.exitWaterslide();
          return;
        }
        if (e.code === 'KeyC') {
          e.preventDefault();
          this.hotel.waterslide.cycleCamera();
          return;
        }
        if (e.code === 'KeyT') {
          const label = this.sky.cyclePreset();
          this.showToast('Time of Day', `Now experiencing ${label} in Aurelia City.`);
          return;
        }
        if (e.code === 'KeyM') {
          const on = this.sound.toggle();
          this.dom.btnToggleAudio.textContent = `Sound: ${on ? 'On' : 'Off'}`;
          this.showToast('Audio', on ? 'Sound effects & city ambience enabled.' : 'Audio muted.');
          return;
        }
        if (e.code === 'Tab') {
          e.preventDefault();
          this.minimapVisible = !this.minimapVisible;
          this.dom.minimapWrap.classList.toggle('hidden', !this.minimapVisible);
          return;
        }
        return;
      }

      // Playable Claw Machine controls
      if (this.playingClaw) {
        if (e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault();
          this.exitClawMachine();
          return;
        }
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.city.shops.clawMachine.triggerDrop();
          return;
        }
        if (e.code === 'KeyC') {
          e.preventDefault();
          this.city.shops.clawMachine.cycleCamera();
          return;
        }
        if (e.code === 'KeyR') {
          e.preventDefault();
          this.city.shops.clawMachine.restock();
          return;
        }
        if (e.code === 'KeyT') {
          const label = this.sky.cyclePreset();
          this.showToast('Time of Day', `Now experiencing ${label} in Aurelia City.`);
          return;
        }
        if (e.code === 'KeyM') {
          const on = this.sound.toggle();
          this.dom.btnToggleAudio.textContent = `Sound: ${on ? 'On' : 'Off'}`;
          this.showToast('Audio', on ? 'Sound effects & city ambience enabled.' : 'Audio muted.');
          return;
        }
        if (e.code === 'Tab') {
          e.preventDefault();
          this.minimapVisible = !this.minimapVisible;
          this.dom.minimapWrap.classList.toggle('hidden', !this.minimapVisible);
          return;
        }
        return;
      }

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

      // Interact / enter & exit car key
      if (e.code === 'KeyE') {
        if (this.player.mode === 'driving') {
          this.exitVehicle();
        } else if (this.player.mode === 'sitting') {
          this.player.standUpFromSeat();
        } else if (this.pendingVehiclePrompt) {
          this.enterVehicle(this.pendingVehiclePrompt);
        } else if (this.activeInteractable) {
          this.activeInteractable.onInteract();
        }
      }

      // Driving camera view toggle (Cockpit <-> Chase)
      if (e.code === 'KeyC' && this.player.mode === 'driving' && this.activeVehicle) {
        this.player.driveCamMode = this.player.driveCamMode === 'cockpit' ? 'chase' : 'cockpit';
        this.player.driveLookYaw = 0;
        this.player.driveLookPitch = this.player.driveCamMode === 'cockpit' ? -0.04 : -0.14;
        this.dom.driveCamBadge.textContent =
          this.player.driveCamMode === 'cockpit' ? 'COCKPIT' : 'CHASE';
        this.showToast(
          this.activeVehicle.displayName,
          this.player.driveCamMode === 'cockpit'
            ? 'Switched to first-person Cockpit View.'
            : 'Switched to third-person Chase Camera.'
        );
      }

      // Driving car horn (deep air horn for box trucks & buses) or Use Held Hotbar Item
      if (e.code === 'KeyF') {
        if (this.player.mode === 'driving') {
          this.sound.playHonk(this.activeVehicle?.heavyHorn ?? false);
        } else if (this.player.mode === 'walking' || this.player.mode === 'sitting') {
          this.useHeldItem();
        }
      }

      // Drop/put away selected hotbar item
      if (e.code === 'KeyG' && (this.player.mode === 'walking' || this.player.mode === 'sitting')) {
        this.inventory.dropSelected();
      }

      // Elevator floor hotkeys inside elevator cab, or Hotbar slot selection 1-9 otherwise!
      if (this.hotel.isPlayerInElevator(this.player.position)) {
        if (e.code === 'Digit1') this.hotel.sendElevatorTo(1);
        if (e.code === 'Digit2') this.hotel.sendElevatorTo(2);
        if (e.code === 'Digit3') this.hotel.sendElevatorTo(3);
      } else if (e.code.startsWith('Digit') && this.player.mode !== 'driving') {
        const digit = Number(e.code.slice(5));
        if (digit >= 1 && digit <= 9) {
          this.inventory.selectSlot(digit - 1);
        }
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
    this.dom.hotbarWrap.classList.remove('hidden');
    this.dom.controlsBar.classList.remove('hidden');
    this.dom.eyelid.classList.add('awake');
    this.player.requestPointerLock();

    if (getUpImmediately) {
      this.player.startGettingUp();
    } else {
      this.showToast('Suite 204', 'Look around your hotel room or out the window. Press SPACE whenever you want to get out of bed.');
    }
  }

  private giveHotbarItem(itemId: string): void {
    const res = this.inventory.addItem(itemId);
    if (res.ok && res.item) {
      const slotNum = res.slotIndex + 1;
      const perks: string[] = [];
      if (res.item.healAmount) perks.push(`+${res.item.healAmount} HP`);
      if (res.item.boostSeconds) perks.push(`+28% speed for ${res.item.boostSeconds}s`);
      const hint = res.item.consumable
        ? `Slot ${slotNum} • Press F or Right-Click to ${res.item.useVerb.toLowerCase()}${perks.length > 0 ? ` (${perks.join(' • ')})` : ''}.`
        : `Slot ${slotNum} • Press F or Right-Click to ${res.item.useVerb.toLowerCase()}!`;
      this.showToast(`Picked Up: ${res.item.name}`, hint);
    }
  }

  private useHeldItem(): void {
    const res = this.inventory.useSelected();
    if (res.used && res.animKind) {
      this.heldItem.triggerUseAnimation(res.animKind);
    }
  }

  private handleHardLanding(fallDist: number, impactSpeed: number, landPos: THREE.Vector3): void {
    if (!this.started || this.paused || this.knockedOut) return;

    // Rooftop Sky Pool & Hot Tub cushion falls cleanly!
    const inPool =
      landPos.x >= -7.9 &&
      landPos.x <= 1.9 &&
      landPos.z >= -13.2 &&
      landPos.z <= -7.6 &&
      landPos.y >= 9.4 &&
      landPos.y <= 11.4;
    const inHotTub =
      Math.hypot(landPos.x - 5.9, landPos.z + 10.4) <= 2.4 &&
      landPos.y >= 9.8 &&
      landPos.y <= 11.5;

    if (inPool || inHotTub) {
      this.sound.playWaterSplash();
      this.showToast('CANNONBALL!', 'Water cushioned your fall (0 damage).');
      return;
    }

    const damage = Math.min(95, Math.max(8, Math.round((fallDist - 2.6) * 9.5 + Math.max(0, impactSpeed - 10) * 1.4)));
    const intensity = Math.min(1, damage / 55);
    this.player.triggerCameraHit(intensity, Math.random() < 0.5 ? -1 : 1);
    this.sound.playFallHurt(intensity);
    this.applyDamage(
      damage,
      `Hard Fall (${fallDist.toFixed(1)}m)!`,
      `Took ${damage} fall damage. Grab food or coffee to heal up!`,
      0.45
    );
  }

  private applyDamage(amount: number, speaker: string, text: string, cooldown = 0.65): void {
    if (this.knockedOut || amount <= 0) return;
    this.health = Math.max(0, Math.round(this.health - amount));
    this.hurtCooldown = Math.max(this.hurtCooldown, cooldown);
    this.damageFlash = Math.min(1, this.damageFlash + Math.max(0.45, amount / 50));
    this.showHealthDelta(-amount);
    this.updateHealthHud();

    if (this.health <= 0) {
      this.triggerKnockout(speaker);
    } else {
      this.showToast(speaker, text);
    }
  }

  private healPlayer(amount: number, silent = false): number {
    if (this.knockedOut || amount <= 0) return 0;
    const prev = this.health;
    this.health = Math.min(this.maxHealth, Math.round(this.health + amount));
    const gained = this.health - prev;
    if (gained > 0) {
      if (!silent) {
        this.sound.playHeal();
        this.showHealthDelta(gained);
      }
      this.updateHealthHud();
    }
    return gained;
  }

  private triggerKnockout(cause: string): void {
    this.knockedOut = true;
    this.knockoutReadyAt = this.elapsed + 0.8;
    this.damageFlash = 0.85;
    this.player.clearKeys();
    this.player.exitPointerLock();
    this.sound.playKnockout();
    this.dom.knockoutReason.textContent = `${cause} Paramedics brought you safely back to The Grand Meridian.`;
    this.dom.knockoutOverlay.classList.remove('hidden');
    this.dom.interactPrompt.classList.add('hidden');
    this.dom.toastBanner.classList.add('hidden');
  }

  private triggerBusted(reason: string, peakMph: number, limitMph: number): void {
    if (this.busted || this.knockedOut) return;
    if (this.ridingSlide) this.exitWaterslide();
    if (this.playingClaw) this.exitClawMachine();
    if (this.activeVehicle) {
      const arrestedCar = this.activeVehicle;
      this.exitVehicle();
      // Gently clear arrested vehicle off main road lane onto a safe curb spot near the precinct
      arrestedCar.group.position.set(
        arrestedCar.id === 'parked-police-12' ? -46.5 : -58.5,
        -0.12,
        94.85
      );
      arrestedCar.heading = Math.PI / 2;
      arrestedCar.group.rotation.y = arrestedCar.heading;
      this.city.parkVehicle(arrestedCar);
    }

    this.busted = true;
    this.bustedReadyAt = this.elapsed + 0.85;
    this.police.reset(true);
    this.player.clearKeys();
    this.player.exitPointerLock();
    this.sound.playJailSlam();

    this.dom.bustedReason.textContent = reason;
    this.dom.bustedCharge.textContent =
      `Citation: Excessive Speeding • Peak ${Math.max(limitMph + 7, Math.round(peakMph))} MPH in a ${limitMph} MPH zone`;
    this.dom.bustedOverlay.classList.remove('hidden');
    this.dom.policeHud.classList.add('hidden');
    this.dom.policeOverlay.style.opacity = '0';
    this.dom.interactPrompt.classList.add('hidden');
    this.dom.toastBanner.classList.add('hidden');
  }

  private enterJailCell(): void {
    if (!this.busted) return;
    this.busted = false;
    this.isJailed = true;
    this.ventCrawling = false;
    this.health = this.maxHealth;
    this.hurtCooldown = 0;
    this.damageFlash = 0;
    this.sittingHealAccum = 0;
    this.updateHealthHud();
    this.police.reset(false);
    this.city.precinct.resetForArrest();

    this.dom.bustedOverlay.classList.add('hidden');
    this.dom.policeHud.classList.add('hidden');
    this.dom.policeOverlay.style.opacity = '0';
    this.dom.damageOverlay.style.opacity = '0';
    this.dom.eyelid.classList.remove('awake');
    this.player.teleportTo(this.city.precinct.cellSpawnPos, this.city.precinct.cellSpawnYaw, -0.04);
    this.sound.playJailSlam();
    setTimeout(() => this.dom.eyelid.classList.add('awake'), 350);

    this.showToast(
      'Aurelia PD — Holding Cell #1',
      "You're locked up! Search under the bunk pillow or behind the sink to find a way to escape!"
    );
  }

  private startVentCrawl(): void {
    if (this.ventCrawling) return;
    this.ventCrawling = true;
    this.ventCrawlProgress = 0;
    this.player.enterVentCrawl();
    this.sound.playVentCrawl();
    this.dom.interactPrompt.classList.add('hidden');
    this.dom.crosshair.classList.add('hidden');
    this.showToast('Air Vent', 'Crawling through the sheet-metal duct toward the alley...');
  }

  private recoverFromKnockout(): void {
    if (!this.knockedOut) return;
    if (this.ridingSlide) this.exitWaterslide();
    if (this.playingClaw) this.exitClawMachine();
    if (this.activeVehicle) this.exitVehicle();
    this.knockedOut = false;
    this.busted = false;
    this.isJailed = false;
    this.ventCrawling = false;
    this.police.reset(false);
    this.health = this.maxHealth;
    this.hurtCooldown = 0;
    this.damageFlash = 0;
    this.sittingHealAccum = 0;
    this.updateHealthHud();
    this.dom.knockoutOverlay.classList.add('hidden');
    this.dom.bustedOverlay.classList.add('hidden');
    this.dom.policeHud.classList.add('hidden');
    this.dom.policeOverlay.style.opacity = '0';
    this.dom.damageOverlay.style.opacity = '0';
    this.dom.eyelid.classList.remove('awake');
    this.player.placeInBed();
    setTimeout(() => this.dom.eyelid.classList.add('awake'), 350);
    this.showToast('Suite 204', 'Recovered at The Grand Meridian (100 HP). Press SPACE to get out of bed.');
  }

  private updateHealthHud(): void {
    const pct = Math.max(0, Math.min(100, (this.health / this.maxHealth) * 100));
    this.dom.healthBarFill.style.width = `${pct}%`;
    this.dom.healthValue.textContent = String(Math.round(this.health));
    this.dom.healthRow.classList.remove('healthy', 'caution', 'critical');
    if (this.health > 60) {
      this.dom.healthRow.classList.add('healthy');
    } else if (this.health > 30) {
      this.dom.healthRow.classList.add('caution');
    } else {
      this.dom.healthRow.classList.add('critical');
    }
  }

  private showHealthDelta(delta: number): void {
    const el = this.dom.healthDelta;
    el.textContent = delta > 0 ? `+${Math.round(delta)}` : String(Math.round(delta));
    el.classList.remove('hidden', 'hurt', 'heal');
    el.classList.add(delta > 0 ? 'heal' : 'hurt');
    if (this.healthDeltaTimeout !== null) {
      window.clearTimeout(this.healthDeltaTimeout);
    }
    this.healthDeltaTimeout = window.setTimeout(() => {
      el.classList.add('hidden');
    }, 1500);
  }

  private renderHotbar(): void {
    const slots = this.inventory.getSlots();
    const selIdx = this.inventory.getSelectedIndex();
    const buttons = this.dom.hotbarSlots.querySelectorAll<HTMLButtonElement>('.hotbar-slot[data-slot]');

    buttons.forEach((btn, i) => {
      const slot = slots[i];
      btn.classList.toggle('active', i === selIdx);
      btn.classList.toggle('has-item', slot !== null);

      if (slot) {
        btn.title = `${slot.item.name} — [F] ${slot.item.useVerb}`;
        btn.innerHTML =
          `<span class="hotbar-key">${i + 1}</span>` +
          `<span class="hotbar-icon">${getItemSvgIcon(slot.item.icon, slot.item.accent)}</span>` +
          (slot.count > 1 ? `<span class="hotbar-count">×${slot.count}</span>` : '');
      } else {
        btn.title = `Empty slot ${i + 1}`;
        btn.innerHTML = `<span class="hotbar-key">${i + 1}</span>`;
      }
    });

    const activeSlot = slots[selIdx];
    if (activeSlot) {
      this.dom.hotbarCaption.innerHTML =
        `<span>${activeSlot.item.name}</span>` +
        `<span class="hotbar-caption-verb">[F] ${activeSlot.item.useVerb}</span>`;
      this.dom.hotbarCaption.classList.remove('hidden');
      this.heldItem.setItem(activeSlot.item);
    } else {
      this.dom.hotbarCaption.classList.add('hidden');
      this.heldItem.setItem(null);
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
    this.health = this.maxHealth;
    this.damageFlash = 0;
    this.sittingHealAccum = 0;
    this.updateHealthHud();
    const label = this.sky.cyclePreset();
    this.sound.playDiscovery();
    setTimeout(() => {
      this.dom.eyelid.classList.add('awake');
      this.showToast('Well Rested', `You wake up in Suite 204 at 100 HP to ${label} over Aurelia City. Press SPACE to get out of bed.`);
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

    // Inside Aurelia Police Precinct & Holding Cell #1
    if (this.city.precinct.isInsideCell1(pos)) {
      return {
        id: 'jail-cell-1',
        name: 'Holding Cell #1',
        kicker: 'AURELIA POLICE PRECINCT • LOCKUP',
        subtitle: 'Check under the pillow or behind the sink for an escape tool!',
        floorLabel: 'Cell Block A',
        indoor: true,
      };
    }
    if (this.city.precinct.isInsidePrecinct(pos)) {
      return {
        id: 'police-precinct',
        name: 'Aurelia Police Precinct',
        kicker: 'MIDTOWN BLVD • PRECINCT 1',
        subtitle: 'Booking lobby, guard desk & Cell Block A holding cells',
        floorLabel: 'Inside Precinct',
        indoor: true,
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

  private enterVehicle(v: DrivableVehicle): void {
    this.activeVehicle = v;
    this.pendingVehiclePrompt = null;
    this.activeInteractable = null;
    this.city.takeControlOfVehicle(v);
    this.player.enterDriving();
    this.police.onVehicleEntered();
    this.sound.playCarDoor(true);
    this.unlockDiscovery('drive-car');

    // Initialize chase camera cleanly behind the vehicle
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    this.chaseCamPos.set(
      v.group.position.x - fwdX * v.chaseDist,
      v.group.position.y + v.chaseHeight,
      v.group.position.z - fwdZ * v.chaseDist
    );

    this.dom.driveCarName.textContent = v.displayName;
    this.dom.driveCamBadge.textContent =
      this.player.driveCamMode === 'cockpit' ? 'COCKPIT' : 'CHASE';
    this.dom.drivingHud.classList.remove('hidden');
    this.dom.crosshair.classList.add('hidden');
    this.dom.hotbarWrap.classList.add('hidden');
    this.dom.interactPrompt.classList.add('hidden');
    this.dom.controlsBar.innerHTML = DRIVE_CONTROLS_HTML;
    this.showToast(
      v.displayName,
      'WASD to drive • Shift turbo • Space drift/brake • F horn • C camera • E to exit'
    );
  }

  private exitVehicle(): void {
    const v = this.activeVehicle;
    if (!v) return;

    const px = v.group.position.x;
    const pz = v.group.position.z;
    const h = v.heading;
    const fwdX = Math.sin(h);
    const fwdZ = Math.cos(h);
    const leftX = Math.cos(h);
    const leftZ = -Math.sin(h);
    const sideDist = v.width * 0.5 + 1.05;
    const endDist = v.length * 0.5 + 1.1;

    const candidates: [number, number][] = [
      [px + leftX * sideDist, pz + leftZ * sideDist],
      [px - leftX * sideDist, pz - leftZ * sideDist],
      [px - fwdX * endDist, pz - fwdZ * endDist],
      [px + fwdX * endDist, pz + fwdZ * endDist],
    ];

    this.city.parkVehicle(v);

    let exitX = candidates[0][0];
    let exitZ = candidates[0][1];
    for (const [cx, cz] of candidates) {
      if (this.player.canStandAt(cx, cz, 0.05, this.allColliders)) {
        exitX = cx;
        exitZ = cz;
        break;
      }
    }

    this.activeVehicle = null;
    this.sound.updateEngine(false, 0, false);
    this.sound.playCarDoor(false);
    this.player.exitDriving(new THREE.Vector3(exitX, 0.04, exitZ), h + Math.PI);
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    this.dom.drivingHud.classList.add('hidden');
    this.dom.crosshair.classList.remove('hidden');
    this.dom.hotbarWrap.classList.remove('hidden');
    this.dom.controlsBar.innerHTML = WALK_CONTROLS_HTML;
  }

  private enterClawMachine(): void {
    this.playingClaw = true;
    this.activeInteractable = null;
    this.pendingVehiclePrompt = null;
    this.clawHudSig = '';

    this.clawCamPos.copy(this.camera.position);
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    this.clawCamLook.copy(this.camera.position).addScaledVector(fwd, 2.0);

    this.player.enterClaw();
    this.city.shops.clawMachine.enterPlay();

    this.dom.clawHud.classList.remove('hidden');
    this.dom.crosshair.classList.add('hidden');
    this.dom.hotbarWrap.classList.add('hidden');
    this.dom.interactPrompt.classList.add('hidden');
    this.dom.controlsBar.innerHTML = CLAW_CONTROLS_HTML;
    this.updateClawHud();

    this.showToast(
      'CLAW MASTER',
      'Use WASD/Arrows to aim the glowing ring over a prize, SPACE or Click to drop, C to change camera!'
    );
  }

  private exitClawMachine(): void {
    if (!this.playingClaw) return;
    this.playingClaw = false;
    this.city.shops.clawMachine.exitPlay();
    this.sound.updateClawMotor(false, false);

    const exit = this.city.shops.clawMachine.getExitPose();
    this.player.exitClaw(exit.pos, exit.yaw);
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    this.dom.clawHud.classList.add('hidden');
    this.dom.crosshair.classList.remove('hidden');
    this.dom.hotbarWrap.classList.remove('hidden');
    this.dom.controlsBar.innerHTML = WALK_CONTROLS_HTML;
  }

  private enterWaterslide(): void {
    this.ridingSlide = true;
    this.activeInteractable = null;
    this.pendingVehiclePrompt = null;
    this.player.enterWaterslide();
    this.hotel.waterslide.startRide();

    this.hotel.waterslide.getCameraPose(this.slideCamPos, this.slideCamLook);
    this.camera.position.copy(this.slideCamPos);
    this.camera.lookAt(this.slideCamLook);

    this.dom.slideHud.classList.remove('hidden');
    this.dom.crosshair.classList.add('hidden');
    this.dom.hotbarWrap.classList.add('hidden');
    this.dom.interactPrompt.classList.add('hidden');
    this.dom.splashOverlay.style.opacity = '0';
    this.dom.controlsBar.innerHTML = SLIDE_CONTROLS_HTML;
  }

  private exitWaterslide(): void {
    if (!this.ridingSlide) return;
    this.ridingSlide = false;
    this.hotel.waterslide.stopRide();
    this.sound.updateSlideRide(false, 0);

    const exit = this.hotel.waterslide.getExitPose();
    this.player.exitWaterslide(exit.pos, exit.yaw);
    this.camera.fov = 68;
    this.camera.rotation.z = 0;
    this.camera.updateProjectionMatrix();

    this.dom.slideHud.classList.add('hidden');
    this.dom.splashOverlay.style.opacity = '0';
    this.dom.crosshair.classList.remove('hidden');
    this.dom.hotbarWrap.classList.remove('hidden');
    this.dom.controlsBar.innerHTML = WALK_CONTROLS_HTML;
  }

  private updateClawHud(): void {
    const state = this.city.shops.clawMachine.getHudState();
    const wonSig = state.wonPrizes.map((p) => p.id).join(',');
    const sig = `${state.phase}|${state.statusText}|${state.lockedPrizeName ?? ''}|${state.camMode}|${state.remainingInBed}|${state.canDrop}|${state.overChute}|${wonSig}`;
    if (sig === this.clawHudSig) return;
    this.clawHudSig = sig;

    this.dom.clawCamBadge.textContent =
      state.camMode === 'front' ? 'FRONT' : state.camMode === 'angle' ? '3/4 ANGLE' : 'SIDE';
    this.dom.clawStatusText.textContent = state.statusText;

    let dotClass = 'claw-status-dot';
    if (state.phase === 'releasing' || state.phase === 'celebrating') dotClass += ' won';
    else if (state.phase !== 'aiming') dotClass += ' active';
    else if (state.lockedPrizeName) dotClass += ' locked';
    else if (state.overChute) dotClass += ' warn';
    this.dom.clawStatusDot.className = dotClass;

    if (state.lockedPrizeName) {
      this.dom.clawTargetChip.textContent = `LOCKED: ${state.lockedPrizeName}`;
      this.dom.clawTargetChip.classList.remove('hidden');
    } else {
      this.dom.clawTargetChip.classList.add('hidden');
    }

    this.dom.clawBtnDrop.disabled = !state.canDrop;
    this.dom.clawWonCount.textContent = String(state.wonPrizes.length);
    this.dom.clawRemainingCount.textContent = `${state.remainingInBed} left`;

    if (state.wonPrizes.length === 0) {
      this.dom.clawPrizeShelf.innerHTML =
        '<div class="claw-empty-hint">Line up the glowing ring &amp; drop to grab your first prize!</div>';
    } else {
      this.dom.clawPrizeShelf.innerHTML = state.wonPrizes
        .map(
          (p) =>
            `<span class="claw-prize-pill" style="--pill-accent:${p.accent}"><i></i>${p.name}</span>`
        )
        .join('');
    }
  }

  private updateInteractables(): void {
    if (!this.started || this.paused) {
      this.dom.interactPrompt.classList.add('hidden');
      this.dom.crosshair.classList.remove('interactive');
      this.pendingVehiclePrompt = null;
      return;
    }

    if (this.player.mode === 'bed') {
      this.dom.interactKey.textContent = 'SPACE';
      this.dom.interactLabel.textContent = 'Get Out of Bed';
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.remove('interactive');
      this.activeInteractable = null;
      this.pendingVehiclePrompt = null;
      return;
    }

    if (this.player.mode === 'sitting') {
      this.dom.interactKey.textContent = 'SPACE';
      this.dom.interactLabel.textContent = 'Stand Up';
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.remove('interactive');
      this.activeInteractable = null;
      this.pendingVehiclePrompt = null;
      return;
    }

    if (this.player.mode === 'driving' || this.player.mode !== 'walking') {
      this.dom.interactPrompt.classList.add('hidden');
      this.dom.crosshair.classList.remove('interactive');
      this.activeInteractable = null;
      this.pendingVehiclePrompt = null;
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

    // Also evaluate nearest drivable vehicle (parked or traffic!)
    const nearCar = this.city.findNearestDrivableVehicle(camPos, camDir);
    let carScore = Infinity;
    if (nearCar) {
      const carDist = Math.hypot(
        nearCar.group.position.x - camPos.x,
        nearCar.group.position.z - camPos.z
      );
      toTarget
        .set(
          nearCar.group.position.x - camPos.x,
          nearCar.group.position.y + 0.9 - camPos.y,
          nearCar.group.position.z - camPos.z
        )
        .normalize();
      carScore = carDist - camDir.dot(toTarget) * 1.4;
    }

    if (nearCar && carScore < bestScore) {
      this.pendingVehiclePrompt = nearCar;
      this.activeInteractable = null;
      this.dom.interactKey.textContent = 'E';
      this.dom.interactLabel.textContent = `Drive ${nearCar.displayName}`;
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.add('interactive');
    } else if (best) {
      this.pendingVehiclePrompt = null;
      this.activeInteractable = best;
      this.dom.interactKey.textContent = best.keyHint ?? 'E';
      this.dom.interactLabel.textContent = best.label();
      this.dom.interactPrompt.classList.remove('hidden');
      this.dom.crosshair.classList.add('interactive');
    } else {
      this.pendingVehiclePrompt = null;
      this.activeInteractable = null;
      this.dom.interactPrompt.classList.add('hidden');
      this.dom.crosshair.classList.remove('interactive');
    }
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.hurtCooldown > 0) {
      this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    }
    if (this.started && !this.paused && !this.knockedOut && this.player.mode === 'sitting' && this.health < this.maxHealth) {
      this.sittingHealAccum += dt * 5.0;
      if (this.sittingHealAccum >= 1) {
        const gain = Math.floor(this.sittingHealAccum);
        this.sittingHealAccum -= gain;
        this.healPlayer(gain, true);
      }
    } else {
      this.sittingHealAccum = 0;
    }

    const lowHpPulse =
      this.started && !this.knockedOut && this.health > 0 && this.health <= 30
        ? 0.22 + (Math.sin(this.elapsed * 4.5) * 0.5 + 0.5) * 0.24
        : 0;
    const vignetteAlpha = this.knockedOut
      ? 0.65
      : Math.max(this.damageFlash * 0.78, lowHpPulse);
    this.dom.damageOverlay.style.opacity = vignetteAlpha.toFixed(3);

    // Update sky, hotel, city, and player
    this.sky.update(dt, this.player.position);
    this.player.update(
      dt,
      this.camera,
      this.allColliders,
      this.hotel.ramps,
      !this.started || this.paused || this.knockedOut,
      this.elapsed
    );

    // Driving physics, cockpit/chase camera, engine sound & speedometer HUD
    const driving = this.activeVehicle !== null;
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const throttle = this.paused
        ? 0
        : (this.player.isKeyDown('KeyW') || this.player.isKeyDown('ArrowUp') ? 1 : 0) -
          (this.player.isKeyDown('KeyS') || this.player.isKeyDown('ArrowDown') ? 1 : 0);
      const steer = this.paused
        ? 0
        : (this.player.isKeyDown('KeyA') || this.player.isKeyDown('ArrowLeft') ? 1 : 0) -
          (this.player.isKeyDown('KeyD') || this.player.isKeyDown('ArrowRight') ? 1 : 0);
      const brake = !this.paused && this.player.isKeyDown('Space');
      const boost =
        !this.paused &&
        (this.player.isKeyDown('ShiftLeft') || this.player.isKeyDown('ShiftRight'));

      if (!this.paused) {
        const res = this.city.updateDrivenVehicle(
          v,
          { throttle, steer, brake, boost },
          dt,
          this.allColliders
        );
        if (res.impactSpeed > 9.5) {
          this.police.notifyPlayerCarCrash(res.impactSpeed);
        }
      }

      this.player.position.copy(v.group.position);
      this.player.yaw = v.heading + Math.PI;

      // Gentle auto-center of cockpit gaze while cruising forward
      if (Math.abs(v.curSpeed) > 4.0 && this.player.driveLookIdleTime > 1.8) {
        this.player.driveLookYaw = THREE.MathUtils.lerp(
          this.player.driveLookYaw,
          0,
          Math.min(1, dt * 3.2)
        );
      }

      const speedRatio = Math.abs(v.curSpeed) / v.maxSpeed;
      if (this.player.driveCamMode === 'cockpit') {
        const eyeWorld = v.driverEyeLocal.clone().applyMatrix4(v.bodyPivot.matrixWorld);
        const vib = Math.sin(this.elapsed * 32) * Math.min(0.006, speedRatio * 0.005);
        this.camera.position.set(eyeWorld.x, eyeWorld.y + vib, eyeWorld.z);
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = v.heading + Math.PI + this.player.driveLookYaw;
        this.camera.rotation.x = this.player.driveLookPitch - v.bodyPitch * 0.45;
        this.camera.rotation.z = v.bodyRoll * 0.35;
      } else {
        // Blend chase yaw gently toward actual travel velocity when drifting forward
        let driftOffset = 0;
        const speedMag = Math.hypot(v.velX, v.velZ);
        if (v.curSpeed > 4.5 && speedMag > 4.5) {
          const velHeading = Math.atan2(v.velX, v.velZ);
          const diff = Math.atan2(
            Math.sin(velHeading - v.heading),
            Math.cos(velHeading - v.heading)
          );
          driftOffset = diff * 0.32;
        }
        const camAngle = v.heading + driftOffset + this.player.driveLookYaw;
        const dynDist = v.chaseDist + (boost ? 0.65 : brake ? -0.35 : 0);
        const desired = new THREE.Vector3(
          v.group.position.x - Math.sin(camAngle) * dynDist,
          Math.max(1.2, v.group.position.y + v.chaseHeight - Math.sin(this.player.driveLookPitch) * 2.1),
          v.group.position.z - Math.cos(camAngle) * dynDist
        );
        this.chaseCamPos.lerp(desired, Math.min(1, dt * 8.5));
        this.camera.position.copy(this.chaseCamPos);
        const lookY =
          v.kind === 'bus' || v.kind === 'box_truck' ? 1.85 : v.kind === 'pickup' ? 1.35 : 1.0;
        this.camera.lookAt(
          v.group.position.x + Math.sin(v.heading) * 2.2,
          v.group.position.y + lookY,
          v.group.position.z + Math.cos(v.heading) * 2.2
        );
      }

      const targetFov = 68 + Math.min(13, speedRatio * (boost ? 13 : 10));
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }

      this.sound.updateEngine(
        !this.paused,
        speedRatio,
        throttle > 0,
        v.enginePitchScale,
        v.driftIntensity,
        v.rpm
      );

      const mph = Math.round(Math.abs(v.curSpeed) * 2.237);
      this.dom.driveSpeed.textContent = String(mph);
      const gear =
        Math.abs(v.curSpeed) < 0.2 && throttle === 0
          ? 'P'
          : v.curSpeed < -0.2
            ? 'R'
            : String(v.gear);
      this.dom.driveGear.textContent = gear;
      this.dom.driveSpeedBar.style.width = `${Math.min(100, Math.round(speedRatio * 100))}%`;

      const limitInfo = this.city.getRoadSpeedLimitAt(this.player.position);
      if (limitInfo) {
        this.dom.driveLimitVal.textContent = String(limitInfo.limitMph);
        this.dom.driveLimitSign.classList.remove('hidden');
        this.dom.driveLimitSign.classList.toggle('speeding', mph > limitInfo.limitMph + 5);
      } else {
        this.dom.driveLimitSign.classList.add('hidden');
        this.dom.driveLimitSign.classList.remove('speeding');
      }
    } else {
      this.sound.updateEngine(false, 0, false);
      this.dom.driveLimitSign.classList.add('hidden');
      this.dom.driveLimitSign.classList.remove('speeding');
    }

    if (this.playingClaw) {
      const moveX = this.paused
        ? 0
        : (this.player.isKeyDown('KeyD') || this.player.isKeyDown('ArrowRight') ? 1 : 0) -
          (this.player.isKeyDown('KeyA') || this.player.isKeyDown('ArrowLeft') ? 1 : 0);
      const moveZ = this.paused
        ? 0
        : (this.player.isKeyDown('KeyW') || this.player.isKeyDown('ArrowUp') ? 1 : 0) -
          (this.player.isKeyDown('KeyS') || this.player.isKeyDown('ArrowDown') ? 1 : 0);

      this.city.shops.clawMachine.update(dt, this.elapsed, { moveX, moveZ }, !this.paused);

      const targetPos = new THREE.Vector3();
      const targetLook = new THREE.Vector3();
      this.city.shops.clawMachine.getCameraPose(targetPos, targetLook);
      const camLerp = Math.min(1, dt * 7.5);
      this.clawCamPos.lerp(targetPos, camLerp);
      this.clawCamLook.lerp(targetLook, camLerp);
      this.camera.position.copy(this.clawCamPos);
      this.camera.lookAt(this.clawCamLook);

      if (Math.abs(this.camera.fov - 54) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }
      this.updateClawHud();
    }

    if (this.ridingSlide) {
      const lean = this.paused
        ? 0
        : (this.player.isKeyDown('KeyD') || this.player.isKeyDown('ArrowRight') ? 1 : 0) -
          (this.player.isKeyDown('KeyA') || this.player.isKeyDown('ArrowLeft') ? 1 : 0);
      const tuck =
        !this.paused &&
        (this.player.isKeyDown('KeyW') ||
          this.player.isKeyDown('ArrowUp') ||
          this.player.isKeyDown('ShiftLeft') ||
          this.player.isKeyDown('ShiftRight'));

      this.hotel.waterslide.update(dt, this.elapsed, { lean, tuck }, !this.paused);

      // Update rider world pos so ambience & minimap track live down the spiral
      this.hotel.waterslide.getRiderPosition(this.player.position);

      const st = this.hotel.waterslide.getHudState();
      if (this.ridingSlide) {
        const targetPos = new THREE.Vector3();
        const targetLook = new THREE.Vector3();
        const { roll } = this.hotel.waterslide.getCameraPose(targetPos, targetLook);
        const lerpRate = st.camMode === 'first' ? 14 : 8.5;
        this.slideCamPos.lerp(targetPos, Math.min(1, dt * lerpRate));
        this.slideCamLook.lerp(targetLook, Math.min(1, dt * lerpRate));
        this.camera.position.copy(this.slideCamPos);
        this.camera.lookAt(this.slideCamLook);
        if (Math.abs(roll) > 0.001) {
          this.camera.rotateZ(roll);
        }

        const speedRatio = Math.max(0, Math.min(1, st.speedMph / 32));
        const targetFov = 68 + speedRatio * 15;
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
          this.camera.updateProjectionMatrix();
        }

        this.dom.slideCamBadge.textContent = st.camMode === 'first' ? '1ST PERSON' : 'CHASE CAM';
        this.dom.slideSpeed.textContent = String(st.speedMph);
        this.dom.slideStatus.textContent = st.statusText;
        this.dom.slideProgressBar.style.width = `${st.progressPct}%`;
        this.dom.splashOverlay.style.opacity = st.underwaterAlpha.toFixed(3);
      }
    }

    this.hotel.update(
      dt,
      this.elapsed,
      this.player.position,
      this.sky.nightFactor,
      this.ridingSlide
    );
    if (this.hotel.elevatorMoving && this.hotel.isPlayerInElevator(this.player.position)) {
      this.player.resetFallTracking();
    }
    this.hotel.updateWater(
      this.elapsed,
      this.sky.sunDir,
      this.sky.sunColor,
      this.sky.horizonColor,
      this.sky.zenithColor,
      this.sky.nightFactor
    );
    // Vent crawl escape animation through the west-wall air duct
    if (this.ventCrawling && !this.paused) {
      this.ventCrawlProgress = Math.min(1, this.ventCrawlProgress + dt / 1.3);
      const t = this.ventCrawlProgress;
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.camera.position.lerpVectors(
        this.city.precinct.ventCrawlStart,
        this.city.precinct.ventCrawlEnd,
        ease
      );
      this.camera.position.y += Math.sin(t * Math.PI * 6) * 0.055;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = Math.PI / 2; // look west down the duct
      this.camera.rotation.x = -0.06;
      this.camera.rotation.z = Math.sin(t * Math.PI * 6) * 0.03;
      this.player.position.copy(this.camera.position);

      if (this.ventCrawlProgress >= 1) {
        this.ventCrawling = false;
        this.player.exitVentCrawl(
          this.city.precinct.alleyExitPos,
          this.city.precinct.alleyExitYaw
        );
        this.dom.crosshair.classList.remove('hidden');
      }
    }

    this.city.update(
      dt,
      this.elapsed,
      this.player.position,
      this.sky.nightFactor,
      driving,
      this.playingClaw,
      this.isJailed
    );
    updateAllRocketboxHumans(dt, this.elapsed, this.player.position);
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
    this.sound.updateAmbience(
      driving ? false : zone.indoor,
      distFountain,
      this.hotel.elevatorMoving
    );

    // Police speeding detection, pursuit AI, ramming & arrest updates
    if (this.started && !this.knockedOut) {
      this.police.update(
        dt,
        this.elapsed,
        this.player.position,
        this.activeVehicle ? this.activeVehicle.heading : this.player.yaw + Math.PI,
        this.activeVehicle,
        driving,
        zone.indoor,
        this.paused,
        this.busted
      );
    }

    // Celebrate jailbreak the moment player exits Aurelia Police Precinct after being jailed!
    if (
      this.isJailed &&
      !this.ventCrawling &&
      !this.city.precinct.isInsidePrecinct(this.player.position)
    ) {
      this.isJailed = false;
      this.police.grantEscapeGrace(6.0);
      this.sound.playJailbreakFanfare();
      this.unlockDiscovery('jailbreak');
      this.showZoneBanner({
        id: 'jailbreak-escape',
        name: 'JAILBREAK!',
        kicker: 'AURELIA CITY • ESCAPED CUSTODY',
        subtitle: 'You broke out of Holding Cell #1 — stay under the speed limit!',
        floorLabel: 'Free',
        indoor: false,
      });
      this.showToast(
        'FREEDOM!',
        'You escaped Aurelia Police Precinct! Watch the speed limit signs on your way back.'
      );
    }

    // Sync Wanted HUD, red/blue strobe vignette & driving car integrity bar
    const pState = this.police.getHudState();
    const showPoliceHud =
      this.started && !this.paused && !this.busted && !this.knockedOut && (pState.phase === 'chasing' || pState.phase === 'evading');
    this.dom.policeHud.classList.toggle('hidden', !showPoliceHud);
    if (showPoliceHud) {
      this.dom.policeHud.classList.toggle('evading', pState.phase === 'evading');
      this.dom.policeStars.textContent =
        pState.stars === 2 ? 'WANTED ★★' : 'WANTED ★';
      this.dom.policeStatus.textContent = pState.statusText;
      const pct =
        pState.phase === 'evading'
          ? Math.round(pState.evadeProgress * 100)
          : Math.round(pState.arrestProgress * 100);
      this.dom.policeProgressFill.style.width = `${pct}%`;

      if (pState.phase === 'chasing') {
        const proximity = THREE.MathUtils.clamp(1 - pState.nearestDist / 48, 0.14, 0.65);
        const redPhase = Math.sin(this.elapsed * 14) > 0;
        this.dom.policeOverlay.style.background = redPhase
          ? 'radial-gradient(ellipse 76% 68% at 50% 50%, transparent 45%, rgba(220, 38, 58, 0.42) 85%, rgba(165, 16, 36, 0.62) 100%)'
          : 'radial-gradient(ellipse 76% 68% at 50% 50%, transparent 45%, rgba(37, 99, 235, 0.42) 85%, rgba(23, 64, 175, 0.62) 100%)';
        this.dom.policeOverlay.style.opacity = proximity.toFixed(3);
      } else {
        this.dom.policeOverlay.style.opacity = '0';
      }
    } else {
      this.dom.policeOverlay.style.opacity = '0';
    }

    const showCarHealth = driving && (showPoliceHud || pState.carIntegrity < 100);
    this.dom.driveHealthRow.classList.toggle('hidden', !showCarHealth);
    if (showCarHealth) {
      this.dom.driveHealthFill.style.width = `${Math.max(0, pState.carIntegrity)}%`;
      this.dom.driveHealthVal.textContent = `${Math.max(0, pState.carIntegrity)}%`;
      this.dom.driveHealthRow.classList.toggle('warn', pState.carIntegrity <= 60 && pState.carIntegrity > 30);
      this.dom.driveHealthRow.classList.toggle('danger', pState.carIntegrity <= 30);
    }

    if (
      this.started &&
      (this.player.mode === 'walking' || this.player.mode === 'driving') &&
      zone.id !== this.currentZoneId
    ) {
      const prevId = this.currentZoneId;
      this.currentZoneId = zone.id;
      this.dom.hudZone.textContent = zone.name;
      this.dom.hudFloor.textContent = driving ? 'Driving' : zone.floorLabel;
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
          [
            ...this.city.getVehiclePositions(),
            ...this.police.getMinimapVehicles(this.elapsed),
          ]
        );
      }
    }

    const showHeld =
      this.started &&
      !this.paused &&
      (this.player.mode === 'walking' || this.player.mode === 'sitting');
    this.heldItem.update(
      dt,
      this.elapsed,
      Math.hypot(this.player.velocity.x, this.player.velocity.z),
      showHeld
    );

    this.composer.render();
  };
}
