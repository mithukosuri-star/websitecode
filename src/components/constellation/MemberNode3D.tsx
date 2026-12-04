import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  computeLiveNodePosition,
  shortMemberLabel,
  type SpatialNode3D,
  type Vec3Tuple,
} from './constellationMath';
import { createMemberPlanetTexture } from './planetTexture';
import { createNodeAuraMaterial, createPlanetPortraitMaterial } from './shaders';

interface MemberNode3DProps {
  spatialNode: SpatialNode3D;
  isSelected: boolean;
  isConnectedToSelected: boolean;
  isHovered: boolean;
  isConnectedToHovered: boolean;
  hasSelectionFocus: boolean;
  matchesFilter: boolean;
  failedPhotos: Set<string>;
  onPhotoError: (url: string) => void;
  onSelect: (id: string) => void;
  onHoverChange: (id: string | null) => void;
  reduced: boolean;
  sharedSphereGeo: THREE.SphereGeometry;
  sharedRingGeo: THREE.TorusGeometry;
  sharedAuraGeo: THREE.PlaneGeometry;
}

export function MemberNode3D({
  spatialNode,
  isSelected,
  isConnectedToSelected,
  isHovered,
  isConnectedToHovered,
  hasSelectionFocus,
  matchesFilter,
  failedPhotos,
  onPhotoError,
  onSelect,
  onHoverChange,
  reduced,
  sharedSphereGeo,
  sharedRingGeo,
  sharedAuraGeo,
}: MemberNode3DProps) {
  const { node, color, accentColor, nodeScale, tierOrder, isActiveMember } = spatialNode;

  const groupRef = useRef<THREE.Group | null>(null);
  const planetRef = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> | null>(null);
  const ringPivotRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null>(null);
  const moonRef = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null>(null);
  const auraMeshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null>(null);

  const livePosRef = useRef<Vec3Tuple>([...spatialNode.position]);
  const entranceRef = useRef(reduced ? 1 : 0);
  const scaleCurrentRef = useRef(reduced ? 1 : 0.01);

  const photoFailed = Boolean(node.photoUrl && failedPhotos.has(node.photoUrl));

  // Member photo (or stylized planetary monogram) baked directly into the 3D planet texture
  const planetTextureAsset = useMemo(
    () =>
      createMemberPlanetTexture({
        name: node.name,
        photoUrl: node.photoUrl,
        color,
        failed: photoFailed,
        onError: onPhotoError,
      }),
    [node.name, node.photoUrl, color, photoFailed, onPhotoError]
  );

  const planetMaterial = useMemo(
    () =>
      createPlanetPortraitMaterial({
        map: planetTextureAsset.texture,
        rimColor: color,
        accentColor: isActiveMember ? '#3ecf8e' : accentColor,
      }),
    [planetTextureAsset.texture, color, accentColor, isActiveMember]
  );

  const auraMaterial = useMemo(
    () =>
      createNodeAuraMaterial({
        color,
        accent: isActiveMember ? '#3ecf8e' : accentColor,
        reduced,
      }),
    [color, accentColor, isActiveMember, reduced]
  );

  const ringMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(isActiveMember ? '#3ecf8e' : color),
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [color, isActiveMember]
  );

  const moonMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(isActiveMember ? '#3ecf8e' : '#38bdf8'),
        transparent: true,
        opacity: 0.95,
      }),
    [isActiveMember]
  );

  const hitMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      planetTextureAsset.dispose();
      planetMaterial.dispose();
      auraMaterial.dispose();
      ringMaterial.dispose();
      moonMaterial.dispose();
      hitMaterial.dispose();
    };
  }, [
    planetTextureAsset,
    planetMaterial,
    auraMaterial,
    ringMaterial,
    moonMaterial,
    hitMaterial,
  ]);

  // Keep pointer cursor responsive when hovering 3D planets
  useEffect(() => {
    if (!isHovered) return;
    const prev = document.body.style.cursor;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = prev;
    };
  }, [isHovered]);

  const isHighlighted = isSelected || isHovered;
  const isPeer = isConnectedToSelected || isConnectedToHovered;
  const isDimmed =
    !matchesFilter || (hasSelectionFocus && !isSelected && !isPeer && !isHovered);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;

    // Staggered entrance reveal by orbital tier
    if (!reduced && entranceRef.current < 1) {
      const delay = 0.12 + tierOrder * 0.11;
      if (elapsed > delay) {
        entranceRef.current = Math.min(1, entranceRef.current + dt * 2.1);
      }
    } else {
      entranceRef.current = 1;
    }

    const easedEntrance = 1 - Math.pow(1 - entranceRef.current, 3);

    // Pause micro-floating while hovered so clicking the 3D planet feels rock-solid
    const live = computeLiveNodePosition(
      spatialNode,
      elapsed,
      reduced || isHovered,
      livePosRef.current
    );

    if (groupRef.current) {
      groupRef.current.position.lerp(
        tempVec.set(live[0], live[1], live[2]),
        isHovered ? 0.14 : 0.22
      );

      const targetMul = isSelected
        ? 1.24
        : isHovered
          ? 1.16
          : isPeer
            ? 1.05
            : isDimmed
              ? 0.82
              : 1.0;

      const desiredScale = Math.max(0.001, easedEntrance * targetMul);
      scaleCurrentRef.current += (desiredScale - scaleCurrentRef.current) * Math.min(1, dt * 9);
      groupRef.current.scale.setScalar(scaleCurrentRef.current);
    }

    // Orbit the 3D active-status moonlet flush along the XY torus ring plane
    if (ringPivotRef.current && !reduced) {
      ringPivotRef.current.rotation.z =
        elapsed * (isHighlighted ? 1.35 : 0.52) + spatialNode.phase;
    }

    // Update 3D portrait planet uniforms via mesh ref
    const pMat = planetRef.current?.material;
    if (pMat) {
      const targetHi = isSelected ? 1.0 : isHovered ? 0.85 : isPeer ? 0.45 : 0.0;
      const targetDim = isDimmed ? 1.0 : 0.0;
      const targetOp = isDimmed ? 0.28 : 1.0;
      pMat.uniforms.uHighlight.value +=
        (targetHi - pMat.uniforms.uHighlight.value) * Math.min(1, dt * 8);
      pMat.uniforms.uDim.value +=
        (targetDim - pMat.uniforms.uDim.value) * Math.min(1, dt * 8);
      pMat.uniforms.uOpacity.value +=
        (targetOp - pMat.uniforms.uOpacity.value) * Math.min(1, dt * 8);
    }

    // Update holographic aura reticle behind planet
    const auraMat = auraMeshRef.current?.material;
    if (auraMat) {
      auraMat.uniforms.uTime.value = elapsed;
      const targetAura = isSelected
        ? 0.96
        : isHovered
          ? 0.84
          : isPeer
            ? 0.54
            : isDimmed
              ? 0.08
              : 0.32;
      auraMat.uniforms.uStrength.value +=
        (targetAura - auraMat.uniforms.uStrength.value) * Math.min(1, dt * 8);
      const targetSel = isHighlighted ? 1 : isPeer ? 0.42 : 0;
      auraMat.uniforms.uSelected.value +=
        (targetSel - auraMat.uniforms.uSelected.value) * Math.min(1, dt * 8);
    }

    const ringMat = ringRef.current?.material;
    if (ringMat) {
      ringMat.opacity = isHighlighted ? 0.82 : isPeer ? 0.52 : isDimmed ? 0.07 : 0.3;
    }

    const mMat = moonRef.current?.material;
    if (mMat) {
      mMat.opacity = isDimmed ? 0.16 : 0.95;
    }
  });

  const label = shortMemberLabel(node);
  const orbitRingRadius = nodeScale * 1.44;

  return (
    <group ref={groupRef} position={spatialNode.position}>
      {/* Generous invisible 3D raycast sphere for effortless planet hover & click */}
      <mesh
        geometry={sharedSphereGeo}
        material={hitMaterial}
        scale={nodeScale * 1.32}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(node.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverChange(node.id);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverChange(null);
        }}
      />

      {/* 3D Planet Sphere — Member Portrait Stored Directly Inside the Planet */}
      <mesh
        ref={planetRef}
        geometry={sharedSphereGeo}
        material={planetMaterial}
        scale={nodeScale}
      />

      {/* Tilted 3D Planetary Ring + Orbiting Active Status Moonlet */}
      <group rotation={[Math.PI * 0.38, 0.18, -0.22]}>
        <mesh
          ref={ringRef}
          geometry={sharedRingGeo}
          material={ringMaterial}
          scale={orbitRingRadius}
        />
        <group ref={ringPivotRef}>
          <mesh
            ref={moonRef}
            geometry={sharedSphereGeo}
            material={moonMaterial}
            position={[orbitRingRadius, 0, 0]}
            scale={nodeScale * 0.13}
          />
        </group>
      </group>

      {/* Camera-facing volumetric halo & rotating reticle behind the 3D planet */}
      <Billboard follow>
        <mesh
          ref={auraMeshRef}
          geometry={sharedAuraGeo}
          material={auraMaterial}
          position={[0, 0, -nodeScale * 0.2]}
          scale={nodeScale * (isSelected ? 3.9 : 3.2)}
        />
      </Billboard>

      {/* Minimal callsign caption anchored beneath the planet's south pole (no separate picture) */}
      <Html
        position={[0, -nodeScale * 1.48, 0]}
        center
        zIndexRange={isSelected ? [26, 18] : isHovered ? [24, 16] : [12, 0]}
        style={{
          pointerEvents: 'none',
          transition: 'opacity 240ms ease',
          opacity: isDimmed ? 0.2 : 1,
        }}
      >
        <div className="flex flex-col items-center select-none">
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[9.5px] leading-none tracking-[0.14em] whitespace-nowrap transition-colors ${
              isSelected
                ? 'border border-violet/65 bg-[#0d081c]/95 font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.8)]'
                : isHovered || isPeer
                  ? 'border border-white/18 bg-[#0b0716]/90 text-white'
                  : 'bg-[#07060b]/75 text-white/75'
            }`}
          >
            {label}
          </span>

          {(isSelected || isHovered) && (
            <span className="mt-1 max-w-[155px] truncate rounded-full border border-emerald-400/35 bg-[#07060b]/95 px-2 py-0.5 font-mono-tech text-[8px] tracking-[0.18em] text-emerald-300 uppercase shadow-[0_6px_16px_rgba(0,0,0,0.85)]">
              {node.role}
            </span>
          )}
        </div>
      </Html>
    </group>
  );
}

const tempVec = new THREE.Vector3();
