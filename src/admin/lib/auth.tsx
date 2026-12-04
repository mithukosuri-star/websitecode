import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, errorMessage } from './supabase';

type AuthState = 'loading' | 'signed-out' | 'mfa-required' | 'admin' | 'forbidden' | 'unconfigured';

interface AuthContextValue {
  state: AuthState;
  session: Session | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  verifyMfa: (code: string) => Promise<{ error: string | null }>;
  cancelMfa: () => Promise<void>;
  signOut: () => Promise<void>;
  recheck: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Client-side idle lock complements the server-side inactivity timeout so an
// unattended open laptop clears rendered PII (applications/messages) quickly.
const CLIENT_IDLE_LOCK_MS = 20 * 60 * 1000;
const REVALIDATE_INTERVAL_MS = 3 * 60 * 1000;

/**
 * Authorization is always decided by the database, never by JWT claims alone.
 *
 * `admin_users` has RLS enabled with NO policies for client roles, so the only
 * way to check membership is `public.is_admin()` (security definer). Every table
 * and storage policy independently repeats this check on every request.
 */
async function checkIsAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_admin').abortSignal(AbortSignal.timeout(10_000));
  if (error) throw error;
  return data === true;
}

interface MfaStatus {
  needsChallenge: boolean;
  factorId: string | null;
}

/**
 * If an admin has enrolled TOTP (nextLevel === 'aal2'), an AAL1 password-only
 * session must complete the authenticator challenge before admin access opens.
 * Admins without TOTP enrolled are unaffected (nextLevel === 'aal1').
 */
async function getMfaStatus(): Promise<MfaStatus> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return { needsChallenge: false, factorId: null };
  if (data.nextLevel !== 'aal2' || data.currentLevel === 'aal2') {
    return { needsChallenge: false, factorId: null };
  }
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp?.find((f) => f.status === 'verified') ?? factors?.totp?.[0];
  return { needsChallenge: true, factorId: verified?.id ?? null };
}

function friendlySignInError(error: unknown): string {
  const raw = errorMessage(error, '');
  // Avoid account-enumeration / internal detail differences on the login screen.
  if (/invalid login credentials|email not confirmed|invalid grant/i.test(raw)) {
    return 'Invalid email or password.';
  }
  if (/too many requests|rate limit/i.test(raw)) {
    return 'Too many sign-in attempts. Please wait a few minutes and try again.';
  }
  return 'Unable to sign in. Please check your connection and try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(isSupabaseConfigured ? 'loading' : 'unconfigured');
  const [session, setSession] = useState<Session | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);

  // Monotonic operation token: late resolves from an older request can never
  // overwrite a newer sign-out / sign-in / revalidation result.
  const opRef = useRef(0);
  const mountedRef = useRef(true);
  const lastActivityRef = useRef(0);

  const applyResolution = useCallback((op: number, nextSession: Session | null, nextState: AuthState) => {
    if (!mountedRef.current || op !== opRef.current) return false;
    setSession(nextState === 'admin' ? nextSession : null);
    if (nextState !== 'mfa-required') setMfaFactorId(null);
    setState(nextState);
    return true;
  }, []);

  const revokeSession = useCallback(async (op: number, nextState: 'signed-out' | 'forbidden') => {
    if (op === opRef.current) {
      setSession(null);
      setMfaFactorId(null);
      setState(nextState);
    }
    await supabase.auth.signOut({ scope: 'global' }).catch(() => undefined);
  }, []);

  /**
   * Server-validated verification:
   *   1. `auth.getUser()` validates the access token (or refreshes it) against
   *      Supabase Auth — never trusts localStorage user objects.
   *   2. AAL check enforces MFA when TOTP is enrolled.
   *   3. `is_admin()` checks the live `admin_users` table so revoked admins lose
   *      access immediately even if their JWT has not expired yet.
   */
  const verifySession = useCallback(
    async (
      expectedSession?: Session | null,
      showLoading = false
    ): Promise<'admin' | 'signed-out' | 'forbidden' | 'unconfigured'> => {
      const op = ++opRef.current;
      if (showLoading && mountedRef.current) setState('loading');

      if (!isSupabaseConfigured) {
        applyResolution(op, null, 'unconfigured');
        return 'unconfigured';
      }

      const { data: local } = await supabase.auth.getSession();
      if (op !== opRef.current) return 'signed-out';
      if (expectedSession !== undefined && (local.session?.user.id ?? null) !== (expectedSession?.user.id ?? null)) {
        return 'signed-out';
      }
      if (!local.session) {
        applyResolution(op, null, 'signed-out');
        return 'signed-out';
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (op !== opRef.current) return 'signed-out';
      if (userError || !userData.user) {
        applyResolution(op, null, 'signed-out');
        return 'signed-out';
      }

      try {
        const admin = await checkIsAdmin();
        if (op !== opRef.current) return 'signed-out';
        if (!admin) {
          if (mountedRef.current) {
            setSession(null);
            setState('forbidden');
          }
          return 'forbidden';
        }
        const mfa = await getMfaStatus();
        if (op !== opRef.current) return 'signed-out';
        if (mfa.needsChallenge && mfa.factorId) {
          setSession(null);
          setMfaFactorId(mfa.factorId);
          setState('mfa-required');
          return 'signed-out';
        }
        if (mfa.needsChallenge) {
          void revokeSession(op, 'signed-out');
          return 'signed-out';
        }
        const { data: fresh } = await supabase.auth.getSession();
        applyResolution(op, fresh.session, 'admin');
        return 'admin';
      } catch {
        if (op === opRef.current) void revokeSession(op, 'signed-out');
        return 'signed-out';
      }
    },
    [applyResolution, revokeSession]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (!isSupabaseConfigured) {
      return () => {
        mountedRef.current = false;
      };
    }

    lastActivityRef.current = Date.now();
    void verifySession(undefined, true);

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mountedRef.current) return;
      if (event === 'SIGNED_OUT') {
        opRef.current += 1;
        setSession(null);
        setMfaFactorId(null);
        setState('signed-out');
        return;
      }
      if (event === 'MFA_CHALLENGE_VERIFIED') {
        void verifySession(nextSession);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'PASSWORD_RECOVERY') {
        // signIn() performs its own guarded verification; skip duplicate work.
        if (event === 'SIGNED_IN') return;
        void verifySession(nextSession);
      }
      if (event === 'TOKEN_REFRESHED' && nextSession) {
        setSession((prev) => (prev ? nextSession : null));
      }
    });

    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastActivityRef.current > CLIENT_IDLE_LOCK_MS) {
          const op = ++opRef.current;
          void revokeSession(op, 'signed-out');
          return;
        }
        void verifySession();
      }
    };
    const onAuthFailure = () => {
      void verifySession();
    };
    const onActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key.includes('coderclub-admin-auth') && event.newValue === null) {
        opRef.current += 1;
        setSession(null);
        setMfaFactorId(null);
        setState('signed-out');
      }
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') onVisibleOrFocus();
    }, REVALIDATE_INTERVAL_MS);

    window.addEventListener('focus', onVisibleOrFocus);
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    window.addEventListener('pageshow', onVisibleOrFocus);
    window.addEventListener('coderclub:auth-failure', onAuthFailure);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);

    return () => {
      mountedRef.current = false;
      opRef.current += 1;
      window.clearInterval(interval);
      listener.subscription.unsubscribe();
      window.removeEventListener('focus', onVisibleOrFocus);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
      window.removeEventListener('pageshow', onVisibleOrFocus);
      window.removeEventListener('coderclub:auth-failure', onAuthFailure);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [revokeSession, verifySession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!isSupabaseConfigured) return { error: 'Supabase is not configured.' };
      const op = ++opRef.current;
      setState('loading');
      lastActivityRef.current = Date.now();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (op !== opRef.current) {
        return { error: null };
      }
      if (error || !data.session) {
        setState('signed-out');
        return { error: friendlySignInError(error) };
      }

      try {
        const admin = await checkIsAdmin();
        if (op !== opRef.current) return { error: null };
        if (!admin) {
          await revokeSession(op, 'signed-out');
          return { error: 'This account does not have administrator access.' };
        }
      } catch {
        await revokeSession(op, 'signed-out');
        return { error: 'Could not verify administrator access. Please try again.' };
      }

      const mfa = await getMfaStatus();
      if (op !== opRef.current) return { error: null };
      if (mfa.needsChallenge && mfa.factorId) {
        setSession(null);
        setMfaFactorId(mfa.factorId);
        setState('mfa-required');
        return { error: null };
      }
      if (mfa.needsChallenge) {
        await revokeSession(op, 'signed-out');
        return { error: 'Could not load your authenticator factor. Please contact the club administrator.' };
      }

      applyResolution(op, data.session, 'admin');
      return { error: null };
    },
    [applyResolution, revokeSession]
  );

  const verifyMfa = useCallback(
    async (code: string) => {
      if (!mfaFactorId) return { error: 'Start sign-in again.' };
      const op = ++opRef.current;
      const clean = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(clean)) return { error: 'Enter the 6-digit code from your authenticator app.' };

      try {
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
          factorId: mfaFactorId,
        });
        if (challengeError || !challenge) {
          return { error: 'Could not start verification. Please try again.' };
        }
        const { error: verifyError } = await supabase.auth.mfa.verify({
          factorId: mfaFactorId,
          challengeId: challenge.id,
          code: clean,
        });
        if (op !== opRef.current) return { error: null };
        if (verifyError) {
          setState('mfa-required');
          return { error: 'Incorrect or expired code. Please try again.' };
        }
        const outcome = await verifySession();
        if (outcome !== 'admin') return { error: 'Could not complete verification. Please sign in again.' };
        return { error: null };
      } catch {
        if (op === opRef.current) setState('mfa-required');
        return { error: 'Could not verify code. Please try again.' };
      }
    },
    [mfaFactorId, verifySession]
  );

  const signOut = useCallback(async () => {
    const op = ++opRef.current;
    setSession(null);
    setMfaFactorId(null);
    setState('signed-out');
    // Global scope revokes refresh tokens across all sessions for this user.
    await supabase.auth.signOut({ scope: 'global' }).catch(() => undefined);
    if (op !== opRef.current) return;
  }, []);

  const cancelMfa = useCallback(async () => {
    const op = ++opRef.current;
    setSession(null);
    setMfaFactorId(null);
    setState('signed-out');
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    if (op !== opRef.current) return;
  }, []);

  const recheck = useCallback(async () => {
    await verifySession(undefined, true);
  }, [verifySession]);

  const value = useMemo<AuthContextValue>(
    () => ({ state, session, user: session?.user ?? null, signIn, verifyMfa, cancelMfa, signOut, recheck }),
    [state, session, signIn, verifyMfa, cancelMfa, signOut, recheck]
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
