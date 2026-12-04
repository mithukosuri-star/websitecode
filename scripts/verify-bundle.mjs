#!/usr/bin/env node
/**
 * Post-build secret & telemetry scanner for `dist/`.
 *
 * Fails the build if any emitted HTML/JS/CSS/map file contains:
 *  - Supabase secret keys (`sb_secret_...`) or service_role JWTs
 *  - Server-only env var values accidentally inlined into client code
 *  - Arena rrweb session-recording / view telemetry / element-picker scripts
 *    in production builds (unless ARENA_PREVIEW_BUILD=true)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { ALLOWED_PUBLIC_ENV_KEYS, decodeJwtPayload } from './securityConfig.mjs';

const distDir = path.resolve(process.cwd(), 'dist');
const arenaPreviewOptIn = process.env.ARENA_PREVIEW_BUILD === 'true';
const failures = [];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(?:html|js|mjs|css|json|map)$/.test(entry)) out.push(full);
  }
  return out;
}

let files;
try {
  files = walk(distDir);
} catch {
  console.error('[verify-bundle] dist/ not found. Run `vite build` first.');
  process.exit(1);
}

// Collect server-side env values that must never appear in client output.
const forbiddenEnvValues = [];
for (const [key, value] of Object.entries(process.env)) {
  if (!value || value.length < 16) continue;
  if (ALLOWED_PUBLIC_ENV_KEYS.has(key)) continue;
  if (
    /^(?:SUPABASE_(?:SERVICE_ROLE|SECRET|DB|DATABASE)|POSTGRES_|DATABASE_URL|.*_SECRET.*|.*PASSWORD.*)$/i.test(
      key
    )
  ) {
    forbiddenEnvValues.push({ key, value });
  }
}

const JWT_RE = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g;

for (const file of files) {
  const rel = path.relative(distDir, file);
  const content = readFileSync(file, 'utf8');

  if (/sb_secret_[A-Za-z0-9]{10,}/i.test(content) && !content.includes('sb_secret_placeholder')) {
    failures.push(`${rel}: contains an sb_secret_ token`);
  }

  for (const match of content.matchAll(JWT_RE)) {
    const payload = decodeJwtPayload(match[0]);
    if (payload && payload.role && payload.role !== 'anon') {
      failures.push(`${rel}: contains a JWT with privileged role "${payload.role}"`);
    }
  }

  for (const { key, value } of forbiddenEnvValues) {
    if (content.includes(value)) {
      failures.push(`${rel}: contains the value of server-only env var ${key}`);
    }
  }

  if (file.endsWith('.map')) {
    failures.push(`${rel}: source maps must not be published publicly`);
  }

  if (!arenaPreviewOptIn && rel === 'index.html') {
    for (const marker of [
      'data-arena-recording',
      'data-arena-views',
      'data-element-picker',
      'rrweb',
      'designarena.ai',
    ]) {
      if (content.includes(marker)) {
        failures.push(`${rel}: production HTML still contains preview telemetry (${marker})`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error('[verify-bundle] FAILED:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}

console.log(`[verify-bundle] OK — scanned ${files.length} emitted files, no secrets or production recorders found.`);
