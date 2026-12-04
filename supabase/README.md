# Supabase operations

The browser uses only the project URL and public anon key. Privileged operations rely on database RLS and `is_admin()`; a browser route or hidden button is not a security boundary. Never place service-role credentials in `VITE_` variables or commit passwords.

## Migrations and privacy

Apply `supabase/migrations/` in timestamp order using the Supabase migration tooling against a **staging** project first. Review the database's existing schema, policies and migration history before applying to an existing deployment: an earlier application table may have been created outside this repository. The migration using `CREATE TABLE IF NOT EXISTS` does not reconcile incompatible pre-existing columns or constraints. Back up data and verify the policies with an independent security review before production deployment.

The latest migration removes public reads from `members` and exposes a curated `public_members` view for active rows. Email, phone and bio are excluded; the bio is intentionally excluded because older accepted applications may have copied private motivation text into it. Audit any information already published and obtain consent before making member profiles active. Accepting an application creates an **inactive** member without copying motivation to the public profile; review the profile and consent before publishing it. The acceptance function is transactional and idempotent for applications linked by `member_id`; inspect historical accepted applications for duplicates before using it on them.

The built-in registration capacity counts pending, confirmed and attended registrations; cancelled and waitlisted registrations do not occupy seats. Google Forms are external and are not controlled by this limit. Closing an event prevents new built-in registrations. Event dates are displayed in the visitor's local time zone.

Anonymous inserts are allowed for the join, built-in registration and contact forms. RLS and capacity checks do **not** provide per-visitor rate limiting or bot protection. Before relying on these public forms in production, put a verified anti-abuse/rate-limiting service in front of writes and prevent direct bypass of that service; monitor quota and abuse. Client-side honeypots alone are not sufficient.

## Provision administrators

Disable public sign-up in Supabase Auth. Create accounts through the Supabase dashboard, then grant access with a privileged database session:

```sql
insert into public.admin_users (user_id, email)
select id, email from auth.users where email = 'admin@example.com'
on conflict (user_id) do nothing;
```

Delete the allowlist row to revoke access. The former test script contained a committed default administrator password. Removing it from the current file does **not** remove it from Git history: verify whether it was ever used, rotate the affected password and any reused passwords, and audit access.

## Testing

`npm test` runs offline unit tests. `npm run test:admin` is an integration test that **creates and deletes records**. Run it only against a disposable project with all migrations applied, a provisioned admin and a separate non-admin account. It uses only explicit environment variables and refuses to run without the write acknowledgement:

```sh
TEST_SUPABASE_URL='https://your-test-project.supabase.co' \
TEST_SUPABASE_ANON_KEY='your-test-anon-key' \
TEST_ADMIN_EMAIL='admin@example.com' TEST_ADMIN_PASSWORD='...' \
TEST_NONADMIN_EMAIL='nonadmin@example.com' TEST_NONADMIN_PASSWORD='...' \
TEST_ALLOW_WRITES=disposable-project npm run test:admin
```

Supply secrets through a secure local environment or CI secret store, not a committed file. The script cleans up identified test records in a `finally` block, but a process crash or interrupted network can leave fixtures behind. Never point it at production. For database-level checks, run `psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f supabase/tests/rls.sql` against the disposable project. The SQL checks roll back their fixtures and fail on failed assertions; the REST test covers admin and non-admin behavior as well. Neither test substitutes for a review of all live grants, policies and abuse controls.
