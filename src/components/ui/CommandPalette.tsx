import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Compass,
  Copy,
  Layers,
  Search,
  Sparkles,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import {
  CLUB,
  CONSTELLATION_NODES,
  DOMAINS,
  NAV_LINKS,
} from '../../data/clubData';
import { cn, usePrefersReducedMotion } from '../../lib/utils';
import { openJoinClubModal } from '../../lib/joinModal';
import { useDialogFocus } from '../../lib/useDialogFocus';

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  section: 'Navigation' | 'Technical Domains' | 'Team & Nodes' | 'Quick Actions';
  icon: ReactNode;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Reference: Watermelon UI `command-search`
 * Adapted to Coders' Club BBIT obsidian/violet aesthetic.
 * Supports Cmd/Ctrl+K, "/" shortcut outside inputs, arrow keys, Enter & Escape.
 */
export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const dialogRef = useDialogFocus(open);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedToast, setCopiedToast] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reduced = usePrefersReducedMotion();

  const jumpToHash = (hash: string) => {
    onClose();
    const el = document.querySelector(hash);
    if (el) {
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      window.history.replaceState(null, '', hash);
    }
  };

  const items: CommandItem[] = useMemo(
    () => [
      ...NAV_LINKS.map((nav, idx) => ({
        id: `nav-${nav.href}`,
        title: nav.label,
        subtitle: `Jump to ${nav.label.toLowerCase()} section`,
        section: 'Navigation' as const,
        icon: <Compass className="h-3.5 w-3.5" />,
        shortcut: `0${idx + 1}`,
        action: () => jumpToHash(nav.href),
      })),
      {
        id: 'nav-join',
        title: 'Join & Builder Vibe Check',
        subtitle: 'Take the 3-step builder quiz & claim your club spot',
        section: 'Navigation' as const,
        icon: <Sparkles className="h-3.5 w-3.5" />,
        shortcut: '07',
        action: () => jumpToHash('#join'),
      },
      ...DOMAINS.map((dom) => ({
        id: `dom-${dom.id}`,
        title: dom.title,
        subtitle: `${dom.tags.join(' · ')} — 3D sculpture`,
        section: 'Technical Domains' as const,
        icon: <Layers className="h-3.5 w-3.5" />,
        action: () => {
          window.dispatchEvent(
            new CustomEvent('coders:select-domain', { detail: dom.id })
          );
          jumpToHash('#domains');
        },
      })),
      ...CONSTELLATION_NODES.slice(0, 9).map((node) => ({
        id: `node-${node.id}`,
        title: node.name,
        subtitle: `${node.role} · ${node.group}`,
        section: 'Team & Nodes' as const,
        icon: <Users className="h-3.5 w-3.5" />,
        action: () => {
          window.dispatchEvent(
            new CustomEvent('coders:select-member', { detail: node.id })
          );
          jumpToHash('#team');
        },
      })),
      {
        id: 'act-portal',
        title: "Apply to Join Coders' Club",
        subtitle: 'Open membership application form',
        section: 'Quick Actions' as const,
        icon: <ArrowUpRight className="h-3.5 w-3.5" />,
        shortcut: 'JOIN',
        action: () => {
          onClose();
          openJoinClubModal();
        },
      },
      {
        id: 'act-discord',
        title: 'Join Coders’ Club Discord',
        subtitle: CLUB.socials[1].handle,
        section: 'Quick Actions' as const,
        icon: <ArrowUpRight className="h-3.5 w-3.5" />,
        shortcut: 'CHAT',
        action: () => {
          onClose();
          window.open(CLUB.socials[1].href, '_blank', 'noopener,noreferrer');
        },
      },
      {
        id: 'act-terminal',
        title: 'Launch Interactive Club Shell',
        subtitle: 'Query members, projects & events via Bash terminal',
        section: 'Quick Actions' as const,
        icon: <Terminal className="h-3.5 w-3.5" />,
        shortcut: 'SH',
        action: () => jumpToHash('#terminal'),
      },
      {
        id: 'act-copy-email',
        title: 'Copy Official Club Email',
        subtitle: CLUB.email,
        section: 'Quick Actions' as const,
        icon: <Copy className="h-3.5 w-3.5" />,
        action: async () => {
          try {
            await navigator.clipboard.writeText(CLUB.email);
            setCopiedToast(true);
            setTimeout(() => {
              setCopiedToast(false);
              onClose();
            }, 900);
          } catch {
            onClose();
          }
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduced]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        it.section.toLowerCase().includes(q)
    );
  }, [items, query]);

  const grouped = useMemo(() => {
    const sections: Array<{
      name: CommandItem['section'];
      entries: Array<{ item: CommandItem; flatIndex: number }>;
    }> = [];
    let flatIdx = 0;
    for (const secName of [
      'Navigation',
      'Technical Domains',
      'Team & Nodes',
      'Quick Actions',
    ] as const) {
      const matching = filtered.filter((i) => i.section === secName);
      if (matching.length > 0) {
        sections.push({
          name: secName,
          entries: matching.map((item) => ({ item, flatIndex: flatIdx++ })),
        });
      }
    }
    return sections;
  }, [filtered]);

  useEffect(() => {
    // Synchronize with the browser or reset transient UI state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) {
      // Synchronize with the browser or reset transient UI state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery('');
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(timer);
    };
  }, [open]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (filtered.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filtered[activeIndex]?.action();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh] sm:pt-[15vh]"
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Club command palette"
          onKeyDown={onKeyDown}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-ink/80 backdrop-blur-md"
          />

          <motion.div
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: -14, scale: 0.96, filter: 'blur(6px)' }
            }
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: -10, scale: 0.97, filter: 'blur(4px)' }
            }
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="glass-tactile relative z-10 w-full max-w-xl overflow-hidden rounded-3xl border border-violet/30"
          >
            {/* Search input header */}
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <Search className="h-4 w-4 shrink-0 text-violet-soft" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to section, 3D domain, team member, or action…"
                aria-label="Search club sections, domains, team members, and actions"
                className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-white/35 focus:outline-none"
              />
              {copiedToast && (
                <span className="rounded-full border border-terminal/40 bg-terminal/15 px-2.5 py-0.5 font-mono-tech text-[10px] tracking-[0.18em] text-terminal uppercase">
                  Copied!
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/60 transition-colors hover:border-violet/50 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Sectioned Results */}
            <div className="max-h-[56vh] overflow-y-auto overscroll-contain p-2.5">
              {grouped.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="font-mono-tech text-xs tracking-[0.2em] text-white/45 uppercase">
                    No matching nodes for “{query}”
                  </p>
                  <p className="mt-1.5 text-xs text-mist">
                    Try searching “Web”, “Akash”, “Events”, or “Terminal”.
                  </p>
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.name} className="mb-3 last:mb-0">
                    <div className="px-3 py-1.5 font-mono-tech text-[9.5px] tracking-[0.26em] text-white/35 uppercase">
                      {group.name}
                    </div>
                    <div className="space-y-0.5">
                      {group.entries.map(({ item, flatIndex }) => {
                        const isSelected = flatIndex === activeIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={item.action}
                            className={cn(
                              'relative flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors',
                              isSelected ? 'text-white' : 'text-white/75 hover:text-white'
                            )}
                          >
                            {isSelected && (
                              <motion.span
                                layoutId="cmd-palette-highlight"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 34,
                                }}
                                className="absolute inset-0 rounded-2xl border border-violet/35 bg-violet/15"
                              />
                            )}
                            <span className="relative z-10 flex min-w-0 items-center gap-3">
                              <span
                                className={cn(
                                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors',
                                  isSelected
                                    ? 'border-violet/45 bg-violet/20 text-violet-soft'
                                    : 'border-white/10 bg-white/[0.03] text-white/50'
                                )}
                              >
                                {item.icon}
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">
                                  {item.title}
                                </span>
                                <span className="block truncate font-mono-tech text-[10.5px] text-white/45">
                                  {item.subtitle}
                                </span>
                              </span>
                            </span>
                            {item.shortcut && (
                              <span className="relative z-10 shrink-0 rounded-md border border-white/10 bg-ink/80 px-2 py-0.5 font-mono-tech text-[9.5px] tracking-[0.18em] text-white/45 uppercase">
                                {item.shortcut}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Keyboard hint bar */}
            <div className="flex items-center justify-between border-t border-white/8 bg-black/30 px-5 py-2.5 font-mono-tech text-[9.5px] tracking-[0.22em] text-white/35 uppercase">
              <div className="flex items-center gap-4">
                <span>↑↓ navigate</span>
                <span>↵ select</span>
                <span>esc close</span>
              </div>
              <span className="text-violet-soft/75">Coders’ Club Index</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
