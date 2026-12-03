# Coder Club BBIT — Admin Backend

Supabase project: **`qdwbpalyfcgasqmrukvg`** (`coderclub-bbit-admin`, `ap-northeast-2`)

The dashboard lives at **`/admin`** in the existing React + TypeScript app. The public
site is untouched; the admin tree is lazy-loaded as its own bundle.

---

## Quick start

```bash
cp .env.example .env     # then paste the project URL + anon (publishable) key
npm install
npm run dev              # http://localhost:5173/admin
```

Sign in with an administrator account. **Public sign-up is disabled** — accounts are
provisioned by the club through the Supabase dashboard.

> Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` may live in the frontend.
> Every `VITE_*` value is inlined into the browser bundle, so a `service_role` /
> `sb_secret_…` key must never be placed in `.env`, `.env.local`, or any `VITE_` variable.
> The `service_role` key is used *only* server-side (SQL editor / migration runner).

---

## Schema

| Table | Purpose | Public read | Admin write |
|---|---|---|---|
| `projects` | Project inventory | ✅ all rows | ✅ RLS `is_admin()` |
| `events` | Classes, seminars, hackathons | ✅ all rows | ✅ RLS `is_admin()` |
| `members` | Team roster | ✅ `is_active = true` only | ✅ RLS `is_admin()` |
| `event_registrations` | Event sign-ups | ❌ none | ✅ RLS `is_admin()` |
| `contact_messages` | Contact form inbox | ❌ none | ✅ RLS `is_admin()` |
| `join_applications` | Membership applications from the Join form | ❌ none | ✅ RLS `is_admin()` |
| `admin_users` | Administrator allowlist | ❌ none | ❌ **nobody** (service_role only) |

Storage bucket **`media`** — public read, 5 MB limit, images only. Writes require
`is_admin()`.

`public.is_admin()` is a `security definer` function that checks `auth.uid()` against
`admin_users`; every write policy calls it. Because `admin_users` has RLS enabled with
**no** client policies, no API client can add itself to the allowlist.

---

## Verification results

All checks below ran against the live database. The runner impersonated `anon` and
`authenticated` exactly as PostgREST does (`set role` + `request.jwt.claims`), so the
results reflect real policy enforcement, not client-side hiding.

### Access control

| Check | Result |
|---|---|
| `anon` → `is_admin()` | `false` |
| `anon` → insert project / event / member | **blocked by RLS** |
| `anon` → insert into `admin_users` | **blocked by RLS** |
| `anon` → read `admin_users` / `contact_messages` / `event_registrations` | 0 rows |
| `anon` → delete events / update members / delete messages | `AFFECTED: 0` |
| `anon` → read projects & events | allowed |
| `anon` → read active member | visible |
| `anon` → read hidden (`is_active = false`) member | 0 rows (admin still sees it) |
| non-admin `authenticated` → insert project / event / member | **blocked by RLS** |
| non-admin `authenticated` → insert own row into `admin_users` | **blocked** (no self-promotion) |
| non-admin `authenticated` → read contact messages | 0 rows |
| admin `authenticated` → `is_admin()` | `true` |

### CRUD (as an administrator, against live tables)

| Resource | Create | Read | Update | Delete |
|---|---|---|---|---|
| projects | ✅ | ✅ | ✅ (public site reflects it) | ✅ |
| events | ✅ | ✅ | ✅ | ✅ |
| members | ✅ | ✅ | ✅ (hide/show works) | ✅ |
| event_registrations | ✅ (via public form) | ✅ | ✅ status → confirmed | ✅ |
| contact_messages | ✅ (via public form) | ✅ | ✅ status → read | ✅ |

### Registration business rules

| Rule | Result |
|---|---|
| Register while `registration_open = false` | **blocked by RLS** |
| Register while `registration_open = true` | allowed, forced to `status = 'pending'` |
| Self-assign `status = 'confirmed'` from the public form | **blocked by RLS** |
| Duplicate `(event_id, email)` | **blocked by unique constraint** |
| Admin confirms a registration | `AFFECTED: 1` |

### Join applications (on-site membership form)

| Check | Result |
|---|---|
| `anon` → submit an application | allowed (`AFFECTED: 1`) |
| `anon` → read applications | 0 rows (no SELECT policy) |
| `anon` → submit with `status = 'accepted'` | **blocked by RLS** |
| `anon` → update / delete applications | `AFFECTED: 0` |
| non-admin `authenticated` → read / update | 0 rows / `AFFECTED: 0` |
| admin → read, shortlist, accept, delete | allowed |
| duplicate email | **blocked by unique constraint** |

### Storage

| Check | Result |
|---|---|
| `anon` upload to `media` | **blocked by RLS** |
| non-admin `authenticated` upload | **blocked by RLS** |
| admin upload | allowed |
| public read of the uploaded object | HTTP 200 |
| bucket limits | public, 5 MB, png/jpeg/webp/gif/svg only |
| admin delete | allowed |

### Client build

```
tsc -b            → clean
vite build        → clean
dist/assets/AdminApp-*.js   (separate lazy chunk — public bundle unchanged)
/admin, /admin/projects     → 200 via SPA fallback
```

---

## Provisioning administrators

Sign-up is disabled, so add admins in the Supabase **dashboard → Authentication → Users**
("Add user", auto-confirm), then run:

```sql
insert into public.admin_users (user_id, email)
select id, email from auth.users where email = 'new-admin@coderclubbbit.dev'
on conflict (user_id) do nothing;
```

Remove access by deleting the row. Deleting the row revokes every admin capability
immediately, because all policies re-evaluate `is_admin()` per request.

---

## Files

```
src/admin/
  AdminApp.tsx              route tree + session gate
  components/
    AdminLayout.tsx         responsive sidebar shell, forbidden page
    ui.tsx                  buttons, fields, badges, modal, confirm, toasts, empty/loading
    ImageUpload.tsx         Supabase Storage uploader with drag & drop
  lib/
    supabase.ts             browser client (anon key only), media URLs, error mapping
    auth.tsx                session + server-verified admin check
    types.ts                table row types and enum unions
    hooks.ts                toast queue, image upload helpers
    useCollection.ts        list loading, filtering, date helpers
  pages/                    Login, Overview, Projects, Events, Registrations, Members, Messages
scripts/test-admin.mjs      REST-level E2E test (npm run test:admin)
supabase/migrations/        reviewable schema copy
supabase/tests/rls.sql      policy assertion queries
```

`npm run test:admin` drives the real REST API with the anon key (create/read/update/delete
for every resource, plus negative access checks). It needs outbound HTTPS to
`*.supabase.co`, so run it from your machine rather than a restricted sandbox.
