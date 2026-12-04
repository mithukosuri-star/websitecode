import { useEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr } from '@react-three/drei';
import * as THREE from 'three';
import {
  matchesConstellationFilter,
  type ConstellationEdge3D,
  type OrbitalRingSpec,
  type SpatialNode3D,
} from './constellationMath';
import { SpaceEnvironment3D } from './SpaceEnvironment3D';
import { ConstellationEdges3D } from './ConstellationEdges3D';
import { MemberNode3D } from './MemberNode3D';
import { CameraRig3D, type CameraFocusRequest } from './CameraRig3D';

export interface ConstellationScene3DProps {
  spatialNodes: SpatialNode3D[];
  edges: ConstellationEdge3D[];
  orbitalRings: OrbitalRingSpec[];
  selectedId: string | null;
  hoveredId: string | null;
  activeFilter: string;
  hasSelectionFocus: boolean;
  focusRequest: CameraFocusRequest;
  autoOrbit: boolean;
  isMobile: boolean;
  reduced: boolean;
  isViewportActive: boolean;
  failedPhotos: Set<string>;
  onPhotoError: (url: string) => void;
  onSelectNode: (id: string) => void;
  onHoverNode: (id: string | null) => void;
  onClearFocus: () => void;
}

function ConstellationWorld({
  spatialNodes,
  edges,
  orbitalRings,
  selectedId,
  hoveredId,
  activeFilter,
  hasSelectionFocus,
  focusRequest,
  autoOrbit,
  isMobile,
  reduced,
  failedPhotos,
  onPhotoError,
  onSelectNode,
  onHoverNode,
  pointerRef,
}: Omit<ConstellationScene3DProps, 'isViewportActive' | 'onClearFocus'> & {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const clusterRef = useRef<THREE.Group | null>(null);

  // Shared geometries across all member nodes for minimal GPU memory & draw overhead
  const sharedSphereGeo = useMemo(
    () => new THREE.SphereGeometry(1, isMobile ? 28 : 40, isMobile ? 22 : 32),
    [isMobile]
  );
  const sharedRingGeo = useMemo(
    () => new THREE.TorusGeometry(1, 0.036, 10, isMobile ? 44 : 64),
    [isMobile]
  );
  const sharedAuraGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  useEffect(() => {
    return () => {
      sharedSphereGeo.dispose();
      sharedRingGeo.dispose();
      sharedAuraGeo.dispose();
    };
  }, [sharedSphereGeo, sharedRingGeo, sharedAuraGeo]);

  const selectedConnections = useMemo(() => {
    if (!selectedId) return new Set<string>();
    const found = spatialNodes.find((s) => s.node.id === selectedId);
    return new Set(found?.node.connectTo ?? []);
  }, [spatialNodes, selectedId]);

  const hoveredConnections = useMemo(() => {
    if (!hoveredId) return new Set<string>();
    const found = spatialNodes.find((s) => s.node.id === hoveredId);
    return new Set(found?.node.connectTo ?? []);
  }, [spatialNodes, hoveredId]);

  return (
    <>
      <CameraRig3D
        spatialNodes={spatialNodes}
        focusRequest={focusRequest}
        autoOrbit={autoOrbit}
        isHovered={hoveredId !== null}
        reduced={reduced}
        clusterRef={clusterRef}
        pointerRef={pointerRef}
      />

      <SpaceEnvironment3D
        orbitalRings={orbitalRings}
        activeFilter={activeFilter}
        isMobile={isMobile}
        reduced={reduced}
        pointerRef={pointerRef}
      />

      <group ref={clusterRef}>
        <ConstellationEdges3D
          edges={edges}
          spatialNodes={spatialNodes}
          selectedId={hasSelectionFocus ? selectedId : null}
          hoveredId={hoveredId}
          activeFilter={activeFilter}
          hasSelectionFocus={hasSelectionFocus}
          reduced={reduced}
        />

        {spatialNodes.map((sNode) => {
          const id = sNode.node.id;
          const isSel = hasSelectionFocus && selectedId === id;
          const isConnSel = hasSelectionFocus && selectedConnections.has(id);
          const isHov = hoveredId === id;
          const isConnHov = hoveredConnections.has(id);
          const inFilter = matchesConstellationFilter(sNode.node, activeFilter);

          return (
            <MemberNode3D
              key={id}
              spatialNode={sNode}
              isSelected={isSel}
              isConnectedToSelected={isConnSel}
              isHovered={isHov}
              isConnectedToHovered={isConnHov}
              hasSelectionFocus={hasSelectionFocus || hoveredId !== null}
              matchesFilter={inFilter}
              failedPhotos={failedPhotos}
              onPhotoError={onPhotoError}
              onSelect={onSelectNode}
              onHoverChange={onHoverNode}
              reduced={reduced}
              sharedSphereGeo={sharedSphereGeo}
              sharedRingGeo={sharedRingGeo}
              sharedAuraGeo={sharedAuraGeo}
            />
          );
        })}
      </group>
    </>
  );
}

export default function ConstellationScene3D(props: ConstellationScene3DProps) {
  const pointerRef = useRef({ x: 0, y: 0 });
  const wrapRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={wrapRef}
      onPointerMove={(e) => {
        const el = wrapRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerRef.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      className="relative h-full w-full cursor-grab active:cursor-grabbing"
    >
      <Canvas
        dpr={props.isMobile ? [1, 1.35] : [1, 1.75]}
        frameloop={props.isViewportActive ? 'always' : 'demand'}
        camera={{ fov: 42, near: 0.1, far: 90, position: [0, 2.1, 16.2] }}
        gl={{
          antialias: !props.isMobile,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onPointerMissed={() => {
          props.onClearFocus();
        }}
      >
        <AdaptiveDpr pixelated={false} />
        <ConstellationWorld {...props} pointerRef={pointerRef} />
      </Canvas>
    </div>
  );
}
