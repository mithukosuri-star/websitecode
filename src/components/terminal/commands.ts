import {
  CLUB,
  DOMAINS,
  CORE_ACTIVITIES,
  HALL_OF_FAME,
  PROJECTS,
  PROJECT_INVENTORY,
  LEADERSHIP,
  DOMAIN_LEADS,
  FACULTY_MENTORS,
  ABOUT_STORY,
} from '../../data/clubData';
import { getLatestPublicEvents } from '../../lib/publicEvents';
import type { LineSegment, LineTone, TerminalLineData } from './TerminalLine';

export interface ShellCommand {
  name: string;
  aliases?: string[];
  summary: string;
  hidden?: boolean;
  run: (args: string[]) => { rows: LineSegment[][]; error?: boolean };
}

const heading = (text?: string): LineSegment[] => {
  if (!text) return [{ text: '─'.repeat(44), tone: 'faint' }];
  const dashes = Math.max(3, 44 - text.length - 2);
  return [
    { text: text.toUpperCase(), tone: 'heading' },
    { text: ' ', tone: 'faint' },
    { text: '─'.repeat(dashes), tone: 'faint' },
  ];
};

const blank = (): LineSegment[] => [];
const kv = (k: string, v: string, tone: LineTone = 'terminal'): LineSegment[] => [
  { text: `  ${k}`.padEnd(22), tone: 'muted' },
  { text: v, tone },
];
const bullet = (text: string, tone: LineTone = 'default'): LineSegment[] => [
  { text: '  • ', tone: 'violet' },
  { text, tone },
];
const plain = (text: string, tone: LineTone = 'default'): LineSegment[] => [{ text, tone }];
const indented = (text: string, tone: LineTone = 'default'): LineSegment[] => [
  { text: '  ', tone: 'faint' },
  { text, tone },
];
const link = (label: string, href: string): LineSegment[] => [
  { text: '  ↳ ', tone: 'faint' },
  { text: label, tone: 'soft' },
  { text: '  ', tone: 'faint' },
  { text: href, tone: 'terminal' },
];

export const COMMANDS: ShellCommand[] = [
  {
    name: 'help',
    aliases: ['ls', 'commands', '?'],
    summary: 'List the commands this shell understands',
    run: () => {
      const visible = COMMANDS.filter((c) => !c.hidden);
      return {
        rows: [
          heading('shell commands'),
          blank(),
          ...visible.map((c) => kv(c.name, c.summary, 'soft')),
          blank(),
          plain('  Aliases: team → members · domains → skills · socials → contact', 'muted'),
          plain('  Keys: ↑ / ↓ history · Tab completes · Ctrl+L clears', 'muted'),
          plain('  Every command is predefined and safe — nothing is executed.', 'muted'),
        ],
      };
    },
  },
  {
    name: 'about',
    aliases: ['club', 'info'],
    summary: 'Who we are and what we stand for',
    run: () => ({
      rows: [
        heading('about'),
        blank(),
        plain(`${CLUB.name} · ${CLUB.collegeFull}`),
        plain(`${CLUB.city} · established ${CLUB.established} · founded by ${CLUB.founder}`, 'muted'),
        blank(),
        indented(ABOUT_STORY.tagline, 'soft'),
        blank(),
        plain(ABOUT_STORY.body.slice(0, 196).trimEnd() + '…', 'muted'),
        blank(),
        kv('mission', ABOUT_STORY.mission.points[0], 'default'),
        kv('', ABOUT_STORY.mission.points[1], 'default'),
        kv('vision', ABOUT_STORY.vision.points[0], 'default'),
        kv('', ABOUT_STORY.vision.points[1], 'default'),
        blank(),
        plain("  Run 'skills' for the domains we work in.", 'muted'),
      ],
    }),
  },
  {
    name: 'projects',
    aliases: ['project', 'builds'],
    summary: 'Archive of club-built software',
    run: () => {
      const p = PROJECTS[0];
      return {
        rows: [
          heading('project archive'),
          blank(),
          kv('id', `#${p.id}`, 'violet'),
          kv('title', p.title, 'white'),
          kv('domain', p.domain, 'default'),
          kv('status', `${p.status} · ${p.year}`, 'terminal'),
          kv('stack', `${p.stack[0].name} ${p.stack[0].share}%`, 'default'),
          kv('contributors', `${p.contributors}`, 'default'),
          blank(),
          indented(p.summary, 'muted'),
          blank(),
          ...p.links.map((l) => link(l.label, l.href)),
          blank(),
          kv(
            'inventory',
            `${PROJECT_INVENTORY.total} total · ${PROJECT_INVENTORY.live} live · ${PROJECT_INVENTORY.inProgress} in progress`,
            'muted'
          ),
          plain(`  ${PROJECT_INVENTORY.endNote} — the next entry could be yours.`, 'muted'),
        ],
      };
    },
  },
  {
    name: 'events',
    aliases: ['event', 'hackathons', 'sessions'],
    summary: 'Sessions, classes and seminars',
    run: () => {
      const liveEvents = getLatestPublicEvents();
      const openCount = liveEvents.filter((e) => e.registrationOpen).length;
      return {
        rows: [
          heading('event registry'),
          blank(),
          kv(
            'status',
            liveEvents.length === 0
              ? '0 active · no sessions currently published'
              : `${openCount} open · ${liveEvents.length} total session${liveEvents.length === 1 ? '' : 's'}`,
            'terminal'
          ),
          blank(),
          ...(liveEvents.length === 0
            ? [plain('  No events scheduled yet. Check back soon!', 'muted'), blank()]
            : liveEvents.flatMap((e, idx) => [
                kv(`${String(idx + 1).padStart(2, '0')} · ${e.date}`, e.title, 'white'),
                indented(
                  `${e.kind} · ${e.time} · ${e.location}${e.registrationOpen ? ' · [OPEN]' : ''}`,
                  'muted'
                ),
                blank(),
              ])),
          heading('hall of fame'),
          blank(),
          ...HALL_OF_FAME.map((h) => kv(`${h.rank} · ${h.year}`, h.title, 'soft')),
          blank(),
          plain(`  Full registry: ${CLUB.eventsUrl}`, 'muted'),
        ],
      };
    },
  },
  {
    name: 'members',
    aliases: ['team', 'people'],
    summary: 'Leadership, leads and mentors',
    run: () => ({
      rows: [
        heading('members'),
        blank(),
        kv('active', '101+ verified members on the portal', 'terminal'),
        blank(),
        heading('leadership'),
        ...LEADERSHIP.map((m) => kv(m.role, m.name, 'white')),
        blank(),
        heading('domain leads'),
        ...DOMAIN_LEADS.map((m) => kv(m.role, m.name, 'white')),
        blank(),
        heading('faculty & mentors'),
        ...FACULTY_MENTORS.map((m) => kv(m.role, m.name, 'white')),
        blank(),
        plain(`  Directory: ${CLUB.membersUrl}`, 'muted'),
      ],
    }),
  },
  {
    name: 'skills',
    aliases: ['domains', 'stack'],
    summary: 'Technical domains the club works in',
    run: () => ({
      rows: [
        heading('technical domains'),
        blank(),
        ...DOMAINS.flatMap((d) => [
          kv(d.title.toLowerCase(), d.tags.join(' · '), 'soft'),
          indented(d.blurb, 'muted'),
          blank(),
        ]),
        heading('how we practise'),
        blank(),
        ...CORE_ACTIVITIES.slice(0, 4).map((a) => bullet(a.title, 'muted')),
        plain("  Run 'events' for the class schedule.", 'muted'),
      ],
    }),
  },
  {
    name: 'contact',
    aliases: ['socials', 'join', 'email'],
    summary: 'Reach the club and its socials',
    run: () => ({
      rows: [
        heading('contact'),
        blank(),
        kv('email', CLUB.email, 'terminal'),
        kv('campus', CLUB.collegeFull, 'default'),
        kv('address', CLUB.address, 'muted'),
        blank(),
        ...CLUB.socials.map((s) => link(s.label, s.href)),
        blank(),
        link('Club portal', CLUB.portal),
        link('Join the club', CLUB.joinUrl),
        blank(),
        plain('  Or use the mail form in the contact section below.', 'muted'),
      ],
    }),
  },
  {
    name: 'whoami',
    aliases: ['who', 'id'],
    summary: 'Who is behind this session',
    run: () => ({
      rows: [
        heading('whoami'),
        blank(),
        kv('user', 'visitor', 'terminal'),
        kv('role', 'a curious mind exploring Coders’ Club BBIT', 'default'),
        kv('shell', 'simulated — read-only, no OS access', 'muted'),
        kv('privileges', 'none required', 'muted'),
        blank(),
        plain("  Type 'help' to see what this account can run.", 'muted'),
      ],
    }),
  },
  {
    name: 'version',
    hidden: true,
    summary: 'Build information for this shell',
    run: () => ({
      rows: [
        kv('shell', 'coders-club-shell 2.6.0', 'soft'),
        kv('runtime', 'React + TypeScript + Vite', 'default'),
        kv('graphics', 'Three.js point clouds & WebGL sculpture', 'default'),
        kv('motion', 'Framer Motion', 'default'),
        kv('source', 'club data verified from codersclub.abvicky.in', 'muted'),
      ],
    }),
  },
  {
    name: 'sudo',
    hidden: true,
    summary: 'Try to escalate privileges',
    run: (args) => ({
      rows: [
        plain(`nice try${args.length ? ` — “${args.join(' ')}”` : ''}. This shell is simulated and runs`, 'danger'),
        plain("no real commands, so there is nothing to elevate. Try 'whoami'.", 'danger'),
      ],
      error: true,
    }),
  },
  {
    name: 'rm',
    hidden: true,
    summary: 'Nothing is deletable here',
    run: () => ({
      rows: [
        plain('refused: this shell has no filesystem and deletes nothing.', 'danger'),
        plain("The club archive stays exactly where it is. Try 'projects'.", 'muted'),
      ],
      error: true,
    }),
  },
  {
    name: 'exit',
    aliases: ['logout', 'quit'],
    hidden: true,
    summary: 'Close the session',
    run: () => ({
      rows: [
        plain('there is no session to close — the terminal is part of the page.'),
        plain('Scroll on, or run \'help\' to keep exploring.', 'muted'),
      ],
    }),
  },
];

export function allCommandNames(): string[] {
  const set = new Set<string>();
  for (const cmd of COMMANDS) {
    set.add(cmd.name);
    cmd.aliases?.forEach((a) => set.add(a));
  }
  return [...set].sort();
}

export function findCommand(name: string): ShellCommand | undefined {
  return COMMANDS.find((c) => c.name === name || c.aliases?.includes(name));
}

const MAX_LEN = 160;
const MAX_ARGS = 6;
const MAX_ARG_LEN = 64;
const DANGEROUS_TOKENS = [';', '&&', '||', '|', '&', '`', '$(', '>'];

export type ParsedCommand =
  | { status: 'empty' }
  | { status: 'too-long' }
  | { status: 'chained' }
  | { status: 'ok'; command: { name: string; args: string[]; raw: string } };

export function parseInput(raw: string): ParsedCommand {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { status: 'empty' };
  if (trimmed.length > MAX_LEN) return { status: 'too-long' };
  if (DANGEROUS_TOKENS.some((t) => trimmed.includes(t))) return { status: 'chained' };

  const [name, ...rest] = trimmed.split(' ');
  const args = rest.slice(0, MAX_ARGS).map((a) => a.slice(0, MAX_ARG_LEN));
  return { status: 'ok', command: { name: name.toLowerCase().slice(0, 32), args, raw: trimmed } };
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length + 1;
  const n = b.length + 1;
  let prev = Array.from({ length: n }, (_, i) => i);
  for (let i = 1; i < m; i++) {
    const curr = [i];
    for (let j = 1; j < n; j++) {
      const cost = prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, cost);
    }
    prev = curr;
  }
  return prev[n - 1];
}

export function suggestClosest(input: string, candidates: string[]): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    const dist = levenshtein(input.toLowerCase(), c.toLowerCase());
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  const threshold = Math.max(2, Math.floor((best?.length ?? 0) / 3));
  return bestDist <= threshold ? best : null;
}

let lineCounter = 0;
export function makeLine(segments: LineSegment[], kind: TerminalLineData['kind'] = 'output'): TerminalLineData {
  lineCounter += 1;
  return { id: `line-${lineCounter}`, kind, segments };
}

export const WELCOME_LINES: TerminalLineData[] = [
  makeLine([{ text: 'CODERS CLUB BBIT', tone: 'heading' }]),
  makeLine([{ text: 'Welcome, visitor.', tone: 'default' }]),
  makeLine([{ text: "Type 'help' to explore the system.", tone: 'soft' }]),
];

export const QUICK_SUGGESTIONS = ['help', 'about', 'projects', 'events', 'members', 'skills', 'contact', 'whoami', 'clear'];
