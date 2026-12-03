import * as THREE from 'three';

export const easeOutExpo = (t: number): number =>
  t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);

const VERTEX_SHADER = `
  attribute float aPhase;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uTwinkle;
  uniform vec3 uColor;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    #ifdef USE_COLOR
      vColor = color;
    #else
      vColor = uColor;
    #endif
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * 1.6 + aPhase * 6.2831));
    vAlpha = twinkle;
    gl_PointSize = min(uSize * uPixelRatio * (10.0 / max(-mvPosition.z, 0.1)), 64.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = `
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float a = smoothstep(0.5, 0.0, d);
    a = a * (0.45 + 0.55 * smoothstep(0.3, 0.0, d));
    gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha * uOpacity);
  }
`;

export function createParticleMaterial({
  size,
  color = 0xffffff,
  vertexColors = false,
  twinkle = 0,
  opacity = 1,
}: {
  size: number;
  color?: number;
  vertexColors?: boolean;
  twinkle?: number;
  opacity?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSize: { value: size },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uTime: { value: 0 },
      uTwinkle: { value: twinkle },
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors,
  });
}

export function attachRandomPhases<T extends THREE.BufferGeometry>(
  geometry: T,
  count: number
): T {
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    phases[i] = Math.random();
  }
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  return geometry;
}

export function createGlowSpriteTexture(
  inner = 'rgba(255,255,255,1)',
  mid = 'rgba(200,170,255,0.7)'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.22, mid);
  grad.addColorStop(0.55, 'rgba(155,109,255,0.16)');
  grad.addColorStop(1, 'rgba(155,109,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  grad.addColorStop(0, 'rgba(155,109,255,0.52)');
  grad.addColorStop(0.35, 'rgba(110,70,220,0.2)');
  grad.addColorStop(0.7, 'rgba(60,40,140,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStudioEnvTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x040308);

  const addPanel = (
    hex: number,
    intensity: number,
    pos: [number, number, number],
    scale: number
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      })
    );
    mesh.position.set(...pos);
    mesh.scale.setScalar(scale);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  addPanel(0x9b6dff, 7, [-5, 3, 3], 6);
  addPanel(0x2b5cfa, 5, [5, -2, -4], 6);
  addPanel(0xffffff, 4, [0, 7, 1], 5);
  addPanel(0x5a2a96, 6, [0, -6, 3], 9);
  addPanel(0xc4a8ff, 3, [3, 4, 6], 3);

  const texture = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();
  envScene.traverse((obj) => {
    const m = obj as THREE.Mesh;
    m.geometry?.dispose();
    if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
    else m.material?.dispose();
  });

  return texture;
}

export function computeResponsiveCameraFit(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  minWidthWorld: number,
  minHeightWorld: number
) {
  camera.aspect = width / height;
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let targetH = minHeightWorld;
  let distance = targetH / (2 * halfFovTan);
  const visibleW = distance * 2 * halfFovTan * camera.aspect;
  if (visibleW < minWidthWorld) {
    targetH = minWidthWorld / camera.aspect;
    distance = targetH / (2 * halfFovTan);
  }
  camera.position.z = distance;
  camera.updateProjectionMatrix();
  const groundY = distance * (camera.aspect < 0.8 ? 0.2 : 0.19);
  return { distance, groundY };
}
