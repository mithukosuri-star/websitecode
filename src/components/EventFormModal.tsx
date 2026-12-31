import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import { publicFormError } from '../lib/supabaseConfig';
import TurnstileWidget from './ui/TurnstileWidget';
import { parseGoogleFormInput } from '../lib/googleForms';
import type { PublicEventItem } from '../lib/publicEvents';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { useDialogFocus } from '../lib/useDialogFocus';
import DartSendButton, {
  type DartSendButtonHandle,
  type DartState,
} from './ui/dart-send-button';

const DEPARTMENTS = ['CSE', 'IT', 'ECE', 'EE', 'ME', 'CE', 'AIML', 'CSBS', 'BCA', 'MCA', 'Other'];
const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Alumni / Other'];

function useLockBodyAndEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);
}

export function EventGoogleFormModal({
  event,
  onClose,
}: {
  event: PublicEventItem | null;
  onClose: () => void;
}) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const formInfo = useMemo(
    () => parseGoogleFormInput(event?.googleFormUrl),
    [event?.googleFormUrl]
  );
  const iframeLoaded = Boolean(formInfo.embedUrl && loadedUrl === formInfo.embedUrl);

  const dialogRef = useDialogFocus(Boolean(event));
  useLockBodyAndEscape(Boolean(event), onClose);

  return (
    <AnimatePresence>
      {event && formInfo.valid && !formInfo.empty && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Registration form for ${event.title}`}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-violet/30 bg-[#0b0912] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)]"
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 bg-white/[0.02] px-5 py-4 sm:px-6">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-violet/35 bg-violet/12 px-2.5 py-0.5 font-mono-tech text-[9.5px] tracking-[0.18em] text-violet-soft uppercase">
                    {event.kind}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-terminal/35 bg-terminal/10 px-2.5 py-0.5 font-mono-tech text-[9.5px] tracking-[0.18em] text-terminal uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-terminal" />
                    Registration Open
                  </span>
                  {event.capacity ? (
                    <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] tracking-[0.16em] text-white/45 uppercase">
                      <Users className="h-3 w-3 text-violet" />
                      {event.capacity} seats
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2 line-clamp-2 font-display text-lg leading-snug font-semibold tracking-tight text-white sm:text-xl">
                  {event.title}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tech text-[10px] tracking-[0.16em] text-white/50 uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3 w-3 text-violet" />
                    {event.date}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3 w-3 text-violet" />
                    {event.time}
                  </span>
                  {event.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 text-violet" />
                      {event.location}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {formInfo.externalUrl && (
                  <a
                    href={formInfo.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-2 font-mono-tech text-[10px] tracking-[0.16em] text-white/80 uppercase transition-colors hover:border-violet/50 hover:bg-violet/15 hover:text-white"
                  >
                    <span>Open in Google Forms</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close registration form"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-white/60 transition-colors hover:border-white/30 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            {formInfo.embedUrl ? (
              <div className="relative min-h-[360px] flex-1 bg-white">
                {!iframeLoaded && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0e0b16]">
                    <Loader2 className="h-6 w-6 animate-spin text-violet-soft" />
                    <p className="font-mono-tech text-[10.5px] tracking-[0.2em] text-white/55 uppercase">
                      Loading Google Form…
                    </p>
                  </div>
                )}
                <iframe
                  src={formInfo.embedUrl}
                  title={`Google Form for ${event.title}`}
                  sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
                  referrerPolicy="strict-origin-when-cross-origin"
                  onLoad={() => setLoadedUrl(formInfo.embedUrl)}
                  className="h-[68vh] w-full border-0 sm:h-[72vh]"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet/30 bg-violet/12 text-violet-soft">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <h4 className="mt-4 font-display text-xl font-semibold text-white">
                  Continue on Google Forms
                </h4>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-mist">
                  Click below to open the official Google Form for <strong className="text-white">{event.title}</strong> and submit your response directly to the organizers.
                </p>
                {formInfo.externalUrl && (
                  <a
                    href={formInfo.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-semibold tracking-[0.16em] text-ink uppercase transition-colors hover:bg-violet-soft"
                  >
                    <span>Open Google Form</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                )}
              </div>
            )}

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#09070e] px-5 py-3 text-[11.5px] text-white/45 sm:px-6">
              <span>
                Submit the form above — responses go directly to the Coders&apos; Club organizers.
              </span>
              {formInfo.externalUrl && (
                <a
                  href={formInfo.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono-tech text-[10px] tracking-[0.16em] text-violet-soft uppercase hover:text-white"
                >
                  Having trouble viewing? Open in new tab ↗
                </a>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function EventBuiltInRegistrationModal({
  event,
  onClose,
}: {
  event: PublicEventItem | null;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [year, setYear] = useState('2nd Year');
  const [notes, setNotes] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedForId, setSubmittedForId] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const reducedMotion = usePrefersReducedMotion();
  const dartRef = useRef<DartSendButtonHandle>(null);
  /* Set when the dart reaches "sent"; the success panel swaps in as the
     button starts dropping back ("resetting"), or on return to "idle"
     under reduced motion (which skips "resetting"). */
  const dartSentRef = useRef(false);

  const dialogRef = useDialogFocus(Boolean(event));
  useLockBodyAndEscape(Boolean(event), onClose);

  const succeeded = Boolean(event && submittedForId === event.id);

  function handleDartState(next: DartState) {
    if (next === 'sent') dartSentRef.current = true;
    if (next === 'resetting' || (reducedMotion && next === 'idle' && dartSentRef.current)) {
      dartSentRef.current = false;
      if (event) setSubmittedForId(event.id);
    }
  }

  /* Runs inside the Dart button: returns false on any validation/DB
     failure so the paper never folds for a registration that wasn't sent.
     On success the dart flies, and `handleDartState` swaps this form for
     the success panel as the button resets. */
  async function submitRegistration(): Promise<boolean> {
    if (!event) return false;
    /* Honeypot: pretend success (the dart flies) but store nothing. */
    if (website.trim()) return true;

    setError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return false;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return false;
    }

    setSubmitting(true);
    try {
      const { submitEventRegistration } = await import('../lib/publicApi');
      const { error: insertErr } = await submitEventRegistration({
        eventId: event.id,
        name: trimmedName,
        email: trimmedEmail,
        phone,
        rollNumber,
        department,
        year,
        notes,
        website,
        turnstileToken,
      });

      if (insertErr) {
        setError(publicFormError(insertErr, 'Could not submit registration.'));
        return false;
      }

      return true;
    } catch {
      setError('Could not submit registration. Please check your connection and try again.');
      return false;
    } finally {
      setSubmitting(false);
      setTurnstileToken('');
      setTurnstileResetKey((key) => key + 1);
    }
  }

  return (
    <AnimatePresence>
      {event && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Register for ${event.title}`}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="relative z-10 my-auto w-full max-w-lg overflow-hidden rounded-3xl border border-violet/30 bg-[#0b0912] p-6 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)] sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full border border-violet/35 bg-violet/12 px-2.5 py-0.5 font-mono-tech text-[9.5px] tracking-[0.18em] text-violet-soft uppercase">
                  {event.kind}
                </span>
                <h3 className="mt-2.5 font-display text-xl leading-snug font-semibold text-white sm:text-2xl">
                  {event.title}
                </h3>
                <p className="mt-1 font-mono-tech text-[10px] tracking-[0.16em] text-white/45 uppercase">
                  {event.date} · {event.time} · {event.location}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-white/60 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {succeeded ? (
              <div className="mt-6 rounded-2xl border border-terminal/30 bg-terminal/10 p-6 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-terminal" />
                <h4 className="mt-3 font-display text-lg font-semibold text-white">
                  You&apos;re registered!
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-white/70">
                  Your registration for <strong className="text-white">{event.title}</strong> has been
                  received by the Coders&apos; Club team.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-full bg-white px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-ink uppercase hover:bg-violet-soft"
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  /* Enter-key submit flies the same dart as a click. */
                  dartRef.current?.send();
                }}
                className="mt-5 space-y-3.5"
              >
                {error && (
                  <p role="alert" className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 px-3.5 py-2.5 text-xs text-[#ff9a9a]">
                    {error}
                  </p>
                )}

                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                      Full Name *
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Akash Kumar"
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                      Email *
                    </span>
                    <input
                      type="email"
                      required
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@college.edu"
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                      Roll Number
                    </span>
                    <input
                      type="text"
                      maxLength={40}
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="CSE/2025/042"
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                      Phone / WhatsApp
                    </span>
                    <input
                      type="tel"
                      maxLength={40}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                      Department
                    </span>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white focus:border-violet/60 focus:outline-none"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                      Year
                    </span>
                    <select
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white focus:border-violet/60 focus:outline-none"
                    >
                      {YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                    Questions or Notes (optional)
                  </span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Anything the organizers should know?"
                    className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-ink px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                  />
                </label>

                {/* The dart is centred so its flight arc (up to ~1.7 button
                    widths up-right) stays inside the dialog instead of
                    being clipped by its rounded, overflow-hidden edge. */}
                <div className="grid grid-cols-[1fr_auto_1fr] items-center pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="cursor-pointer justify-self-start rounded-full px-4 py-2.5 text-xs font-medium text-white/60 hover:text-white disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <DartSendButton
                    ref={dartRef}
                    theme="dark"
                    label={submitting ? 'Registering…' : 'Register'}
                    ariaLabel={event ? `Register for ${event.title}` : 'Register'}
                    sentLabel="Registered"
                    holdMs={1400}
                    disabled={submitting}
                    onSend={submitRegistration}
                    onStateChange={handleDartState}
                    style={{ '--u': '54px' } as CSSProperties}
                    className="justify-self-center"
                  />
                  <span />
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
