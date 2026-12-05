# Supabase operations & security architecture

The browser uses **only** the project URL and a public key (`VITE_SUPABASE_PUBLISHABLE_KEY` or legacy `VITE_SUPABASE_ANON_KEY`). Privileged operations rely on Postgres RLS and `public.is_admin()`; a hidden route or disabled button is never a security boundary. Right-click blocking is a UI preference only and plays no role in security.

## Public vs. admin data boundary

Applied in `20261204120000_security_hardening.sql`:

| Surface | Who can access | How |
| --- | --- | --- |
| `public_projects`, `public_events`, `public_members` views | `anon`, `authenticated` | `security_barrier = true` definer views with explicit column lists and `https:` URL scrubbing |
| All 8 base tables (`admin_users`, `projects`, `events`, `members`, `event_registrations`, `join_applications`, `contact_messages`, `submission_rate_limits`) | **`anon`: NONE (0 grants)** | Base tables are unreachable from anonymous Network requests |
| Admin tables (all except `admin_users` & `submission_rate_limits`) | `authenticated` **only if `public.is_admin()`** | Every RLS policy checks live membership in `admin_users` on every request |
| `admin_users` | No client role | RLS enabled, zero client policies; only `is_admin()` (`SECURITY DEFINER`) reads it |
| `is_admin()` | `anon`, `authenticated` | Boolean only; `search_path = ''` |
| `submit_contact_message`, `submit_join_application`, `register_for_event` | `anon`, `authenticated` | Validated, honeypot-aware, SHA-256 hashed rate-limited `SECURITY DEFINER` RPCs |
| `accept_application` | `authenticated` + `is_admin()` | Transactional `FOR UPDATE`; creates an **inactive** member with empty `bio` (motivation is never copied) |
| Trigger helpers (`set_updated_at`, `prevent_duplicate_application`, `enforce_event_capacity`) & `enforce_submission_rate_limit` | Not callable via RPC | `EXECUTE` revoked from `PUBLIC`, `anon`, `authenticated` |
| `storage.objects` (`media` bucket) | Public read; admin write | Raster MIMEs only (`png`, `jpeg`, `webp`, `gif`), max 5 MB, folder must be `projects/`, `events/`, or `members/` |

- **Member privacy:** `public_members` exposes the curated `bio` (shown in the constellation hover card) and social links. `email` and `phone` are **admin-only** and never appear in public API responses.
- **Event capacity:** `register_for_event` and the `enforce_event_capacity` trigger lock the parent `events` row (`SELECT ... FOR UPDATE`), so concurrent registrations and admin status updates cannot overbook. `pending`, `confirmed`, and `attended` take seats; `waitlisted` and `cancelled` do not. Duplicate registration emails are blocked case-insensitively per event (`event_registrations_event_email_ci_key`).
- **Google Forms:** external Google Forms collect responses directly in Google Sheets and are not subject to database seat limits.

## Public form abuse protection (`public-submit` Edge Function)

`supabase/functions/public-submit/index.ts` sits in front of the public submission RPCs:

1. Origin allowlist (`https://coderclub-bbit.vercel.app`, localhost dev, Arena preview hosts; override/extend via `ALLOWED_ORIGINS` comma-separated secret).
2. 16 KB body cap + per-action field allowlist.
3. Per-IP sliding window: 10 requests / 10 minutes per IP.
4. Optional Cloudflare Turnstile verification: set the `TURNSTILE_SECRET_KEY` Edge Function secret and pass `turnstileToken` from the client. Without it, IP + SQL hashed rate limits and honeypots remain active.
5. Forwards using the **caller's public `apikey` only** — it never reads or uses `SUPABASE_SERVICE_ROLE_KEY`.

Even if an attacker calls PostgREST directly and skips the Edge Function, direct table INSERTs are revoked and the SQL RPCs independently enforce validation, dedupe, capacity, and hashed fixed-window rate limits (`submission_rate_limits` stores only SHA-256 hashes, no plaintext emails/IPs).

### Email notifications (mail in your inbox per submission)

After a row is stored, `public-submit` sends a best-effort alert email to the club inbox for **membership applications, contact messages and event registrations**. Email failures are logged (`supabase functions logs public-submit`) and never change the visitor's response — the record is already in Postgres and the admin dashboard. Honeypot-filled (bot) submissions are stored but never emailed. The send runs under `EdgeRuntime.waitUntil`, so it never delays the form response.

Configure Edge Function secrets (Dashboard → Project Settings → Edge Functions → Secrets, or `supabase secrets set`):

| Secret | Required | Purpose |
| --- | --- | --- |
| `NOTIFY_EMAIL` | yes | Comma-separated recipients, e.g. `club@gmail.com,lead@gmail.com` (max 5). Empty = notifications off. |
| `BREVO_API_KEY` | preferred | [Brevo](https://app.brevo.com/api-key) key (`xkeysib-…`). **Wins when both providers are set.** Delivers to any recipient once a sender is verified. |
| `RESEND_API_KEY` | fallback | [Resend](https://resend.com/api-keys) key (`re_…`). Used only when `BREVO_API_KEY` is absent. |
| `NOTIFY_FROM` | required for Brevo | Verified sender, e.g. `"Coders' Club <club@gmail.com>"` (role address preferred) or `"Coders' Club <alerts@yourdomain.dev>"`. Resend fallback defaults to `onboarding@resend.dev`. |

- Resend's test sender (`onboarding@resend.dev`) only delivers to the **Resend account owner's own email address**. To alert any other inbox, verify a domain in Resend and set `NOTIFY_FROM` to an address on it.
- Each recipient is sent as its own provider request, so one ineligible address is logged to `functions logs public-submit` but never blocks delivery to the others.
- **Brevo setup (no domain needed):** Senders, Domains & Dedicated IPs → *Senders* → add the sender address → click the verification link Brevo emails you. Then set `BREVO_API_KEY` and `NOTIFY_FROM` to that sender. Prefer a role address (`club@gmail.com`) over a personal one, since every alert shows it.
- Brevo free plan: 300 emails/day, 1 sender address. Rotate the key (`DELETE /v3/account/apiKey`) if it is ever exposed.
- The recipient/API key are server-side Edge secrets — never `VITE_*`, never in the browser bundle.
- Replies from the inbox go straight to the applicant/registrant (`reply_to` is the submitter's email).
- Direct-to-PostgREST fallback (only when the Edge Function is unreachable) still stores the submission but cannot send email.

Deploy the function:

```sh
supabase functions deploy public-submit --no-verify-jwt
```

## Migrations

Apply `supabase/migrations/` in timestamp order against a **staging/disposable** project first. `20261204120000_security_hardening.sql` is idempotent and reconciles both fresh databases and projects that already applied `20261204090000`.

Note: `contact_messages_hardening_nonempty_check` is intentionally left `NOT VALID` because one legacy production row has an empty name/handle; Postgres still enforces it on every new INSERT/UPDATE without mutating historical data.

## Authentication & sessions

Configured via Supabase Auth API:
- Public sign-up disabled (`disable_signup = true`), phone auth disabled.
- `site_url = https://coderclub-bbit.vercel.app` with redirect allowlist for production, localhost dev, and Arena preview hosts.
- `jwt_exp = 1800` (30 min), refresh token rotation enabled (reuse interval 10s), unverified email sign-ins blocked, secure email change enabled.

Application-side session controls (`src/admin/lib/auth.tsx`):
- Isolated admin client (`src/admin/lib/supabase.ts`, PKCE) vs. anonymous public client (`src/lib/supabase.ts`, `persistSession: false`, `detectSessionInUrl: false`).
- Server-validated `auth.getUser()` + `rpc('is_admin')` on load, window focus, bfcache restore, every 3 minutes, and on any 401/403/RLS failure — guarded by a monotonic sequence token against async races.
- TOTP MFA challenge flow on login: once an admin enrolls a TOTP factor, AAL1 password-only sessions cannot enter the dashboard until the 6-digit challenge succeeds.
- 20-minute client idle lock, cross-tab sign-out sync, and `signOut({ scope: 'global' })` to revoke refresh tokens across all devices.
- `/admin*` served with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.

**Recommended dashboard-only Auth settings** (not exposed by the Management API tool used in automation — set in Supabase Dashboard → Authentication):
- *Passwords:* Minimum length **12+**, enable **HaveIBeenPwned (HIBP)** leaked-password check (Pro plan).
- *Sessions:* Inactivity timeout **1800s** (30 min), timebox **43200s** (12 h).
- *Security:* Require current password / reauthentication for password changes; enable password-changed & MFA-enrolled/unenrolled email notifications (requires custom SMTP).
- *MFA:* Enroll TOTP for every admin account in `admin_users`.

## Provision / revoke administrators

Create the user in Supabase Dashboard → Authentication → Users, then grant admin rights from a privileged SQL session:

```sql
insert into public.admin_users (user_id, email)
select id, email from auth.users where email = 'admin@example.com'
on conflict (user_id) do nothing;
```

Delete the row (or disable the Auth user) to revoke access — revocation takes effect immediately on the next query/revalidation. If a default/test password was ever used on a real account, rotate it.

## Testing

- `npm run lint`, `npm test`, `npm run build` (includes `scripts/verify-bundle.mjs`, which fails if secrets, privileged JWTs, source maps, or Arena recording scripts land in `dist/`).
- Database RLS/RPC checks (disposable project only; rolls back all fixtures):
  `psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f supabase/tests/rls.sql`
- REST integration checks (**creates and deletes records — disposable project only**):

```sh
TEST_SUPABASE_URL='https://your-test-project.supabase.co' \
TEST_SUPABASE_ANON_KEY='your-test-anon-key' \
TEST_ADMIN_EMAIL='admin@example.com' TEST_ADMIN_PASSWORD='...' \
TEST_NONADMIN_EMAIL='nonadmin@example.com' TEST_NONADMIN_PASSWORD='...' \
TEST_ALLOW_WRITES=disposable-project npm run test:admin
```
