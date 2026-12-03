import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, errorMessage } from './supabase';

type AuthState = 'loading' | 'signed-out' | 'admin' | 'forbidden' | 'unconfigured';

interface AuthContextValue {
  state: AuthState;
  session: Session | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  recheck: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Authorisation is decided by the database, not the client.
 *
 * `admin_users` has RLS enabled with NO policies for client roles, so the only
 * way to read it is through `is_admin()`. A signed-in user who is not in that
 * table gets an empty result and is treated as forbidden. The UI check is a
 * convenience layer — every table and storage bucket is separately protected
 * by RLS policies that repeat the same `public.is_admin()` check.
 */
async function checkIsAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_admin');
  if (error) throw error;
  return data === true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(isSupabaseConfigured ? 'loading' : 'unconfigured');
  const [session, setSession] = useState<Session | null>(null);

  const resolve = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession);
    if (!nextSession) {
      setState('signed-out');
      return;
    }
    try {
      const admin = await checkIsAdmin();
      setState(admin ? 'admin' : 'forbidden');
    } catch {
      setState('forbidden');
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) void resolve(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!cancelled) void resolve(nextSession);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [resolve]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { error: errorMessage(error, 'Unable to sign in.') };

    // Verify the account really is an administrator before letting it in.
    try {
      const admin = await checkIsAdmin();
      if (!admin) {
        await supabase.auth.signOut();
        return { error: 'This account does not have administrator access.' };
      }
    } catch {
      await supabase.auth.signOut();
      return { error: 'Could not verify administrator access. Please try again.' };
    }

    void resolve(data.session);
    return { error: null };
  }, [resolve]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setState('signed-out');
  }, []);

  const recheck = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await resolve(data.session);
  }, [resolve]);

  const value = useMemo<AuthContextValue>(
    () => ({ state, session, user: session?.user ?? null, signIn, signOut, recheck }),
    [state, session, signIn, signOut, recheck]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// The provider and its consumer hook intentionally share a module; keeping them
// together is clearer than splitting the context across files.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
