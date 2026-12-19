/**
 * Shared security configuration for build-time checks, dev-server headers and
 * post-build bundle verification. Pure Node ESM — no Vite runtime required.
 */

export const ALLOWED_PUBLIC_ENV_KEYS = new Set([
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_TURNSTILE_SITE_KEY',
]);

const SECRET_ENV_NAME =
  /(SERVICE_ROLE|SECRET|PRIVATE_KEY|PASSWORD|DATABASE_URL|DB_PASSWORD|API_SECRET|ACCESS_TOKEN)/i;

// Vercel injects reserved `*_VERCEL_*` system vars into `process.env` during
// builds (e.g. NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG and
// VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG). Custom project env vars cannot use
// the reserved `VERCEL_` namespace. They are NOT user `.env` config, and must
// never be inlined into our Vite bundle either.
const VERCEL_SYSTEM_PUBLIC_ENV = /^(?:VITE_|NEXT_PUBLIC_|REACT_APP_|PUBLIC_)VERCEL_[A-Z0-9_]+$/;

function isVercelSystemEnv(name, env) {
  return env.VERCEL === '1' && VERCEL_SYSTEM_PUBLIC_ENV.test(name);
}

/**
 * Remove Vercel-injected `VITE_VERCEL_*` vars from `process.env` (mutates in
 * place) BEFORE Vite resolves `import.meta.env`, so platform telemetry config
 * is never exposed to client code. Call only after assertPublicEnvIsSafe().
 */
export function stripPlatformPublicEnv(env) {
  if (env.VERCEL !== '1') return [];
  const removed = [];
  for (const name of Object.keys(env)) {
    if (name.startsWith('VITE_VERCEL_') && VERCEL_SYSTEM_PUBLIC_ENV.test(name)) {
      delete env[name];
      removed.push(name);
    }
  }
  return removed;
}

/** Decode a JWT payload without verifying signature (format/role inspection only). */
export function decodeJwtPayload(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

export function findUnsafePublicKeyReason(key) {
  if (/^sb_secret_/i.test(key)) return 'Supabase secret key (sb_secret_...)';
  if (/^sb_publishable_/i.test(key)) return null;
  const payload = decodeJwtPayload(key);
  if (!payload) return 'unrecognized key format';
  if (payload.role !== 'anon') return `privileged JWT role "${payload.role}"`;
  return null;
}

/**
 * Throws if any public-prefixed env var (or any env var Vite might inline)
 * contains a secret or privileged Supabase credential.
 */
export function assertPublicEnvIsSafe(env, sourceLabel = 'environment') {
  const problems = [];
  for (const [name, rawValue] of Object.entries(env)) {
    if (!/^(?:VITE_|NEXT_PUBLIC_)/.test(name)) continue;
    const value = String(rawValue ?? '').trim();
    if (!value) continue;

    if (SECRET_ENV_NAME.test(name)) {
      problems.push(`${name}: secret-like variable name must never use a public prefix`);
    }
    if (name.includes('SUPABASE') && /KEY$/i.test(name)) {
      const reason = findUnsafePublicKeyReason(value);
      if (reason) problems.push(`${name}: contains ${reason}`);
    } else if (/^sb_secret_[A-Za-z0-9_-]+/.test(value)) {
      problems.push(`${name}: contains an sb_secret_ token`);
    }

    if (!isVercelSystemEnv(name, env)) {
      if (name.startsWith('NEXT_PUBLIC_')) {
        problems.push(`${name}: NEXT_PUBLIC_ variables are not supported; use VITE_ only for public values`);
      } else if (!ALLOWED_PUBLIC_ENV_KEYS.has(name)) {
        problems.push(`${name}: not in ALLOWED_PUBLIC_ENV_KEYS`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `[security] Refusing to build (${sourceLabel}):\n  - ${problems.join('\n  - ')}\n` +
        'Move secrets to server-only variables without VITE_/NEXT_PUBLIC_ prefixes.'
    );
  }
}

/**
 * Content-Security-Policy compatible with:
 *  - Vite React SPA + Framer Motion inline styles + Three.js (no eval)
 *  - Google Fonts (fonts.googleapis.com / fonts.gstatic.com)
 *  - Supabase REST / Realtime / Storage (*.supabase.co, *.supabase.in)
 *  - Embedded Google Forms (frame-src https://docs.google.com)
 *  - Production framing protection (frame-ancestors 'self'; dev stays embeddable)
 */
export function buildCsp({ dev = false } = {}) {
  const directives = [
    "default-src 'self'",
    dev
      ? "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com"
      : "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' https://fonts.gstatic.com data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.supabase.in wss://*.supabase.in https://challenges.cloudflare.com${
      dev ? ' ws: wss: http://localhost:* http://127.0.0.1:*' : ''
    }`,
    "frame-src https://docs.google.com https://challenges.cloudflare.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://docs.google.com",
    'block-all-mixed-content',
  ];
  if (!dev) {
    directives.push("frame-ancestors 'self'");
    directives.push('upgrade-insecure-requests');
  }
  return directives.join('; ');
}

export function securityHeaders({ dev = false } = {}) {
  return {
    'Content-Security-Policy': buildCsp({ dev }),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), browsing-topics=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  };
}

/**
 * Vite plugin: keep Arena preview tooling (session recorder, element picker,
 * view telemetry) in local dev / explicit Arena preview builds ONLY.
 * Production builds strip all `data-arena-*` and `data-element-picker` scripts
 * so admin screens and visitor interactions are never recorded in production.
 */
export function stripPreviewTelemetryPlugin({ strip }) {
  return {
    name: 'strip-preview-telemetry',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!strip) return html;
        return html
          .replace(/\n?\s*<script\b[^>]*\bdata-arena-recording\b[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/\n?\s*<script\b[^>]*\bdata-arena-views\b[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/\n?\s*<script\b[^>]*\bdata-element-picker\b[^>]*>[\s\S]*?<\/script>/gi, '');
      },
    },
  };
}
