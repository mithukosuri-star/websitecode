import { supabase } from './supabase';
import type { ClubEvent, Member, Project } from '../admin/lib/types';

/**
 * Public data & submission boundary.
 *
 * - Reads hit curated `security_barrier` views (`public_events`,
 *   `public_projects`, `public_members`) with explicit column lists. Anonymous
 *   clients have ZERO grants on the underlying tables.
 * - Writes go through validated, rate-limited `SECURITY DEFINER` RPCs. Direct
 *   table INSERT privileges are revoked, so bypassing the UI in DevTools hits
 *   the exact same server-side checks.
 */

const REQUEST_TIMEOUT_MS = 15_000;
const timeoutSignal = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS);

export const PUBLIC_EVENT_COLUMNS =
  'id,kind,mode,title,description,starts_at,ends_at,location,poster_url,poster_path,capacity,registration_open,google_form_url,extras,created_at,updated_at';

export const PUBLIC_PROJECT_COLUMNS =
  'id,title,status,year,domain,summary,stack,contributors,clone_cmd,links,image_url,image_path,pipeline,featured,sort_order,created_at,updated_at';

export const PUBLIC_MEMBER_COLUMNS =
  'id,name,role,group_name,department,year,bio,photo_url,photo_path,github_url,linkedin_url,instagram_url,constellation_key,show_in_constellation,node_x,node_y,connect_to,is_active,sort_order,created_at,updated_at';

/** Members as exposed by the curated public view (email/phone never leave the DB). */
export type PublicMemberRow = Omit<Member, 'email' | 'phone'>;

export async function fetchPublicEvents(): Promise<{ data: ClubEvent[]; error: unknown | null }> {
  const { data, error } = await supabase
    .from('public_events')
    .select(PUBLIC_EVENT_COLUMNS)
    .order('starts_at', { ascending: false })
    .limit(200)
    .abortSignal(timeoutSignal());
  return { data: (data ?? []) as ClubEvent[], error };
}

export async function fetchPublicProjects(): Promise<{ data: Project[]; error: unknown | null }> {
  const { data, error } = await supabase
    .from('public_projects')
    .select(PUBLIC_PROJECT_COLUMNS)
    .order('featured', { ascending: false })
    .order('sort_order', { ascending: true })
    .limit(100)
    .abortSignal(timeoutSignal());
  return { data: (data ?? []) as Project[], error };
}

export async function fetchPublicMembers(): Promise<{
  data: PublicMemberRow[];
  error: unknown | null;
}> {
  const { data, error } = await supabase
    .from('public_members')
    .select(PUBLIC_MEMBER_COLUMNS)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(500)
    .abortSignal(timeoutSignal());
  return { data: (data ?? []) as PublicMemberRow[], error };
}

export interface ContactSubmission {
  name: string;
  handle: string;
  message: string;
  /** Honeypot — must stay empty for real visitors. */
  website?: string;
  /** Single-use Cloudflare Turnstile token, when enabled for this deployment. */
  turnstileToken?: string;
}

interface EdgeErrorShape {
  error?: string;
}

/**
 * Submit through the `public-submit` Edge Function (origin allowlist, per-IP
 * rate limit, optional Turnstile). Falls back to the SQL RPC ONLY when the
 * Edge Function is not deployed (404) or unreachable at the network layer —
 * never on 4xx/429 rejections, so edge rate limits cannot be bypassed.
 */
async function submitPublic(
  action: 'contact' | 'join' | 'event',
  payload: Record<string, string>,
  rpcName: 'submit_contact_message' | 'submit_join_application' | 'register_for_event',
  rpcArgs: Record<string, string>,
  turnstileToken?: string
): Promise<{ error: unknown | null }> {
  try {
    const invoke = supabase.functions.invoke('public-submit', {
      body: {
        action,
        payload,
        ...(turnstileToken ? { turnstileToken } : {}),
      },
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Submission timed out.')), REQUEST_TIMEOUT_MS);
    });
    const { error } = await Promise.race([invoke, timeout]).finally(() => {
      if (timer) clearTimeout(timer);
    });

    if (!error) return { error: null };

    const ctx = (error as { context?: Response }).context;
    const status = ctx?.status;
    if (status === 404) {
      const direct = await supabase.rpc(rpcName, rpcArgs).abortSignal(timeoutSignal());
      return { error: direct.error };
    }
    if (ctx && typeof ctx.json === 'function') {
      const body = (await Promise.resolve(ctx.json()).catch(() => null)) as EdgeErrorShape | null;
      if (body?.error) return { error: new Error(body.error) };
    }
    if (error.name === 'FunctionsFetchError' || !ctx) {
      const direct = await supabase.rpc(rpcName, rpcArgs).abortSignal(timeoutSignal());
      return { error: direct.error };
    }
    return { error };
  } catch (err) {
    // Edge network failure: direct SQL RPC still enforces validation & SQL rate limits.
    if (err instanceof Error && /timed out|failed to fetch|network/i.test(err.message)) {
      try {
        const direct = await supabase.rpc(rpcName, rpcArgs).abortSignal(timeoutSignal());
        return { error: direct.error };
      } catch (directErr) {
        return { error: directErr };
      }
    }
    return { error: err };
  }
}

export async function submitContactMessage(input: ContactSubmission): Promise<{ error: unknown | null }> {
  const payload = {
    name: input.name.trim().slice(0, 120),
    handle: input.handle.trim().slice(0, 160),
    message: input.message.trim().slice(0, 4000),
    website: input.website ?? '',
  };
  return submitPublic('contact', payload, 'submit_contact_message', {
    p_name: payload.name,
    p_handle: payload.handle,
    p_message: payload.message,
    p_website: payload.website,
  }, input.turnstileToken);
}

export interface JoinSubmission {
  name: string;
  email: string;
  phone: string;
  rollNumber: string;
  department: string;
  year: string;
  domain: string;
  motivation: string;
  archetype: string;
  website?: string;
  turnstileToken?: string;
}

export async function submitJoinApplication(input: JoinSubmission): Promise<{ error: unknown | null }> {
  const payload = {
    name: input.name.trim().slice(0, 120),
    email: input.email.trim().toLowerCase().slice(0, 160),
    phone: input.phone.trim().slice(0, 24),
    rollNumber: input.rollNumber.trim().slice(0, 40),
    department: input.department.trim().slice(0, 80),
    year: input.year.trim().slice(0, 20),
    domain: input.domain.trim().slice(0, 60),
    motivation: input.motivation.trim().slice(0, 1000),
    archetype: input.archetype.trim().slice(0, 80),
    website: input.website ?? '',
  };
  return submitPublic('join', payload, 'submit_join_application', {
    p_name: payload.name,
    p_email: payload.email,
    p_phone: payload.phone,
    p_roll_number: payload.rollNumber,
    p_department: payload.department,
    p_year: payload.year,
    p_domain: payload.domain,
    p_motivation: payload.motivation,
    p_archetype: payload.archetype,
    p_website: payload.website,
  }, input.turnstileToken);
}

export interface EventRegistrationSubmission {
  eventId: string;
  name: string;
  email: string;
  phone: string;
  rollNumber: string;
  department: string;
  year: string;
  notes: string;
  website?: string;
  turnstileToken?: string;
}

export async function submitEventRegistration(
  input: EventRegistrationSubmission
): Promise<{ error: unknown | null }> {
  const payload = {
    eventId: input.eventId,
    name: input.name.trim().slice(0, 120),
    email: input.email.trim().toLowerCase().slice(0, 160),
    phone: input.phone.trim().slice(0, 40),
    rollNumber: input.rollNumber.trim().slice(0, 40),
    department: input.department.trim().slice(0, 80),
    year: input.year.trim().slice(0, 30),
    notes: input.notes.trim().slice(0, 1000),
    website: input.website ?? '',
  };
  return submitPublic('event', payload, 'register_for_event', {
    p_event_id: payload.eventId,
    p_name: payload.name,
    p_email: payload.email,
    p_phone: payload.phone,
    p_roll_number: payload.rollNumber,
    p_department: payload.department,
    p_year: payload.year,
    p_notes: payload.notes,
    p_website: payload.website,
  }, input.turnstileToken);
}
