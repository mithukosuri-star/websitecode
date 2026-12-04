import * as THREE from 'three';

/* ============================================================================
 * 1. Deep-Space Multi-Spectrum Starfield Shader
 * ========================================================================== */

const STARFIELD_VERT = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBaseSize;
  uniform float uReduced;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vScale;

  void main() {
    vColor = aColor;
    vScale = aScale;

    vec3 pos = position;
    float anim = 1.0 - uReduced;
    pos.y += sin(uTime * 0.28 + aPhase * 6.2831) * 0.14 * anim;
    pos.x += cos(uTime * 0.21 + aPhase * 4.7123) * 0.10 * anim;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 1.2);

    float pulse = 0.68 + 0.32 * sin(uTime * (1.1 + aScale * 1.3) + aPhase * 6.2831) * anim;
    vTwinkle = pulse;

    gl_PointSize = clamp(uBaseSize * aScale * uPixelRatio * (16.0 / dist), 1.2, 42.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const STARFIELD_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vScale;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.5, 0.0, d);
    core = pow(core, 2.2);

    // Subtle optical cross-glint on brighter foreground stars
    float glintX = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 6.5);
    float glintY = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 6.5);
    float glint = (glintX + glintY) * step(0.68, vScale) * 0.42;

    float alpha = clamp((core + glint) * vTwinkle, 0.0, 1.0);
    vec3 col = mix(vColor, vec3(1.0), core * 0.45);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export function createStarfieldMaterial({
  pixelRatio = 1.5,
  baseSize = 3.8,
  reduced = false,
}: {
  pixelRatio?: number;
  baseSize?: number;
  reduced?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uBaseSize: { value: baseSize },
      uReduced: { value: reduced ? 1 : 0 },
    },
    vertexShader: STARFIELD_VERT,
    fragmentShader: STARFIELD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ============================================================================
 * 2. Volumetric Midnight-Purple / Violet / Cyan Nebula Shader
 * ========================================================================== */

const NEBULA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReduced;
  varying vec2 vUv;

  float waveNoise(vec2 p, float t) {
    float n = sin(p.x * 3.1 + t * 0.22) * cos(p.y * 2.7 - t * 0.18);
    n += 0.5 * sin(p.x * 6.3 - p.y * 4.9 + t * 0.31);
    n += 0.25 * cos(p.x * 11.0 + p.y * 9.2 - t * 0.15);
    return n * 0.5 + 0.5;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) discard;

    float t = uTime * (1.0 - uReduced);
    float radial = pow(smoothstep(1.0, 0.02, r), 1.85);

    float n1 = waveNoise(centered * 1.45, t);
    float n2 = waveNoise(centered * 2.35 + vec2(1.7, -0.9), -t * 0.8);

    vec3 deepPurple = vec3(0.11, 0.04, 0.24);
    vec3 electricViolet = vec3(0.608, 0.427, 1.0);
    vec3 subtleCyan = vec3(0.16, 0.72, 0.96);
    vec3 emeraldWhisper = vec3(0.243, 0.812, 0.557);

    vec3 col = mix(deepPurple, electricViolet, smoothstep(0.25, 0.82, n1));
    col = mix(col, subtleCyan, smoothstep(0.58, 0.95, n2) * 0.34);
    col = mix(col, emeraldWhisper, smoothstep(0.72, 0.98, n1 * n2) * 0.22);

    float alpha = radial * (0.42 + 0.58 * n1) * uOpacity;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export function createNebulaMaterial({
  opacity = 0.36,
  reduced = false,
}: {
  opacity?: number;
  reduced?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uReduced: { value: reduced ? 1 : 0 },
    },
    vertexShader: NEBULA_VERT,
    fragmentShader: NEBULA_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/* ============================================================================
 * 3. Animated Energy-Pulse Constellation Edge Shader
 * ========================================================================== */

const EDGE_VERT = /* glsl */ `
  attribute float aProgress;
  attribute float aIntensity;
  attribute float aSeed;
  attribute vec3 aColor;

  varying float vProgress;
  varying float vIntensity;
  varying float vSeed;
  varying vec3 vColor;

  void main() {
    vProgress = aProgress;
    vIntensity = aIntensity;
    vSeed = aSeed;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EDGE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uReduced;
  uniform float uReveal;

  varying float vProgress;
  varying float vIntensity;
  varying float vSeed;
  varying vec3 vColor;

  void main() {
    if (vProgress > uReveal) discard;

    float anim = 1.0 - uReduced;
    // Bidirectional energy packets along active edges
    float headA = fract(uTime * 0.42 * anim + vSeed);
    float headB = 1.0 - fract(uTime * 0.31 * anim + vSeed * 1.7 + 0.45);

    float distA = abs(vProgress - headA);
    distA = min(distA, 1.0 - distA);
    float packetA = exp(-distA * 18.0);

    float distB = abs(vProgress - headB);
    distB = min(distB, 1.0 - distB);
    float packetB = exp(-distB * 22.0) * 0.7;

    float isHighlighted = smoothstep(0.45, 0.9, vIntensity);
    float pulseBoost = (packetA + packetB) * isHighlighted * anim;

    // Subtle endpoint brightening near member nodes
    float endGlow = (smoothstep(0.18, 0.0, vProgress) + smoothstep(0.82, 1.0, vProgress)) * 0.25;

    vec3 activeEmeraldCyan = mix(vec3(0.22, 0.78, 0.98), vec3(0.243, 0.812, 0.557), packetA);
    vec3 finalColor = mix(vColor, activeEmeraldCyan, clamp(pulseBoost * 0.72, 0.0, 0.85));
    finalColor = mix(finalColor, vec3(1.0), clamp(pulseBoost * 0.35, 0.0, 0.5));

    float alpha = clamp(vIntensity + pulseBoost * 0.65 + endGlow * vIntensity, 0.0, 1.0);
    gl_FragColor = vec4(finalColor * (0.85 + pulseBoost * 0.75), alpha);
  }
`;

export function createConnectionPulseMaterial({
  reduced = false,
}: {
  reduced?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uReduced: { value: reduced ? 1 : 0 },
      uReveal: { value: reduced ? 1 : 0 },
    },
    vertexShader: EDGE_VERT,
    fragmentShader: EDGE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ============================================================================
 * 4. Holographic Node Aura & Rotating Reticle Shader
 * ========================================================================== */

const AURA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  uniform float uSelected;
  uniform float uReduced;
  uniform vec3 uColor;
  uniform vec3 uAccent;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float anim = 1.0 - uReduced;
    float softHalo = pow(smoothstep(1.0, 0.0, r), 2.4) * 0.58;

    // Crisp outer telemetry ring with dashed arc segments when selected/hovered
    float angle = atan(p.y, p.x) + uTime * 0.85 * anim;
    float dashes = smoothstep(-0.15, 0.25, sin(angle * 6.0));
    float ringOuter = exp(-abs(r - 0.76) * 28.0) * mix(0.35, dashes, uSelected);
    float ringInner = exp(-abs(r - 0.54) * 34.0) * 0.45 * uSelected;

    vec3 col = mix(uColor, uAccent, ringInner + uSelected * 0.28);
    float alpha = clamp((softHalo + ringOuter + ringInner) * uStrength, 0.0, 1.0);
    gl_FragColor = vec4(col * alpha * 1.25, alpha);
  }
`;

export function createNodeAuraMaterial({
  color,
  accent,
  reduced = false,
}: {
  color: string;
  accent: string;
  reduced?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0.45 },
      uSelected: { value: 0 },
      uReduced: { value: reduced ? 1 : 0 },
      uColor: { value: new THREE.Color(color) },
      uAccent: { value: new THREE.Color(accent) },
    },
    vertexShader: AURA_VERT,
    fragmentShader: AURA_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ============================================================================
 * 5. 3D Portrait Planet Shader (Member Picture Stored Inside the 3D Sphere)
 * ========================================================================== */

const PLANET_VERT = /* glsl */ `
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PLANET_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uRimColor;
  uniform vec3 uAccentColor;
  uniform float uHighlight;
  uniform float uDim;
  uniform float uOpacity;

  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vViewNormal);
    vec3 V = normalize(vViewDir);
    float nz = clamp(N.z, 0.0, 1.0);

    // 3D spherical convex-lens refraction: embeds portrait inside the 3D planet
    float lens = mix(0.495, 0.39, pow(nz, 0.75));
    vec2 portraitUv = clamp(vec2(0.5) + N.xy * lens, vec2(0.01), vec2(0.99));

    vec3 texColor = texture2D(uMap, portraitUv).rgb;

    // 3D spherical volume shading (bright center & upper-left sun, deep limb)
    vec3 keyLight = normalize(vec3(-0.38, 0.52, 0.76));
    float diffuse = 0.72 + 0.34 * max(dot(N, keyLight), 0.0);
    vec3 shaded = texColor * diffuse;

    // Subtle desaturation & darkening when dimmed in background
    float luma = dot(shaded, vec3(0.299, 0.587, 0.114));
    shaded = mix(shaded, vec3(luma) * 0.55, uDim * 0.65);

    // 3D Atmospheric Fresnel limb glow around the planet horizon
    float fresnel = pow(1.0 - nz, 2.35);
    vec3 rimTone = mix(uRimColor, mix(uAccentColor, vec3(1.0), 0.55), uHighlight);
    float rimStrength = mix(0.78, 1.35, uHighlight) * (1.0 - uDim * 0.6);
    vec3 atmosphere = rimTone * fresnel * rimStrength;

    // Crisp outer planetary shell ring right on the 3D silhouette edge
    float shellEdge = smoothstep(0.26, 0.04, nz) * mix(0.35, 0.85, uHighlight);
    atmosphere += rimTone * shellEdge * 0.45;

    // Glossy 3D crystal-orb specular highlight
    vec3 refl = reflect(-keyLight, N);
    float spec = pow(max(dot(refl, V), 0.0), 34.0) * 0.36 * (1.0 - uDim * 0.7);

    vec3 finalCol = shaded + atmosphere + vec3(spec);
    gl_FragColor = vec4(finalCol, uOpacity);
  }
`;

export function createPlanetPortraitMaterial({
  map,
  rimColor,
  accentColor,
}: {
  map: THREE.Texture;
  rimColor: string;
  accentColor: string;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uRimColor: { value: new THREE.Color(rimColor) },
      uAccentColor: { value: new THREE.Color(accentColor) },
      uHighlight: { value: 0 },
      uDim: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: PLANET_VERT,
    fragmentShader: PLANET_FRAG,
    transparent: true,
    depthWrite: true,
  });
}
