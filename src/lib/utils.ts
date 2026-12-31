import { useEffect, useRef, useState } from 'react';

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function cn(...inputs: Array<string | false | null | undefined>): string {
  return inputs.filter(Boolean).join(' ').trim();
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    // Synchronize with the browser or reset transient UI state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useIsMobile(breakpoint = 768): boolean {
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    // Synchronize with the browser or reset transient UI state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobile(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [breakpoint]);

  return mobile;
}

/**
 * True on touch-first devices (phones, tablets). Used to drop effects whose cost
 * is invisible-but-real on mobile: animated CSS filters, per-star compositor
 * layers, 60 fps WebGL, and similar.
 */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    // Synchronize with the browser or reset transient UI state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCoarse(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setCoarse(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return coarse;
}

export function useWebGLAvailable(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const ctx =
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      // Synchronize with the browser or reset transient UI state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAvailable(!!ctx);
    } catch {
      setAvailable(false);
    }
  }, []);

  return available;
}

export function useViewportActive(rootMargin = '200px') {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);
  const intersectingRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        intersectingRef.current = entry.isIntersecting;
        setActive(entry.isIntersecting && !document.hidden);
      },
      { rootMargin }
    );
    io.observe(el);

    const onVisibility = () => {
      setActive(document.hidden ? false : intersectingRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [rootMargin]);

  return { containerRef, active };
}

export function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(Prof\.|Mr\.|Dr\.)\s*/gi, '')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/);
  return ((cleaned[0]?.[0] ?? '') + (cleaned[cleaned.length - 1]?.[0] ?? '')).toUpperCase();
}
