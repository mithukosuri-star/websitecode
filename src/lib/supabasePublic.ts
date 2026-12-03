import { createClient } from '@supabase/supabase-js';

/**
 * Public-site Supabase client.
 *
 * Uses only the anon/publishable key. Every write goes through RLS policies:
 * `join_applications` and `contact_messages` accept anonymous INSERTs and
 * nothing else, so this client can neither read other applicants' data nor
 * touch any admin-managed table.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const publicClient = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder-anon-key',
  {
    auth: {
      // The public site never signs anyone in; skip session persistence
      // so a visitor's browser is not given an auth storage entry.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);

export function publicErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      if (/duplicate key/i.test(message)) {
        return 'An application with this email already exists. We will be in touch soon.';
      }
      if (/row-level security/i.test(message)) {
        return 'This submission was rejected by the server. Please refresh and try again.';
      }
      return message;
    }
  }
  return fallback;
}
