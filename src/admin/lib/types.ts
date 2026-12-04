export type ProjectStatus = 'Live' | 'In progress' | 'Completed' | 'Archived';

export interface StackItem {
  name: string;
  share: number;
}

export interface LinkItem {
  label: string;
  href: string;
}

export interface PipelineStep {
  id: string;
  label: string;
  detail: string;
  progress: number;
  status: string;
  metric: string;
}

export interface Project {
  id: string;
  title: string;
  status: ProjectStatus;
  year: string;
  domain: string;
  summary: string;
  stack: StackItem[];
  contributors: number;
  clone_cmd: string;
  links: LinkItem[];
  image_url: string | null;
  image_path: string | null;
  pipeline: PipelineStep[];
  featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type EventKind =
  | 'Weekly class'
  | 'College seminar'
  | 'Workshop'
  | 'Hackathon'
  | 'Meetup'
  | 'Other';

export interface ClubEvent {
  id: string;
  kind: EventKind;
  mode: string;
  title: string;
  description: string;
  starts_at: string | null;
  ends_at: string | null;
  location: string;
  poster_url: string | null;
  poster_path: string | null;
  capacity: number | null;
  registration_open: boolean;
  google_form_url: string | null;
  extras: string[];
  created_at: string;
  updated_at: string;
}

export type MemberGroup =
  | 'Leadership'
  | 'Domain leads'
  | 'Faculty & mentors'
  | 'Divisions'
  | 'Core team'
  | 'Member';

export interface Member {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  role: string;
  group_name: MemberGroup;
  department: string;
  year: string;
  bio: string;
  photo_url: string | null;
  photo_path: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  instagram_url: string | null;
  constellation_key: string | null;
  show_in_constellation: boolean;
  node_x: number | null;
  node_y: number | null;
  connect_to: string[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type RegistrationStatus = 'pending' | 'confirmed' | 'waitlisted' | 'cancelled' | 'attended';

export interface Registration {
  id: string;
  event_id: string;
  name: string;
  email: string;
  phone: string;
  roll_number: string;
  department: string;
  year: string;
  notes: string;
  status: RegistrationStatus;
  created_at: string;
  updated_at: string;
  events?: { title: string } | null;
}

export type MessageStatus = 'new' | 'read' | 'archived';

export interface ContactMessage {
  id: string;
  name: string;
  handle: string;
  message: string;
  source: string;
  status: MessageStatus;
  created_at: string;
  updated_at: string;
}

export type ApplicationStatus = 'new' | 'shortlisted' | 'accepted' | 'rejected';

export interface JoinApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  roll_number: string;
  department: string;
  year: string;
  domain: string;
  motivation: string;
  archetype: string;
  status: ApplicationStatus;
  notes: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export const PROJECT_STATUSES: ProjectStatus[] = ['Live', 'In progress', 'Completed', 'Archived'];
export const EVENT_KINDS: EventKind[] = [
  'Weekly class',
  'College seminar',
  'Workshop',
  'Hackathon',
  'Meetup',
  'Other',
];
export const MEMBER_GROUPS: MemberGroup[] = [
  'Leadership',
  'Domain leads',
  'Faculty & mentors',
  'Divisions',
  'Core team',
  'Member',
];
export const REGISTRATION_STATUSES: RegistrationStatus[] = [
  'pending',
  'confirmed',
  'waitlisted',
  'cancelled',
  'attended',
];
export const MESSAGE_STATUSES: MessageStatus[] = ['new', 'read', 'archived'];
export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'new',
  'shortlisted',
  'accepted',
  'rejected',
];
export const DOMAINS = [
  'Web Development',
  'AI / ML',
  'App Development',
  'Cybersecurity',
  'UI / UX',
  'Competitive Programming',
  'Open Source',
  'Other',
];
