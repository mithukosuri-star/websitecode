import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  computeLiveNodePosition,
  GROUP_VISUAL_META,
  matchesConstellationFilter,
  type ConstellationEdge3D,
  type SpatialNode3D,
  type Vec3Tuple,
} from './constellationMath';
import { createConnectionPulseMaterial } from './shaders';

const SEGMENTS_PER_EDGE = 18;

interface ConstellationEdges3DProps {
  edges: ConstellationEdge3D[];
  spatialNodes: SpatialNode3D[];
  selectedId: string | null;
  hoveredId: string | null;
  activeFilter: string;
  hasSelectionFocus: boolean;
  reduced: boolean;
}

export function ConstellationEdges3D({
  edges,
  spatialNodes,
  selectedId,
  hoveredId,
  activeFilter,
  hasSelectionFocus,
  reduced,
}: ConstellationEdges3DProps) {
  const lineRef = useRef<THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial> | null>(
    null
  );
  const curEdgeIntRef = useRef<Float32Array>(new Float32Array(0));

  const nodeMap = useMemo(() => {
    const m = new Map<string, SpatialNode3D>();
    for (const s of spatialNodes) m.set(s.node.id, s);
    return m;
  }, [spatialNodes]);

  const material = useMemo(() => createConnectionPulseMaterial({ reduced }), [reduced]);

  const geo = useMemo(() => {
    const totalVerts = edges.length * SEGMENTS_PER_EDGE * 2;
    const positions = new Float32Array(totalVerts * 3);
    const progress = new Float32Array(totalVerts);
    const intensity = new Float32Array(totalVerts);
    const seeds = new Float32Array(totalVerts);
    const colors = new Float32Array(totalVerts * 3);

    const colFrom = new THREE.Color();
    const colTo = new THREE.Color();
    const colMix = new THREE.Color();

    edges.forEach((edge, eIdx) => {
      const fromMeta = GROUP_VISUAL_META[edge.fromGroup] ?? GROUP_VISUAL_META.Member;
      const toMeta = GROUP_VISUAL_META[edge.toGroup] ?? GROUP_VISUAL_META.Member;
      colFrom.set(fromMeta.color);
      colTo.set(toMeta.color);
      const seedVal = ((eIdx * 37) % 100) / 100;

      for (let s = 0; s < SEGMENTS_PER_EDGE; s++) {
        const t0 = s / SEGMENTS_PER_EDGE;
        const t1 = (s + 1) / SEGMENTS_PER_EDGE;
        const vBase = (eIdx * SEGMENTS_PER_EDGE + s) * 2;

        progress[vBase] = t0;
        progress[vBase + 1] = t1;
        seeds[vBase] = seedVal;
        seeds[vBase + 1] = seedVal;
        intensity[vBase] = 0.25;
        intensity[vBase + 1] = 0.25;

        colMix.copy(colFrom).lerp(colTo, t0);
        colors[vBase * 3] = colMix.r;
        colors[vBase * 3 + 1] = colMix.g;
        colors[vBase * 3 + 2] = colMix.b;

        colMix.copy(colFrom).lerp(colTo, t1);
        colors[(vBase + 1) * 3] = colMix.r;
        colors[(vBase + 1) * 3 + 1] = colMix.g;
        colors[(vBase + 1) * 3 + 2] = colMix.b;
      }
    });

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
    g.setAttribute('aIntensity', new THREE.BufferAttribute(intensity, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    return g;
  }, [edges]);

  useEffect(() => {
    const arr = new Float32Array(edges.length);
    arr.fill(0.25);
    curEdgeIntRef.current = arr;
  }, [edges.length]);

  const revealRef = useRef(reduced ? 1 : 0);
  const tmpA = useRef<Vec3Tuple>([0, 0, 0]);
  const tmpB = useRef<Vec3Tuple>([0, 0, 0]);

  useEffect(() => {
    return () => {
      geo.dispose();
      material.dispose();
    };
  }, [geo, material]);

  useFrame((state, delta) => {
    const lineObj = lineRef.current;
    if (!lineObj || edges.length === 0) return;

    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;

    if (!reduced && revealRef.current < 1) {
      revealRef.current = Math.min(1, revealRef.current + dt * 0.85);
    } else {
      revealRef.current = 1;
    }

    const mat = lineObj.material;
    mat.uniforms.uTime.value = elapsed;
    mat.uniforms.uReveal.value = 1 - Math.pow(1 - revealRef.current, 3);

    const posAttr = lineObj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const intAttr = lineObj.geometry.getAttribute('aIntensity') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const intArr = intAttr.array as Float32Array;
    const curInt = curEdgeIntRef.current;
    let intensityChanged = false;

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
      const edge = edges[eIdx];
      const fromS = nodeMap.get(edge.fromId);
      const toS = nodeMap.get(edge.toId);
      if (!fromS || !toS) continue;

      const pA = computeLiveNodePosition(
        fromS,
        elapsed,
        reduced || hoveredId === edge.fromId,
        tmpA.current
      );
      const pB = computeLiveNodePosition(
        toS,
        elapsed,
        reduced || hoveredId === edge.toId,
        tmpB.current
      );

      const dMx = (pA[0] + pB[0]) * 0.5 - (edge.fromPos[0] + edge.toPos[0]) * 0.5;
      const dMy = (pA[1] + pB[1]) * 0.5 - (edge.fromPos[1] + edge.toPos[1]) * 0.5;
      const dMz = (pA[2] + pB[2]) * 0.5 - (edge.fromPos[2] + edge.toPos[2]) * 0.5;
      const cx = edge.controlPos[0] + dMx;
      const cy = edge.controlPos[1] + dMy;
      const cz = edge.controlPos[2] + dMz;

      const touchesHover =
        hoveredId !== null && (edge.fromId === hoveredId || edge.toId === hoveredId);
      const touchesSelected =
        selectedId !== null && (edge.fromId === selectedId || edge.toId === selectedId);
      const filterVisible =
        matchesConstellationFilter(fromS.node, activeFilter) ||
        matchesConstellationFilter(toS.node, activeFilter);

      let targetIntensity = 0.24;
      if (!filterVisible) {
        targetIntensity = 0.035;
      } else if (touchesHover) {
        targetIntensity = 0.98;
      } else if (touchesSelected) {
        targetIntensity = 0.88;
      } else if (hasSelectionFocus || hoveredId !== null) {
        targetIntensity = 0.065;
      }

      const prev = curInt[eIdx] ?? 0.25;
      const next = prev + (targetIntensity - prev) * Math.min(1, dt * 8.5);
      if (Math.abs(next - prev) > 0.001) {
        curInt[eIdx] = next;
        intensityChanged = true;
      }

      for (let s = 0; s < SEGMENTS_PER_EDGE; s++) {
        const t0 = s / SEGMENTS_PER_EDGE;
        const t1 = (s + 1) / SEGMENTS_PER_EDGE;
        const u0 = 1 - t0;
        const u1 = 1 - t1;

        const vBase = (eIdx * SEGMENTS_PER_EDGE + s) * 2;
        const p0 = vBase * 3;
        const p1 = (vBase + 1) * 3;

        posArr[p0] = u0 * u0 * pA[0] + 2 * u0 * t0 * cx + t0 * t0 * pB[0];
        posArr[p0 + 1] = u0 * u0 * pA[1] + 2 * u0 * t0 * cy + t0 * t0 * pB[1];
        posArr[p0 + 2] = u0 * u0 * pA[2] + 2 * u0 * t0 * cz + t0 * t0 * pB[2];

        posArr[p1] = u1 * u1 * pA[0] + 2 * u1 * t1 * cx + t1 * t1 * pB[0];
        posArr[p1 + 1] = u1 * u1 * pA[1] + 2 * u1 * t1 * cy + t1 * t1 * pB[1];
        posArr[p1 + 2] = u1 * u1 * pA[2] + 2 * u1 * t1 * cz + t1 * t1 * pB[2];

        intArr[vBase] = curInt[eIdx];
        intArr[vBase + 1] = curInt[eIdx];
      }
    }

    posAttr.needsUpdate = true;
    if (intensityChanged) {
      intAttr.needsUpdate = true;
    }
  });

  if (edges.length === 0) return null;

  return <lineSegments ref={lineRef} geometry={geo} material={material} frustumCulled={false} />;
}
