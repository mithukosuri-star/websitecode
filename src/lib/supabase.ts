import { createClient } from '@supabase/supabase-js';
import {
  FALLBACK_SUPABASE_KEY,
  FALLBACK_SUPABASE_URL,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseConfigError,
  supabaseUrl,
} from './supabaseConfig';

if (supabaseConfigError) {
  console.error(`[supabase] ${supabaseConfigError}`);
}

/**
 * Anonymous-only Supabase client for the public website.
 *
 * It never reads localStorage, never refreshes admin tokens and never processes
 * `?code=` / `#access_token=` auth redirects. Even when a club admin browses the
 * public homepage in the same browser, public queries and form submissions run
 * strictly under the `anon` role.
 */
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : FALLBACK_SUPABASE_URL,
  isSupabaseConfigured ? supabaseAnonKey : FALLBACK_SUPABASE_KEY,
  {
    auth: {
      flowType: 'pkce',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'coderclub-public-anon',
    },
  }
);

export {
  errorMessage,
  isSupabaseConfigured,
  mediaUrl,
  publicFormError,
  supabaseConfigError,
} from './supabaseConfig';
