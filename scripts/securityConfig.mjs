/**
 * Shared security configuration for build-time checks, dev-server headers and
 * post-build bundle verification. Pure Node ESM — no Vite runtime required.
 */

export const ALLOWED_PUBLIC_ENV_KEYS = new Set([
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
]);

const SECRET_ENV_NAME =
  /(SERVICE_ROLE|SECRET|PRIVATE_KEY|PASSWORD|DATABASE_URL|DB_PASSWORD|API_SECRET|ACCESS_TOKEN)/i;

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

    if (name.startsWith('NEXT_PUBLIC_')) {
      problems.push(`${name}: NEXT_PUBLIC_ variables are not supported; use VITE_ only for public values`);
    }
    if (SECRET_ENV_NAME.test(name)) {
      problems.push(`${name}: secret-like variable name must never use a public prefix`);
    }
    if (name.includes('SUPABASE') && /KEY$/i.test(name)) {
      const reason = findUnsafePublicKeyReason(value);
      if (reason) problems.push(`${name}: contains ${reason}`);
    } else if (/^sb_secret_[A-Za-z0-9_-]+/.test(value)) {
      problems.push(`${name}: contains an sb_secret_ token`);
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
 *  - Arena sandboxed iframe preview (frame-ancestors intentionally unrestricted)
 */
export function buildCsp({ dev = false } = {}) {
  const directives = [
    "default-src 'self'",
    dev
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' https://fonts.gstatic.com data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.supabase.in wss://*.supabase.in${
      dev ? ' ws: wss: http://localhost:* http://127.0.0.1:*' : ''
    }`,
    "frame-src https://docs.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://docs.google.com",
    'block-all-mixed-content',
  ];
  if (!dev) directives.push('upgrade-insecure-requests');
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
