import * as THREE from 'three';

interface SkyPalette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
}

const PALETTES: Record<'night' | 'morning' | 'noon' | 'sunset', SkyPalette> = {
  night: {
    zenith: new THREE.Color('#070d1f'),
    horizon: new THREE.Color('#192848'),
    fog: new THREE.Color('#121c33'),
    sunColor: new THREE.Color('#9ab7ff'),
    hemiSky: new THREE.Color('#2d4375'),
    hemiGround: new THREE.Color('#171b24'),
    sunIntensity: 0.42,
    hemiIntensity: 0.48,
  },
  morning: {
    zenith: new THREE.Color('#3b7bd5'),
    horizon: new THREE.Color('#f7cca1'),
    fog: new THREE.Color('#e8ccb4'),
    sunColor: new THREE.Color('#ffdfaa'),
    hemiSky: new THREE.Color('#b6d6ff'),
    hemiGround: new THREE.Color('#6f665a'),
    sunIntensity: 1.55,
    hemiIntensity: 0.85,
  },
  noon: {
    zenith: new THREE.Color('#2572d4'),
    horizon: new THREE.Color('#b7dcf7'),
    fog: new THREE.Color('#c2dff2'),
    sunColor: new THREE.Color('#fff9ed'),
    hemiSky: new THREE.Color('#d2ebff'),
    hemiGround: new THREE.Color('#7a7870'),
    sunIntensity: 1.85,
    hemiIntensity: 0.95,
  },
  sunset: {
    zenith: new THREE.Color('#293469'),
    horizon: new THREE.Color('#f2854b'),
    fog: new THREE.Color('#d8805a'),
    sunColor: new THREE.Color('#ff9d52'),
    hemiSky: new THREE.Color('#ffb98b'),
    hemiGround: new THREE.Color('#4a3c42'),
    sunIntensity: 1.3,
    hemiIntensity: 0.72,
  },
};

export class SkySystem {
  public timeOfDay = 0.285; // ~08:20 AM golden morning
  public nightFactor = 0;

  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;

  private readonly skyUniforms: {
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
  };
  private readonly sunDisc: THREE.Mesh;
  private readonly moonDisc: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly clouds: THREE.Group[] = [];
  private readonly tempPalette: SkyPalette = {
    zenith: new THREE.Color(),
    horizon: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    sunIntensity: 1,
    hemiIntensity: 1,
  };

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2('#e8ccb4', 0.0024);
    scene.fog = this.fog;

    // Sky dome gradient shader
    this.skyUniforms = {
      uZenith: { value: PALETTES.morning.zenith.clone() },
      uHorizon: { value: PALETTES.morning.horizon.clone() },
    };
    const skyGeo = new THREE.SphereGeometry(540, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = pow(clamp(h, 0.0, 1.0), 0.55);
          vec3 col = mix(uHorizon, uZenith, t);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.renderOrder = -10;
    scene.add(skyDome);

    // Sun & Moon discs
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fff3cc', fog: false })
    );
    scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(12, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#dbe8ff', fog: false })
    );
    scene.add(this.moonDisc);

    // Starfield
    const starCount = 520;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 470;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 2.2,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    scene.add(this.stars);

    // Soft stylized clouds
    const cloudMat = new THREE.MeshLambertMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 22; i++) {
      const group = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(puffGeo, cloudMat);
        mesh.position.set((p - 1.2) * 8.5, (p % 2) * 2.2, ((p * 7) % 5) - 2);
        mesh.scale.set(9 + (p % 2) * 3, 4.5 + (p % 2) * 1.5, 7);
        group.add(mesh);
      }
      group.position.set(
        -260 + ((i * 53) % 520),
        125 + (i % 5) * 14,
        -220 + ((i * 89) % 440)
      );
      scene.add(group);
      this.clouds.push(group);
    }

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#b6d6ff', '#6f665a', 0.85);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffdfaa', 1.55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    const d = 88;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0007;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.applyTime(new THREE.Vector3(0, 0, 20));
  }

  public setTime(t: number): void {
    this.timeOfDay = ((t % 1) + 1) % 1;
  }

  public cyclePreset(): string {
    const presets = [
      { t: 0.285, label: 'Morning' },
      { t: 0.48, label: 'Afternoon' },
      { t: 0.745, label: 'Golden Sunset' },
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
    return next.label;
  }

  public advanceHours(hours: number): void {
    this.setTime(this.timeOfDay + hours / 24);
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
    this.tempPalette.horizon.copy(a.horizon).lerp(b.horizon, alpha);
    this.tempPalette.fog.copy(a.fog).lerp(b.fog, alpha);
    this.tempPalette.sunColor.copy(a.sunColor).lerp(b.sunColor, alpha);
    this.tempPalette.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, alpha);
    this.tempPalette.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, alpha);
    this.tempPalette.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, alpha);
    this.tempPalette.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, alpha);
  }

  public update(dt: number, focusPos: THREE.Vector3): void {
    // Gentle real-time progression (1 full day ~ 18 minutes)
    this.timeOfDay = (this.timeOfDay + dt * 0.0009) % 1;

    // Drift clouds gently across the sky
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += dt * (1.8 + (i % 3) * 0.7);
      if (c.position.x > 290) c.position.x = -290;
    }

    this.applyTime(focusPos);
  }

  public applyTime(focusPos: THREE.Vector3): void {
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
    const sunDir = new THREE.Vector3(sunHoriz * 0.75, sunY, 0.55).normalize();

    this.sunDisc.position.copy(sunDir).multiplyScalar(430);
    this.sunDisc.visible = sunY > -0.15;

    const moonDir = sunDir.clone().negate();
    this.moonDisc.position.copy(moonDir).multiplyScalar(430);
    this.moonDisc.visible = moonDir.y > -0.1;

    // Night intensity (0 during day, 1 at night)
    this.nightFactor = THREE.MathUtils.clamp(1 - (sunY + 0.1) / 0.38, 0, 1);

    // Apply sky & fog
    this.skyUniforms.uZenith.value.copy(this.tempPalette.zenith);
    this.skyUniforms.uHorizon.value.copy(this.tempPalette.horizon);
    this.fog.color.copy(this.tempPalette.fog);
    this.fog.density = THREE.MathUtils.lerp(0.0021, 0.0033, this.nightFactor);

    // Stars visibility
    (this.stars.material as THREE.PointsMaterial).opacity = this.nightFactor * 0.9;

    // Position shadow-casting directional light relative to player
    const lightDir = sunY > 0.05 ? sunDir : moonDir;
    this.sunLight.color.copy(this.tempPalette.sunColor);
    this.sunLight.intensity = this.tempPalette.sunIntensity;
    this.sunLight.target.position.set(focusPos.x, 0, focusPos.z);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(lightDir, 130);

    this.hemiLight.color.copy(this.tempPalette.hemiSky);
    this.hemiLight.groundColor.copy(this.tempPalette.hemiGround);
    this.hemiLight.intensity = this.tempPalette.hemiIntensity;
  }
}
