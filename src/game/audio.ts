import { SurfaceType } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private indoorGain: GainNode | null = null;
  private outdoorGain: GainNode | null = null;
  private fountainGain: GainNode | null = null;
  private elevatorOsc: OscillatorNode | null = null;
  private elevatorGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private showerGain: GainNode | null = null;
  private faucetGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private clawMotorOsc: OscillatorNode | null = null;
  private clawMotorGain: GainNode | null = null;
  private slideWaterFilter: BiquadFilterNode | null = null;
  private slideWaterGain: GainNode | null = null;
  private sirenOscA: OscillatorNode | null = null;
  private sirenOscB: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;
  private enabled = true;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.55 : 0;
    this.masterGain.connect(this.ctx.destination);

    this.setupAmbience();
    this.initialized = true;
  }

  private setupAmbience(): void {
    if (!this.ctx || !this.masterGain) return;

    const bufferSize = this.ctx.sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    // Cozy indoor room tone
    const indoorSrc = this.ctx.createBufferSource();
    indoorSrc.buffer = noiseBuffer;
    indoorSrc.loop = true;
    const indoorFilter = this.ctx.createBiquadFilter();
    indoorFilter.type = 'lowpass';
    indoorFilter.frequency.value = 180;
    this.indoorGain = this.ctx.createGain();
    this.indoorGain.gain.value = 0.08;
    indoorSrc.connect(indoorFilter);
    indoorFilter.connect(this.indoorGain);
    this.indoorGain.connect(this.masterGain);
    indoorSrc.start();

    // Outdoor city breeze + distant avenue hum
    const outdoorSrc = this.ctx.createBufferSource();
    outdoorSrc.buffer = noiseBuffer;
    outdoorSrc.loop = true;
    const outdoorFilter = this.ctx.createBiquadFilter();
    outdoorFilter.type = 'bandpass';
    outdoorFilter.frequency.value = 340;
    outdoorFilter.Q.value = 0.6;
    this.outdoorGain = this.ctx.createGain();
    this.outdoorGain.gain.value = 0.0;
    outdoorSrc.connect(outdoorFilter);
    outdoorFilter.connect(this.outdoorGain);
    this.outdoorGain.connect(this.masterGain);
    outdoorSrc.start();

    // Park fountain shimmer
    const fountainSrc = this.ctx.createBufferSource();
    fountainSrc.buffer = noiseBuffer;
    fountainSrc.loop = true;
    const fountainFilter = this.ctx.createBiquadFilter();
    fountainFilter.type = 'highpass';
    fountainFilter.frequency.value = 1200;
    this.fountainGain = this.ctx.createGain();
    this.fountainGain.gain.value = 0.0;
    fountainSrc.connect(fountainFilter);
    fountainFilter.connect(this.fountainGain);
    this.fountainGain.connect(this.masterGain);
    fountainSrc.start();

    // Elevator smooth hum
    this.elevatorOsc = this.ctx.createOscillator();
    this.elevatorOsc.type = 'sine';
    this.elevatorOsc.frequency.value = 92;
    this.elevatorGain = this.ctx.createGain();
    this.elevatorGain.gain.value = 0;
    this.elevatorOsc.connect(this.elevatorGain);
    this.elevatorGain.connect(this.masterGain);
    this.elevatorOsc.start();

    // Drivable car continuous engine synthesizer
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 58;
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'sine';
    this.engineSubOsc.frequency.value = 29;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // Spatialized luxury rain shower spray loop (filtered white noise)
    const showerBufSize = this.ctx.sampleRate * 2;
    const showerBuffer = this.ctx.createBuffer(1, showerBufSize, this.ctx.sampleRate);
    const showerData = showerBuffer.getChannelData(0);
    for (let i = 0; i < showerBufSize; i++) {
      showerData[i] = (Math.random() * 2 - 1) * 0.6;
    }
    const showerSrc = this.ctx.createBufferSource();
    showerSrc.buffer = showerBuffer;
    showerSrc.loop = true;
    const showerBand = this.ctx.createBiquadFilter();
    showerBand.type = 'bandpass';
    showerBand.frequency.value = 1650;
    showerBand.Q.value = 0.45;
    const showerLow = this.ctx.createBiquadFilter();
    showerLow.type = 'lowpass';
    showerLow.frequency.value = 4800;
    this.showerGain = this.ctx.createGain();
    this.showerGain.gain.value = 0.0;
    showerSrc.connect(showerBand);
    showerBand.connect(showerLow);
    showerLow.connect(this.showerGain);
    this.showerGain.connect(this.masterGain);
    showerSrc.start();

    // Lighter higher-pitched sink faucet water loop reusing shower noise buffer
    const faucetSrc = this.ctx.createBufferSource();
    faucetSrc.buffer = showerBuffer;
    faucetSrc.loop = true;
    const faucetBand = this.ctx.createBiquadFilter();
    faucetBand.type = 'bandpass';
    faucetBand.frequency.value = 2400;
    faucetBand.Q.value = 0.7;
    this.faucetGain = this.ctx.createGain();
    this.faucetGain.gain.value = 0.0;
    faucetSrc.connect(faucetBand);
    faucetBand.connect(this.faucetGain);
    this.faucetGain.connect(this.masterGain);
    faucetSrc.start();

    // Tire screech loop for drifting & hard braking (reusing showerBuffer)
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = showerBuffer;
    screechSrc.loop = true;
    const screechBand = this.ctx.createBiquadFilter();
    screechBand.type = 'bandpass';
    screechBand.frequency.value = 1850;
    screechBand.Q.value = 3.2;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0.0;
    screechSrc.connect(screechBand);
    screechBand.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    screechSrc.start();

    // Claw machine electric gantry/winch servo motor hum
    this.clawMotorOsc = this.ctx.createOscillator();
    this.clawMotorOsc.type = 'triangle';
    this.clawMotorOsc.frequency.value = 148;
    const clawMotorBand = this.ctx.createBiquadFilter();
    clawMotorBand.type = 'bandpass';
    clawMotorBand.frequency.value = 480;
    clawMotorBand.Q.value = 1.4;
    this.clawMotorGain = this.ctx.createGain();
    this.clawMotorGain.gain.value = 0.0;
    this.clawMotorOsc.connect(clawMotorBand);
    clawMotorBand.connect(this.clawMotorGain);
    this.clawMotorGain.connect(this.masterGain);
    this.clawMotorOsc.start();

    // Waterslide rushing flume water loop (reusing shower noise buffer)
    const slideSrc = this.ctx.createBufferSource();
    slideSrc.buffer = showerBuffer;
    slideSrc.loop = true;
    this.slideWaterFilter = this.ctx.createBiquadFilter();
    this.slideWaterFilter.type = 'bandpass';
    this.slideWaterFilter.frequency.value = 950;
    this.slideWaterFilter.Q.value = 0.75;
    this.slideWaterGain = this.ctx.createGain();
    this.slideWaterGain.gain.value = 0.0;
    slideSrc.connect(this.slideWaterFilter);
    this.slideWaterFilter.connect(this.slideWaterGain);
    this.slideWaterGain.connect(this.masterGain);
    slideSrc.start();

    // Dual-oscillator police siren loop (wail & close-range urgent yelp)
    this.sirenOscA = this.ctx.createOscillator();
    this.sirenOscA.type = 'triangle';
    this.sirenOscA.frequency.value = 680;
    this.sirenOscB = this.ctx.createOscillator();
    this.sirenOscB.type = 'sawtooth';
    this.sirenOscB.frequency.value = 686;
    this.sirenFilter = this.ctx.createBiquadFilter();
    this.sirenFilter.type = 'bandpass';
    this.sirenFilter.frequency.value = 1100;
    this.sirenFilter.Q.value = 1.4;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0.0;
    this.sirenOscA.connect(this.sirenFilter);
    this.sirenOscB.connect(this.sirenFilter);
    this.sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOscA.start();
    this.sirenOscB.start();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.55 : 0, this.ctx.currentTime, 0.08);
    }
    return this.enabled;
  }

  public updateAmbience(indoor: boolean, distToFountain: number, elevatorMoving: boolean): void {
    if (!this.ctx || !this.indoorGain || !this.outdoorGain || !this.fountainGain || !this.elevatorGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.indoorGain.gain.setTargetAtTime(indoor ? 0.09 : 0.015, now, 0.35);
    this.outdoorGain.gain.setTargetAtTime(indoor ? 0.015 : 0.16, now, 0.35);

    const fountainLevel = indoor ? 0 : Math.max(0, 1 - distToFountain / 34) * 0.12;
    this.fountainGain.gain.setTargetAtTime(fountainLevel, now, 0.25);

    this.elevatorGain.gain.setTargetAtTime(elevatorMoving ? 0.055 : 0, now, 0.18);
  }

  public updateShower(running: boolean, distToShower: number): void {
    if (!this.ctx || !this.showerGain) return;
    const now = this.ctx.currentTime;
    const target = running && this.enabled ? Math.max(0, 1 - distToShower / 10.5) * 0.14 : 0;
    this.showerGain.gain.setTargetAtTime(target, now, 0.2);
  }

  public updateFaucet(running: boolean, distToSink: number): void {
    if (!this.ctx || !this.faucetGain) return;
    const now = this.ctx.currentTime;
    const target = running && this.enabled ? Math.max(0, 1 - distToSink / 8.5) * 0.085 : 0;
    this.faucetGain.gain.setTargetAtTime(target, now, 0.14);
  }

  public playToiletFlush(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Short brass handle click
    const click = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(620, now);
    click.frequency.exponentialRampToValueAtTime(180, now + 0.06);
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    click.connect(cGain);
    cGain.connect(this.masterGain);
    click.start(now);
    click.stop(now + 0.08);

    // 2.2s synthesized rushing swoosh + tank refill trickle
    const len = Math.floor(this.ctx.sampleRate * 2.2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.65;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.65;
    bp.frequency.setValueAtTime(1400, now + 0.04);
    bp.frequency.exponentialRampToValueAtTime(420, now + 1.15);
    bp.frequency.exponentialRampToValueAtTime(1950, now + 2.15);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.09, now + 1.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 2.2);
  }

  public updateEngine(
    active: boolean,
    speedRatio: number,
    accelerating: boolean,
    pitchScale = 1,
    driftIntensity = 0,
    rpm = 0.25
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || !this.enabled) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      if (this.screechGain) this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const clamped = Math.max(0, Math.min(1.25, speedRatio));
    const rpmNorm = Math.max(0.15, Math.min(1.05, rpm));
    const baseFreq = (42 + rpmNorm * 105 + (accelerating ? 10 : 0)) * pitchScale;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime((21 + rpmNorm * 52) * pitchScale, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(
      (165 + rpmNorm * 580 + (accelerating ? 140 : 0)) * Math.max(0.65, pitchScale * 0.85),
      now,
      0.07
    );
    const targetGain = 0.042 + Math.min(1, clamped) * 0.045 + (accelerating ? 0.025 : 0);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.09);

    if (this.screechGain) {
      const targetScreech = Math.max(0, Math.min(1, driftIntensity)) * 0.085;
      this.screechGain.gain.setTargetAtTime(targetScreech, now, 0.06);
    }
  }

  public playCarDoor(entering: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(entering ? 145 : 132, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.13);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);

    if (entering) {
      const latch = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      latch.type = 'square';
      latch.frequency.setValueAtTime(480, now + 0.07);
      latch.frequency.exponentialRampToValueAtTime(190, now + 0.105);
      lGain.gain.setValueAtTime(0.055, now + 0.07);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      latch.connect(lGain);
      lGain.connect(this.masterGain);
      latch.start(now + 0.07);
      latch.stop(now + 0.12);
    }
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const baseFreq: Record<SurfaceType, number> = {
      carpet: 95,
      wood: 155,
      marble: 240,
      asphalt: 185,
      grass: 120,
    };

    osc.type = surface === 'marble' ? 'triangle' : 'sine';
    const jitter = 0.9 + Math.random() * 0.22;
    osc.frequency.setValueAtTime(baseFreq[surface] * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);

    const vol = (surface === 'carpet' ? 0.08 : surface === 'marble' ? 0.13 : 0.1) * (sprinting ? 1.35 : 1);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playDoor(opening: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 220 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 130 : 95, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playAutoDoor(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.22);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playElevatorDing(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [880, 1108.73];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.18;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.85);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  public playSwitch(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.035);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playDiscovery(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.75);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }

  public playHonk(heavy = false): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const offsets = heavy ? [0] : [0, 0.16];
    const freqs = heavy ? [174.61, 220.0] : [392, 493.88];
    const dur = heavy ? 0.34 : 0.12;
    const cutoff = heavy ? 720 : 1100;
    const vol = heavy ? 0.068 : 0.045;
    offsets.forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      freqs.forEach((freq) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cutoff;
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });
  }

  public playCarBump(intensity = 0.6): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1, intensity));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(0.24 * amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    const len = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 650;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.14 * amp, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.095);
  }

  public playShopBell(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [1318.5, 1760.0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playArcadeBleep(jazz = false): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = jazz ? [293.66, 349.23, 440.0, 523.25, 659.25] : [440, 554.37, 659.25, 880, 1174.66];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * (jazz ? 0.12 : 0.065);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = jazz ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(jazz ? 0.08 : 0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (jazz ? 0.45 : 0.08));
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + (jazz ? 0.48 : 0.09));
    });
  }

  public updateClawMotor(active: boolean, winch = false): void {
    if (!this.ctx || !this.clawMotorGain || !this.clawMotorOsc) return;
    const now = this.ctx.currentTime;
    const targetFreq = winch ? 104 : 156;
    const targetGain = active && this.enabled ? (winch ? 0.044 : 0.03) : 0;
    this.clawMotorOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.clawMotorGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  public playClawGrab(hitPrize: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Mechanical pneumatic clamp click
    const click = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(720, now);
    click.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    clickGain.gain.setValueAtTime(0.075, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    click.connect(clickGain);
    clickGain.connect(this.masterGain);
    click.start(now);
    click.stop(now + 0.055);

    // Secondary lower latch thump
    const latch = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(hitPrize ? 185 : 310, now + 0.025);
    latch.frequency.exponentialRampToValueAtTime(hitPrize ? 95 : 190, now + 0.115);
    latchGain.gain.setValueAtTime(hitPrize ? 0.11 : 0.065, now + 0.025);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    latch.connect(latchGain);
    latchGain.connect(this.masterGain);
    latch.start(now + 0.025);
    latch.stop(now + 0.125);
  }

  public playClawWin(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Soft chute drop thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.13);
    thumpGain.gain.setValueAtTime(0.16, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.15);

    // Cheerful 6-note arcade fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.08 + idx * 0.075;
      const dur = idx === notes.length - 1 ? 0.36 : 0.14;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      const harm = this.ctx.createOscillator();
      const harmGain = this.ctx.createGain();
      harm.type = 'square';
      harm.frequency.setValueAtTime(freq * 2, t);
      harmGain.gain.setValueAtTime(0.024, t);
      harmGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.7);
      harm.connect(harmGain);
      harmGain.connect(this.masterGain);
      harm.start(t);
      harm.stop(t + dur * 0.75);
    });
  }

  public playClawMiss(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [370, 261.63];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.13;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public updateSlideRide(active: boolean, speedRatio: number): void {
    if (!this.ctx || !this.slideWaterGain || !this.slideWaterFilter) return;
    const now = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1, speedRatio));
    this.slideWaterFilter.frequency.setTargetAtTime(650 + r * 1950, now, 0.08);
    this.slideWaterGain.gain.setTargetAtTime(
      active && this.enabled ? 0.065 + r * 0.145 : 0,
      now,
      0.08
    );
  }

  public playWaterSplash(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    // 1. Low impact sub-boom
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    subGain.gain.setValueAtTime(0.24, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.26);

    // 2. Filtered white-noise splash burst
    const len = Math.floor(this.ctx.sampleRate * 0.85);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 0.65);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, now);
    lp.frequency.exponentialRampToValueAtTime(550, now + 0.78);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.84);

    // 3. 4 rising bubble pops
    [0.12, 0.22, 0.34, 0.48].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const bub = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bub.type = 'sine';
      bub.frequency.setValueAtTime(320 + i * 70, t);
      bub.frequency.exponentialRampToValueAtTime(640 + i * 110, t + 0.09);
      bGain.gain.setValueAtTime(0.065, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      bub.connect(bGain);
      bGain.connect(this.masterGain);
      bub.start(t);
      bub.stop(t + 0.1);
    });
  }

  public playItemPickup(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880.0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playItemSip(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.17);
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playPageFlip(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1600;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.095);
  }

  public playPlushSqueak(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.14);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playFallHurt(intensity = 0.7): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const scale = Math.max(0.35, Math.min(1, intensity));

    // Low muffled landing thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.2);
    gain.gain.setValueAtTime(0.28 * scale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Short low-passed noise thump
    const len = Math.floor(this.ctx.sampleRate * 0.16);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.22 * scale, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.17);
  }

  public playCarHit(intensity = 0.8): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const scale = Math.max(0.35, Math.min(1, intensity));

    // Brief brake-screech chirp
    const sLen = Math.floor(this.ctx.sampleRate * 0.14);
    const sBuf = this.ctx.createBuffer(1, sLen, this.ctx.sampleRate);
    const sData = sBuf.getChannelData(0);
    for (let i = 0; i < sLen; i++) {
      sData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sLen, 0.8);
    }
    const screech = this.ctx.createBufferSource();
    screech.buffer = sBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, now);
    bp.Q.value = 3.6;
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.18 * scale, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    screech.connect(bp);
    bp.connect(sGain);
    sGain.connect(this.masterGain);
    screech.start(now);
    screech.stop(now + 0.15);

    // Metallic bumper punch (sawtooth + triangle)
    const punchSaw = this.ctx.createOscillator();
    const punchTri = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    punchSaw.type = 'sawtooth';
    punchTri.type = 'triangle';
    punchSaw.frequency.setValueAtTime(165, now + 0.02);
    punchSaw.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    punchTri.frequency.setValueAtTime(122, now + 0.02);
    punchTri.frequency.exponentialRampToValueAtTime(32, now + 0.24);
    pGain.gain.setValueAtTime(0.24 * scale, now + 0.02);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    punchSaw.connect(pGain);
    punchTri.connect(pGain);
    pGain.connect(this.masterGain);
    punchSaw.start(now + 0.02);
    punchTri.start(now + 0.02);
    punchSaw.stop(now + 0.27);
    punchTri.stop(now + 0.27);

    // Bandpass crunch noise
    const cLen = Math.floor(this.ctx.sampleRate * 0.22);
    const cBuf = this.ctx.createBuffer(1, cLen, this.ctx.sampleRate);
    const cData = cBuf.getChannelData(0);
    for (let i = 0; i < cLen; i++) {
      cData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / cLen, 1.15);
    }
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = cBuf;
    const cBp = this.ctx.createBiquadFilter();
    cBp.type = 'bandpass';
    cBp.frequency.setValueAtTime(860, now + 0.02);
    cBp.Q.value = 1.1;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.26 * scale, now + 0.02);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    crunch.connect(cBp);
    cBp.connect(cGain);
    cGain.connect(this.masterGain);
    crunch.start(now + 0.02);
    crunch.stop(now + 0.24);
  }

  public playHeal(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes: [number, OscillatorType][] = [
      [523.25, 'sine'],
      [659.25, 'triangle'],
    ];
    notes.forEach(([freq, type], idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.1;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playKnockout(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.72);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  public updatePoliceSiren(
    active: boolean,
    intensity: number,
    urgent: boolean,
    elapsed: number
  ): void {
    if (!this.ctx || !this.sirenOscA || !this.sirenOscB || !this.sirenGain || !this.sirenFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || !this.enabled) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.14);
      return;
    }
    const clamped = Math.max(0.06, Math.min(1, intensity));
    const freq = urgent
      ? 1065 + Math.sin(elapsed * Math.PI * 2 * 2.4) * 385
      : 990 + Math.sin(elapsed * Math.PI * 2 * 0.38) * 370;
    this.sirenOscA.frequency.setTargetAtTime(freq, now, 0.03);
    this.sirenOscB.frequency.setTargetAtTime(freq * 1.008, now, 0.03);
    this.sirenFilter.frequency.setTargetAtTime(urgent ? 1320 : 1080, now, 0.08);
    this.sirenGain.gain.setTargetAtTime(clamped * 0.12, now, 0.12);
  }

  public playPoliceRam(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const scale = Math.max(0.35, Math.min(1, intensity));
    const now = this.ctx.currentTime;

    // Metallic crash punch + screech
    this.playCarHit(scale);

    // Short dual-tone police airhorn chirp (380 Hz + 485 Hz)
    for (const freq of [380, 485]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + 0.05);
      gain.gain.setValueAtTime(0.095 * scale, now + 0.05);
      gain.gain.setValueAtTime(0.095 * scale, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + 0.05);
      osc.stop(now + 0.32);
    }
  }

  public playJailSlam(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    // Hollow concrete thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(125, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.38);
    thudGain.gain.setValueAtTime(0.36, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.44);

    // Heavy iron bar clang
    const clangLen = Math.floor(this.ctx.sampleRate * 0.28);
    const clangBuf = this.ctx.createBuffer(1, clangLen, this.ctx.sampleRate);
    const cd = clangBuf.getChannelData(0);
    for (let i = 0; i < clangLen; i++) {
      cd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / clangLen, 1.4);
    }
    const clang = this.ctx.createBufferSource();
    clang.buffer = clangBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.value = 4.2;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.26, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    clang.connect(bp);
    bp.connect(cGain);
    cGain.connect(this.masterGain);
    clang.start(now);
    clang.stop(now + 0.28);

    // Sharp deadbolt click
    const bolt = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    bolt.type = 'square';
    bolt.frequency.setValueAtTime(620, now + 0.26);
    bolt.frequency.exponentialRampToValueAtTime(180, now + 0.31);
    bGain.gain.setValueAtTime(0.14, now + 0.26);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.33);
    bolt.connect(bGain);
    bGain.connect(this.masterGain);
    bolt.start(now + 0.26);
    bolt.stop(now + 0.34);
  }

  public playLockpickClick(unlocked: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const clicks = unlocked ? [0, 0.08, 0.16] : [0, 0.09];
    clicks.forEach((dt, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1150 + idx * 240, now + dt);
      osc.frequency.exponentialRampToValueAtTime(420, now + dt + 0.04);
      gain.gain.setValueAtTime(0.14, now + dt);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dt + 0.05);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + dt);
      osc.stop(now + dt + 0.06);
    });
    if (unlocked) {
      // Heavy deadbolt clack + sliding iron gate scrape
      const scrapeLen = Math.floor(this.ctx.sampleRate * 0.55);
      const buf = this.ctx.createBuffer(1, scrapeLen, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < scrapeLen; i++) {
        data[i] = (Math.random() * 2 - 1) * (0.4 + 0.6 * Math.sin((i / scrapeLen) * Math.PI));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now + 0.24);
      bp.frequency.linearRampToValueAtTime(340, now + 0.78);
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now + 0.24);
      src.stop(now + 0.82);
    }
  }

  public playVentUnscrew(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Metallic screw rattle clicks
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920 - i * 45, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.06);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.08);
    }
    // Steel grate clattering onto concrete floor
    const len = Math.floor(this.ctx.sampleRate * 0.34);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.35);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1420, now + 0.4);
    bp.Q.value = 3.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now + 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now + 0.4);
    src.stop(now + 0.75);
  }

  public playVentCrawl(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.27;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155 + (i % 2) * 28, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.16);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  public playJailbreakFanfare(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes: [number, number, OscillatorType][] = [
      [523.25, 0.0, 'triangle'],
      [659.25, 0.1, 'triangle'],
      [783.99, 0.2, 'triangle'],
      [1046.5, 0.34, 'sine'],
    ];
    for (const [freq, delay, type] of notes) {
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.52);
    }
  }
}
