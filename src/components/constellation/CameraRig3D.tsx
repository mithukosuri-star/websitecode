import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { SpatialNode3D } from './constellationMath';

export interface CameraFocusRequest {
  mode: 'overview' | 'node' | 'group';
  nodeId?: string | null;
  group?: string;
  nonce: number;
}

interface CameraRig3DProps {
  spatialNodes: SpatialNode3D[];
  focusRequest: CameraFocusRequest;
  autoOrbit: boolean;
  isHovered: boolean;
  reduced: boolean;
  clusterRef: MutableRefObject<THREE.Group | null>;
  pointerRef: MutableRefObject<{ x: number; y: number }>;
}

export function CameraRig3D({
  spatialNodes,
  focusRequest,
  autoOrbit,
  isHovered,
  reduced,
  clusterRef,
  pointerRef,
}: CameraRig3DProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();

  const isAnimatingRef = useRef(false);
  const desiredCamPos = useRef(new THREE.Vector3(0, 2.1, 16.5));
  const desiredTarget = useRef(new THREE.Vector3(0, 0, 0));
  const didIntroRef = useRef(false);

  const defaultDist = useMemo(() => {
    const aspect = (size.width || 1) / (size.height || 1);
    if (aspect < 0.72) return 21.5;
    if (aspect < 1.05) return 18.8;
    return 16.2;
  }, [size.width, size.height]);

  // Initial cinematic camera reveal
  useEffect(() => {
    if (didIntroRef.current) return;
    didIntroRef.current = true;

    desiredTarget.current.set(0, 0, 0);
    desiredCamPos.current.set(0, 2.1, defaultDist);

    if (reduced) {
      camera.position.copy(desiredCamPos.current);
      camera.lookAt(0, 0, 0);
      isAnimatingRef.current = false;
    } else {
      camera.position.set(-2.4, 8.6, defaultDist + 9.5);
      camera.lookAt(0, 0, 0);
      isAnimatingRef.current = true;
    }
  }, [camera, defaultDist, reduced]);

  // Respond to focus, search, domain filter, or reset transitions
  useEffect(() => {
    if (focusRequest.nonce === 0) return;

    if (focusRequest.mode === 'overview') {
      desiredTarget.current.set(0, 0, 0);
      desiredCamPos.current.set(0, 2.1, defaultDist);
      if (reduced) {
        camera.position.copy(desiredCamPos.current);
        controlsRef.current?.target.copy(desiredTarget.current);
        controlsRef.current?.update();
        isAnimatingRef.current = false;
      } else {
        isAnimatingRef.current = true;
      }
      return;
    }

    if (focusRequest.mode === 'node' && focusRequest.nodeId) {
      const match = spatialNodes.find((s) => s.node.id === focusRequest.nodeId);
      if (!match) return;
      const [nx, ny, nz] = match.position;
      desiredTarget.current.set(nx, ny, nz);

      // Frame from an intelligent outward vantage so node & neighbors are clearly visible
      const horizLen = Math.hypot(nx, nz);
      let dirX = 0;
      let dirZ = 1;
      if (horizLen > 0.35) {
        dirX = nx / horizLen;
        dirZ = nz / horizLen;
      } else {
        dirX = 0.16;
        dirZ = 0.98;
      }

      const focusDist = match.isHub ? 8.2 : 7.2;
      desiredCamPos.current.set(
        nx + dirX * focusDist,
        ny + 1.45,
        nz + dirZ * focusDist
      );

      if (reduced) {
        camera.position.copy(desiredCamPos.current);
        controlsRef.current?.target.copy(desiredTarget.current);
        controlsRef.current?.update();
        isAnimatingRef.current = false;
      } else {
        isAnimatingRef.current = true;
      }
      return;
    }

    if (focusRequest.mode === 'group' && focusRequest.group) {
      if (focusRequest.group === 'All') {
        desiredTarget.current.set(0, 0, 0);
        desiredCamPos.current.set(0, 2.1, defaultDist);
      } else {
        const subset = spatialNodes.filter((s) => s.node.group === focusRequest.group);
        if (subset.length > 0) {
          let cx = 0;
          let cy = 0;
          let cz = 0;
          for (const s of subset) {
            cx += s.position[0];
            cy += s.position[1];
            cz += s.position[2];
          }
          cx /= subset.length;
          cy /= subset.length;
          cz /= subset.length;
          desiredTarget.current.set(cx * 0.45, cy * 0.75, cz * 0.45);
          desiredCamPos.current.set(cx * 0.35, cy + 2.6, defaultDist * 0.92);
        }
      }
      if (reduced) {
        camera.position.copy(desiredCamPos.current);
        controlsRef.current?.target.copy(desiredTarget.current);
        controlsRef.current?.update();
        isAnimatingRef.current = false;
      } else {
        isAnimatingRef.current = true;
      }
    }
  }, [focusRequest, spatialNodes, defaultDist, camera, reduced]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const controls = controlsRef.current;

    if (isAnimatingRef.current && controls) {
      const alpha = 1 - Math.exp(-dt * 4.2);
      camera.position.lerp(desiredCamPos.current, alpha);
      controls.target.lerp(desiredTarget.current, alpha);

      if (
        camera.position.distanceTo(desiredCamPos.current) < 0.04 &&
        controls.target.distanceTo(desiredTarget.current) < 0.03
      ) {
        isAnimatingRef.current = false;
      }
    }

    // Keep pan target within universe bounds
    if (controls) {
      if (controls.target.length() > 11.5) {
        controls.target.setLength(11.5);
      }
      controls.autoRotate = autoOrbit && !reduced && !isHovered && !isAnimatingRef.current;
    }

    // Subtle mouse-controlled parallax on the 3D constellation cluster
    if (clusterRef.current && !reduced) {
      const targetRotY = pointerRef.current.x * 0.11;
      const targetRotX = -pointerRef.current.y * 0.075;
      clusterRef.current.rotation.y +=
        (targetRotY - clusterRef.current.rotation.y) * Math.min(1, dt * 3.8);
      clusterRef.current.rotation.x +=
        (targetRotX - clusterRef.current.rotation.x) * Math.min(1, dt * 3.8);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.058}
      rotateSpeed={0.72}
      zoomSpeed={0.85}
      panSpeed={0.55}
      enablePan
      minDistance={4.2}
      maxDistance={26}
      minPolarAngle={Math.PI * 0.12}
      maxPolarAngle={Math.PI * 0.88}
      autoRotate={autoOrbit && !reduced && !isHovered}
      autoRotateSpeed={0.36}
      onStart={() => {
        isAnimatingRef.current = false;
      }}
    />
  );
}
