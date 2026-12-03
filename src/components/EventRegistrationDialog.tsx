import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, Check, Loader2, MapPin, X } from 'lucide-react';
import { CLUB } from '../data/clubData';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { publicClient, publicErrorMessage, isSupabaseConfigured } from '../lib/supabasePublic';
import { useEventRegistration, type RegistrationTarget } from '../lib/eventRegistration';

const YEARS = ['1st year', '2nd year', '3rd year', '4th year'];

const EMPTY = {
  name: '',
  email: '',
  phone: '',
  roll_number: '',
  department: '',
  year: '1st year',
  notes: '',
};

type Errors = Partial<Record<keyof typeof EMPTY, string>>;

const fieldClass =
  'w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 text-[13px] text-white placeholder:text-white/25 outline-none transition-colors focus:border-violet/70 focus:ring-2 focus:ring-violet/20';

const labelClass = 'font-mono-tech text-[10px] tracking-[0.18em] text-white/50 uppercase';

/**
 * Public registration form for a single event.
 *
 * Writes straight to `event_registrations` with the anon key. RLS forces
 * `status = 'pending'` and only permits the insert while the event has
 * `registration_open = true`, so a closed event cannot be registered for even
 * by someone replaying the request.
 */
export function EventRegistrationDialog() {
  const { open, target, openCount, closeRegistration } = useEventRegistration();
  const reduced = usePrefersReducedMotion();

  // Remounting on each open gives a pristine form without a reset effect.
  return (
    <RegistrationPanel
      key={openCount}
      open={open}
      target={target}
      onClose={closeRegistration}
      reduced={reduced}
    />
  );
}

function RegistrationPanel({
  open,
  target,
  onClose,
  reduced,
}: {
  open: boolean;
  target: RegistrationTarget | null;
  onClose: () => void;
  reduced: boolean;
}) {
  const [form, setForm] = useState(EMPTY);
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
      setServerError(`Registration is temporarily unavailable. Please email ${CLUB.email}.`);
      return;
    }
    if (!target) {
      setServerError('That event could not be found. Please refresh and try again.');
      return;
    }

    setSubmitting(true);
    const { error } = await publicClient.from('event_registrations').insert({
      event_id: target.id,
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      roll_number: form.roll_number.trim(),
      department: form.department.trim(),
      year: form.year,
      notes: form.notes.trim(),
      status: 'pending',
    });
    setSubmitting(false);

    if (error) {
      // The insert is rejected when the organiser closes registration.
      setServerError(
        /row-level security/i.test(error.message)
          ? 'Registration for this event is closed right now. Reach out to the club and we will help.'
          : publicErrorMessage(error, 'We could not save your registration.')
      );
      return;
    }
    setSucceeded(true);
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
            aria-labelledby="registration-dialog-title"
            initial={reduced ? false : { opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 16, scale: 0.985 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="relative my-auto w-full max-w-[540px] overflow-hidden rounded-2xl border border-violet/25 bg-[#0b0910] shadow-[0_50px_140px_-30px_rgba(0,0,0,0.95)]"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[420px] -translate-x-1/2 rounded-full bg-violet/20 blur-[90px]"
            />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration form"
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
                    id="registration-dialog-title"
                    className="mt-5 font-display text-2xl font-semibold tracking-tight text-white"
                  >
                    You&apos;re on the list.
                  </h2>
                  <p className="mx-auto mt-3 max-w-sm text-[13px] leading-relaxed text-mist">
                    Thanks, {form.name.split(' ')[0] || 'friend'}. Your seat for{' '}
                    <span className="text-white/85">{target?.title}</span> is pending confirmation —
                    the team will reach you at{' '}
                    <span className="text-white/80">{form.email}</span>.
                  </p>
                  <p className="mt-4 font-mono-tech text-[10px] tracking-[0.2em] text-white/30 uppercase">
                    Coders&apos; Club · {CLUB.collegeFull}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-7 inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[12px] font-semibold tracking-[0.14em] text-ink uppercase transition-colors hover:bg-violet-soft"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <p className="font-mono-tech text-[10px] tracking-[0.3em] text-violet-soft/80 uppercase">
                    Event registration
                  </p>
                  <h2
                    id="registration-dialog-title"
                    className="mt-2 font-display text-[24px] leading-tight font-semibold tracking-tight text-white"
                  >
                    {target?.title ?? 'Register'}
                  </h2>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-tech text-[10.5px] tracking-[0.16em] text-mist uppercase">
                    {target?.date && (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3 w-3 text-violet" />
                        {[target.date, target.time].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {target?.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-violet" />
                        {target.location}
                      </span>
                    )}
                  </div>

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
                            <option key={year} value={year} className="bg-[#0b0910]">
                              {year}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className={labelClass}>Roll number</span>
                        <input
                          className={fieldClass}
                          value={form.roll_number}
                          onChange={(e) => update('roll_number')(e.target.value)}
                          placeholder="CSE/2026/077"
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
                          placeholder="+91 90000 00000"
                          maxLength={24}
                          autoComplete="tel"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className={labelClass}>Anything we should know?</span>
                      <textarea
                        className={`${fieldClass} min-h-[70px] resize-y`}
                        value={form.notes}
                        onChange={(e) => update('notes')(e.target.value)}
                        placeholder="Dietary needs, teammates, questions…"
                        maxLength={500}
                      />
                    </label>

                    {/* Honeypot — hidden from humans and assistive tech */}
                    <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
                      <label htmlFor="register-website">Website</label>
                      <input
                        id="register-website"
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
                        className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-[#ff9a9a]"
                      >
                        {serverError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="mt-1 inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-[12px] font-semibold tracking-[0.14em] text-ink uppercase transition-colors hover:bg-violet-soft disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          Reserving
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        </>
                      ) : (
                        'Reserve my seat'
                      )}
                    </button>

                    <p className="text-center font-mono-tech text-[10px] tracking-[0.14em] text-white/30 uppercase">
                      No account needed · Seats confirmed by the team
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
