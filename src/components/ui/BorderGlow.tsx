import { useEffect, useRef } from 'react';
import { cn, usePrefersReducedMotion } from '../../lib/utils';

/* ============================================================================
 * BorderGlow
 * Reference: React Bits `border-glow` (pointer-proximity edge glow).
 * Adapted: no wrapper element and no layout change — this is a self-contained
 * overlay that listens to its PARENT's pointer events and paints a directional
 * rim of light along the inside edge of the card.
 *
 * How the rim is built:
 *   The overlay spans the card (`inset: 0`, `padding: RIM`). The mask keeps the
 *   `padding-box` (outer RIM px) and subtracts the `content-box`, so only a
 *   RIM-wide band hugging the border survives. That band is filled with a
 *   radial gradient centred on the pointer, so the edge lights up near the
 *   cursor and stays dark elsewhere.
 *
 * Performance:
 *   - Writes CSS custom properties straight to the host; no React re-renders.
 *   - pointermove is rAF-throttled and passive.
 *   - Idle cards render the band at opacity 0, so nothing is visible or costly.
 *   - Under `prefers-reduced-motion` it becomes a static, undirected rim.
 * ========================================================================== */

interface BorderGlowProps {
  className?: string;
  /** Glow colour at full intensity. */
  color?: string;
  /** Width of the glowing band, in px. */
  rim?: number;
  /** Distance from the pointer at which the rim reaches full brightness. */
  radius?: number;
  /** 0–1 overall strength. */
  intensity?: number;
}

export function BorderGlow({
  className,
  color = 'rgba(196,168,255,0.95)',
  rim = 30,
  radius = 190,
  intensity = 1,
}: BorderGlowProps) {
  const reduced = usePrefersReducedMotion();
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const host = layer?.parentElement;
    if (!layer || !host) return;

    if (reduced) {
      layer.style.opacity = String(0.4 * intensity);
      return;
    }

    layer.style.opacity = '0';

    let raf = 0;
    let next: { x: number; y: number } | null = null;

    const flush = () => {
      raf = 0;
      if (!next) return;
      layer.style.setProperty('--glow-x', `${next.x}px`);
      layer.style.setProperty('--glow-y', `${next.y}px`);
    };

    const track = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      next = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (!raf) raf = requestAnimationFrame(flush);
    };

    const onEnter = (e: PointerEvent) => {
      track(e);
      layer.style.opacity = String(intensity);
    };
    const onLeave = () => {
      layer.style.opacity = '0';
    };

    host.addEventListener('pointerenter', onEnter);
    host.addEventListener('pointermove', track, { passive: true });
    host.addEventListener('pointerleave', onLeave);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      host.removeEventListener('pointerenter', onEnter);
      host.removeEventListener('pointermove', track);
      host.removeEventListener('pointerleave', onLeave);
      layer.style.removeProperty('--glow-x');
      layer.style.removeProperty('--glow-y');
    };
  }, [reduced, intensity]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0', className)}
      style={{
        padding: rim,
        borderRadius: 'inherit',
        // Start invisible; the effect raises this on hover (or to a static
        // value under reduced motion) so there is no first-paint flash.
        opacity: 0,
        // Sits above the card background, below its text content.
        zIndex: 1,
        background: `radial-gradient(${radius}px circle at var(--glow-x, 50%) var(--glow-y, 0%), ${color}, transparent 70%)`,
        mixBlendMode: 'screen',
        // Keep only the outer `rim` px band: outer box minus inner content box.
        WebkitMaskImage:
          'linear-gradient(#000 0 0), linear-gradient(#000 0 0)',
        WebkitMaskClip: 'padding-box, content-box',
        WebkitMaskComposite: 'xor',
        maskImage: 'linear-gradient(#000 0 0), linear-gradient(#000 0 0)',
        maskClip: 'padding-box, content-box',
        maskComposite: 'exclude',
        transition: 'opacity 320ms ease-out',
      }}
    />
  );
}
