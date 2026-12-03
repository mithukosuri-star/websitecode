import { useState, type FormEvent } from 'react';
import { Check, Copy, Globe, MapPin, Send } from 'lucide-react';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { CLUB } from '../data/clubData';
import { publicClient, publicErrorMessage, isSupabaseConfigured } from '../lib/supabasePublic';
import { Eyebrow, Reveal, WordReveal } from './ui/Reveal';
import { ShimmerButton } from './ui/WatermelonPrimitives';

export function Contact() {
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Honeypot: hidden from humans, filled only by bots.
  const [honey, setHoney] = useState('');

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CLUB.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!message.trim()) {
      setError('Please write a message first.');
      return;
    }
    if (honey.trim()) {
      // Silently accept so bots get no signal, but store nothing.
      setSent(true);
      return;
    }
    if (!isSupabaseConfigured) {
      setError(`Messages are temporarily unavailable. Please email ${CLUB.email} directly.`);
      return;
    }

    setSending(true);
    // RLS forces status = 'new'; the admin inbox picks it up immediately.
    const { error: insertError } = await publicClient.from('contact_messages').insert({
      name: name.trim(),
      handle: handle.trim(),
      message: message.trim(),
      source: 'website',
    });
    setSending(false);

    if (insertError) {
      setError(publicErrorMessage(insertError, 'We could not send your message.'));
      return;
    }
    setSent(true);
    setName('');
    setHandle('');
    setMessage('');
  };

  return (
    <section id="contact" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(70% 50% at 50% 100%, rgba(90,42,150,0.22) 0%, transparent 70%)' }}
      />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="08">Contact</Eyebrow>

        <div className="mt-10 grid gap-12 lg:mt-16 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <h2 className="font-display text-[clamp(2.6rem,7vw,6.4rem)] leading-[0.88] font-semibold tracking-[-0.045em] text-white">
              <WordReveal text="Let’s" />{' '}
              <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
                <WordReveal text="talk." delay={0.12} />
              </span>
            </h2>

            <Reveal delay={0.15} className="mt-10">
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={`mailto:${CLUB.email}`}
                  className="group font-display text-xl font-medium tracking-tight text-white transition-colors hover:text-violet-soft sm:text-3xl lg:text-4xl"
                >
                  {CLUB.email}
                </a>
                <button
                  type="button"
                  onClick={copyEmail}
                  aria-label="Copy email address"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 px-3.5 py-2 font-mono-tech text-[10px] tracking-[0.2em] text-white/60 uppercase transition-colors hover:border-violet/60 hover:text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-terminal" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </Reveal>

            <div className="mt-12 grid gap-6 sm:grid-cols-2">
              <Reveal delay={0.1} className="rounded-2xl border border-white/8 bg-ink-2 p-6">
                <div className="flex items-center gap-2 font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase">
                  <MapPin className="h-3.5 w-3.5 text-violet" />
                  Campus
                </div>
                <p className="mt-4 text-sm leading-relaxed text-white/85">{CLUB.address}</p>
                <p className="mt-2 font-mono-tech text-[10px] tracking-[0.2em] text-white/40 uppercase">{CLUB.collegeFull}</p>
              </Reveal>
              <Reveal delay={0.18} className="rounded-2xl border border-white/8 bg-ink-2 p-6">
                <div className="flex items-center gap-2 font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase">
                  <Globe className="h-3.5 w-3.5 text-violet" />
                  Social
                </div>
                <ul className="mt-4 space-y-2.5">
                  {CLUB.socials.map((s) => (
                    <li key={s.label}>
                      <a
                        href={s.href}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-center justify-between gap-3 text-sm text-white/85 transition-colors hover:text-violet-soft"
                      >
                        <span>{s.label}</span>
                        <span className="flex items-center gap-1.5 font-mono-tech text-[10px] tracking-[0.18em] text-white/40 uppercase group-hover:text-violet-soft">
                          {s.handle}
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Reveal
              delay={0.1}
              className="rounded-3xl border border-violet/20 bg-[linear-gradient(160deg,rgba(155,109,255,0.10),rgba(13,10,20,0.94)_55%)] p-7 sm:p-10"
            >
              <span className="font-mono-tech text-[11px] tracking-[0.28em] text-mist uppercase">Send a message</span>
              <p className="mt-3 text-sm leading-relaxed text-mist">
                Write to the club directly — it lands in the team&apos;s inbox and we reply by email.
              </p>
              <form onSubmit={onSubmit} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="contact-name" className="block font-mono-tech text-[10px] tracking-[0.22em] text-white/45 uppercase">
                    Your name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Akash / fellow builder"
                    className="mt-2 w-full rounded-xl border border-white/10 bg-ink px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-handle"
                    className="block font-mono-tech text-[10px] tracking-[0.22em] text-white/45 uppercase"
                  >
                    Email or Discord handle (optional)
                  </label>
                  <input
                    id="contact-handle"
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="you@domain.com"
                    className="mt-2 w-full rounded-xl border border-white/10 bg-ink px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-message"
                    className="block font-mono-tech text-[10px] tracking-[0.22em] text-white/45 uppercase"
                  >
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us what you want to build, collaborate on, or ask…"
                    className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-ink px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-violet/60 focus:outline-none"
                  />
                </div>
                {/* Honeypot — hidden from humans and assistive tech */}
                <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
                  <label htmlFor="contact-website">Website</label>
                  <input
                    id="contact-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honey}
                    onChange={(e) => setHoney(e.target.value)}
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-[#ff9a9a]"
                  >
                    {error}
                  </p>
                )}

                {sent ? (
                  <div className="flex items-start gap-3 rounded-xl border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 px-3.5 py-3">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#7ce8b4]" />
                    <div>
                      <p className="text-[12.5px] font-medium text-white">Message sent.</p>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/50">
                        It landed in the club inbox — we will reply by email.
                      </p>
                      <button
                        type="button"
                        onClick={() => setSent(false)}
                        className="mt-2 font-mono-tech text-[10px] tracking-[0.16em] text-violet-soft uppercase hover:text-white"
                      >
                        Send another
                      </button>
                    </div>
                  </div>
                ) : (
                  <ShimmerButton
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    disabled={sending}
                  >
                    {sending ? (
                      <>
                        Sending
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      </>
                    ) : (
                      <>
                        Send message
                        <Send className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                      </>
                    )}
                  </ShimmerButton>
                )}
              </form>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
