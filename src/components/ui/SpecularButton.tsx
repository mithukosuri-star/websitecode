import {
  useCallback,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn, usePrefersReducedMotion } from '../../lib/utils';

/* ============================================================================
 * SpecularButton
 * Reference: React Bits `specular-button` (cursor-tracked specular highlight).
 * Adapted: the highlight is a soft radial sheen that follows the pointer across
 * the surface, layered under an inset bevel and the club's violet shadow.
 * Intentionally dependency-free (no extra packages) and fully inert under
 * `prefers-reduced-motion`.
 *
 * Used for the single highest-value CTA on each section. Secondary actions keep
 * using ShimmerButton so the specular treatment stays scarce and meaningful.
 * ========================================================================== */

interface SpecularButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  /** Solidity of the surface: `solid` = white primary, `violet` = tinted. */
  tone?: 'solid' | 'violet';
  size?: 'sm' | 'md';
}

export function SpecularButton({
  children,
  className,
  tone = 'solid',
  size = 'md',
  onPointerMove,
  onPointerLeave,
  ...rest
}: SpecularButtonProps) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLButtonElement | null>(null);
  const [sheen, setSheen] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerMove?.(e);
      if (reduced) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setSheen({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
        active: true,
      });
    },
    [onPointerMove, reduced]
  );

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerLeave?.(e);
      setSheen((prev) => ({ ...prev, active: false }));
    },
    [onPointerLeave]
  );

  const toneStyles =
    tone === 'solid'
      ? 'bg-white text-ink shadow-[0_8px_28px_rgba(155,109,255,0.22),inset_0_1px_0_rgba(255,255,255,1)]'
      : 'border border-violet/50 bg-gradient-to-b from-violet/32 to-violet/16 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_30px_rgba(155,109,255,0.25)]';

  const sizeStyles =
    size === 'sm' ? 'px-5 py-2.5 text-[11px] gap-2' : 'px-6 py-3 text-[12px] gap-2.5';

  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={cn(
        'group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-full font-semibold tracking-[0.16em] uppercase',
        'transition-[transform,box-shadow,border-color] duration-300 ease-out active:scale-[0.975]',
        'hover:shadow-[0_14px_40px_rgba(155,109,255,0.42)]',
        sizeStyles,
        toneStyles,
        className
      )}
      {...rest}
    >
      {/* Cursor-tracked specular sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: sheen.active ? 1 : 0,
          background: `radial-gradient(120px circle at ${sheen.x}% ${sheen.y}%, ${
            tone === 'solid' ? 'rgba(155,109,255,0.42)' : 'rgba(255,255,255,0.28)'
          }, transparent 62%)`,
        }}
      />
      {/* Static bevel hairline so the surface reads even without a pointer */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-4 top-0 h-px',
          tone === 'solid'
            ? 'bg-gradient-to-r from-transparent via-violet/45 to-transparent'
            : 'bg-gradient-to-r from-transparent via-white/45 to-transparent'
        )}
      />
      <span className="relative z-10 inline-flex items-center gap-[inherit]">{children}</span>
    </button>
  );
}
