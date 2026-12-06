import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../lib/utils';

export function Cursor() {
  const reduced = usePrefersReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [pressed, setPressed] = useState(false);
  const cursorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reduced || !window.matchMedia('(pointer: fine)').matches) {
      // Synchronize with the browser or reset transient UI state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEnabled(false);
      return;
    }

    setEnabled(true);
    let raf = 0;
    const target = { x: -100, y: -100 };
    const current = { x: -100, y: -100 };

    const onMove = (e: PointerEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      const el = e.target as Element | null;
      const nextHovering = !!el?.closest('a, button, [role="tab"], [role="button"], [data-cursor]');
      setHovering((prev) => (prev === nextHovering ? prev : nextHovering));
    };
    const onDown = () => setPressed(true);
    const onUp = () => setPressed(false);

    const tick = () => {
      current.x += (target.x - current.x) * 0.18;
      current.y += (target.y - current.y) * 0.18;
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${current.x.toFixed(2)}px, ${current.y.toFixed(2)}px, 0)`;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, [reduced]);

  if (!enabled) return null;

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      style={{ transform: 'translate3d(-100px, -100px, 0)', willChange: 'transform' }}
      className="pointer-events-none fixed top-0 left-0 z-[70] hidden md:block"
    >
      <div
        className={`-translate-x-1/2 -translate-y-1/2 rounded-full border transition-all duration-300 ${
          hovering
            ? 'h-11 w-11 border-violet/70 bg-violet/12 shadow-[0_0_20px_rgba(155,109,255,0.22)]'
            : 'h-7 w-7 border-white/25 bg-transparent'
        } ${pressed ? 'scale-90' : 'scale-100'}`}
      />
      <div className="absolute top-0 left-0 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
    </div>
  );
}
