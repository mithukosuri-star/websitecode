import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitalRingSpec } from './constellationMath';
import { createNebulaMaterial, createStarfieldMaterial } from './shaders';

interface SpaceEnvironment3DProps {
  orbitalRings: OrbitalRingSpec[];
  activeFilter: string;
  isMobile: boolean;
  reduced: boolean;
  pointerRef: MutableRefObject<{ x: number; y: number }>;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function SpaceEnvironment3D({
  orbitalRings,
  activeFilter,
  isMobile,
  reduced,
  pointerRef,
}: SpaceEnvironment3DProps) {
  const starsRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null>(null);
  const backdropRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null>(null);
  const coreNebulaRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null>(null);
  const ringLoopRefs = useRef<Array<THREE.LineLoop | null>>([]);

  const starCount = isMobile ? 420 : 1200;

  const starGeo = useMemo(() => {
    const positions = new Float32Array(starCount * 3);
    const scales = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);

    const palette = [
      new THREE.Color('#e8deff'),
      new THREE.Color('#9b6dff'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#3ecf8e'),
      new THREE.Color('#6d8dff'),
    ];

    for (let i = 0; i < starCount; i++) {
      const r1 = seededRandom(i * 3 + 1);
      const r2 = seededRandom(i * 3 + 2);
      const r3 = seededRandom(i * 3 + 3);
      const r4 = seededRandom(i * 5 + 7);

      const radius = 10.5 + r1 * 23.0;
      const theta = r2 * Math.PI * 2;
      const phi = Math.acos(2 * r3 - 1);

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.72;
      positions[i * 3 + 2] = radius * Math.cos(phi);

      scales[i] = 0.35 + Math.pow(r4, 2.2) * 0.95;
      phases[i] = seededRandom(i * 7 + 11);

      const pick =
        r4 > 0.92
          ? palette[3]
          : r4 > 0.78
            ? palette[2]
            : r4 > 0.45
              ? palette[1]
              : r4 > 0.25
                ? palette[0]
                : palette[4];

      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return g;
  }, [starCount]);

  const starMat = useMemo(
    () =>
      createStarfieldMaterial({
        pixelRatio: Math.min(
          typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
          isMobile ? 1.35 : 1.75
        ),
        baseSize: isMobile ? 3.2 : 3.9,
        reduced,
      }),
    [isMobile, reduced]
  );

  const nebulaBackdropMat = useMemo(
    () => createNebulaMaterial({ opacity: 0.34, reduced }),
    [reduced]
  );

  const nebulaCoreMat = useMemo(
    () => createNebulaMaterial({ opacity: 0.24, reduced }),
    [reduced]
  );

  const planeGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  const ringGeometries = useMemo(() => {
    return orbitalRings.map((ring) => {
      const pts: THREE.Vector3[] = [];
      const segments = 128;
      for (let s = 0; s <= segments; s++) {
        const theta = (s / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * ring.radius, 0, Math.sin(theta) * ring.radius));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({
        color: new THREE.Color(ring.color),
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      return { spec: ring, geo: g, mat: m };
    });
  }, [orbitalRings]);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      starMat.dispose();
      nebulaBackdropMat.dispose();
      nebulaCoreMat.dispose();
      planeGeo.dispose();
      ringGeometries.forEach((r) => {
        r.geo.dispose();
        r.mat.dispose();
      });
    };
  }, [starGeo, starMat, nebulaBackdropMat, nebulaCoreMat, planeGeo, ringGeometries]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;

    if (starsRef.current) {
      starsRef.current.material.uniforms.uTime.value = elapsed;
      if (!reduced) {
        starsRef.current.rotation.y = elapsed * 0.014;
      }
      const tx = -pointerRef.current.x * 0.55;
      const ty = pointerRef.current.y * 0.35;
      starsRef.current.position.x += (tx - starsRef.current.position.x) * Math.min(1, dt * 3.5);
      starsRef.current.position.y += (ty - starsRef.current.position.y) * Math.min(1, dt * 3.5);
    }

    if (backdropRef.current) {
      backdropRef.current.material.uniforms.uTime.value = elapsed;
    }
    if (coreNebulaRef.current) {
      coreNebulaRef.current.material.uniforms.uTime.value = elapsed * 1.25 + 2.4;
    }

    orbitalRings.forEach((spec, idx) => {
      const loopObj = ringLoopRefs.current[idx];
      if (!loopObj) return;
      const mat = loopObj.material as THREE.LineBasicMaterial;
      const targetOp =
        activeFilter === 'All'
          ? 0.13
          : spec.group === activeFilter
            ? 0.44
            : 0.04;
      mat.opacity += (targetOp - mat.opacity) * Math.min(1, dt * 6);
    });
  });

  return (
    <group>
      <fog attach="fog" args={['#06040d', 17, 44]} />

      {/* Ambient & volumetric accent lighting */}
      <ambientLight intensity={0.65} color="#dcd0ff" />
      <pointLight position={[0, 1.5, 2]} intensity={24} distance={18} color="#9b6dff" />
      <pointLight position={[-8, 5, 6]} intensity={16} distance={26} color="#38bdf8" />
      <pointLight position={[8, -4, -5]} intensity={14} distance={24} color="#3ecf8e" />

      {/* Volumetric cosmic nebula layers */}
      <Billboard position={[0, 0.4, -7.5]}>
        <mesh
          ref={backdropRef}
          geometry={planeGeo}
          material={nebulaBackdropMat}
          scale={[30, 22, 1]}
        />
      </Billboard>
      <Billboard position={[0, 0.25, 0]}>
        <mesh
          ref={coreNebulaRef}
          geometry={planeGeo}
          material={nebulaCoreMat}
          scale={[11.5, 11.5, 1]}
        />
      </Billboard>

      {/* Inclined 3D orbital division meridians */}
      {ringGeometries.map(({ spec, geo, mat }, idx) => (
        <group
          key={spec.group}
          position={[0, spec.baseY, 0]}
          rotation={[spec.tiltX, 0, spec.tiltZ]}
        >
          <lineLoop
            ref={(el) => {
              ringLoopRefs.current[idx] = el;
            }}
            geometry={geo}
            material={mat}
          />
        </group>
      ))}

      {/* Deep cosmic particle starfield */}
      <points ref={starsRef} geometry={starGeo} material={starMat} frustumCulled={false} />
    </group>
  );
}
