// Supabase Edge Function: public-submit
// Runtime: Deno (Supabase Edge Runtime). Zero npm dependencies.
//
// Layered public-form abuse protection in front of the SQL RPCs:
//   1. Strict Origin allowlist (production site + local dev + Arena preview hosts).
//   2. Body size cap (16 KB) and strict per-action field allowlisting.
//   3. Per-IP sliding-window rate limiting (10 submissions / 10 minutes / IP),
//      in addition to per-identity & global hashed SQL rate limits.
//   4. Optional Cloudflare Turnstile verification when TURNSTILE_SECRET_KEY is set.
//   5. Forwards using the CALLER'S public `apikey` ONLY — no service-role key is
//      ever read or used, so SQL RLS/RPC validation remains the source of truth.
//   6. After a submission is stored, a best-effort alert email goes to the club
//      inbox (see "Email notifications" below). A mail failure is logged and
//      never changes the visitor's result — the record is already saved.

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const MAX_BODY_BYTES = 16 * 1024;
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQUESTS = 10;
const MAX_IP_ENTRIES = 5000;
const UPSTREAM_TIMEOUT_MS = 12_000;

const DEFAULT_ORIGINS = [
  'https://coderclub-bbit.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.(?:e2b\.app|arcada\.app|vercel\.app)$/i;

const allowedOrigins = new Set(
  (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .concat(DEFAULT_ORIGINS)
);

function isAllowedOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  return allowedOrigins.has(origin) || PREVIEW_ORIGIN_RE.test(origin);
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  origin: string | null
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(origin && isAllowedOrigin(origin) ? corsHeaders(origin) : {}),
    },
  });
}

// Best-effort per-isolate sliding window (SQL limits enforce cross-isolate caps).
const ipHits = new Map<string, number[]>();

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return (
    req.headers.get('cf-connecting-ip')?.trim().slice(0, 64) ||
    req.headers.get('x-real-ip')?.trim().slice(0, 64) ||
    'unknown'
  );
}

function checkIpRateLimit(ip: string): boolean {
  const now = Date.now();
  if (ipHits.size > MAX_IP_ENTRIES) {
    for (const [key, timestamps] of ipHits) {
      const fresh = timestamps.filter((t) => now - t < IP_WINDOW_MS);
      if (fresh.length === 0) ipHits.delete(key);
      else ipHits.set(key, fresh);
      if (ipHits.size <= MAX_IP_ENTRIES) break;
    }
  }
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  if (recent.length >= IP_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return true;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

const ACTIONS = {
  contact: {
    rpc: 'submit_contact_message',
    build(p: Record<string, unknown>) {
      return {
        p_name: str(p.name, 120),
        p_handle: str(p.handle, 160),
        p_message: str(p.message, 4000),
        p_website: str(p.website, 200),
      };
    },
  },
  join: {
    rpc: 'submit_join_application',
    build(p: Record<string, unknown>) {
      return {
        p_name: str(p.name, 120),
        p_email: str(p.email, 160),
        p_phone: str(p.phone, 24),
        p_roll_number: str(p.rollNumber, 40),
        p_department: str(p.department, 80),
        p_year: str(p.year, 20),
        p_domain: str(p.domain, 60),
        p_motivation: str(p.motivation, 1000),
        p_archetype: str(p.archetype, 80),
        p_website: str(p.website, 200),
      };
    },
  },
  event: {
    rpc: 'register_for_event',
    build(p: Record<string, unknown>) {
      const eventId = str(p.eventId, 36);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId)) {
        return null;
      }
      return {
        p_event_id: eventId,
        p_name: str(p.name, 120),
        p_email: str(p.email, 160),
        p_phone: str(p.phone, 40),
        p_roll_number: str(p.rollNumber, 40),
        p_department: str(p.department, 80),
        p_year: str(p.year, 30),
        p_notes: str(p.notes, 1000),
        p_website: str(p.website, 200),
      };
    },
  },
} as const;

type ActionName = keyof typeof ACTIONS;

async function verifyTurnstile(token: string, ip: string, secret: string): Promise<boolean> {
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip !== 'unknown') body.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

function sanitizeUpstreamError(status: number, raw: unknown): { status: number; message: string } {
  const message =
    isRecord(raw) && typeof raw.message === 'string' ? raw.message : '';
  if (/already registered for this event/i.test(message))
    return { status: 409, message: 'This email is already registered for this event.' };
  if (/already submitted an application/i.test(message))
    return { status: 409, message: 'You already submitted an application recently. Our team will be in touch.' };
  if (/this event is full/i.test(message)) return { status: 409, message: 'Sorry, this event is now full.' };
  if (/too many submissions/i.test(message))
    return { status: 429, message: 'Too many submissions. Please wait a few minutes and try again.' };
  if (/registration is closed|event was not found/i.test(message))
    return { status: 400, message: 'Registration for this event is currently closed.' };
  if (/valid email|invalid (?:name|input|field)/i.test(message))
    return { status: 400, message: 'Please check your details and try again.' };
  if (status === 401 || status === 403)
    return { status: 503, message: 'Submissions are temporarily unavailable.' };
  return { status: 400, message: 'Could not submit right now. Please check your details and try again.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Email notifications
//
// Alert the club inbox after a submission is safely stored in Postgres.
// Configure with Edge Function secrets (Project → Edge Functions → Secrets):
//
//   NOTIFY_EMAIL       comma-separated recipients, e.g. "club@gmail.com,lead@gmail.com"
//   BREVO_API_KEY      https://app.brevo.com/api-key  (preferred when set)
//   RESEND_API_KEY     https://resend.com/api-keys     (fallback)
//   NOTIFY_FROM        optional verified sender, e.g. "Coders' Club <alerts@club.dev>"
//                      Resend default: onboarding@resend.dev (test sender)
//
// With no NOTIFY_EMAIL (or no provider key) this whole block is a no-op, so
// submissions behave exactly as before. Secrets are read server-side only.
// ─────────────────────────────────────────────────────────────────────────────

const MAIL_TIMEOUT_MS = 8_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITE_URL = 'https://coderclub-bbit.vercel.app';

type MailField = [label: string, value: string];

type OutgoingMail = {
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

function notifyRecipients(): string[] {
  return (Deno.env.get('NOTIFY_EMAIL') ?? '')
    .split(/[,;\s]+/)
    .map((v) => v.trim().toLowerCase())
    .filter((v) => EMAIL_RE.test(v))
    .slice(0, 5);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatStamp(date: Date): string {
  try {
    return `${date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    })} IST`;
  } catch {
    return date.toISOString();
  }
}

function formatWhen(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatStamp(date);
}

function fieldTable(fields: MailField[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${fields
    .map(([label, value]) => {
      const text = (value ?? '').trim();
      const rendered = text
        ? escapeHtml(text).replace(/\r?\n/g, '<br>')
        : '<span style="color:#9ca3af">—</span>';
      return `<tr><td style="padding:9px 18px 9px 0;border-bottom:1px solid #eef0f3;vertical-align:top;font:600 11px/1.6 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;white-space:nowrap">${escapeHtml(
        label
      )}</td><td style="padding:9px 0;border-bottom:1px solid #eef0f3;vertical-align:top;font:400 14px/1.65 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827">${rendered}</td></tr>`;
    })
    .join('')}</table>`;
}

function composeMail(input: {
  badge: string;
  heading: string;
  intro: string;
  fields: MailField[];
  replyTo?: string;
}): OutgoingMail {
  const stamp = formatStamp(new Date());
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#f4f5f7">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden">
    <div style="padding:20px 24px;background:#1b0f2e;background-image:linear-gradient(135deg,#1b0f2e,#2d1450)">
      <p style="margin:0;font:600 11px/1.5 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#c4b5fd">Coders' Club · BBIT</p>
      <h1 style="margin:6px 0 0;font:600 21px/1.35 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff">${escapeHtml(
        input.heading
      )}</h1>
      <p style="margin:10px 0 0"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#f5f3ff;color:#5b21b6;font:600 11px/1.6 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:.04em">${escapeHtml(
        input.badge
      )}</span></p>
    </div>
    <div style="padding:22px 24px">
      <p style="margin:0 0 18px;font:400 14px/1.65 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#374151">${escapeHtml(
        input.intro
      )}</p>
      ${fieldTable(input.fields)}
      <p style="margin:20px 0 0;font:400 12px/1.6 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#6b7280">Received ${escapeHtml(
        stamp
      )} · automated alert from ${SITE_URL}</p>
    </div>
  </div>
</body>
</html>`;

  const text = [
    "Coders' Club · BBIT",
    input.heading,
    '',
    input.intro,
    '',
    ...input.fields.map(([label, value]) => `${label}: ${(value ?? '').trim() || '—'}`),
    '',
    `Received ${stamp} · automated alert from ${SITE_URL}`,
  ].join('\n');

  return {
    subject: `[Coders' Club] ${input.heading}`,
    html,
    text,
    ...(input.replyTo && EMAIL_RE.test(input.replyTo) ? { replyTo: input.replyTo } : {}),
  };
}

function joinMail(payload: Record<string, unknown>, id: string): OutgoingMail {
  const name = str(payload.name, 120).trim() || 'Website visitor';
  const email = str(payload.email, 160).trim();
  return composeMail({
    badge: 'Membership application',
    heading: `New application — ${name}`,
    intro: 'Someone just applied to join the club through the website. Reply to this email to reach them directly.',
    fields: [
      ['Name', name],
      ['Email', email],
      ['Phone', str(payload.phone, 24)],
      ['Roll number', str(payload.rollNumber, 40)],
      ['Department', str(payload.department, 80)],
      ['Year', str(payload.year, 20)],
      ['Preferred domain', str(payload.domain, 60)],
      ['Archetype', str(payload.archetype, 80)],
      ['Motivation', str(payload.motivation, 1000)],
      ['Application ID', id],
    ],
    replyTo: email,
  });
}

function contactMail(payload: Record<string, unknown>, id: string): OutgoingMail {
  const name = str(payload.name, 120).trim();
  const handle = str(payload.handle, 160).trim();
  return composeMail({
    badge: 'Contact message',
    heading: `New message — ${name || handle || 'Website visitor'}`,
    intro: 'A visitor sent a message through the website contact form.',
    fields: [
      ['Name', name],
      ['Contact handle', handle],
      ['Message', str(payload.message, 4000)],
      ['Message ID', id],
    ],
    replyTo: handle,
  });
}

type EventSummary = { title?: string; starts_at?: string; location?: string };

async function fetchEventSummary(
  eventId: string,
  apikey: string,
  supabaseUrl: string
): Promise<EventSummary | null> {
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/public_events?id=eq.${encodeURIComponent(eventId)}&select=title,starts_at,location&limit=1`,
      {
        headers: { apikey, Accept: 'application/json' },
        signal: AbortSignal.timeout(4_000),
      }
    );
    if (!res.ok) return null;
    const rows: unknown = await res.json().catch(() => null);
    return Array.isArray(rows) && isRecord(rows[0]) ? (rows[0] as EventSummary) : null;
  } catch {
    return null;
  }
}

function eventMail(
  payload: Record<string, unknown>,
  id: string,
  event: EventSummary | null
): OutgoingMail {
  const name = str(payload.name, 120).trim() || 'Website visitor';
  const email = str(payload.email, 160).trim();
  return composeMail({
    badge: 'Event registration',
    heading: `New signup — ${name}`,
    intro: 'Someone registered for a club event through the website.',
    fields: [
      ['Event', event?.title ?? str(payload.eventId, 36)],
      ['When', formatWhen(event?.starts_at)],
      ['Where', event?.location ?? ''],
      ['Name', name],
      ['Email', email],
      ['Phone', str(payload.phone, 40)],
      ['Roll number', str(payload.rollNumber, 40)],
      ['Department', str(payload.department, 80)],
      ['Year', str(payload.year, 30)],
      ['Notes', str(payload.notes, 1000)],
      ['Registration ID', id],
    ],
    replyTo: email,
  });
}

async function buildMailFor(
  action: ActionName,
  payload: Record<string, unknown>,
  id: string,
  supabaseUrl: string,
  apikey: string
): Promise<OutgoingMail> {
  if (action === 'event') {
    const event = await fetchEventSummary(str(payload.eventId, 36), apikey, supabaseUrl);
    return eventMail(payload, id, event);
  }
  return action === 'join' ? joinMail(payload, id) : contactMail(payload, id);
}

function splitSender(value: string): { name: string; email: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value);
  if (match) {
    return {
      name: match[1].replace(/^"|"$/g, '').trim() || "Coders' Club BBIT",
      email: match[2].trim(),
    };
  }
  return { name: "Coders' Club BBIT", email: value.trim() };
}

/**
 * Send with Resend. Each recipient gets its own request: Resend rejects the
 * WHOLE request when one address is ineligible (e.g. an unverified domain on
 * the free tier), so batching could silence an otherwise-valid inbox.
 */
async function sendViaResend(mail: OutgoingMail, to: string[], key: string, from: string): Promise<void> {
  const results = await Promise.allSettled(
    to.map(async (recipient) => {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [recipient],
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
      });
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 200);
        throw new Error(`${recipient}: ${response.status} ${detail}`);
      }
    })
  );
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error(`[public-submit] Resend rejected the notification — ${String(result.reason)}`);
    }
  }
}

async function sendViaBrevo(mail: OutgoingMail, to: string[], key: string, from: string): Promise<void> {
  const results = await Promise.allSettled(
    to.map(async (recipient) => {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': key,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: splitSender(from),
          to: [{ email: recipient }],
          subject: mail.subject,
          htmlContent: mail.html,
          textContent: mail.text,
          ...(mail.replyTo ? { replyTo: { email: mail.replyTo } } : {}),
        }),
        signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
      });
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 200);
        throw new Error(`${recipient}: ${response.status} ${detail}`);
      }
    })
  );
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error(`[public-submit] Brevo rejected the notification — ${String(result.reason)}`);
    }
  }
}

async function pushMail(mail: OutgoingMail): Promise<void> {
  const to = notifyRecipients();
  if (to.length === 0) return;

  const brevoKey = Deno.env.get('BREVO_API_KEY')?.trim();
  const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const configuredFrom = (Deno.env.get('NOTIFY_FROM') ?? '').trim();

  try {
    // Brevo is preferred: it can deliver to any recipient once the sender is
    // verified, unlike Resend's test sender which only reaches the account owner.
    if (brevoKey) {
      if (!configuredFrom) {
        console.error(
          '[public-submit] BREVO_API_KEY is set but NOTIFY_FROM (a verified sender) is missing.'
        );
        return;
      }
      await sendViaBrevo(mail, to, brevoKey, configuredFrom);
      return;
    }

    if (resendKey) {
      await sendViaResend(
        mail,
        to,
        resendKey,
        configuredFrom || "Coders' Club BBIT <onboarding@resend.dev>"
      );
    }
  } catch (err) {
    console.error(
      `[public-submit] Notification email failed: ${
        err instanceof Error ? err.message : 'unknown error'
      }`
    );
  }
}

const runtime = (
  globalThis as { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }
).EdgeRuntime;

/** Deliver without delaying the visitor's response; the record is already saved. */
function notifyInBackground(task: Promise<unknown>): void {
  if (runtime?.waitUntil) runtime.waitUntil(task);
  else void task;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');

  if (req.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' }, origin);
  }
  if (!isAllowedOrigin(origin)) {
    return jsonResponse(403, { error: 'Origin not allowed.' }, null);
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: 'Request too large.' }, origin);
  }

  const apikey = req.headers.get('apikey')?.trim() ?? '';
  if (!apikey || /^sb_secret_/i.test(apikey) || apikey.length > 1024) {
    return jsonResponse(401, { error: 'Invalid public API key.' }, origin);
  }

  const ip = clientIp(req);
  if (!checkIpRateLimit(ip)) {
    return jsonResponse(429, { error: 'Too many submissions. Please wait a few minutes and try again.' }, origin);
  }

  let parsed: unknown;
  try {
    const text = await req.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return jsonResponse(413, { error: 'Request too large.' }, origin);
    }
    parsed = JSON.parse(text);
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON body.' }, origin);
  }

  if (!isRecord(parsed) || typeof parsed.action !== 'string' || !(parsed.action in ACTIONS) || !isRecord(parsed.payload)) {
    return jsonResponse(400, { error: 'Invalid submission request.' }, origin);
  }

  const payload = parsed.payload;
  const actionName = parsed.action as ActionName;
  const action = ACTIONS[actionName];
  const rpcArgs = action.build(payload);
  if (!rpcArgs) {
    return jsonResponse(400, { error: 'Invalid event identifier.' }, origin);
  }

  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (turnstileSecret) {
    const token = str(parsed.turnstileToken, 2048);
    if (!token || !(await verifyTurnstile(token, ip, turnstileSecret))) {
      return jsonResponse(400, { error: 'Bot verification failed. Please refresh and try again.' }, origin);
    }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '');
  if (!supabaseUrl || !supabaseUrl.startsWith('https://')) {
    return jsonResponse(500, { error: 'Submissions are temporarily unavailable.' }, origin);
  }

  try {
    const upstream = await fetch(`${supabaseUrl}/rest/v1/rpc/${action.rpc}`, {
      method: 'POST',
      headers: {
        apikey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(rpcArgs),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const raw: unknown = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const safe = sanitizeUpstreamError(upstream.status, raw);
      return jsonResponse(safe.status, { error: safe.message }, origin);
    }

    const id = typeof raw === 'string' ? raw : '';
    // Honeypot-filled submissions are fake successes; never alert the inbox for bots.
    if (id && !str(payload.website, 200).trim()) {
      notifyInBackground(
        buildMailFor(actionName, payload, id, supabaseUrl, apikey)
          .then((mail) => pushMail(mail))
          .catch((err) => {
            console.error(
              `[public-submit] Could not prepare notification: ${
                err instanceof Error ? err.message : 'unknown error'
              }`
            );
          })
      );
    }
    return jsonResponse(200, { id: id || null }, origin);
  } catch {
    return jsonResponse(504, { error: 'Submission timed out. Please try again.' }, origin);
  }
});
