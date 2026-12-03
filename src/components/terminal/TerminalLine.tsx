export type LineTone =
  | 'default'
  | 'muted'
  | 'faint'
  | 'violet'
  | 'soft'
  | 'terminal'
  | 'white'
  | 'danger'
  | 'heading';

export interface LineSegment {
  text: string;
  tone?: LineTone;
}

export interface TerminalLineData {
  id: string;
  kind: 'output' | 'input';
  segments: LineSegment[];
}

const TONE_CLASS: Record<LineTone, string> = {
  default: 'text-white/80',
  muted: 'text-white/50',
  faint: 'text-white/25',
  violet: 'text-violet',
  soft: 'text-violet-soft',
  terminal: 'text-terminal',
  white: 'text-white',
  danger: 'text-[#ff8f8f]',
  heading: 'text-white font-medium',
};

export function TerminalLine({ line }: { line: TerminalLineData }) {
  if (line.kind === 'input') {
    return (
      <div className="flex gap-2 whitespace-pre-wrap break-words">
        <span className="shrink-0 text-terminal/70">visitor@coders-club:~$</span>
        <span className="text-white">{line.segments.map((s) => s.text).join('')}</span>
      </div>
    );
  }

  if (line.segments.length === 0) {
    return <div className="h-[0.6em]" aria-hidden="true" />;
  }

  return (
    <div className="whitespace-pre-wrap break-words">
      {line.segments.map((seg, idx) => (
        <span key={idx} className={TONE_CLASS[seg.tone ?? 'default']}>
          {seg.text}
        </span>
      ))}
    </div>
  );
}
