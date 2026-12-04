import { createClient } from '@supabase/supabase-js';
import {
  FALLBACK_SUPABASE_KEY,
  FALLBACK_SUPABASE_URL,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
} from '@/lib/supabaseConfig';

/**
 * Admin-console Supabase client (PKCE).
 *
 * Isolated from the public site's anonymous client so public pages never touch
 * persisted admin credentials. Always validate sessions with `auth.getUser()`
 * and database RLS (`is_admin()`) — local storage contents are never trusted.
 */
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : FALLBACK_SUPABASE_URL,
  isSupabaseConfigured ? supabaseAnonKey : FALLBACK_SUPABASE_KEY,
  {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'coderclub-admin-auth',
    },
  }
);

export { errorMessage, isSupabaseConfigured, mediaUrl, supabaseConfigError } from '@/lib/supabaseConfig';
