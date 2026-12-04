import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useInView } from 'framer-motion';
import { ChevronRight, Terminal as TerminalIcon } from 'lucide-react';
import {
  allCommandNames,
  findCommand,
  makeLine,
  parseInput,
  QUICK_SUGGESTIONS,
  suggestClosest,
  WELCOME_LINES,
} from './commands';
import { TerminalLine, type TerminalLineData } from './TerminalLine';
import type { LineSegment } from './TerminalLine';

export function ClubTerminal({ onFocusChange }: { onFocusChange?: (focused: boolean) => void }) {
  const [lines, setLines] = useState<TerminalLineData[]>([]);
  const [queue, setQueue] = useState<TerminalLineData[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [caretOffset, setCaretOffset] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(containerRef, { once: true, margin: '-100px' });
  const bootedRef = useRef(false);

  const commandNames = useMemo(() => allCommandNames(), []);

  useEffect(() => {
    if (!inView || bootedRef.current) return;
    bootedRef.current = true;
    const timers = WELCOME_LINES.map((line, idx) => window.setTimeout(() => {
      setLines((prev) => [...prev, line]);
    }, 140 + idx * 170));
    return () => {
      timers.forEach(window.clearTimeout);
      bootedRef.current = false;
    };
  }, [inView]);

  // Drain queued output lines with a light typewriter cadence.
  useLayoutEffect(() => {
    if (queue.length === 0) return;
    const timer = window.setTimeout(() => {
      const chunk = queue.slice(0, Math.max(2, Math.ceil(queue.length / 8)));
      setQueue((prev) => prev.slice(chunk.length));
      setLines((prev) => [...prev, ...chunk]);
    }, 24);
    return () => window.clearTimeout(timer);
  }, [queue]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, queue.length]);

  useLayoutEffect(() => {
    setCaretOffset(measureRef.current?.offsetWidth ?? 0);
  }, [inputValue]);

  const runCommand = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;

      setLines((prev) => [...prev, makeLine([{ text: trimmed }], 'input')]);
      setHistory((prev) => (prev[prev.length - 1] === trimmed ? prev : [...prev, trimmed]));
      setHistoryIndex(null);
      setDraft('');
      setInputValue('');

      if (trimmed.toLowerCase() === 'clear') {
        setQueue([]);
        setLines([]);
        return;
      }

      const parsed = parseInput(trimmed);
      if (parsed.status === 'empty') return;
      if (parsed.status === 'too-long') {
        setQueue((prev) => [
          ...prev,
          makeLine([{ text: 'bash: input too long — keep it under 160 characters.', tone: 'danger' }]),
        ]);
        return;
      }
      if (parsed.status === 'chained') {
        setQueue((prev) => [
          ...prev,
          makeLine([
            { text: 'bash: chaining is disabled. ', tone: 'danger' },
            { text: 'This shell runs one predefined command at a time — nothing is executed.', tone: 'muted' },
          ]),
        ]);
        return;
      }

      const match = findCommand(parsed.command.name);
      if (match) {
        const { rows, error } = match.run(parsed.command.args);
        const mapped = rows.map((r) => makeLine(r));
        if (error) mapped.push(makeLine([]));
        setQueue((prev) => [...prev, ...mapped]);
        return;
      }

      const suggestion = suggestClosest(parsed.command.name, commandNames);
      const errLines: LineSegment[][] = [
        [{ text: `bash: ${parsed.command.name}: command not found`, tone: 'danger' as const }],
        [{ text: "Run 'help' to list the commands this shell understands.", tone: 'muted' as const }],
      ];
      if (suggestion) {
        errLines.push([
          { text: 'Did you mean ', tone: 'muted' as const },
          { text: `‘${suggestion}’`, tone: 'terminal' as const },
          { text: '?', tone: 'muted' as const },
        ]);
      }
      setQueue((prev) => [...prev, ...errLines.map((r) => makeLine(r)), makeLine([])]);
    },
    [commandNames]
  );

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(inputValue);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (history.length === 0) return;
      e.preventDefault();
      const nextIdx = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
      if (historyIndex === null) setDraft(inputValue);
      setHistoryIndex(nextIdx);
      setInputValue(history[nextIdx] ?? '');
      return;
    }
    if (e.key === 'ArrowDown') {
      if (historyIndex === null) return;
      e.preventDefault();
      const nextIdx = historyIndex + 1;
      if (nextIdx >= history.length) {
        setHistoryIndex(null);
        setInputValue(draft);
      } else {
        setHistoryIndex(nextIdx);
        setInputValue(history[nextIdx] ?? '');
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const partial = inputValue.trim().toLowerCase();
      if (!partial) return;
      const match = commandNames.find((c) => c.startsWith(partial));
      if (match) setInputValue(match);
      return;
    }
    if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      setLines([]);
      setQueue([]);
      inputRef.current?.focus();
      return;
    }
    if (e.key === 'Escape') {
      inputRef.current?.blur();
    }
  };

  const focusInput = () => {
    if (!window.matchMedia('(pointer: coarse)').matches) inputRef.current?.focus();
  };

  const clearAll = () => {
    setLines([]);
    setQueue([]);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="group/terminal relative" onClick={focusInput} data-cursor="true">
      <div className="relative overflow-hidden rounded-2xl border border-violet/25 bg-[linear-gradient(165deg,rgba(155,109,255,0.12),rgba(9,7,15,0.97)_58%)] backdrop-blur-xl">
        <div className="flex items-center gap-3 border-b border-white/8 bg-white/[0.03] px-4 py-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-terminal/75" />
          </div>
          <div className="ml-1 flex min-w-0 items-center gap-2 font-mono-tech text-[11px] tracking-[0.14em] text-white/55">
            <TerminalIcon className="h-3.5 w-3.5 shrink-0 text-violet" />
            <span className="truncate">visitor@coders-club: ~</span>
          </div>
          <span className="ml-auto hidden shrink-0 rounded-full border border-white/10 px-2.5 py-1 font-mono-tech text-[9px] tracking-[0.22em] text-white/35 uppercase sm:block">
            bash · simulated
          </span>
        </div>

        <div
          ref={scrollRef}
          className="relative h-[300px] overflow-y-auto overscroll-contain px-4 py-4 font-mono-tech text-[12.5px] leading-[1.75] sm:h-[360px] sm:px-5 sm:text-[13px]"
          role="log"
          aria-live="polite"
          aria-label="Terminal output"
        >
          <div className="pointer-events-none absolute inset-0 opacity-[0.04]" aria-hidden="true">
            <div className="terminal-scanline h-8 w-full bg-gradient-to-b from-transparent via-white to-transparent" />
          </div>
          {lines.map((line) => (
            <TerminalLine key={line.id} line={line} />
          ))}
          {queue.length > 0 && <span className="animate-caret mt-1 inline-block h-[0.9em] w-[0.55em] bg-terminal/60" />}
          {lines.length === 0 && queue.length === 0 && (
            <span className="animate-caret inline-block h-[1em] w-[0.55em] bg-terminal" />
          )}
        </div>

        <div
          className="flex items-center gap-2 border-t border-white/8 bg-black/25 px-4 py-3 font-mono-tech text-[16px] sm:px-5 sm:text-[13px]"
          onClick={() => inputRef.current?.focus()}
        >
          <span className="hidden shrink-0 items-center gap-2 text-[13px] sm:flex">
            <span className="text-terminal">visitor@coders-club</span>
            <span className="text-white/35">:~$</span>
          </span>
          <span className="shrink-0 text-terminal sm:hidden">$</span>
          <span className="relative min-h-[1.6em] flex-1">
            <span ref={measureRef} className="pointer-events-none invisible block min-h-[1.6em] whitespace-pre text-white">
              {inputValue}
            </span>
            <span
              aria-hidden="true"
              style={{ left: `${caretOffset}px` }}
              className="animate-caret pointer-events-none absolute top-1/2 h-[1.05em] w-[0.55em] -translate-y-1/2 bg-terminal"
            />
            <input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={onKeyDown}
              onFocus={() => onFocusChange?.(true)}
              onBlur={() => onFocusChange?.(false)}
              aria-label="Terminal command input"
              placeholder="type a command…"
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="send"
              className="absolute inset-0 w-full bg-transparent text-white caret-transparent outline-none placeholder:text-white/25"
            />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-white/8 bg-white/[0.02] px-4 py-3 sm:px-5">
          <span className="flex items-center gap-1 font-mono-tech text-[9.5px] tracking-[0.22em] text-white/30 uppercase">
            <ChevronRight className="h-3 w-3" />
            run
          </span>
          {QUICK_SUGGESTIONS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                runCommand(cmd);
              }}
              className="cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono-tech text-[10.5px] text-white/70 transition-colors hover:border-violet/60 hover:bg-violet/15 hover:text-white"
            >
              {cmd}
            </button>
          ))}
          <span className="ml-auto hidden items-center gap-3 font-mono-tech text-[9.5px] tracking-[0.2em] text-white/30 uppercase md:flex">
            <span>↑↓ history</span>
            <span>tab complete</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clearAll();
              }}
              className="cursor-pointer transition-colors hover:text-white"
            >
              ctrl+l clear
            </button>
          </span>
        </div>
      </div>
      <p className="mt-4 font-mono-tech text-[10px] leading-relaxed tracking-[0.2em] text-white/30 uppercase">
        Simulated shell · {allCommandNames().length} aliases · zero system access
      </p>
    </div>
  );
}
