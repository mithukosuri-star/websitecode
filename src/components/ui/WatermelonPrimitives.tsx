import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type AnchorHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowLeft, Check, Search, Send, Sparkles, X } from 'lucide-react';
import { cn, usePrefersReducedMotion } from '../../lib/utils';

/* ============================================================================
 * 1. ShimmerButton
 * Reference: Watermelon UI `shimmer-button`
 * Adapted to Coders' Club obsidian/violet futuristic palette with specular
 * light sweep, inset bevel highlight, tactile press scale, and focus-visible ring.
 * ========================================================================== */

type BaseShimmerProps = {
  variant?: 'primary' | 'secondary' | 'violet' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  className?: string;
};

type ShimmerAnchorProps = BaseShimmerProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
  };

type ShimmerNativeButtonProps = BaseShimmerProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

export type ShimmerButtonProps = ShimmerAnchorProps | ShimmerNativeButtonProps;

export function ShimmerButton(props: ShimmerButtonProps) {
  const {
    variant = 'primary',
    size = 'md',
    children,
    className,
    ...rest
  } = props;

  const sizeStyles = {
    sm: 'px-4 py-2 text-[11px] tracking-[0.15em] gap-2',
    md: 'px-6 py-3 text-[12px] tracking-[0.16em] gap-2.5',
    lg: 'px-7 py-4 text-[13px] tracking-[0.16em] gap-3',
  }[size];

  const variantStyles = {
    primary:
      'bg-white text-ink shadow-[0_8px_28px_rgba(155,109,255,0.22),inset_0_1px_0_rgba(255,255,255,1)] hover:bg-violet-soft/95 hover:shadow-[0_12px_34px_rgba(155,109,255,0.38)]',
    secondary:
      'border border-white/14 bg-white/[0.035] text-white backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_8px_24px_rgba(0,0,0,0.35)] hover:border-violet/60 hover:bg-violet/12',
    violet:
      'border border-violet/50 bg-gradient-to-b from-violet/30 to-violet/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_30px_rgba(155,109,255,0.25)] hover:border-violet-soft/80 hover:from-violet/45 hover:to-violet/25',
    ghost:
      'border border-white/10 bg-ink-2/70 text-white/80 hover:border-violet/45 hover:text-white',
  }[variant];

  const shimmerGradient =
    variant === 'primary'
      ? 'from-transparent via-violet/30 to-transparent'
      : 'from-transparent via-white/18 to-transparent';

  const sharedClasses = cn(
    'group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-full font-semibold uppercase transition-all duration-300 active:scale-[0.975]',
    sizeStyles,
    variantStyles,
    className
  );

  const innerContent = (
    <>
      <span className="relative z-10 inline-flex items-center gap-[inherit]">
        {children}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r transition-transform duration-700 ease-out group-hover:translate-x-full',
          shimmerGradient
        )}
      />
    </>
  );

  if ('href' in rest && typeof rest.href === 'string') {
    const { href, ...anchorProps } = rest as ShimmerAnchorProps;
    return (
      <a href={href} className={sharedClasses} {...anchorProps}>
        {innerContent}
      </a>
    );
  }

  const buttonProps = rest as ShimmerNativeButtonProps;
  return (
    <button
      type={buttonProps.type ?? 'button'}
      className={sharedClasses}
      {...buttonProps}
    >
      {innerContent}
    </button>
  );
}

/* ============================================================================
 * 2. FluidTabs
 * Reference: Watermelon UI `fluid-tabs` & `continuous-tabs`
 * Spring-animated active capsule with inset specular highlight, momentary
 * optical blur-focus, optional count badges, and full WAI-ARIA tablist keyboard nav.
 * ========================================================================== */

export interface FluidTabItem {
  id: string;
  label: string;
  count?: number;
  icon?: ReactNode;
}

interface FluidTabsProps {
  tabs: FluidTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function FluidTabs({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  size = 'sm',
  className,
}: FluidTabsProps) {
  const uid = useId();
  const reduced = usePrefersReducedMotion();
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const currentIndex = tabs.findIndex((t) => t.id === activeId);
    if (currentIndex < 0) return;

    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft')
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex >= 0) {
      e.preventDefault();
      onChange(tabs[nextIndex].id);
      btnRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative inline-flex flex-wrap items-center gap-1 rounded-full border border-white/10 bg-ink/85 p-1 shadow-[inset_0_-2px_4px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md',
        className
      )}
    >
      {tabs.map((tab, idx) => {
        const isActive = tab.id === activeId;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            role="tab"
            type="button"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              'group relative cursor-pointer rounded-full font-mono-tech uppercase transition-colors outline-none',
              size === 'sm'
                ? 'px-3.5 py-1.5 text-[10px] tracking-[0.18em]'
                : 'px-4 py-2 text-[11px] tracking-[0.18em]',
              isActive ? 'text-white' : 'text-white/50 hover:text-white/90'
            )}
          >
            {isActive && (
              <motion.span
                layoutId={`fluid-pill-${uid}`}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 340, damping: 28, mass: 0.8 }
                }
                className="absolute inset-0 rounded-full border border-violet/45 bg-gradient-to-b from-violet/30 to-violet/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_10px_rgba(155,109,255,0.22)]"
              />
            )}
            <motion.span
              animate={
                reduced
                  ? undefined
                  : {
                      scale: isActive ? 1 : 0.985,
                    }
              }
              transition={{ duration: 0.22 }}
              className="relative z-10 inline-flex items-center gap-1.5"
            >
              {tab.icon && (
                <span
                  className={cn(
                    'transition-colors',
                    isActive ? 'text-violet-soft' : 'text-white/40 group-hover:text-white/70'
                  )}
                >
                  {tab.icon}
                </span>
              )}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[9px] leading-none tabular-nums transition-colors',
                    isActive
                      ? 'bg-violet/35 text-violet-soft'
                      : 'bg-white/[0.06] text-white/40'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 3. MorphingDiscoveryBar
 * Reference: Watermelon UI `morphing-discovery-bar` & `filter-disclosure`
 * Combines spring-sliding category tabs with a morphing search input pill.
 * ========================================================================== */

interface MorphingDiscoveryBarProps {
  categories: FluidTabItem[];
  activeCategory: string;
  onCategoryChange: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

export function MorphingDiscoveryBar({
  categories,
  activeCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  placeholder = 'Filter sessions…',
  ariaLabel = 'Filter and search records',
}: MorphingDiscoveryBarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (searchOpen) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(id);
    }
  }, [searchOpen]);

  const springTransition = reduced
    ? { duration: 0 }
    : ({ type: 'spring', bounce: 0.22, duration: 0.55 } as const);

  const isExpanded = searchOpen || searchQuery.trim().length > 0;

  return (
    <LayoutGroup>
      <motion.div
        layout
        transition={springTransition}
        className="flex flex-wrap items-center gap-2"
      >
        <FluidTabs
          tabs={categories}
          activeId={activeCategory}
          onChange={onCategoryChange}
          ariaLabel={ariaLabel}
        />

        <motion.div
          layout
          transition={springTransition}
          style={{ borderRadius: 9999 }}
          className={cn(
            'relative flex h-9 items-center overflow-hidden border bg-ink/85 backdrop-blur-md transition-colors',
            isExpanded
              ? 'w-56 border-violet/45 px-3 shadow-[0_0_24px_rgba(155,109,255,0.16)] sm:w-64'
              : 'w-9 justify-center border-white/10 hover:border-violet/45'
          )}
        >
          {!isExpanded ? (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open quick filter search"
              className="flex h-full w-full cursor-pointer items-center justify-center text-white/60 transition-colors hover:text-white"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="flex w-full items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-violet-soft" />
              <input
                ref={inputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    onSearchChange('');
                    setSearchOpen(false);
                  }
                }}
                placeholder={placeholder}
                aria-label={placeholder}
                className="w-full bg-transparent font-mono-tech text-[11px] text-white placeholder:text-white/30 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setSearchOpen(false);
                }}
                aria-label="Clear search"
                className="shrink-0 cursor-pointer rounded-full p-0.5 text-white/45 transition-colors hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    </LayoutGroup>
  );
}

/* ============================================================================
 * 4. SpotlightCard
 * Reference: Watermelon UI `feature-1` + `card-cue`
 * Cursor-tracked radial glow border & surface with obsidian specular bevel.
 * ========================================================================== */

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: string;
}

export function SpotlightCard({
  children,
  className,
  glowColor = 'rgba(155, 109, 255, 0.16)',
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ x: 0, y: 0, active: false });

  const handlePointerMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={() => setCoords((prev) => ({ ...prev, active: false }))}
      className={cn(
        'group relative overflow-hidden rounded-3xl border border-white/8 bg-ink-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_12px_32px_rgba(0,0,0,0.35)] transition-all duration-500 hover:-translate-y-1 hover:border-violet/35 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_20px_44px_rgba(9,6,18,0.75)]',
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: coords.active ? 1 : 0,
          background: `radial-gradient(420px circle at ${coords.x}px ${coords.y}px, ${glowColor}, transparent 65%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet/65 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/* ============================================================================
 * 5. SegmentedProgress
 * Reference: Watermelon UI `deployment-card`
 * Hardware-telemetry segmented tick indicator for project build pipelines.
 * ========================================================================== */

export function SegmentedProgress({
  progress,
  count = 24,
  tone = 'violet',
}: {
  progress: number;
  count?: number;
  tone?: 'violet' | 'terminal';
}) {
  const activeCount = Math.round(Math.max(0, Math.min(1, progress)) * count);
  return (
    <div className="flex items-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => {
        const filled = idx < activeCount;
        return (
          <span
            key={idx}
            className={cn(
              'h-2.5 flex-1 rounded-[2px] transition-colors duration-300',
              filled
                ? tone === 'terminal'
                  ? 'bg-terminal/85 shadow-[0_0_8px_rgba(62,207,142,0.35)]'
                  : 'bg-gradient-to-t from-violet to-violet-soft shadow-[0_0_8px_rgba(155,109,255,0.3)]'
                : 'bg-white/[0.08]'
            )}
          />
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 6. SplitQuickActions
 * Reference: Watermelon UI `split-button`
 * Tactile pill that expands with spring physics & blur-dissolve into quick
 * club destinations (Terminal, Command Search, Discord).
 * ========================================================================== */

export interface QuickActionItem {
  id: string;
  label: string;
  onClick?: () => void;
  href?: string;
  external?: boolean;
}

export function SplitQuickActions({
  triggerLabel = 'Quick jump',
  actions,
}: {
  triggerLabel?: string;
  actions: QuickActionItem[];
}) {
  const [open, setOpen] = useState(false);
  const reduced = usePrefersReducedMotion();

  const spring = reduced
    ? { duration: 0 }
    : ({ type: 'spring', bounce: 0.32, duration: 0.65 } as const);

  return (
    <div className="relative inline-flex items-center">
      <AnimatePresence mode="popLayout" initial={false}>
        {!open ? (
          <motion.button
            key="closed"
            type="button"
            layout
            transition={spring}
            initial={reduced ? false : { opacity: 0, scale: 0.9, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.92, filter: 'blur(6px)' }}
            onClick={() => setOpen(true)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-white/[0.03] px-4 py-2 font-mono-tech text-[10.5px] tracking-[0.2em] text-white/75 uppercase backdrop-blur-md transition-colors hover:border-violet/50 hover:text-white"
          >
            <Sparkles className="h-3 w-3 text-violet" />
            <span>{triggerLabel}</span>
          </motion.button>
        ) : (
          <motion.div
            key="open"
            layout
            transition={spring}
            initial={reduced ? false : { opacity: 0, scale: 0.9, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.9, filter: 'blur(6px)' }}
            className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-violet/35 bg-ink-2/95 p-1 shadow-[0_10px_28px_rgba(0,0,0,0.5)] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Collapse quick jump actions"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/70 transition-colors hover:border-violet/50 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            {actions.map((act) =>
              act.href ? (
                <a
                  key={act.id}
                  href={act.href}
                  target={act.external ? '_blank' : undefined}
                  rel={act.external ? 'noreferrer' : undefined}
                  onClick={() => setOpen(false)}
                  className="rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 font-mono-tech text-[10px] tracking-[0.18em] text-white/85 uppercase transition-colors hover:border-violet/55 hover:bg-violet/15 hover:text-white"
                >
                  {act.label}
                </a>
              ) : (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    act.onClick?.();
                    setOpen(false);
                  }}
                  className="cursor-pointer rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 font-mono-tech text-[10px] tracking-[0.18em] text-white/85 uppercase transition-colors hover:border-violet/55 hover:bg-violet/15 hover:text-white"
                >
                  {act.label}
                </button>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ============================================================================
 * 7. MorphingPingInput
 * Reference: Watermelon UI `morphing-button`
 * Morphs from a sleek pill button into an inline subscription/ping composer.
 * ========================================================================== */

export function MorphingPingInput({
  clubEmail,
}: {
  clubEmail: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [handle, setHandle] = useState('');
  const [sent, setSent] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (expanded) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(id);
    }
  }, [expanded]);

  const submit = () => {
    const trimmed = handle.trim();
    if (!trimmed) return;
    const subject = encodeURIComponent("Event Ping Request — Coders' Club BBIT");
    const body = encodeURIComponent(
      `Hi Coders' Club BBIT,\n\nPlease notify me about upcoming sessions, hackathons, and club gatherings.\n\nContact / Handle: ${trimmed}\n`
    );
    window.location.href = `mailto:${clubEmail}?subject=${subject}&body=${body}`;
    setSent(true);
    setHandle('');
    setExpanded(false);
    window.setTimeout(() => setSent(false), 3200);
  };

  return (
    <motion.div
      ref={containerRef}
      layout
      transition={
        reduced
          ? { duration: 0 }
          : { type: 'spring', stiffness: 260, damping: 22, mass: 0.9 }
      }
      style={{ borderRadius: 9999 }}
      className={cn(
        'relative inline-flex items-center overflow-hidden border transition-colors',
        expanded
          ? 'w-full max-w-sm border-violet/45 bg-ink-2 p-1 shadow-[0_12px_32px_rgba(155,109,255,0.2)]'
          : 'w-auto border-violet/35 bg-violet/12 hover:border-violet/60 hover:bg-violet/18'
      )}
    >
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex cursor-pointer items-center gap-2 px-4 py-2.5 font-mono-tech text-[10.5px] tracking-[0.22em] text-violet-soft uppercase transition-colors hover:text-white"
        >
          {sent ? (
            <>
              <Check className="h-3.5 w-3.5 text-terminal" />
              <span className="text-terminal">Mail composer opened</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5 text-violet" />
              <span>Notify me on next event</span>
            </>
          )}
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex w-full items-center gap-1.5 pl-3"
        >
          <input
            ref={inputRef}
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setExpanded(false);
            }}
            placeholder="Your email or @discord…"
            aria-label="Your email or Discord handle for event notifications"
            className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-white/35 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!handle.trim()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-mono-tech text-[10px] font-semibold tracking-[0.16em] text-ink uppercase transition-colors hover:bg-violet-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Ping</span>
            <Send className="h-3 w-3" />
          </button>
        </form>
      )}
    </motion.div>
  );
}
