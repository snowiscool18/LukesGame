import * as THREE from 'three';

export interface WaterUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyHorizon: { value: THREE.Color };
  uSkyZenith: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uFoamEdge: { value: number };
  uNightFactor: { value: number };
  uWaveScale: { value: number };
  uWaveStrength: { value: number };
  uCaustics: { value: number };
}

export function createRealisticWaterMaterial(options: {
  deepColor: string;
  shallowColor: string;
  foamEdge?: number;
  waveScale?: number;
  waveStrength?: number;
  caustics?: number;
  transparent?: boolean;
}): { material: THREE.ShaderMaterial; uniforms: WaterUniforms } {
  const uniforms: WaterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.35, 0.6).normalize() },
    uSunColor: { value: new THREE.Color('#ffdfaa') },
    uSkyHorizon: { value: new THREE.Color('#f7cca1') },
    uSkyZenith: { value: new THREE.Color('#3b7bd5') },
    uDeepColor: { value: new THREE.Color(options.deepColor) },
    uShallowColor: { value: new THREE.Color(options.shallowColor) },
    uFoamEdge: { value: options.foamEdge ?? 0 },
    uNightFactor: { value: 0 },
    uWaveScale: { value: options.waveScale ?? 0.085 },
    uWaveStrength: { value: options.waveStrength ?? 0.16 },
    uCaustics: { value: options.caustics ?? 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    transparent: options.transparent ?? false,
    vertexShader: `
      uniform float uTime;
      uniform float uWaveScale;
      uniform float uWaveStrength;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * uWaveScale * 1.3 + uTime * 1.2) * cos(wp.z * uWaveScale * 0.9 - uTime * 0.85);
        float w2 = sin(wp.x * uWaveScale * 2.1 - wp.z * uWaveScale * 1.6 + uTime * 1.7);
        wp.y += (w1 * 0.65 + w2 * 0.35) * uWaveStrength * 0.55;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform float uFoamEdge;
      uniform float uNightFactor;
      uniform float uWaveScale;
      uniform float uWaveStrength;
      uniform float uCaustics;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(dot(p, vec2(0.85, 0.52)) * 1.1 + t * 1.35) * 0.45;
        h += sin(dot(p, vec2(-0.63, 0.77)) * 1.9 + t * 1.75) * 0.28;
        h += sin(dot(p, vec2(0.24, -0.97)) * 3.4 - t * 2.15) * 0.16;
        h += sin(dot(p, vec2(0.92, -0.38)) * 6.2 + t * 2.85) * 0.08;
        h += sin(dot(p, vec2(-0.71, -0.71)) * 9.5 - t * 3.4) * 0.04;
        return h;
      }

      void main() {
        vec2 p = vWorldPos.xz * uWaveScale;
        float eps = 0.08;
        float hC = waveHeight(p, uTime);
        float hX = waveHeight(p + vec2(eps, 0.0), uTime);
        float hZ = waveHeight(p + vec2(0.0, eps), uTime);
        vec3 n = normalize(vec3((hC - hX) * uWaveStrength * 2.8, 1.0, (hC - hZ) * uWaveStrength * 2.8));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float NoV = clamp(dot(n, viewDir), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - NoV, 4.2);

        // Reflected sky color from live sky gradient
        vec3 reflDir = reflect(-viewDir, n);
        float rY = clamp(reflDir.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(rY, 0.52));

        // Subtle warm/cool depth mix
        float crest = clamp(hC * 0.5 + 0.5, 0.0, 1.0);
        vec3 waterBody = mix(uDeepColor, uShallowColor, crest * 0.55 + (1.0 - fresnel) * 0.22);

        // Pool underwater caustic shimmer
        if (uCaustics > 0.01) {
          float c1 = abs(sin(p.x * 2.8 + uTime * 1.6 + sin(p.y * 2.4 - uTime)));
          float c2 = abs(sin(p.y * 3.1 - uTime * 1.3 + sin(p.x * 2.6 + uTime * 1.1)));
          float caustic = pow(1.0 - min(c1, c2), 3.0);
          waterBody += vec3(0.45, 0.92, 1.0) * caustic * uCaustics;
          waterBody += vec3(0.08, 0.42, 0.52) * (0.35 + 0.45 * uNightFactor);
        }

        // Crisp sun/moon glitter specular path
        vec3 sunDir = normalize(uSunDir);
        vec3 halfVec = normalize(sunDir + viewDir);
        float specTight = pow(max(dot(n, halfVec), 0.0), 220.0);
        float specWide = pow(max(dot(n, halfVec), 0.0), 28.0);
        float sunVis = smoothstep(-0.08, 0.12, sunDir.y);
        vec3 specular = uSunColor * (specTight * 1.85 + specWide * 0.22) * mix(0.45, 1.0, sunVis);

        vec3 col = mix(waterBody, skyRefl, clamp(fresnel * 0.86, 0.08, 0.88)) + specular;

        // Subtle city waterfront glow at night
        col += vec3(0.28, 0.18, 0.08) * uNightFactor * (1.0 - smoothstep(168.0, 225.0, vWorldPos.z)) * step(0.1, uFoamEdge) * crest;

        // Shoreline gentle lapping foam along Aurelia Bay seawall (Z ≈ 168)
        if (uFoamEdge > 0.01) {
          float distShore = vWorldPos.z - uFoamEdge;
          if (distShore > -0.5 && distShore < 6.0) {
            float waveLine = sin(vWorldPos.x * 0.45 + uTime * 1.8) * 0.55;
            float foamMask = smoothstep(3.8 + waveLine, 0.0, distShore);
            float foamTex = smoothstep(0.25, 0.75, sin(vWorldPos.x * 1.3 + uTime * 2.2) * cos(distShore * 2.5 - uTime * 2.4) * 0.5 + 0.5);
            col = mix(col, vec3(0.9, 0.96, 0.99) * mix(1.0, 0.42, uNightFactor), foamMask * (0.28 + 0.35 * foamTex));
          }
          // Subtle distance horizon fog blend matching sky horizon
          float camDist = length(cameraPosition - vWorldPos);
          float fogAmt = smoothstep(120.0, 480.0, camDist);
          col = mix(col, uSkyHorizon * mix(0.92, 0.65, uNightFactor), fogAmt * 0.75);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  return { material, uniforms };
}

export function updateWaterUniforms(
  u: WaterUniforms,
  elapsed: number,
  sunDir: THREE.Vector3,
  sunColor: THREE.Color,
  skyHorizon: THREE.Color,
  skyZenith: THREE.Color,
  nightFactor: number
): void {
  u.uTime.value = elapsed;
  u.uSunDir.value.copy(sunDir);
  u.uSunColor.value.copy(sunColor);
  u.uSkyHorizon.value.copy(skyHorizon);
  u.uSkyZenith.value.copy(skyZenith);
  u.uNightFactor.value = nightFactor;
}
