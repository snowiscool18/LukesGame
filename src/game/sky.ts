import * as THREE from 'three';

interface SkyPalette {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  cloudTint: THREE.Color;
  cloudShadow: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  envIntensity: number;
}

const PALETTES: Record<'night' | 'morning' | 'noon' | 'sunset', SkyPalette> = {
  night: {
    zenith: new THREE.Color('#060c1e'),
    midSky: new THREE.Color('#101d3b'),
    horizon: new THREE.Color('#213254'),
    fog: new THREE.Color('#121d36'),
    sunColor: new THREE.Color('#a4c0ff'),
    cloudTint: new THREE.Color('#304266'),
    cloudShadow: new THREE.Color('#151e34'),
    hemiSky: new THREE.Color('#344f87'),
    hemiGround: new THREE.Color('#161b26'),
    sunIntensity: 0.48,
    hemiIntensity: 0.52,
    envIntensity: 0.45,
  },
  morning: {
    zenith: new THREE.Color('#2864bf'),
    midSky: new THREE.Color('#6ca8e6'),
    horizon: new THREE.Color('#fad1a7'),
    fog: new THREE.Color('#e6cbb4'),
    sunColor: new THREE.Color('#ffe0ad'),
    cloudTint: new THREE.Color('#fff2e0'),
    cloudShadow: new THREE.Color('#9faec7'),
    hemiSky: new THREE.Color('#bcd8ff'),
    hemiGround: new THREE.Color('#6e6254'),
    sunIntensity: 2.1,
    hemiIntensity: 0.9,
    envIntensity: 0.95,
  },
  noon: {
    zenith: new THREE.Color('#1b62c7'),
    midSky: new THREE.Color('#5da2e8'),
    horizon: new THREE.Color('#c2e1f7'),
    fog: new THREE.Color('#c8e1f2'),
    sunColor: new THREE.Color('#fffaf0'),
    cloudTint: new THREE.Color('#ffffff'),
    cloudShadow: new THREE.Color('#a9bdd4'),
    hemiSky: new THREE.Color('#d4ecff'),
    hemiGround: new THREE.Color('#78756b'),
    sunIntensity: 2.45,
    hemiIntensity: 1.0,
    envIntensity: 1.05,
  },
  sunset: {
    zenith: new THREE.Color('#222a63'),
    midSky: new THREE.Color('#8f4c69'),
    horizon: new THREE.Color('#f78c4f'),
    fog: new THREE.Color('#d9815a'),
    sunColor: new THREE.Color('#ff9b4d'),
    cloudTint: new THREE.Color('#ffc491'),
    cloudShadow: new THREE.Color('#5f3e59'),
    hemiSky: new THREE.Color('#ffba8a'),
    hemiGround: new THREE.Color('#44353d'),
    sunIntensity: 1.85,
    hemiIntensity: 0.72,
    envIntensity: 0.85,
  },
};

export class SkySystem {
  public timeOfDay = 0.295; // Crisp golden morning sunlight
  public nightFactor = 0;

  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;

  public readonly sunDir = new THREE.Vector3(0.5, 0.4, 0.5).normalize();
  public readonly sunColor = new THREE.Color('#ffe0ad');
  public readonly zenithColor = new THREE.Color('#2864bf');
  public readonly horizonColor = new THREE.Color('#fad1a7');

  private readonly scene: THREE.Scene;
  private readonly renderer?: THREE.WebGLRenderer;
  private pmrem?: THREE.PMREMGenerator;
  private envScene?: THREE.Scene;
  private envSkyUniforms?: {
    uZenith: { value: THREE.Color };
    uMidSky: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uGround: { value: THREE.Color };
  };
  private currentEnvRT?: THREE.WebGLRenderTarget;
  private lastEnvTime = -10;

  private readonly skyUniforms: {
    uZenith: { value: THREE.Color };
    uMidSky: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uGround: { value: THREE.Color };
  };

  private readonly sunDisc: THREE.Mesh;
  private readonly moonDisc: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly cloudMatTop: THREE.MeshStandardMaterial;
  private readonly cloudMatUnder: THREE.MeshStandardMaterial;
  private readonly clouds: THREE.Group[] = [];

  private readonly tempPalette: SkyPalette = {
    zenith: new THREE.Color(),
    midSky: new THREE.Color(),
    horizon: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    cloudTint: new THREE.Color(),
    cloudShadow: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    sunIntensity: 1,
    hemiIntensity: 1,
    envIntensity: 1,
  };

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.fog = new THREE.FogExp2('#e6cbb4', 0.0019);
    scene.fog = this.fog;

    // Atmospheric Rayleigh + Mie scattering shader
    const makeSkyUniforms = () => ({
      uZenith: { value: PALETTES.morning.zenith.clone() },
      uMidSky: { value: PALETTES.morning.midSky.clone() },
      uHorizon: { value: PALETTES.morning.horizon.clone() },
      uSunDir: { value: this.sunDir.clone() },
      uSunColor: { value: PALETTES.morning.sunColor.clone() },
      uGround: { value: PALETTES.morning.hemiGround.clone() },
    });

    const createSkyMaterial = (uniforms: ReturnType<typeof makeSkyUniforms>) =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uMidSky;
          uniform vec3 uHorizon;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uGround;
          varying vec3 vDir;

          void main() {
            vec3 dir = normalize(vDir);
            float h = dir.y;

            // Smooth 3-band atmospheric vertical scattering
            vec3 skyCol;
            if (h >= 0.0) {
              float midT = smoothstep(0.0, 0.24, h);
              float zenT = smoothstep(0.18, 0.85, h);
              skyCol = mix(uHorizon, uMidSky, midT);
              skyCol = mix(skyCol, uZenith, zenT);
            } else {
              skyCol = mix(uHorizon, uGround, smoothstep(0.0, -0.35, h));
            }

            // Mie forward scattering glow around the sun
            vec3 sunD = normalize(uSunDir);
            float sunDot = max(dot(dir, sunD), 0.0);
            float sunVis = smoothstep(-0.14, 0.14, sunD.y);
            float wideGlow = pow(sunDot, 5.5) * 0.34;
            float tightHalo = pow(sunDot, 64.0) * 0.85;
            float horizonWarm = pow(sunDot, 2.5) * exp(-abs(h) * 6.0) * 0.28;
            skyCol += uSunColor * (wideGlow + tightHalo + horizonWarm) * sunVis;

            // Subtle crisp horizon haze band
            float haze = exp(-abs(h) * 14.0) * 0.18;
            skyCol = mix(skyCol, uHorizon, haze);

            gl_FragColor = vec4(skyCol, 1.0);
          }
        `,
      });

    this.skyUniforms = makeSkyUniforms();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(540, 36, 24),
      createSkyMaterial(this.skyUniforms)
    );
    skyDome.renderOrder = -10;
    scene.add(skyDome);

    // Prepare lightweight sky-only scene for real-time PMREM environment map reflections
    if (this.renderer) {
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      this.pmrem.compileEquirectangularShader();
      this.envScene = new THREE.Scene();
      this.envSkyUniforms = makeSkyUniforms();
      const envDome = new THREE.Mesh(
        new THREE.SphereGeometry(20, 20, 14),
        createSkyMaterial(this.envSkyUniforms)
      );
      this.envScene.add(envDome);
    }

    // Crisp sun disc (emissive boost for soft camera bloom)
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(14, 18, 18),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.25, 0.95), fog: false })
    );
    scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(11, 18, 18),
      new THREE.MeshBasicMaterial({ color: '#e2ecff', fog: false })
    );
    scene.add(this.moonDisc);

    // Crisp starfield
    const starCount = 720;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.12 + Math.random() * 0.88);
      const r = 475;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 2.0,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    scene.add(this.stars);

    // Layered sunlit clouds with soft warm tops and cool underside shading
    this.cloudMatTop = new THREE.MeshStandardMaterial({
      color: '#fff2e0',
      emissive: '#ffd8a8',
      emissiveIntensity: 0.12,
      roughness: 0.95,
      transparent: true,
      opacity: 0.88,
    });
    this.cloudMatUnder = new THREE.MeshStandardMaterial({
      color: '#9faec7',
      roughness: 1.0,
      transparent: true,
      opacity: 0.72,
    });

    const puffGeo = new THREE.SphereGeometry(1, 12, 9);
    for (let i = 0; i < 26; i++) {
      const group = new THREE.Group();
      const puffs = 4 + (i % 4);
      for (let p = 0; p < puffs; p++) {
        const isLower = p % 2 === 1;
        const mesh = new THREE.Mesh(puffGeo, isLower ? this.cloudMatUnder : this.cloudMatTop);
        const spread = (p - (puffs - 1) * 0.5) * 9.5;
        mesh.position.set(
          spread,
          isLower ? -1.4 : 1.6 + (p % 3) * 1.1,
          ((p * 11) % 7) - 3
        );
        mesh.scale.set(11 + (p % 3) * 3.5, isLower ? 3.0 : 4.8 + (p % 2) * 1.8, 8 + (p % 2) * 2.5);
        group.add(mesh);
      }
      group.position.set(
        -280 + ((i * 59) % 560),
        130 + (i % 5) * 16,
        -230 + ((i * 97) % 460)
      );
      scene.add(group);
      this.clouds.push(group);
    }

    // Lighting with higher-res balanced shadows
    this.hemiLight = new THREE.HemisphereLight('#bcd8ff', '#6e6254', 0.9);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffe0ad', 2.1);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 290;
    const d = 84;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.applyTime(new THREE.Vector3(0, 0, 20), true);
  }

  public setTime(t: number): void {
    this.timeOfDay = ((t % 1) + 1) % 1;
    this.lastEnvTime = -10; // trigger immediate IBL reflection bake
  }

  public cyclePreset(): string {
    const presets = [
      { t: 0.295, label: 'Morning' },
      { t: 0.48, label: 'Afternoon' },
      { t: 0.742, label: 'Golden Sunset' },
      { t: 0.93, label: 'Neon Night' },
    ];
    let next = presets[0];
    for (let i = 0; i < presets.length; i++) {
      if (this.timeOfDay < presets[i].t - 0.03) {
        next = presets[i];
        break;
      }
    }
    this.timeOfDay = next.t;
    this.lastEnvTime = -10;
    return next.label;
  }

  public getFormattedClock(): { clock: string; period: string } {
    const totalMinutes = Math.floor(this.timeOfDay * 24 * 60);
    const hours24 = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    const ampm = hours24 >= 12 ? 'PM' : 'AM';
    const h12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    const clock = `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;

    let period = 'Night';
    if (hours24 >= 6 && hours24 < 11) period = 'Morning';
    else if (hours24 >= 11 && hours24 < 17) period = 'Afternoon';
    else if (hours24 >= 17 && hours24 < 20) period = 'Golden Sunset';
    return { clock, period };
  }

  private blendPalettes(a: SkyPalette, b: SkyPalette, alpha: number): void {
    this.tempPalette.zenith.copy(a.zenith).lerp(b.zenith, alpha);
    this.tempPalette.midSky.copy(a.midSky).lerp(b.midSky, alpha);
    this.tempPalette.horizon.copy(a.horizon).lerp(b.horizon, alpha);
    this.tempPalette.fog.copy(a.fog).lerp(b.fog, alpha);
    this.tempPalette.sunColor.copy(a.sunColor).lerp(b.sunColor, alpha);
    this.tempPalette.cloudTint.copy(a.cloudTint).lerp(b.cloudTint, alpha);
    this.tempPalette.cloudShadow.copy(a.cloudShadow).lerp(b.cloudShadow, alpha);
    this.tempPalette.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, alpha);
    this.tempPalette.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, alpha);
    this.tempPalette.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, alpha);
    this.tempPalette.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, alpha);
    this.tempPalette.envIntensity = THREE.MathUtils.lerp(a.envIntensity, b.envIntensity, alpha);
  }

  private bakeEnvironment(): void {
    if (!this.pmrem || !this.envScene || !this.envSkyUniforms) return;
    this.envSkyUniforms.uZenith.value.copy(this.tempPalette.zenith);
    this.envSkyUniforms.uMidSky.value.copy(this.tempPalette.midSky);
    this.envSkyUniforms.uHorizon.value.copy(this.tempPalette.horizon);
    this.envSkyUniforms.uSunDir.value.copy(this.sunDir);
    this.envSkyUniforms.uSunColor.value.copy(this.tempPalette.sunColor);
    this.envSkyUniforms.uGround.value.copy(this.tempPalette.hemiGround);

    const nextEnv = this.pmrem.fromScene(this.envScene, 0.035);
    if (this.currentEnvRT) {
      this.currentEnvRT.dispose();
    }
    this.currentEnvRT = nextEnv;
    this.scene.environment = nextEnv.texture;
    this.lastEnvTime = this.timeOfDay;
  }

  public update(dt: number, focusPos: THREE.Vector3): void {
    // Gentle real-time progression (1 full day ~ 18 minutes)
    this.timeOfDay = (this.timeOfDay + dt * 0.0009) % 1;

    // Drift clouds gently across the sky
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += dt * (1.5 + (i % 3) * 0.65);
      if (c.position.x > 300) c.position.x = -300;
    }

    this.applyTime(focusPos, false);
  }

  public applyTime(focusPos: THREE.Vector3, forceEnv = false): void {
    const t = this.timeOfDay;
    if (t < 0.22) {
      this.blendPalettes(PALETTES.night, PALETTES.night, 0);
    } else if (t < 0.32) {
      this.blendPalettes(PALETTES.night, PALETTES.morning, (t - 0.22) / 0.1);
    } else if (t < 0.45) {
      this.blendPalettes(PALETTES.morning, PALETTES.noon, (t - 0.32) / 0.13);
    } else if (t < 0.66) {
      this.blendPalettes(PALETTES.noon, PALETTES.noon, 0);
    } else if (t < 0.76) {
      this.blendPalettes(PALETTES.noon, PALETTES.sunset, (t - 0.66) / 0.1);
    } else if (t < 0.85) {
      this.blendPalettes(PALETTES.sunset, PALETTES.night, (t - 0.76) / 0.09);
    } else {
      this.blendPalettes(PALETTES.night, PALETTES.night, 0);
    }

    // Sun azimuth & elevation
    const sunAngle = (t - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);
    this.sunDir.set(sunHoriz * 0.76, sunY, 0.56).normalize();

    this.sunDisc.position.copy(this.sunDir).multiplyScalar(435);
    this.sunDisc.visible = sunY > -0.14;

    const moonDir = this.sunDir.clone().negate();
    this.moonDisc.position.copy(moonDir).multiplyScalar(435);
    this.moonDisc.visible = moonDir.y > -0.1;

    // Night factor (0 day, 1 night)
    this.nightFactor = THREE.MathUtils.clamp(1 - (sunY + 0.1) / 0.38, 0, 1);

    // Export live colors for water shaders
    this.sunColor.copy(this.tempPalette.sunColor);
    this.zenithColor.copy(this.tempPalette.zenith);
    this.horizonColor.copy(this.tempPalette.horizon);

    // Apply atmospheric sky dome & exponential aerial haze
    this.skyUniforms.uZenith.value.copy(this.tempPalette.zenith);
    this.skyUniforms.uMidSky.value.copy(this.tempPalette.midSky);
    this.skyUniforms.uHorizon.value.copy(this.tempPalette.horizon);
    this.skyUniforms.uSunDir.value.copy(this.sunDir);
    this.skyUniforms.uSunColor.value.copy(this.tempPalette.sunColor);
    this.skyUniforms.uGround.value.copy(this.tempPalette.hemiGround);

    this.fog.color.copy(this.tempPalette.fog);
    this.fog.density = THREE.MathUtils.lerp(0.0018, 0.0029, this.nightFactor);

    // Stars visibility
    (this.stars.material as THREE.PointsMaterial).opacity = this.nightFactor * 0.92;

    // Cloud sunset / night tinting
    this.cloudMatTop.color.copy(this.tempPalette.cloudTint);
    this.cloudMatTop.emissive.copy(this.tempPalette.sunColor);
    this.cloudMatTop.emissiveIntensity = THREE.MathUtils.lerp(0.14, 0.03, this.nightFactor);
    this.cloudMatUnder.color.copy(this.tempPalette.cloudShadow);

    // Shadow-casting directional light tracking player
    const lightDir = sunY > 0.05 ? this.sunDir : moonDir;
    this.sunLight.color.copy(this.tempPalette.sunColor);
    this.sunLight.intensity = this.tempPalette.sunIntensity;
    this.sunLight.target.position.set(focusPos.x, 0, focusPos.z);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(lightDir, 130);

    this.hemiLight.color.copy(this.tempPalette.hemiSky);
    this.hemiLight.groundColor.copy(this.tempPalette.hemiGround);
    this.hemiLight.intensity = this.tempPalette.hemiIntensity;

    // Live environment map intensity (smooth metallic & glass reflections)
    if ('environmentIntensity' in this.scene) {
      (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        this.tempPalette.envIntensity;
    }

    // Re-bake PMREM cubemap only when sun moves significantly (zero per-frame overhead!)
    if (forceEnv || Math.abs(this.timeOfDay - this.lastEnvTime) > 0.015) {
      this.bakeEnvironment();
    }
  }
}
