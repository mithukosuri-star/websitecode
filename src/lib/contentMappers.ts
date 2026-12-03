import type { EventRecord, ProjectItem, TeamPerson } from '../data/clubData';
import { asArray, asString, formatEventDate, formatEventTime } from './usePublicContent';
import { resolvePhoto, type PublicMember } from './publicQueries';

type Row = Record<string, unknown>;

const EVENT_KIND_LABEL: Record<string, string> = {
  'Weekly class': 'Weekly class',
  'College seminar': 'College seminar',
  Workshop: 'Workshop',
  Hackathon: 'Hackathon',
  Meetup: 'Meetup',
  Other: 'Session',
};

/** Undated drafts stay visible as upcoming until they are dated in the past. */
function eventTiming(row: Row): 'upcoming' | 'archived' {
  const raw = asString(row.ends_at) || asString(row.starts_at);
  if (!raw) return 'upcoming';
  const at = Date.parse(raw);
  return Number.isNaN(at) || at > Date.now() ? 'upcoming' : 'archived';
}

/** Shape `EventRecord` expects only allows two kinds, so widen via cast. */
export function mapEvent(row: Row): EventRecord {
  const kind = EVENT_KIND_LABEL[asString(row.kind)] ?? 'Weekly class';
  const poster = resolvePhoto(asString(row.poster_url) || asString(row.poster_path));
  return {
    id: asString(row.id),
    kind: kind as EventRecord['kind'],
    mode: asString(row.mode, 'Offline'),
    title: asString(row.title, 'Untitled event'),
    description: asString(row.description),
    date: formatEventDate(row.starts_at),
    time: formatEventTime(row.starts_at),
    location: asString(row.location, 'BBIT'),
    extras: asArray<string>(row.extras),
    poster,
    // Computed once here rather than during render, so the view stays pure.
    // An event with no date yet is upcoming if its window has not closed.
    timing: eventTiming(row),
  };
}

export function mapProject(row: Row): ProjectItem {
  const pipeline = asArray<Record<string, unknown>>(row.pipeline).map((step, index) => ({
    id: asString(step.id, `step-${index}`),
    label: asString(step.label, 'Step'),
    detail: asString(step.detail),
    progress: typeof step.progress === 'number' ? step.progress : 1,
    status: (step.status === 'ready' ? 'ready' : 'verified') as 'verified' | 'ready',
    metric: asString(step.metric),
  }));

  return {
    id: asString(row.id),
    title: asString(row.title, 'Untitled project'),
    status: asString(row.status, 'In progress'),
    year: asString(row.year),
    domain: asString(row.domain),
    summary: asString(row.summary),
    stack: asArray<{ name: string; share: number }>(row.stack),
    contributors: typeof row.contributors === 'number' ? row.contributors : 0,
    cloneCmd: asString(row.clone_cmd),
    links: asArray<{ label: string; href: string }>(row.links),
    image: asString(row.image_url) || asString(row.image_path),
    pipeline,
  };
}

export function mapMember(row: Row): PublicMember {
  const group = asString(row.group_name, 'Member');
  return {
    name: asString(row.name, 'Member'),
    role: asString(row.role, 'Member'),
    group:
      group === 'Leadership' || group === 'Domain leads' || group === 'Faculty & mentors'
        ? (group as TeamPerson['group'])
        : 'Domain leads',
    photo: resolvePhoto(asString(row.photo_url) || asString(row.photo_path)),
    meta: asString(row.department),
    bio: asString(row.bio),
  };
}
