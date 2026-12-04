import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, Terminal } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { isSupabaseConfigured } from '../lib/supabase';
import { GitHubSky } from '@/components/ui/git-hub-sky';
import { Button, Field, Input } from '../components/ui';

export function LoginPage() {
  const { signIn, verifyMfa, cancelMfa, state } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isMfaStep = state === 'mfa-required';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isMfaStep) {
        const result = await verifyMfa(mfaCode);
        if (result.error) setError(result.error);
        else setMfaCode('');
      } else {
        const result = await signIn(email, password);
        if (result.error) setError(result.error);
        else setPassword('');
      }
    } finally {
      setLoading(false);
    }
  }

  async function onBack() {
    setError(null);
    setMfaCode('');
    await cancelMfa();
  }

  const misconfigured = !isSupabaseConfigured || state === 'unconfigured';

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink px-4 py-12">
      <GitHubSky variant="background" starCount={240} seed={84} />
      {/* ambient background */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute top-[-20%] left-1/2 h-[540px] w-[540px] -translate-x-1/2 rounded-full bg-violet/18 blur-[140px]" />
        <div className="absolute bottom-[-18%] left-[12%] h-[380px] w-[380px] rounded-full bg-electric/14 blur-[130px]" />
        <div className="bg-grid-lines absolute inset-0 opacity-45" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 22 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[420px]"
      >
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex size-11 items-center justify-center rounded-xl border border-violet/30 bg-violet/12 shadow-[0_0_40px_-8px_rgba(155,109,255,0.6)]">
            <Terminal className="size-5 text-violet-soft" />
          </div>
          <p className="font-mono-tech text-[10px] tracking-[0.3em] text-white/40 uppercase">
            Coders&apos; Club · BBIT
          </p>
          <h1 className="mt-2 font-display text-[26px] font-semibold tracking-tight text-white">
            Control Center
          </h1>
          <p className="mt-1.5 text-[12.5px] text-white/40">
            Administrator access only. All actions are enforced by database policies.
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 shadow-[0_30px_90px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl"
        >
          <div className="flex flex-col gap-4">
            {isMfaStep ? (
              <Field label="Authenticator code" required>
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={loading}
                  className="text-center font-mono-tech text-lg tracking-[0.5em]"
                />
              </Field>
            ) : (
              <>
                <Field label="Email" required>
                  <Input
                    type="email"
                    autoComplete="username"
                    required
                    maxLength={160}
                    placeholder="you@coderclubbbit.dev"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading || misconfigured}
                  />
                </Field>

                <Field label="Password" required>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      maxLength={256}
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={loading || misconfigured}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-white/35 transition-colors hover:text-white"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </Field>
              </>
            )}

            {misconfigured && (
              <p className="rounded-lg border border-amber-400/30 bg-amber-400/8 px-3 py-2 text-[11.5px] text-amber-200">
                Supabase environment variables are missing. Add{' '}
                <code className="font-mono-tech">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono-tech">VITE_SUPABASE_ANON_KEY</code> to <code>.env</code>.
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11.5px] text-[#ff9a9a]"
              >
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" loading={loading} className="mt-1 w-full">
              {isMfaStep ? 'Verify code' : 'Sign in'}
              <ArrowRight className="size-3.5" />
            </Button>
            {isMfaStep && (
              <button
                type="button"
                onClick={() => void onBack()}
                disabled={loading}
                className="text-[11.5px] text-white/45 transition-colors hover:text-white"
              >
                Back to sign in
              </button>
            )}
          </div>

          <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-white/8 pt-4 text-[10.5px] text-white/25">
            <ShieldCheck className="size-3" />
            Protected by Postgres row-level security
          </div>
        </form>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[11px] text-white/25">
          <Lock className="size-3" /> No public sign-up. Accounts are provisioned by the club.
        </p>
      </motion.div>
    </div>
  );
}
