import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Check, Loader2, RotateCcw, X } from 'lucide-react';
import { CLUB, DOMAIN_OPTIONS } from '../data/clubData';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { publicClient, publicErrorMessage, isSupabaseConfigured } from '../lib/supabasePublic';
import { useJoinDialog } from '../lib/joinDialog';

const YEARS = ['1st year', '2nd year', '3rd year', '4th year'];

const EMPTY = {
  name: '',
  email: '',
  phone: '',
  roll_number: '',
  department: '',
  year: '1st year',
  domain: DOMAIN_OPTIONS[0],
  motivation: '',
};

type Errors = Partial<Record<keyof typeof EMPTY, string>>;

const fieldClass =
  'w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 text-[13px] text-white placeholder:text-white/25 outline-none transition-colors focus:border-violet/70 focus:ring-2 focus:ring-violet/20';

const labelClass =
  'font-mono-tech text-[10px] tracking-[0.18em] text-white/50 uppercase';

export function JoinDialog() {
  const { open, intent, openCount, closeJoin } = useJoinDialog();
  const reduced = usePrefersReducedMotion();

  // Remounting on each open gives a pristine form without a reset effect.
  return (
    <JoinDialogPanel
      key={openCount}
      open={open}
      archetype={intent.archetype ?? ''}
      recommendedDomain={intent.domain}
      onClose={closeJoin}
      reduced={reduced}
    />
  );
}

function JoinDialogPanel({
  open,
  archetype,
  recommendedDomain,
  onClose,
  reduced,
}: {
  open: boolean;
  archetype: string;
  recommendedDomain?: string;
  onClose: () => void;
  reduced: boolean;
}) {

  const initialDomain =
    recommendedDomain && DOMAIN_OPTIONS.includes(recommendedDomain)
      ? recommendedDomain
      : EMPTY.domain;
  const [form, setForm] = useState({ ...EMPTY, domain: initialDomain });
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  // Honeypot: real people never see or fill this field.
  const [honey, setHoney] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  const valid = useMemo(() => {
    const next: Errors = {};
    if (!form.name.trim()) next.name = 'Tell us your name.';
    if (!form.email.trim()) next.email = 'An email address is required.';
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()))
      next.email = 'That email address looks incomplete.';
    if (!form.department.trim()) next.department = 'Which department are you in?';
    return next;
  }, [form]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    setErrors(valid);
    if (Object.keys(valid).length > 0) return;

    if (honey.trim()) {
      // Silently accept so bots get no signal, but store nothing.
      setSucceeded(true);
      return;
    }

    if (!isSupabaseConfigured) {
      setServerError(
        'Applications are temporarily unavailable. Please email us directly instead.'
      );
      return;
    }

    setSubmitting(true);
    const { error } = await publicClient.from('join_applications').insert({
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      roll_number: form.roll_number.trim(),
      department: form.department.trim(),
      year: form.year,
      domain: form.domain,
      motivation: form.motivation.trim(),
      archetype,
      source: 'website',
    });
    setSubmitting(false);

    if (error) {
      setServerError(publicErrorMessage(error, 'We could not save your application.'));
      return;
    }
    setSucceeded(true);
  }

  function startOver() {
    setForm({ ...EMPTY, domain: initialDomain });
    setSucceeded(false);
    setErrors({});
    setServerError(null);
  }

  const update = (key: keyof typeof EMPTY) => (value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="join-dialog-title"
            initial={reduced ? false : { opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 16, scale: 0.985 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="relative my-auto w-full max-w-[560px] overflow-hidden rounded-2xl border border-violet/25 bg-[#0b0910] shadow-[0_50px_140px_-30px_rgba(0,0,0,0.95)]"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[420px] -translate-x-1/2 rounded-full bg-violet/20 blur-[90px]"
            />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close application form"
              className="absolute top-4 right-4 z-10 rounded-lg p-1.5 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative px-6 pt-7 pb-6 sm:px-8">
              {succeeded ? (
                <div className="py-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#3ecf8e]/35 bg-[#3ecf8e]/12">
                    <Check className="h-5 w-5 text-[#7ce8b4]" />
                  </div>
                  <h2
                    id="join-dialog-title"
                    className="mt-5 font-display text-2xl font-semibold tracking-tight text-white"
                  >
                    Application received.
                  </h2>
                  <p className="mx-auto mt-3 max-w-sm text-[13px] leading-relaxed text-mist">
                    Thanks, {form.name.split(' ')[0] || 'friend'}. The core team reviews every
                    application — keep an eye on <span className="text-white/80">{form.email}</span>{' '}
                    for the next steps.
                  </p>
                  <p className="mt-4 font-mono-tech text-[10px] tracking-[0.2em] text-white/30 uppercase">
                    Coders&apos; Club · {CLUB.collegeFull}
                  </p>
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                    <a
                      href={CLUB.socials[1].href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[12px] font-semibold tracking-[0.14em] text-ink uppercase transition-colors hover:bg-violet-soft"
                    >
                      Join the Discord
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={startOver}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-mono-tech text-[11px] tracking-[0.18em] text-white/45 uppercase transition-colors hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Another application
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="font-mono-tech text-[10px] tracking-[0.3em] text-violet-soft/80 uppercase">
                    Membership · {new Date().getFullYear()}
                  </p>
                  <h2
                    id="join-dialog-title"
                    className="mt-2 font-display text-[26px] leading-tight font-semibold tracking-tight text-white"
                  >
                    Claim your spot.
                  </h2>
                  <p className="mt-2 max-w-md text-[12.5px] leading-relaxed text-white/45">
                    Applications are reviewed by the core team. It takes under a minute — no
                    account needed.
                  </p>

                  {archetype && (
                    <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-violet/35 bg-violet/12 px-3 py-1.5 font-mono-tech text-[10.5px] tracking-[0.12em] text-violet-soft uppercase">
                      Vibe check · {archetype}
                    </p>
                  )}

                  <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3.5" noValidate>
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Full name *</span>
                        <input
                          className={fieldClass}
                          value={form.name}
                          onChange={(e) => update('name')(e.target.value)}
                          placeholder="Akash Kumar"
                          maxLength={120}
                          autoComplete="name"
                          aria-invalid={!!errors.name}
                        />
                        {errors.name && (
                          <span className="text-[11px] text-[#ff9a9a]">{errors.name}</span>
                        )}
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Email *</span>
                        <input
                          type="email"
                          className={fieldClass}
                          value={form.email}
                          onChange={(e) => update('email')(e.target.value)}
                          placeholder="you@bbit.ac.in"
                          maxLength={160}
                          autoComplete="email"
                          aria-invalid={!!errors.email}
                        />
                        {errors.email && (
                          <span className="text-[11px] text-[#ff9a9a]">{errors.email}</span>
                        )}
                      </label>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Department *</span>
                        <input
                          className={fieldClass}
                          value={form.department}
                          onChange={(e) => update('department')(e.target.value)}
                          placeholder="CSE"
                          maxLength={80}
                          aria-invalid={!!errors.department}
                        />
                        {errors.department && (
                          <span className="text-[11px] text-[#ff9a9a]">{errors.department}</span>
                        )}
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Year</span>
                        <select
                          className={fieldClass}
                          value={form.year}
                          onChange={(e) => update('year')(e.target.value)}
                        >
                          {YEARS.map((year) => (
                            <option key={year} value={year}>
                              {year}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Roll number</span>
                        <input
                          className={fieldClass}
                          value={form.roll_number}
                          onChange={(e) => update('roll_number')(e.target.value)}
                          placeholder="CSE/2026/041"
                          maxLength={40}
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Phone</span>
                        <input
                          type="tel"
                          className={fieldClass}
                          value={form.phone}
                          onChange={(e) => update('phone')(e.target.value)}
                          placeholder="98300 11223"
                          maxLength={24}
                          autoComplete="tel"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className={labelClass}>Interested domain</span>
                      <select
                        className={fieldClass}
                        value={form.domain}
                        onChange={(e) => update('domain')(e.target.value)}
                      >
                        {DOMAIN_OPTIONS.map((domain) => (
                          <option key={domain} value={domain}>
                            {domain}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className={labelClass}>Why do you want to join?</span>
                      <textarea
                        rows={3}
                        className={`${fieldClass} resize-y leading-relaxed`}
                        value={form.motivation}
                        onChange={(e) => update('motivation')(e.target.value)}
                        placeholder="A sentence or two about what you want to build or learn."
                        maxLength={1000}
                      />
                    </label>

                    {/* Honeypot — hidden from humans and assistive tech */}
                    <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
                      <label htmlFor="join-website">Website</label>
                      <input
                        id="join-website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honey}
                        onChange={(e) => setHoney(e.target.value)}
                      />
                    </div>

                    {serverError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11.5px] leading-relaxed text-[#ff9a9a]"
                      >
                        {serverError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="group mt-1 inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-[12px] font-semibold tracking-[0.16em] text-ink uppercase transition-all duration-300 hover:bg-violet-soft disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Submitting
                        </>
                      ) : (
                        <>
                          Submit application
                          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </>
                      )}
                    </button>

                    <p className="text-center text-[10.5px] leading-relaxed text-white/25">
                      We only use these details to review your application. Questions?{' '}
                      <a href={`mailto:${CLUB.email}`} className="text-white/45 underline underline-offset-2 hover:text-white/70">
                        {CLUB.email}
                      </a>
                    </p>
                  </form>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
