import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { DomainShape } from '../../data/clubData';
import { attachRandomPhases, createParticleMaterial } from './threeHelpers';
import { usePrefersReducedMotion, useViewportActive } from '../../lib/utils';

const PARTICLE_COUNT = 2400;
const jitter = (amt: number) => (Math.random() - 0.5) * amt;

function buildKnot(): Float32Array {
  const out = new Float32Array(PARTICLE_COUNT * 3);
  const R = 1.2;
  const r = 0.55;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const t = (i / PARTICLE_COUNT) * Math.PI * 2;
    const rad = R + r * Math.cos(3 * t);
    out[i * 3] = rad * Math.cos(2 * t) + jitter(0.1);
    out[i * 3 + 1] = rad * Math.sin(2 * t) + jitter(0.1);
    out[i * 3 + 2] = r * Math.sin(3 * t) * 1.4 + jitter(0.1);
  }
  return out;
}

function buildNetwork(): Float32Array {
  const layerCounts = [4, 6, 6, 3];
  const layerX = [-2.15, -0.72, 0.72, 2.15];
  const layers: Array<Array<[number, number, number]>> = [];

  layerCounts.forEach((count, lIdx) => {
    const nodes: Array<[number, number, number]> = [];
    for (let n = 0; n < count; n++) {
      nodes.push([layerX[lIdx], (n - (count - 1) / 2) * 0.62, ((n % 2) - 0.5) * 0.55]);
    }
    layers.push(nodes);
  });

  const out = new Float32Array(PARTICLE_COUNT * 3);
  const nodeShare = Math.floor(PARTICLE_COUNT * 0.4);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    if (i < nodeShare) {
      const layer = layers[Math.floor(Math.random() * layers.length)];
      const node = layer[Math.floor(Math.random() * layer.length)];
      out[i * 3] = node[0] + jitter(0.16);
      out[i * 3 + 1] = node[1] + jitter(0.16);
      out[i * 3 + 2] = node[2] + jitter(0.16);
    } else {
      const lIdx = Math.floor(Math.random() * (layers.length - 1));
      const a = layers[lIdx][Math.floor(Math.random() * layers[lIdx].length)];
      const b = layers[lIdx + 1][Math.floor(Math.random() * layers[lIdx + 1].length)];
      const t = Math.random();
      out[i * 3] = a[0] + (b[0] - a[0]) * t;
      out[i * 3 + 1] = a[1] + (b[1] - a[1]) * t;
      out[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
    }
  }
  return out;
}

function buildSlab(): Float32Array {
  const out = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const p = Math.random();
    let x = 0;
    let y = 0;
    let z = 0;
    if (p < 0.46) {
      const edge = Math.floor(Math.random() * 12);
      const u = Math.random() * 2 - 1;
      if (edge < 4) {
        x = (u * 1.45) / 2;
        y = (edge % 2 ? 1 : -1) * (2.9 / 2);
        z = (edge < 2 ? 1 : -1) * (0.2 / 2);
      } else if (edge < 8) {
        x = (edge % 2 ? 1 : -1) * (1.45 / 2);
        y = (u * 2.9) / 2;
        z = (edge < 6 ? 1 : -1) * (0.2 / 2);
      } else {
        x = (edge % 2 ? 1 : -1) * (1.45 / 2);
        y = (edge < 10 ? 1 : -1) * (2.9 / 2);
        z = (u * 0.2) / 2;
      }
    } else if (p < 0.72) {
      const col = Math.floor(Math.random() * 3);
      const row = Math.floor(Math.random() * 5);
      const cx = (col - 1) * 0.4;
      const cy = (row - 2) * 0.44 + 0.18;
      const half = 0.13;
      const side = Math.random() * 4;
      x =
        cx +
        (side < 1
          ? -half + 2 * half * Math.random()
          : side < 2
          ? half
          : side < 3
          ? half - 2 * half * Math.random()
          : -half);
      y =
        cy +
        (side < 1
          ? -half
          : side < 2
          ? -half + 2 * half * Math.random()
          : side < 3
          ? half
          : half - 2 * half * Math.random());
      z = 0.2 / 2 + 0.01;
    } else if (p < 0.8) {
      x = (Math.random() - 0.5) * 0.5;
      y = 2.9 / 2 - 0.2;
      z = 0.2 / 2 + 0.01;
    } else {
      const side = Math.random() < 0.5 ? 1 : -1;
      x = (Math.random() - 0.5) * 1.45;
      y = (Math.random() - 0.5) * 2.9;
      z = (side * 0.2) / 2;
    }
    out[i * 3] = x + jitter(0.012);
    out[i * 3 + 1] = y + jitter(0.012);
    out[i * 3 + 2] = z + jitter(0.012);
  }
  return out;
}

function buildGem(): Float32Array {
  const outerIco = new THREE.IcosahedronGeometry(1.95, 0);
  const outerEdges = new THREE.EdgesGeometry(outerIco);
  const outerArr = outerEdges.attributes.position.array as Float32Array;
  const outerSegs = outerArr.length / 6;

  const innerIco = new THREE.IcosahedronGeometry(0.95, 0);
  const innerEdges = new THREE.EdgesGeometry(innerIco);
  const innerArr = innerEdges.attributes.position.array as Float32Array;
  const innerSegs = innerArr.length / 6;

  const out = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const useInner = Math.random() < 0.22;
    const arr = useInner ? innerArr : outerArr;
    const segCount = useInner ? innerSegs : outerSegs;
    const base = Math.floor(Math.random() * segCount) * 6;
    const t = Math.random();
    out[i * 3] = arr[base] + (arr[base + 3] - arr[base]) * t + jitter(0.03);
    out[i * 3 + 1] = arr[base + 1] + (arr[base + 4] - arr[base + 1]) * t + jitter(0.03);
    out[i * 3 + 2] = arr[base + 2] + (arr[base + 5] - arr[base + 2]) * t + jitter(0.03);
  }

  outerIco.dispose();
  outerEdges.dispose();
  innerIco.dispose();
  innerEdges.dispose();
  return out;
}

function buildCanvas(): Float32Array {
  const out = new Float32Array(PARTICLE_COUNT * 3);
  const p0 = [-2.3, -1.25, 0.6];
  const p1 = [-0.2, 2.2, 0.6];
  const p2 = [2.3, -0.95, 0.6];

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const p = Math.random();
    let x = 0;
    let y = 0;
    let z = 0;
    if (p < 0.42) {
      const card = Math.floor(Math.random() * 3);
      const w = 1.55;
      const h = 1.05;
      const ox = (card - 1) * 0.42;
      const oy = (card - 1) * -0.26;
      z = (card - 1) * 0.62;
      const side = Math.random() * 4;
      if (side < 1) {
        x = -w / 2 + w * Math.random();
        y = -h / 2;
      } else if (side < 2) {
        x = w / 2;
        y = -h / 2 + h * Math.random();
      } else if (side < 3) {
        x = w / 2 - w * Math.random();
        y = h / 2;
      } else {
        x = -w / 2;
        y = h / 2 - h * Math.random();
      }
      x += ox;
      y += oy;
    } else if (p < 0.72) {
      const t = Math.random();
      const b0 = (1 - t) * (1 - t);
      const b1 = 2 * (1 - t) * t;
      const b2 = t * t;
      x = b0 * p0[0] + b1 * p1[0] + b2 * p2[0];
      y = b0 * p0[1] + b1 * p1[1] + b2 * p2[1];
      z = p0[2];
    } else if (p < 0.82) {
      const t = Math.random();
      const a = Math.random() < 0.5 ? p0 : p1;
      const b = Math.random() < 0.5 ? p1 : p2;
      x = a[0] + (b[0] - a[0]) * t;
      y = a[1] + (b[1] - a[1]) * t;
      z = p0[2];
    } else {
      const rad = [0.45, 0.85, 1.25][Math.floor(Math.random() * 3)];
      const theta = Math.random() * Math.PI * 2;
      x = -0.35 + Math.cos(theta) * rad;
      y = 0.35 + Math.sin(theta) * rad;
      z = -0.75;
    }
    out[i * 3] = x + jitter(0.02);
    out[i * 3 + 1] = y + jitter(0.02);
    out[i * 3 + 2] = z + jitter(0.02);
  }
  return out;
}

const SHAPE_CACHE: Partial<Record<DomainShape, Float32Array>> = {};

function getShapePositions(shape: DomainShape): Float32Array {
  if (!SHAPE_CACHE[shape]) {
    const builders: Record<DomainShape, () => Float32Array> = {
      knot: buildKnot,
      network: buildNetwork,
      slab: buildSlab,
      gem: buildGem,
      canvas: buildCanvas,
    };
    SHAPE_CACHE[shape] = builders[shape]();
  }
  return SHAPE_CACHE[shape]!;
}

export function DomainCanvas({
  shape,
  className = '',
}: {
  shape: DomainShape;
  className?: string;
}) {
  const hostRef = useRef<
    (HTMLDivElement & { __renderOnce?: () => void; __setActive?: (v: boolean) => void }) | null
  >(null);
  const targetRef = useRef<Float32Array>(getShapePositions(shape));
  const { containerRef, active } = useViewportActive('150px');
  const reduced = usePrefersReducedMotion();

  const setRefs = (el: HTMLDivElement | null) => {
    hostRef.current = el;
    containerRef.current = el;
  };

  useEffect(() => {
    targetRef.current = getShapePositions(shape);
    hostRef.current?.__renderOnce?.();
  }, [shape]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 2));
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);

    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(targetRef.current);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const cStart = new THREE.Color(0xd9c8ff);
    const cMid = new THREE.Color(0xa67dff);
    const cEnd = new THREE.Color(0x6b86ff);
    const tmp = new THREE.Color();

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const t = i / PARTICLE_COUNT;
      if (t < 0.5) tmp.copy(cStart).lerp(cMid, t * 2);
      else tmp.copy(cMid).lerp(cEnd, (t - 0.5) * 2);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = createParticleMaterial({
      size: 9.5,
      vertexColors: true,
      twinkle: 0.2,
      opacity: 0.95,
    });
    attachRandomPhases(geometry, PARTICLE_COUNT);

    const cloud = new THREE.Points(geometry, material);
    scene.add(cloud);

    const speeds = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      speeds[i] = 0.035 + Math.random() * 0.075;
    }

    const orbit = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      orbit.tx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      orbit.ty = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };
    container.addEventListener('pointermove', onPointerMove, { passive: true });

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const minW = 4.9;
      let targetH = 4.9;
      let dist = targetH / (2 * halfFov);
      const visW = dist * 2 * halfFov * camera.aspect;
      if (visW < minW) {
        targetH = minW / camera.aspect;
        dist = targetH / (2 * halfFov);
      }
      camera.position.z = dist;
      camera.updateProjectionMatrix();
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let elapsed = 0;
    let rafId = 0;
    let isActive = true;

    const renderFrame = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;

      const target = targetRef.current;
      const arr = geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < PARTICLE_COUNT * 3; i += 3) {
        const sp = speeds[i / 3];
        arr[i] += (target[i] - arr[i]) * sp;
        arr[i + 1] += (target[i + 1] - arr[i + 1]) * sp;
        arr[i + 2] += (target[i + 2] - arr[i + 2]) * sp;
      }
      geometry.attributes.position.needsUpdate = true;

      orbit.x += (orbit.tx - orbit.x) * 0.06;
      orbit.y += (orbit.ty - orbit.y) * 0.06;

      material.uniforms.uTime.value = elapsed;
      cloud.rotation.y = elapsed * 0.22 + orbit.x * 0.45;
      cloud.rotation.x = 0.18 + orbit.y * 0.25 + Math.sin(elapsed * 0.4) * 0.05;

      renderer.render(scene, camera);
    };

    // Touch devices: ~30 fps. The particle morph is slow enough that the
    // reduced cadence is not perceptible, and it halves GPU cost.
    const minFrameMs = coarse ? 1000 / 30 : 0;
    let lastFrameAt = 0;

    const loop = (now = 0) => {
      rafId = 0;
      if (!isActive || document.hidden) return;
      if (minFrameMs && now - lastFrameAt < minFrameMs) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      lastFrameAt = now;
      renderFrame();
      rafId = requestAnimationFrame(loop);
    };
    const startLoop = () => {
      if (!reduced && isActive && !document.hidden && rafId === 0) {
        rafId = requestAnimationFrame(loop);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (reduced) {
      positions.set(targetRef.current);
      geometry.attributes.position.needsUpdate = true;
      renderFrame();
      container.__renderOnce = () => {
        positions.set(targetRef.current);
        geometry.attributes.position.needsUpdate = true;
        renderFrame();
      };
    } else {
      startLoop();
    }

    container.__setActive = (val: boolean) => {
      isActive = val;
      if (val) startLoop();
      else {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      delete container.__setActive;
      delete container.__renderOnce;
      ro.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, [reduced]);

  useEffect(() => {
    hostRef.current?.__setActive?.(active);
  }, [active]);

  return <div ref={setRefs} className={className} aria-hidden="true" />;
}
