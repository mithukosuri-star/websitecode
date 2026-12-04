import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Html } from '@react-three/drei';
import * as THREE from 'three';
import { getInitials } from '../../lib/utils';
import {
  computeLiveNodePosition,
  shortMemberLabel,
  type SpatialNode3D,
  type Vec3Tuple,
} from './constellationMath';
import { createNodeAuraMaterial } from './shaders';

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
  const { node, color, accentColor, nodeScale, tierOrder, isActiveMember, isHub } = spatialNode;

  const groupRef = useRef<THREE.Group | null>(null);
  const orbRef = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial> | null>(null);
  const ringRef = useRef<THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null>(null);
  const auraMeshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null>(null);
  const livePosRef = useRef<Vec3Tuple>([...spatialNode.position]);
  const entranceRef = useRef(reduced ? 1 : 0);
  const scaleCurrentRef = useRef(reduced ? 1 : 0.01);

  const auraMaterial = useMemo(
    () =>
      createNodeAuraMaterial({
        color,
        accent: accentColor,
        reduced,
      }),
    [color, accentColor, reduced]
  );

  const coreMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#130d24'),
        emissive: new THREE.Color(color),
        emissiveIntensity: isHub ? 0.85 : 0.55,
        metalness: 0.75,
        roughness: 0.22,
        clearcoat: 0.9,
        clearcoatRoughness: 0.15,
        transparent: true,
        opacity: 0.95,
      }),
    [color, isHub]
  );

  const ringMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(isActiveMember ? '#3ecf8e' : color),
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [color, isActiveMember]
  );

  useEffect(() => {
    return () => {
      auraMaterial.dispose();
      coreMaterial.dispose();
      ringMaterial.dispose();
    };
  }, [auraMaterial, coreMaterial, ringMaterial]);

  // Determine visual prominence state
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

    // Pause micro-floating while directly hovered so clicking feels rock-solid
    const live = computeLiveNodePosition(
      spatialNode,
      elapsed,
      reduced || isHovered,
      livePosRef.current
    );

    if (groupRef.current) {
      groupRef.current.position.lerp(
        tempVec.set(live[0], live[1], live[2]),
        isHovered ? 0.12 : 0.22
      );

      const targetMul = isSelected
        ? 1.26
        : isHovered
          ? 1.18
          : isPeer
            ? 1.05
            : isDimmed
              ? 0.82
              : 1.0;

      const desiredScale = Math.max(0.001, easedEntrance * targetMul);
      scaleCurrentRef.current += (desiredScale - scaleCurrentRef.current) * Math.min(1, dt * 9);
      groupRef.current.scale.setScalar(scaleCurrentRef.current);
    }

    if (ringRef.current && !reduced) {
      ringRef.current.rotation.z += dt * (isHighlighted ? 1.4 : 0.42);
      ringRef.current.rotation.x = Math.PI * 0.36 + Math.sin(elapsed * 0.7 + spatialNode.phase) * 0.15;
    }

    // Update shader & material uniforms smoothly via mesh refs
    const auraMat = auraMeshRef.current?.material;
    if (auraMat) {
      auraMat.uniforms.uTime.value = elapsed;
      const targetAura = isSelected
        ? 0.98
        : isHovered
          ? 0.88
          : isPeer
            ? 0.62
            : isDimmed
              ? 0.12
              : 0.38;
      auraMat.uniforms.uStrength.value +=
        (targetAura - auraMat.uniforms.uStrength.value) * Math.min(1, dt * 8);
      const targetSel = isHighlighted ? 1 : isPeer ? 0.45 : 0;
      auraMat.uniforms.uSelected.value +=
        (targetSel - auraMat.uniforms.uSelected.value) * Math.min(1, dt * 8);
    }

    const coreMat = orbRef.current?.material;
    if (coreMat) {
      const targetEmissive = isSelected
        ? 1.25
        : isHovered
          ? 1.05
          : isPeer
            ? 0.75
            : isDimmed
              ? 0.18
              : 0.52;
      coreMat.emissiveIntensity +=
        (targetEmissive - coreMat.emissiveIntensity) * Math.min(1, dt * 8);
      coreMat.opacity = isDimmed ? 0.35 : 0.95;
    }

    const ringMat = ringRef.current?.material;
    if (ringMat) {
      ringMat.opacity = isHighlighted ? 0.85 : isPeer ? 0.55 : isDimmed ? 0.08 : 0.28;
    }
  });

  const hasValidPhoto = Boolean(node.photoUrl) && !failedPhotos.has(node.photoUrl!);
  const label = shortMemberLabel(node);

  return (
    <group ref={groupRef} position={spatialNode.position}>
      {/* Interactive 3D core sphere */}
      <mesh
        ref={orbRef}
        geometry={sharedSphereGeo}
        material={coreMaterial}
        scale={nodeScale}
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

      {/* Equatorial 3D orbital ring */}
      <mesh
        ref={ringRef}
        geometry={sharedRingGeo}
        material={ringMaterial}
        scale={nodeScale * 1.65}
        rotation={[Math.PI * 0.36, 0.2, 0]}
      />

      {/* Camera-facing custom GLSL aura & rotating telemetry reticle */}
      <Billboard follow>
        <mesh
          ref={auraMeshRef}
          geometry={sharedAuraGeo}
          material={auraMaterial}
          scale={nodeScale * (isSelected ? 5.2 : 4.3)}
        />
      </Billboard>

      {/* Crisp floating glassmorphic avatar medallion & callsign */}
      <Html
        center
        zIndexRange={isSelected ? [30, 20] : isHovered ? [28, 18] : [16, 0]}
        style={{
          pointerEvents: 'auto',
          transition: 'opacity 260ms ease, transform 260ms cubic-bezier(0.16,1,0.3,1)',
          opacity: isDimmed ? 0.22 : 1,
          transform: `scale(${isSelected ? 1.12 : isHovered ? 1.08 : isDimmed ? 0.88 : 1})`,
        }}
      >
        <button
          type="button"
          data-cursor="true"
          aria-label={`${node.name} — ${node.role}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(node.id);
          }}
          onMouseEnter={() => onHoverChange(node.id)}
          onMouseLeave={() => onHoverChange(null)}
          onFocus={() => onHoverChange(node.id)}
          onBlur={() => onHoverChange(null)}
          className="group/node relative flex cursor-pointer flex-col items-center select-none focus:outline-none"
        >
          {/* Avatar Jewel */}
          <div
            style={{
              borderColor: isSelected
                ? '#ffffff'
                : isHovered || isPeer
                  ? color
                  : `${color}88`,
              boxShadow: isSelected
                ? `0 0 0 2px ${color}66, 0 0 26px ${color}aa, 0 8px 20px rgba(0,0,0,0.75)`
                : isHovered
                  ? `0 0 20px ${color}88, 0 6px 16px rgba(0,0,0,0.7)`
                  : isPeer
                    ? `0 0 14px rgba(62,207,142,0.45), 0 4px 12px rgba(0,0,0,0.6)`
                    : '0 4px 14px rgba(0,0,0,0.65)',
            }}
            className={`relative flex items-center justify-center overflow-hidden rounded-full border-[1.5px] bg-[#0e091c]/95 backdrop-blur-md transition-all duration-300 ${
              isHub ? 'size-12 sm:size-13' : 'size-9 sm:size-10'
            }`}
          >
            {hasValidPhoto ? (
              <img
                src={node.photoUrl!}
                alt={node.name}
                draggable={false}
                onError={() => onPhotoError(node.photoUrl!)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span
                style={{
                  background: `radial-gradient(circle at 30% 25%, ${color}55, rgba(10,7,18,0.96))`,
                }}
                className="flex h-full w-full items-center justify-center font-display text-[11px] font-semibold tracking-tight text-white"
              >
                {getInitials(node.name)}
              </span>
            )}

            {/* Subtle inner rim gloss */}
            <span className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/15" />
          </div>

          {/* Active Emerald Status Beacon / Division Indicator */}
          <span
            title={isActiveMember ? 'Active Member' : 'Club Division'}
            style={{
              backgroundColor: isActiveMember ? '#3ecf8e' : '#38bdf8',
              boxShadow: isActiveMember
                ? '0 0 8px rgba(62, 207, 142, 0.9)'
                : '0 0 8px rgba(56, 189, 248, 0.85)',
            }}
            className="pointer-events-none absolute right-0.5 bottom-5 size-2.5 rounded-full border border-[#07060b]"
          />

          {/* Floating Callsign + Contextual Role Micro-Tag */}
          <div className="mt-1.5 flex flex-col items-center">
            <span
              className={`rounded-full px-2 py-0.5 font-mono-tech text-[9.5px] leading-none tracking-[0.14em] whitespace-nowrap transition-colors ${
                isSelected
                  ? 'border border-violet/60 bg-[#0d081c]/95 font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.75)]'
                  : isHovered || isPeer
                    ? 'border border-white/15 bg-[#0b0716]/90 text-white'
                    : 'bg-[#07060b]/70 text-white/75'
              }`}
            >
              {label}
            </span>

            {(isSelected || isHovered) && (
              <span className="mt-1 max-w-[150px] truncate rounded-full border border-emerald-400/35 bg-[#07060b]/95 px-2 py-0.5 font-mono-tech text-[8px] tracking-[0.18em] text-emerald-300 uppercase shadow-[0_6px_16px_rgba(0,0,0,0.8)]">
                {node.role}
              </span>
            )}
          </div>
        </button>
      </Html>
    </group>
  );
}

const tempVec = new THREE.Vector3();
