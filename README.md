# Coders' Club BBIT website

React, TypeScript and Vite power the public site and the `/admin` dashboard. Supabase provides authentication, curated public views, validated RPCs, row-level security (RLS) and raster image storage; Vercel serves the SPA.

## Local development

Use Node.js 22.18+ (the test runner uses Node's TypeScript stripping) and npm:

```sh
npm ci
cp .env.example .env
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to a development project.
npm run dev
```

Visit the URL printed by Vite; the dashboard is at `/admin`. Without Supabase configuration, database-backed sections and forms are unavailable.

**Only four public variables are allowlisted:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and the optional public `VITE_TURNSTILE_SITE_KEY`. Set the Turnstile site key only together with its matching server-side `TURNSTILE_SECRET_KEY`. All `VITE_` values are shipped to browsers: **never put a service-role key, `sb_secret_` key, password or other secret there**. The build refuses unknown `VITE_*` vars, `NEXT_PUBLIC_*` vars, and privileged Supabase keys, and `npm run verify:bundle` scans `dist/` after every build.

```sh
npm run lint
npm test                 # offline unit tests (URL/CSV/env-guard/CSP)
npm run build            # tsc -b && vite build && verify-bundle
```

CI runs lint, unit tests, build, bundle verification, negative secret/allowlist build tests, and `npm audit --audit-level=high`. See [supabase/README.md](supabase/README.md) for migrations, security boundaries, Edge Function secrets, Auth settings, integration tests and deployment precautions.

### Performance budget

```sh
npm run build && npm run perf:audit     # eager JS/CSS, lazy chunks, image payload
PERF_AUDIT_WRITE=.perf/baseline.json npm run perf:audit   # snapshot for later diffs
npm run perf:audit -- --baseline .perf/baseline.json      # compare against a snapshot
```

`scripts/perf-audit.mjs` measures what can be measured deterministically from `dist/` (eager bytes as gzip/brotli, lazy chunk sizes, image payload) and fails the run if the eager JS+CSS budget (240 kB gzip) is exceeded. It is a budget guard, not a Lighthouse replacement — see [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) for the full audit and which metrics still have to be measured on a real device.

## Security boundary at a glance

- **Public reads** use three `security_barrier` views (`public_events`, `public_projects`, `public_members`) via an anonymous client that never persists sessions (`src/lib/supabase.ts`). Anonymous callers have **zero grants** on base tables. Member `bio` is public; member `email` and `phone` are **admin-only**.
- **Public writes** (contact, join application, built-in event registration) go through the `public-submit` Edge Function (Origin allowlist, 16 KB body cap, per-IP rate limit, optional Cloudflare Turnstile), which forwards with the caller's public key to validated, honeypot-aware, rate-limited `SECURITY DEFINER` RPCs. Direct RPC is used only if the Edge Function is unreachable (404 / network failure).
- **Admin access** uses a separate code-split PKCE client (`src/admin/lib/supabase.ts`), server `getUser()` + `is_admin()` revalidation (focus, bfcache, 3-minute timer, 401/403), a 20-minute idle lock, global sign-out, and TOTP MFA (AAL2) challenge on sign-in.
- **Headers & output**: Content-Security-Policy, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, `no-store`/`noindex` on `/admin*`, and immutable hashed `/assets/*`. Arena preview recording/telemetry scripts are kept in local dev but stripped from production builds.

## Content and deployment

Events, projects and the public member roster come from Supabase. Admin edits appear on the public site after a reload or window focus. The contact form writes to the admin inbox; users may also email the club directly. Built-in event registrations go to the dashboard with atomic capacity enforcement; Google Form responses remain in Google Forms. Join applications, contact messages and event registrations also trigger an alert email to the club inbox through the `public-submit` Edge Function (Resend or Brevo) — see [supabase/README.md](supabase/README.md#email-notifications-mail-in-your-inbox-per-submission).

Deploy the Vite build to Vercel with the public Supabase environment variables configured for the deployment (do **not** set `ARENA_PREVIEW_BUILD` on Vercel). `vercel.json` rewrites SPA routes such as `/admin/events` to `index.html` while real files and missing asset paths bypass the rewrite. Apply and verify database migrations and deploy `public-submit` **before** deploying a frontend that depends on them. Use a separate staging project and back up production first.

## Installable PWA

The site is an installable PWA via `vite-plugin-pwa` (manifest + service worker, `registerType: 'autoUpdate'`) so users can install it from Chrome/Edge/Android and add it to the iOS home screen. Offline support is intentionally **not** provided: the service worker precaches only the static app shell and has **no runtime caching**, so Supabase API responses (public views, admin data, auth, RPCs) are never cached. Icons in `public/` are generated from `public/favicon.svg` by `scripts/generate-pwa-icons.mjs` (`npm install --no-save sharp && node scripts/generate-pwa-icons.mjs`) — rerun it when the logo changes. The PWA manifest and service worker are emitted in production builds (`npm run build` / `npm run preview`), not in `npm run dev`.
