import { useEffect, type MutableRefObject } from 'react';
import * as THREE from 'three';
import {
  attachRandomPhases,
  computeResponsiveCameraFit,
  createFloorGlowTexture,
  createGlowSpriteTexture,
  createParticleMaterial,
  createStudioEnvTexture,
  easeOutExpo,
} from './threeHelpers';
import { usePrefersReducedMotion, useViewportActive } from '../../lib/utils';

interface HeroCanvasProps {
  className?: string;
  scrollProgressRef?: MutableRefObject<number>;
}

export function HeroCanvas({ className = '', scrollProgressRef }: HeroCanvasProps) {
  const { containerRef, active } = useViewportActive('120px');
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const container = containerRef.current as
      | (HTMLDivElement & { __setActive?: (v: boolean) => void })
      | null;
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
    // Phones: fewer device pixels per CSS pixel is the single biggest GPU win
    // for a full-screen fragment-heavy scene. 1.25 is still above 1:1 on a
    // 2x/3x screen, so the object keeps its crisp silhouette.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.85));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    const envTex = createStudioEnvTexture(renderer);
    scene.environment = envTex;

    const rig = new THREE.Group();
    scene.add(rig);

    // Metallic faceted icosahedron core
    const coreGeo = track(new THREE.IcosahedronGeometry(1.02, 0));
    const coreMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x7a4dff,
        metalness: 1,
        roughness: 0.16,
        flatShading: true,
        envMapIntensity: 1.7,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      })
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rig.add(coreMesh);

    // Inner wireframe cage
    const tempInner = new THREE.IcosahedronGeometry(0.62, 1);
    const innerWireGeo = track(new THREE.WireframeGeometry(tempInner));
    tempInner.dispose();
    const innerWireMat = track(
      new THREE.LineBasicMaterial({
        color: 0xd9c8ff,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
      })
    );
    rig.add(new THREE.LineSegments(innerWireGeo, innerWireMat));

    // Outer geodesic wireframe shell
    const tempOuter = new THREE.IcosahedronGeometry(1.95, 2);
    const outerWireGeo = track(new THREE.WireframeGeometry(tempOuter));
    tempOuter.dispose();
    const outerWireMat = track(
      new THREE.LineBasicMaterial({
        color: 0x9b6dff,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerWire = new THREE.LineSegments(outerWireGeo, outerWireMat);
    rig.add(outerWire);

    // Vertex star nodes on shell
    const shellPtsGeo = track(attachRandomPhases(new THREE.IcosahedronGeometry(1.95, 1), 42));
    const shellPtsMat = track(
      createParticleMaterial({ size: 26, color: 0xd9c8ff, twinkle: 0.35 })
    );
    const shellPts = new THREE.Points(shellPtsGeo, shellPtsMat);
    rig.add(shellPts);

    // Twin metallic orbital rings
    const ringGeo = track(new THREE.TorusGeometry(2.72, 0.062, 6, 60));
    const ringMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc9b1ff,
        metalness: 1,
        roughness: 0.2,
        flatShading: true,
        envMapIntensity: 2.6,
      })
    );
    const ringA = new THREE.Mesh(ringGeo, ringMat);
    ringA.rotation.x = Math.PI / 2.35;
    ringA.rotation.y = 0.35;
    rig.add(ringA);

    const ringB = new THREE.Mesh(ringGeo, ringMat);
    ringB.scale.setScalar(1.2);
    ringB.rotation.x = -Math.PI / 2.8;
    ringB.rotation.y = -0.5;
    rig.add(ringB);

    // Satellite spheres & tethers
    const satMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe6dcff,
        metalness: 1,
        roughness: 0.06,
        envMapIntensity: 2.1,
      })
    );
    const tetherMat = track(
      new THREE.LineBasicMaterial({
        color: 0xb99aff,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
      })
    );
    const orbitTrackMat = track(
      new THREE.LineBasicMaterial({
        color: 0x9b6dff,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
      })
    );

    const satellites: Array<{
      pivot: THREE.Group;
      body: THREE.Mesh;
      tether: THREE.Line;
      speed: number;
      radius: number;
      angle: number;
    }> = [];

    const satConfigs = [
      { radius: 2.35, size: 0.2, speed: 0.42, tiltX: 0.5, tiltZ: 0.3, phase: 0.2 },
      { radius: 2.95, size: 0.13, speed: -0.31, tiltX: -0.9, tiltZ: 0.6, phase: 1.9 },
      { radius: 3.35, size: 0.16, speed: 0.24, tiltX: 1.2, tiltZ: -0.4, phase: 3.6 },
      { radius: 2.6, size: 0.1, speed: -0.5, tiltX: 0.15, tiltZ: -1.1, phase: 4.9 },
      { radius: 3.75, size: 0.11, speed: 0.19, tiltX: -0.4, tiltZ: 1.0, phase: 2.7 },
    ];

    for (const cfg of satConfigs) {
      const pivot = new THREE.Group();
      pivot.rotation.x = cfg.tiltX;
      pivot.rotation.z = cfg.tiltZ;

      const body = new THREE.Mesh(track(new THREE.SphereGeometry(cfg.size, 32, 24)), satMat);
      const tetherGeo = track(new THREE.BufferGeometry());
      tetherGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const tether = new THREE.Line(tetherGeo, tetherMat);

      const loopGeo = track(new THREE.BufferGeometry());
      const loopCoords: number[] = [];
      for (let s = 0; s <= 128; s++) {
        const theta = (s / 128) * Math.PI * 2;
        loopCoords.push(Math.cos(theta) * cfg.radius, 0, Math.sin(theta) * cfg.radius);
      }
      loopGeo.setAttribute('position', new THREE.Float32BufferAttribute(loopCoords, 3));
      pivot.add(new THREE.Line(loopGeo, orbitTrackMat));
      pivot.add(body);
      pivot.add(tether);
      rig.add(pivot);

      satellites.push({
        pivot,
        body,
        tether,
        speed: cfg.speed,
        radius: cfg.radius,
        angle: cfg.phase,
      });
    }

    // Back halo sprite
    const haloTex = track(createGlowSpriteTexture());
    const haloMat = track(
      new THREE.SpriteMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.setScalar(9.5);
    haloSprite.position.z = -1.2;
    scene.add(haloSprite);

    // Ambient starfield
    const starCount = coarse ? 320 : 720;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 5 + Math.random() * 13;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.6;
      starPositions[i * 3 + 2] = Math.min(r * Math.cos(phi) - 5, 1.5);
    }
    const starGeo = track(attachRandomPhases(new THREE.BufferGeometry(), starCount));
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = track(
      createParticleMaterial({ size: 5.5, color: 0xc4a8ff, twinkle: 0.6, opacity: 0.9 })
    );
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Floor radial glow
    const floorTex = track(createFloorGlowTexture());
    const floorMat = track(
      new THREE.MeshBasicMaterial({
        map: floorTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.8,
      })
    );
    const floorPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(26, 26)), floorMat);
    floorPlane.rotation.x = -Math.PI / 2;
    scene.add(floorPlane);

    const violetLight = new THREE.PointLight(0x9b6dff, 26);
    violetLight.position.set(-3.5, 3, 4);
    scene.add(violetLight);

    const electricLight = new THREE.PointLight(0x2b5cfa, 18);
    electricLight.position.set(4, -2, -3);
    scene.add(electricLight);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let fallbackScroll = 0;
    const onScroll = () => {
      fallbackScroll = Math.min(Math.max(window.scrollY / window.innerHeight, 0), 1.2);
    };
    if (!scrollProgressRef) {
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    let camDist = 9;
    let groundY = 0.7;

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      const fit = computeResponsiveCameraFit(camera, w, h, 7.2, 6.5);
      camDist = fit.distance;
      groundY = fit.groundY;
      camera.position.set(0, 0, camDist);
      camera.updateProjectionMatrix();
      floorPlane.position.y = groundY - 3.15;
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let elapsed = 0;
    let rafId = 0;
    let spinY = -1.1;
    let isActive = true;

    const renderFrame = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      pointer.x += (pointer.tx - pointer.x) * 0.045;
      pointer.y += (pointer.ty - pointer.y) * 0.045;

      const prog = scrollProgressRef ? scrollProgressRef.current : fallbackScroll;
      const intro = easeOutExpo(Math.min(elapsed / 2.2, 1));
      const scale = (0.35 + 0.65 * intro) * (1 + prog * 0.14);

      rig.scale.setScalar(scale);
      haloSprite.scale.setScalar(9.5 * (0.4 + 0.6 * intro));
      haloMat.opacity = 0.48 * intro * Math.max(0.35, 1 - prog * 0.45);
      haloSprite.position.y = groundY;

      spinY += dt * 0.13;
      rig.rotation.y = spinY + pointer.x * 0.55 + prog * 1.15;
      rig.rotation.x = -pointer.y * 0.3 + Math.sin(elapsed * 0.35) * 0.05 + prog * 0.38;
      rig.rotation.z = -pointer.x * 0.12;

      coreMesh.rotation.y += dt * 0.2;
      coreMesh.rotation.x += dt * 0.07;
      outerWire.rotation.y -= dt * 0.05;
      shellPts.rotation.y = outerWire.rotation.y;
      ringA.rotation.z += dt * 0.11 + prog * 0.01;
      ringB.rotation.z -= dt * 0.07 + prog * 0.008;

      for (const sat of satellites) {
        sat.angle += dt * sat.speed;
        const sx = Math.cos(sat.angle) * sat.radius;
        const sz = Math.sin(sat.angle) * sat.radius;
        sat.body.position.set(sx, 0, sz);
        const arr = sat.tether.geometry.attributes.position.array as Float32Array;
        arr[0] = 0;
        arr[1] = 0;
        arr[2] = 0;
        arr[3] = sx;
        arr[4] = 0;
        arr[5] = sz;
        sat.tether.geometry.attributes.position.needsUpdate = true;
      }

      shellPtsMat.uniforms.uTime.value = elapsed;
      starMat.uniforms.uTime.value = elapsed;
      stars.rotation.y = elapsed * 0.012 + prog * 0.18;
      stars.position.x = -pointer.x * 0.4;
      stars.position.y = pointer.y * 0.25;

      camera.position.z = camDist + prog * 2.6;
      camera.position.x = pointer.x * 0.35;
      camera.position.y = -pointer.y * 0.25 + prog * 0.55;
      camera.lookAt(0, prog * 0.35, 0);
      rig.position.y = groundY - prog * 0.25;

      renderer.render(scene, camera);
    };

    // Touch devices render the scene at ~30 fps: a slow orbiting object does
    // not need 60 fps, and halving the frame count halves GPU/battery load
    // while leaving scroll and touch handling with more main-thread headroom.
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
      elapsed = 3;
      renderFrame();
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
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      if (!scrollProgressRef) window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      delete container.__setActive;
      disposables.forEach((d) => d.dispose());
      envTex.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, [reduced, containerRef, scrollProgressRef]);

  useEffect(() => {
    const el = containerRef.current as
      | (HTMLDivElement & { __setActive?: (v: boolean) => void })
      | null;
    el?.__setActive?.(active);
  }, [active, containerRef]);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
