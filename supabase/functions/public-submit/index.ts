// Supabase Edge Function: public-submit
// Runtime: Deno (Supabase Edge Runtime). Zero external dependencies.
//
// Layered public-form abuse protection in front of the SQL RPCs:
//   1. Strict Origin allowlist (production site + local dev + Arena preview hosts).
//   2. Body size cap (16 KB) and strict per-action field allowlisting.
//   3. Per-IP sliding-window rate limiting (10 submissions / 10 minutes / IP),
//      in addition to per-identity & global hashed SQL rate limits.
//   4. Optional Cloudflare Turnstile verification when TURNSTILE_SECRET_KEY is set.
//   5. Forwards using the CALLER'S public `apikey` ONLY — no service-role key is
//      ever read or used, so SQL RLS/RPC validation remains the source of truth.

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

  const action = ACTIONS[parsed.action as ActionName];
  const rpcArgs = action.build(parsed.payload);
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
    return jsonResponse(200, { id: typeof raw === 'string' ? raw : null }, origin);
  } catch {
    return jsonResponse(504, { error: 'Submission timed out. Please try again.' }, origin);
  }
});
