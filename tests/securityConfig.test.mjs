import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertPublicEnvIsSafe,
  buildCsp,
  stripPlatformPublicEnv,
} from '../scripts/securityConfig.mjs';

const ANON_JWT = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${Buffer.from(
  JSON.stringify({ iss: 'supabase', role: 'anon', exp: 2000000000 })
).toString('base64url')}.signature`;
const SERVICE_JWT = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${Buffer.from(
  JSON.stringify({ iss: 'supabase', role: 'service_role', exp: 2000000000 })
).toString('base64url')}.signature`;

const SAFE_ENV = {
  VITE_SUPABASE_URL: 'https://example.supabase.co',
  VITE_SUPABASE_ANON_KEY: ANON_JWT,
};

test('accepts allowlisted public Supabase config (anon JWT or publishable key)', () => {
  assert.doesNotThrow(() => assertPublicEnvIsSafe(SAFE_ENV));
  assert.doesNotThrow(() =>
    assertPublicEnvIsSafe({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuvwxyz',
      VITE_TURNSTILE_SITE_KEY: '0x4AAAAAAAsampleSiteKey',
    })
  );
});

test('rejects service_role JWTs, sb_secret_ keys, and secret-like public names', () => {
  assert.throws(
    () => assertPublicEnvIsSafe({ VITE_SUPABASE_ANON_KEY: SERVICE_JWT }),
    /privileged JWT role "service_role"/
  );
  assert.throws(
    () => assertPublicEnvIsSafe({ VITE_SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_0123456789abcdef' }),
    /secret-like variable name|sb_secret_/
  );
  assert.throws(
    () => assertPublicEnvIsSafe({ VITE_SUPABASE_URL: 'sb_secret_0123456789abcdef' }),
    /contains an sb_secret_ token/
  );
});

test('rejects NEXT_PUBLIC_ and non-allowlisted VITE_ vars in .env and non-Vercel process.env', () => {
  assert.throws(
    () => assertPublicEnvIsSafe({ ...SAFE_ENV, NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' }),
    /NEXT_PUBLIC_ variables are not supported/
  );
  assert.throws(
    () => assertPublicEnvIsSafe({ ...SAFE_ENV, VITE_INTERNAL_FLAG: 'true' }),
    /VITE_INTERNAL_FLAG: not in ALLOWED_PUBLIC_ENV_KEYS/
  );
  // Even a VERCEL_-looking name is rejected when not running on Vercel (e.g. a .env file)
  assert.throws(
    () => assertPublicEnvIsSafe({ ...SAFE_ENV, NEXT_PUBLIC_VERCEL_FAKE: 'x' }, '.env (production)'),
    /NEXT_PUBLIC_ variables are not supported/
  );
});

test('tolerates Vercel system-injected vars only on Vercel, still scanning values for secrets', () => {
  const vercelEnv = {
    ...SAFE_ENV,
    VERCEL: '1',
    NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG: '{"sampleRate":0}',
    VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG: '{"sampleRate":0}',
  };
  assert.doesNotThrow(() => assertPublicEnvIsSafe(vercelEnv, 'process.env'));
  assert.throws(
    () =>
      assertPublicEnvIsSafe(
        { ...vercelEnv, NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' },
        'process.env'
      ),
    /NEXT_PUBLIC_SUPABASE_URL: NEXT_PUBLIC_ variables are not supported/
  );
  assert.throws(
    () =>
      assertPublicEnvIsSafe(
        { ...vercelEnv, VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG: 'sb_secret_0123456789abcdef' },
        'process.env'
      ),
    /contains an sb_secret_ token/
  );
});

test('stripPlatformPublicEnv removes VITE_VERCEL_* before Vite resolves import.meta.env', () => {
  const env = {
    ...SAFE_ENV,
    VERCEL: '1',
    VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG: '{"sampleRate":0}',
    NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG: '{"sampleRate":0}',
  };
  assert.deepEqual(stripPlatformPublicEnv(env), ['VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG']);
  assert.equal(env.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG, undefined);
  assert.equal(env.VITE_SUPABASE_ANON_KEY, ANON_JWT);
  assert.equal(env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG, '{"sampleRate":0}');

  const localEnv = { VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG: 'x' };
  assert.deepEqual(stripPlatformPublicEnv(localEnv), []);
  assert.equal(localEnv.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG, 'x');
});

test('production CSP disallows inline scripts/eval while dev CSP allows Vite preamble + HMR', () => {
  const prod = buildCsp({ dev: false });
  assert.match(prod, /script-src 'self' https:\/\/challenges\.cloudflare\.com/);
  assert.doesNotMatch(prod, /unsafe-eval/);
  assert.match(prod, /frame-ancestors 'self'/);
  assert.match(prod, /script-src 'self' https:\/\/challenges\.cloudflare\.com/);
  assert.match(prod, /frame-src https:\/\/docs\.google\.com https:\/\/challenges\.cloudflare\.com/);
  const dev = buildCsp({ dev: true });
  assert.match(dev, /script-src 'self' 'unsafe-inline'/);
  assert.doesNotMatch(dev, /frame-ancestors/);
  assert.match(dev, /ws: wss:/);
});
