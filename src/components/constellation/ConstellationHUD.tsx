import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Maximize2,
  Minimize2,
  Orbit,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { PublicConstellationNode } from '../../lib/publicMembers';
import { cn, getInitials } from '../../lib/utils';
import { FluidTabs, type FluidTabItem } from '../ui/WatermelonPrimitives';
import { GROUP_VISUAL_META, matchesMemberSearch } from './constellationMath';

interface ConstellationTopBarProps {
  filterTabs: FluidTabItem[];
  activeFilter: string;
  onFilterChange: (group: string) => void;
  nodes: PublicConstellationNode[];
  failedPhotos: Set<string>;
  onSearchSelectNode: (id: string) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function ConstellationTopBar({
  filterTabs,
  activeFilter,
  onFilterChange,
  nodes,
  failedPhotos,
  onSearchSelectNode,
  isFullscreen,
  onToggleFullscreen,
}: ConstellationTopBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const results = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    return nodes.filter((n) => matchesMemberSearch(n, trimmed)).slice(0, 7);
  }, [nodes, query]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const pickNode = (node: PublicConstellationNode) => {
    onSearchSelectNode(node.id);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="relative z-30 flex flex-col gap-3 border-b border-white/8 bg-[#090612]/90 px-4 py-3.5 backdrop-blur-xl sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-violet" />
          <span className="font-mono-tech text-[10px] tracking-[0.24em] text-white/80 uppercase">
            3D Member Universe
          </span>
          <span className="hidden rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono-tech text-[8.5px] tracking-[0.2em] text-emerald-300 uppercase sm:inline-block">
            {nodes.length} Live Nodes
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <FluidTabs
          ariaLabel="Filter 3D constellation by club division"
          tabs={filterTabs}
          activeId={activeFilter}
          onChange={onFilterChange}
        />

        {/* Search-to-Node Combobox */}
        <div ref={searchWrapRef} className="relative">
          <div
            className={cn(
              'flex h-9 w-52 items-center gap-2 rounded-full border bg-[#07050e]/90 px-3 transition-all sm:w-60',
              open || query
                ? 'border-violet/55 shadow-[0_0_24px_rgba(155,109,255,0.2)]'
                : 'border-white/10 hover:border-violet/40'
            )}
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-violet-soft" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightIdx(0);
                setOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  if (results.length > 0) {
                    setHighlightIdx((prev) => (prev + 1) % results.length);
                  }
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (results.length > 0) {
                    setHighlightIdx((prev) => (prev - 1 + results.length) % results.length);
                  }
                } else if (e.key === 'Enter') {
                  if (results[highlightIdx]) {
                    e.preventDefault();
                    pickNode(results[highlightIdx]);
                  }
                } else if (e.key === 'Escape') {
                  setQuery('');
                  setOpen(false);
                  inputRef.current?.blur();
                }
              }}
              placeholder="Locate member or role…"
              aria-label="Search member node in 3D constellation"
              className="min-w-0 flex-1 bg-transparent font-mono-tech text-[10.5px] text-white placeholder:text-white/35 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setHighlightIdx(0);
                  inputRef.current?.focus();
                }}
                aria-label="Clear member search"
                className="cursor-pointer rounded-full p-0.5 text-white/45 transition-colors hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <AnimatePresence>
            {open && query.trim().length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                role="listbox"
                aria-label="Matching constellation nodes"
                className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-violet/35 bg-[#0c0818]/98 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_30px_rgba(155,109,255,0.2)] backdrop-blur-2xl"
              >
                {results.length > 0 ? (
                  results.map((item, idx) => {
                    const active = idx === highlightIdx;
                    const color = GROUP_VISUAL_META[item.group]?.color ?? '#9b6dff';
                    const hasPhoto =
                      Boolean(item.photoUrl) && !failedPhotos.has(item.photoUrl!);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setHighlightIdx(idx)}
                        onClick={() => pickNode(item)}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                          active ? 'bg-violet/20 text-white' : 'text-white/80 hover:bg-white/[0.05]'
                        )}
                      >
                        <span
                          style={{ borderColor: `${color}88` }}
                          className="size-8 shrink-0 overflow-hidden rounded-full border bg-ink-3"
                        >
                          {hasPhoto ? (
                            <img
                              src={item.photoUrl!}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : (
                            <span className="flex size-full items-center justify-center font-display text-[10px] font-semibold text-violet-soft">
                              {getInitials(item.name)}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-display text-xs font-semibold text-white">
                            {item.name}
                          </span>
                          <span className="block truncate font-mono-tech text-[9.5px] tracking-[0.12em] text-emerald-300/90 uppercase">
                            {item.role} · {item.group}
                          </span>
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="px-3 py-4 text-center font-mono-tech text-[10px] tracking-[0.15em] text-white/45 uppercase">
                    No matching member nodes
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Fullscreen Toggle */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen constellation' : 'Enter fullscreen constellation'}
          title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Explore in Fullscreen'}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-[#07050e]/90 px-3.5 font-mono-tech text-[10px] tracking-[0.16em] text-white/80 uppercase transition-all hover:border-violet/55 hover:bg-violet/15 hover:text-white"
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="h-3.5 w-3.5 text-violet-soft" />
              <span className="hidden sm:inline">Exit</span>
            </>
          ) : (
            <>
              <Maximize2 className="h-3.5 w-3.5 text-violet-soft" />
              <span className="hidden sm:inline">Expand</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

interface ViewportControlsProps {
  autoOrbit: boolean;
  onToggleAutoOrbit: () => void;
  onResetCamera: () => void;
  hasSelectionFocus: boolean;
  edgeCount: number;
}

export function ConstellationViewportControls({
  autoOrbit,
  onToggleAutoOrbit,
  onResetCamera,
  hasSelectionFocus,
  edgeCount,
}: ViewportControlsProps) {
  return (
    <>
      {/* Top-Left Camera Action Pills */}
      <div className="pointer-events-auto absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onResetCamera}
          title="Reset camera to full constellation overview"
          className={cn(
            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-tech text-[9.5px] tracking-[0.18em] uppercase backdrop-blur-xl transition-all',
            hasSelectionFocus
              ? 'border-violet/55 bg-violet/20 text-white shadow-[0_0_20px_rgba(155,109,255,0.3)] hover:bg-violet/30'
              : 'border-white/10 bg-[#080612]/80 text-white/70 hover:border-violet/45 hover:text-white'
          )}
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset View</span>
        </button>

        <button
          type="button"
          onClick={onToggleAutoOrbit}
          aria-pressed={autoOrbit}
          title="Toggle ambient orbital rotation"
          className={cn(
            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-tech text-[9.5px] tracking-[0.18em] uppercase backdrop-blur-xl transition-all',
            autoOrbit
              ? 'border-emerald-400/40 bg-emerald-400/12 text-emerald-300'
              : 'border-white/10 bg-[#080612]/80 text-white/55 hover:border-white/25 hover:text-white'
          )}
        >
          <Orbit className="h-3 w-3" />
          <span>Orbit {autoOrbit ? 'On' : 'Paused'}</span>
        </button>
      </div>

      {/* Bottom Telemetry & Legend Strip */}
      <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="hidden items-center gap-3 rounded-full border border-white/8 bg-[#07050f]/80 px-3.5 py-1.5 font-mono-tech text-[9px] tracking-[0.18em] text-white/60 uppercase backdrop-blur-md sm:inline-flex">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#9b6dff]" />
            Leadership & Leads
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#3ecf8e]" />
            Active / Advisory
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#38bdf8]" />
            Core & Divisions
          </span>
        </div>

        <div className="rounded-full border border-white/8 bg-[#07050f]/80 px-3 py-1.5 font-mono-tech text-[8.5px] tracking-[0.2em] text-white/45 uppercase backdrop-blur-md">
          Drag to Rotate · Scroll to Zoom · {edgeCount} Links
        </div>
      </div>
    </>
  );
}
