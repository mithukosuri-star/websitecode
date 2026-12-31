import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, CheckCircle2, Sparkles, X } from 'lucide-react';
import { CLUB } from '../data/clubData';
import { isSupabaseConfigured, publicFormError } from '../lib/supabaseConfig';
import TurnstileWidget from './ui/TurnstileWidget';
import { JOIN_MODAL_EVENT, type OpenJoinModalPayload } from '../lib/joinModal';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { useDialogFocus } from '../lib/useDialogFocus';
import DartSendButton, {
  type DartSendButtonHandle,
  type DartState,
} from './ui/dart-send-button';

const DEPARTMENTS = ['CSE', 'IT', 'ECE', 'EE', 'ME', 'CE', 'AIML', 'CSBS', 'BCA', 'MCA', 'Other'];
const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const DOMAIN_CHOICES = [
  'Web Development',
  'Machine Learning',
  'App Development',
  'Cybersecurity',
  'Competitive Programming',
  'UI / UX & Design',
  'Open Source',
];

export interface JoinModalRequest {
  payload?: OpenJoinModalPayload;
  nonce: number;
}

export function JoinClubModal({ initialRequest }: { initialRequest?: JoinModalRequest }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useDialogFocus(open);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [year, setYear] = useState('1st Year');
  const [domain, setDomain] = useState('Web Development');
  const [archetype, setArchetype] = useState('');
  const [motivation, setMotivation] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const reducedMotion = usePrefersReducedMotion();
  const dartRef = useRef<DartSendButtonHandle>(null);
  /* Set when the dart reaches "sent"; the success panel swaps in as the
     button starts dropping back ("resetting"), or on return to "idle"
     under reduced motion (which skips "resetting"). */
  const dartSentRef = useRef(false);

  function handleDartState(next: DartState) {
    if (next === 'sent') dartSentRef.current = true;
    if (next === 'resetting' || (reducedMotion && next === 'idle' && dartSentRef.current)) {
      dartSentRef.current = false;
      setSubmitted(true);
    }
  }

  const applyRequest = useCallback((payload: OpenJoinModalPayload | undefined) => {
    setSubmitted(false);
    setError(null);
    dartSentRef.current = false;
    if (payload?.archetype) setArchetype(payload.archetype.slice(0, 80));
    if (payload?.domain) {
      const domain = payload.domain;
      const matched = DOMAIN_CHOICES.find((d) =>
        d.toLowerCase().includes(domain.toLowerCase().split(' ')[0])
      );
      if (matched) setDomain(matched);
    }
    setOpen(true);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      applyRequest((e as CustomEvent<OpenJoinModalPayload | undefined>).detail);
    };
    window.addEventListener(JOIN_MODAL_EVENT, handler);
    return () => window.removeEventListener(JOIN_MODAL_EVENT, handler);
  }, [applyRequest]);

  // First open arrives as a prop: the modal is code-split, so the click that
  // opened it happened before this component existed to hear the event.
  useEffect(() => {
    if (!initialRequest) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    applyRequest(initialRequest.payload);
  }, [initialRequest, applyRequest]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  /* Runs inside the Dart button: returns false on any validation/DB
     failure so the paper never folds for an application that wasn't sent.
     On success the dart flies, and `handleDartState` swaps this form for
     the success panel as the button resets. */
  async function submitApplication(): Promise<boolean> {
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
    if (!isSupabaseConfigured) {
      setError('Club database is not configured in this environment.');
      return false;
    }

    /* Honeypot: pretend success (the dart flies) but store nothing. */
    if (website.trim()) return true;

    setSubmitting(true);
    try {
      const { submitJoinApplication } = await import('../lib/publicApi');
      const { error: insertErr } = await submitJoinApplication({
        name: trimmedName,
        email: trimmedEmail,
        phone,
        rollNumber,
        department,
        year,
        domain,
        motivation,
        archetype,
        website,
        turnstileToken,
      });

      if (insertErr) {
        setError(publicFormError(insertErr, 'Could not submit your application. Please try again.'));
        return false;
      }

      return true;
    } catch {
      setError('Could not submit your application. Please check your connection and try again.');
      return false;
    } finally {
      setSubmitting(false);
      setTurnstileToken('');
      setTurnstileResetKey((key) => key + 1);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Join Coders' Club BBIT"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-violet/30 bg-[#0d0a16] shadow-[0_32px_90px_rgba(0,0,0,0.8)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/8 bg-white/[0.02] px-6 py-5">
              <div>
                <span className="inline-flex items-center gap-2 font-mono-tech text-[10px] tracking-[0.26em] text-violet-soft uppercase">
                  <Sparkles className="h-3 w-3" />
                  {CLUB.name} · {CLUB.college}
                </span>
                <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-white">
                  Join the club
                </h2>
                <p className="mt-1 text-xs text-mist">
                  Submit your membership &amp; builder application directly to the club team.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close join modal"
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-white/60 transition-colors hover:border-white/25 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto px-6 py-5">
              {submitted ? (
                <div className="py-6 text-center">
                  <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-terminal/35 bg-terminal/12 text-terminal">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-semibold text-white">
                    Application received!
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-mist">
                    Thanks, <span className="text-white">{name.trim()}</span> — our core team has received your membership application and will reach out at{' '}
                    <span className="text-violet-soft">{email.trim()}</span>.
                  </p>
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                    <a
                      href={CLUB.socials[1].href}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-ink uppercase transition-colors hover:bg-violet-soft"
                    >
                      <span>Join Official Discord</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="cursor-pointer rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-white uppercase transition-colors hover:border-white/30"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    /* Enter-key submit flies the same dart as a click. */
                    dartRef.current?.send();
                  }}
                  className="flex flex-col gap-4"
                >
                  {error && (
                    <div role="alert" className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 px-4 py-2.5 text-xs text-[#ff9a9a]">
                      {error}
                    </div>
                  )}

                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="hidden"
                    aria-hidden="true"
                  />

                  <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />

                  {archetype && (
                    <div className="flex items-center justify-between rounded-xl border border-violet/30 bg-violet/10 px-3.5 py-2">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-violet-soft uppercase">
                        Builder Archetype · {archetype}
                      </span>
                      <button
                        type="button"
                        onClick={() => setArchetype('')}
                        className="cursor-pointer text-[10px] text-white/45 hover:text-white"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        Full Name *
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="h-10 rounded-xl border border-white/12 bg-black/40 px-3.5 text-sm text-white placeholder:text-white/25 focus:border-violet focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        Email Address *
                      </span>
                      <input
                        type="email"
                        required
                        maxLength={160}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-10 rounded-xl border border-white/12 bg-black/40 px-3.5 text-sm text-white placeholder:text-white/25 focus:border-violet focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        Phone / WhatsApp
                      </span>
                      <input
                        type="tel"
                        maxLength={24}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 …"
                        className="h-10 rounded-xl border border-white/12 bg-black/40 px-3.5 text-sm text-white placeholder:text-white/25 focus:border-violet focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        College Roll Number
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder="e.g. 27600123045"
                        className="h-10 rounded-xl border border-white/12 bg-black/40 px-3.5 text-sm text-white placeholder:text-white/25 focus:border-violet focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        Department
                      </span>
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="h-10 rounded-xl border border-white/12 bg-[#09070f] px-3 text-sm text-white focus:border-violet focus:outline-none"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        Year
                      </span>
                      <select
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="h-10 rounded-xl border border-white/12 bg-[#09070f] px-3 text-sm text-white focus:border-violet focus:outline-none"
                      >
                        {YEARS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                        Primary Interest
                      </span>
                      <select
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        className="h-10 rounded-xl border border-white/12 bg-[#09070f] px-3 text-sm text-white focus:border-violet focus:outline-none"
                      >
                        {DOMAIN_CHOICES.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono-tech text-[10px] tracking-[0.18em] text-white/55 uppercase">
                      What would you love to build or learn with us?
                    </span>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={motivation}
                      onChange={(e) => setMotivation(e.target.value)}
                      placeholder="Share your coding interests, project ideas, or goals…"
                      className="rounded-xl border border-white/12 bg-black/40 p-3.5 text-sm text-white placeholder:text-white/25 focus:border-violet focus:outline-none"
                    />
                  </label>

                  {/* The dart is centred so its flight arc (up to ~1.7 button
                      widths up-right) stays inside the dialog instead of
                      being clipped by its rounded, overflow-hidden edge. */}
                  <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center border-t border-white/8 pt-4">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      disabled={submitting}
                      className="cursor-pointer justify-self-start rounded-full px-4 py-2 text-xs font-medium text-white/55 transition-colors hover:text-white disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <DartSendButton
                      ref={dartRef}
                      theme="dark"
                      label={submitting ? 'Sending…' : 'Apply now'}
                      ariaLabel="Submit membership application"
                      sentLabel="Sent"
                      holdMs={1400}
                      disabled={submitting}
                      onSend={submitApplication}
                      onStateChange={handleDartState}
                      style={{ '--u': '54px' } as CSSProperties}
                      className="justify-self-center"
                    />
                    <span />
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
