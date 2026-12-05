import { safeImageUrl } from './safeUrl';

/**
 * Shared configuration & validation for browser Supabase clients.
 *
 * Only a public publishable (`sb_publishable_...`) or legacy `anon` JWT key may
 * ever be used in the browser. Secret keys are rejected at build time in
 * `vite.config.ts` AND refused again here at runtime so a misconfigured build
 * can never transmit a service-role credential from a visitor's browser.
 */
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  ''
).trim();

export function isUnsafeBrowserKey(key: string): boolean {
  if (!key) return false;
  if (/^sb_secret_/i.test(key)) return true;
  if (/^sb_publishable_/i.test(key)) return false;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
      const payload = JSON.parse(atob(padded)) as { role?: unknown };
      return payload.role !== 'anon';
    } catch {
      return true;
    }
  }
  // Unrecognized key format: fail closed rather than sending it to the API.
  return true;
}

function isValidProjectUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') return true;
    return (
      import.meta.env.DEV &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

const keyUnsafe = Boolean(rawKey && isUnsafeBrowserKey(rawKey));
export const supabaseConfigError: string | null = keyUnsafe
  ? 'A privileged or invalid Supabase key was detected in public environment variables. Refusing to initialize the browser client.'
  : rawUrl && !isValidProjectUrl(rawUrl)
    ? 'VITE_SUPABASE_URL must be a valid https:// URL.'
    : null;

export const isSupabaseConfigured = Boolean(
  rawUrl && rawKey && !supabaseConfigError && isValidProjectUrl(rawUrl)
);

export const supabaseUrl = isSupabaseConfigured ? rawUrl.replace(/\/+$/, '') : '';
export const supabaseAnonKey = isSupabaseConfigured ? rawKey : '';
export const FALLBACK_SUPABASE_URL = 'https://placeholder.supabase.co';
export const FALLBACK_SUPABASE_KEY = 'sb_publishable_placeholder';

/** Public URL for an object in the `media` storage bucket. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const direct = safeImageUrl(path);
  if (direct) return direct;
  if (!supabaseUrl || path.includes('..') || /[\r\n\\]/.test(path)) return null;
  const clean = path.replace(/^\/+/, '');
  if (!/^(projects|events|members)\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/.test(clean)) return null;
  return `${supabaseUrl}/storage/v1/object/public/media/${clean}`;
}

/** Signal admin session revalidation when PostgREST/Storage rejects permissions. */
export function notifyAuthFailure(error: unknown): void {
  if (typeof window === 'undefined' || !error || typeof error !== 'object') return;
  const err = error as { code?: unknown; status?: unknown; message?: unknown };
  const message = typeof err.message === 'string' ? err.message : '';
  if (
    err.code === '42501' ||
    err.code === 'PGRST301' ||
    err.status === 401 ||
    err.status === 403 ||
    /jwt (?:expired|invalid)|invalid refresh token/i.test(message)
  ) {
    window.dispatchEvent(new CustomEvent('coderclub:auth-failure'));
  }
}

/** Human-readable message for admin screens (where database detail is useful). */
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (!error) return fallback;
  notifyAuthFailure(error);
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      if (/duplicate key/i.test(message)) return 'That record already exists.';
      if (/row-level security|permission denied/i.test(message))
        return 'Your account is not allowed to perform this action.';
      return message;
    }
  }
  return fallback;
}

/**
 * Public-form error messages. Never expose raw PostgREST/Postgres internals
 * (constraint names, column names or SQL state details) to anonymous visitors.
 */
export function publicFormError(
  error: unknown,
  fallback = 'Could not submit right now. Please try again shortly.'
): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : '';
  if (/too many submissions|too many requests|rate limit/i.test(message)) {
    return 'Too many submissions. Please wait a few minutes and try again.';
  }
  if (/already registered for this event/i.test(message)) {
    return 'This email is already registered for this event.';
  }
  if (/already submitted an application/i.test(message)) {
    return 'You already submitted an application recently. Our team will be in touch.';
  }
  if (/this event is full/i.test(message)) return 'Sorry, this event is now full.';
  if (/registration is closed|event was not found/i.test(message)) {
    return 'Registration for this event is currently closed.';
  }
  if (/invalid (?:name|email|input|field)|valid email|please check your details/i.test(message)) {
    return 'Please check the form fields and try again.';
  }
  return fallback;
}
