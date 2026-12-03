import { createClient } from '@supabase/supabase-js';

/**
 * Browser Supabase client.
 *
 * Only the PUBLIC anon/publishable key is ever used here — every `VITE_*`
 * variable is inlined into the client bundle, so a secret/service_role key
 * would be readable by anyone. All privileged operations are gated by
 * Postgres RLS policies that call `public.is_admin()` server-side.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  console.warn(
    '[admin] Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
  );
}

export const supabaseUrl = url ?? '';

export const supabase = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'coderclub-admin-auth',
    },
  }
);

/** Public URL for an object in the `media` storage bucket. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!supabaseUrl) return null;
  return `${supabaseUrl}/storage/v1/object/public/media/${path.replace(/^\/+/, '')}`;
}

/** Human-readable message from a Supabase/Postgrest error. */
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      if (/duplicate key/i.test(message)) return 'That record already exists.';
      if (/row-level security/i.test(message))
        return 'Your account is not allowed to perform this action.';
      return message;
    }
  }
  return fallback;
}
