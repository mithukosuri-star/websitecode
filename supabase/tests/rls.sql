-- RLS verification for the Coder Club admin dashboard.
--
-- These assertions ran against the live project (qdwbpalyfcgasqmrukvg) using a
-- temporary `dev_test_as()` harness that impersonated `anon` and `authenticated`
-- exactly as PostgREST does (set role + request.jwt.claims), then dropped it.
-- Results are recorded in supabase/README.md.
--
-- To re-run, create this helper first, then execute the queries below.

create or replace function public.dev_test_as(p_role text, p_sub uuid, p_sql text)
returns text language plpgsql as $$
declare res text; n integer;
begin
  if p_role not in ('anon', 'authenticated', 'service_role') then
    raise exception 'unsupported role %', p_role;
  end if;
  perform set_config('role', p_role, true);
  perform set_config('request.jwt.claims',
    case when p_sub is null then json_build_object('role', p_role)::text
         else json_build_object('sub', p_sub::text, 'role', p_role,
              'exp', extract(epoch from now()) + 3600)::text end, true);
  if p_sql ~* '^\s*select' then
    execute p_sql into res;
  else
    execute p_sql;
    get diagnostics n = row_count;
    res := 'AFFECTED:' || n;
  end if;
  perform set_config('role', 'postgres', true);
  return coalesce(res, 'OK');
exception when others then
  perform set_config('role', 'postgres', true);
  return 'BLOCKED: ' || sqlerrm;
end $$;

-- ── Anonymous visitor ───────────────────────────────────────────
select public.dev_test_as('anon', null, 'select public.is_admin()::text');            -- false
select public.dev_test_as('anon', null, 'insert into public.projects(title) values (''x'')');   -- BLOCKED by RLS
select public.dev_test_as('anon', null, 'insert into public.events(title) values (''x'')');     -- BLOCKED by RLS
select public.dev_test_as('anon', null, 'insert into public.members(name) values (''x'')');     -- BLOCKED by RLS
select public.dev_test_as('anon', null, 'select count(*)::text from public.admin_users');       -- 0
select public.dev_test_as('anon', null, 'select count(*)::text from public.contact_messages');  -- 0
select public.dev_test_as('anon', null, 'select count(*)::text from public.event_registrations'); -- 0
select public.dev_test_as('anon', null, 'delete from public.events');                -- AFFECTED:0
select public.dev_test_as('anon', null, 'update public.members set role = ''hacked''');         -- AFFECTED:0
select public.dev_test_as('anon', null, 'insert into public.admin_users(user_id) values (gen_random_uuid())'); -- BLOCKED

-- ── Signed-in user who is NOT an administrator ─────────────────
-- (role authenticated, random sub)
select public.dev_test_as('authenticated', gen_random_uuid(), 'select public.is_admin()::text'); -- false
select public.dev_test_as('authenticated', gen_random_uuid(), 'insert into public.projects(title) values (''x'')');  -- BLOCKED
select public.dev_test_as('authenticated', gen_random_uuid(),
  'insert into public.admin_users(user_id) values (gen_random_uuid())');                -- BLOCKED (no self-promotion)

-- ── Administrator ──────────────────────────────────────────────
-- (one of the two available real administrators)
select public.dev_test_as('authenticated', '<admin-uuid>', 'select public.is_admin()::text');   -- true
select public.dev_test_as('authenticated', '<admin-uuid>',
  'insert into public.projects(title) values (''AUTOTEST'')');                     -- AFFECTED:1
select public.dev_test_as('authenticated', '<admin-uuid>',
  'update public.projects set status = ''Live'' where title = ''AUTOTEST''');      -- AFFECTED:1
select public.dev_test_as('authenticated', '<admin-uuid>',
  'delete from public.projects where title = ''AUTOTEST''');                       -- AFFECTED:1

-- ── Registration business rules ────────────────────────────────
-- registration_open = false  → BLOCKED by RLS with check
-- registration_open = true   → AFFECTED:1 (pending only)
-- status = 'confirmed' from anon → BLOCKED
-- duplicate (event_id, email) → BLOCKED by unique constraint

-- Cleanup
drop function if exists public.dev_test_as(text, uuid, text);
