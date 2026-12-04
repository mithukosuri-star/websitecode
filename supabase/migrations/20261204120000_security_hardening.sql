-- ═════════════════════════════════════════════════════════════════════════════
-- Coders' Club BBIT — Database Security Hardening & Reconciliation
--
-- Threat model addressed:
--   1. Anonymous clients have ZERO privileges on every base table. Public reads
--      go exclusively through `security_barrier` views with explicit column lists
--      and URL scheme scrubbing. Member email/phone and all applications,
--      registrations, and contact messages never leave the database for `anon`.
--   2. Public form submissions go exclusively through validated, honeypot-aware,
--      rate-limited SECURITY DEFINER RPCs (`search_path = ''`). Direct table
--      INSERTs from `anon`/`authenticated` are revoked, so bypassing the UI in
--      browser DevTools hits the exact same server-side validation & limits.
--   3. Event capacity is enforced with `SELECT ... FOR UPDATE` on both public
--      registration and admin status updates; duplicate emails are blocked
--      case-insensitively per event.
--   4. Trigger helper functions cannot be called directly via PostgREST RPC.
--   5. Storage `media` bucket accepts only raster images under known folders.
--
-- Idempotent: safe on fresh databases and on projects that already applied
-- 20261204090000_privacy_applications_capacity.sql.
-- ═════════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Reconcile join_applications acceptance linkage (from 20261204090000)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.join_applications (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 160),
  phone text not null default '' check (char_length(phone) <= 24),
  roll_number text not null default '' check (char_length(roll_number) <= 40),
  department text not null default '' check (char_length(department) <= 80),
  year text not null default '' check (char_length(year) <= 20),
  domain text not null default '' check (char_length(domain) <= 60),
  motivation text not null default '' check (char_length(motivation) <= 1000),
  archetype text not null default '' check (char_length(archetype) <= 80),
  status text not null default 'new' check (status in ('new', 'shortlisted', 'accepted', 'rejected')),
  notes text not null default '' check (char_length(notes) <= 2000),
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.join_applications
  add column if not exists member_id uuid references public.members(id) on delete set null;
create unique index if not exists join_applications_member_id_key
  on public.join_applications(member_id) where member_id is not null;
create index if not exists join_applications_email_created_idx
  on public.join_applications (lower(email), created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Privileged function hardening: empty search_path + no direct RPC on triggers
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1 from public.admin_users a
       where a.user_id = (select auth.uid())
     );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create or replace function public.prevent_duplicate_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.join_applications a
    where pg_catalog.lower(pg_catalog.btrim(a.email)) = pg_catalog.lower(pg_catalog.btrim(new.email))
      and a.created_at > pg_catalog.now() - interval '7 days'
  ) then
    raise exception 'You already submitted an application recently.'
      using errcode = '23505';
  end if;
  return new;
end;
$$;

-- Atomic seat enforcement: serialize on the parent events row so concurrent
-- registrations and admin status changes can never overbook a capped event.
create or replace function public.enforce_event_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_capacity integer;
  occupied integer;
begin
  if new.status not in ('pending', 'confirmed', 'attended') then
    return new;
  end if;

  select e.capacity into event_capacity
    from public.events e
   where e.id = new.event_id
   for update;

  if not found then
    raise exception 'Event was not found.' using errcode = '23503';
  end if;
  if event_capacity is null then
    return new;
  end if;

  select pg_catalog.count(*) into occupied
    from public.event_registrations r
   where r.event_id = new.event_id
     and r.status in ('pending', 'confirmed', 'attended')
     and r.id <> new.id;

  if occupied >= event_capacity then
    raise exception 'This event is full.' using errcode = '23514';
  end if;

  return new;
end;
$$;

-- Remove duplicate legacy trigger names before installing the single trigger.
drop trigger if exists event_registrations_capacity on public.event_registrations;
drop trigger if exists registrations_capacity on public.event_registrations;
create trigger registrations_capacity
  before insert or update of event_id, status on public.event_registrations
  for each row execute function public.enforce_event_capacity();

drop trigger if exists join_applications_dedupe on public.join_applications;
create trigger join_applications_dedupe
  before insert on public.join_applications
  for each row execute function public.prevent_duplicate_application();

drop trigger if exists join_applications_updated_at on public.join_applications;
create trigger join_applications_updated_at
  before update on public.join_applications
  for each row execute function public.set_updated_at();

-- Trigger helpers must never be callable as RPC endpoints.
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.prevent_duplicate_application() from public, anon, authenticated;
revoke all on function public.enforce_event_capacity() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Application acceptance (admin only; never copies motivation into public bio)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.accept_application(p_application_id uuid, p_notes text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.join_applications%rowtype;
  result_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if pg_catalog.char_length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Notes must be 2000 characters or fewer.';
  end if;

  select * into app from public.join_applications where id = p_application_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  result_id := app.member_id;
  if result_id is null then
    insert into public.members (
      name, email, phone, role, group_name, department, year,
      bio, is_active, show_in_constellation
    ) values (
      pg_catalog.left(pg_catalog.btrim(app.name), 120),
      pg_catalog.lower(pg_catalog.btrim(app.email)),
      coalesce(app.phone, ''),
      case
        when coalesce(pg_catalog.btrim(app.domain), '') = '' then 'Member'
        else pg_catalog.left(pg_catalog.btrim(app.domain) || ' Builder', 160)
      end,
      'Member',
      coalesce(app.department, ''),
      coalesce(app.year, ''),
      '',
      false,
      false
    )
    returning id into result_id;
  end if;

  update public.join_applications
     set status = 'accepted',
         notes = coalesce(p_notes, ''),
         member_id = result_id
   where id = app.id;

  return result_id;
end;
$$;
revoke all on function public.accept_application(uuid, text) from public, anon, authenticated;
grant execute on function public.accept_application(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Base-table grants & admin-only RLS (anon has ZERO table privileges)
-- ─────────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'admin_users', 'projects', 'events', 'members',
    'event_registrations', 'join_applications', 'contact_messages'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;

  -- Drop public-read / public-insert policies; public traffic uses views + RPCs only.
  for p in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and (
         policyname in (
           'projects public read',
           'events public read',
           'members public read active',
           'registrations public insert',
           'applications public insert',
           'contact public insert'
         )
       )
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Authenticated users get table grants; every policy requires public.is_admin(),
-- so a signed-in non-admin still reads zero rows and cannot write anything.
grant select, insert, update, delete on table
  public.projects, public.events, public.members,
  public.event_registrations, public.join_applications, public.contact_messages
  to authenticated;

-- Ensure admin policies exist on fresh databases as well.
drop policy if exists "projects admin read" on public.projects;
create policy "projects admin read" on public.projects
  for select to authenticated using (public.is_admin());
drop policy if exists "projects admin insert" on public.projects;
create policy "projects admin insert" on public.projects
  for insert to authenticated with check (public.is_admin());
drop policy if exists "projects admin update" on public.projects;
create policy "projects admin update" on public.projects
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "projects admin delete" on public.projects;
create policy "projects admin delete" on public.projects
  for delete to authenticated using (public.is_admin());

drop policy if exists "events admin read" on public.events;
create policy "events admin read" on public.events
  for select to authenticated using (public.is_admin());
drop policy if exists "events admin insert" on public.events;
create policy "events admin insert" on public.events
  for insert to authenticated with check (public.is_admin());
drop policy if exists "events admin update" on public.events;
create policy "events admin update" on public.events
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "events admin delete" on public.events;
create policy "events admin delete" on public.events
  for delete to authenticated using (public.is_admin());

drop policy if exists "members admin read all" on public.members;
create policy "members admin read all" on public.members
  for select to authenticated using (public.is_admin());
drop policy if exists "members admin insert" on public.members;
create policy "members admin insert" on public.members
  for insert to authenticated with check (public.is_admin());
drop policy if exists "members admin update" on public.members;
create policy "members admin update" on public.members
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "members admin delete" on public.members;
create policy "members admin delete" on public.members
  for delete to authenticated using (public.is_admin());

drop policy if exists "registrations admin read" on public.event_registrations;
create policy "registrations admin read" on public.event_registrations
  for select to authenticated using (public.is_admin());
drop policy if exists "registrations admin update" on public.event_registrations;
create policy "registrations admin update" on public.event_registrations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "registrations admin delete" on public.event_registrations;
create policy "registrations admin delete" on public.event_registrations
  for delete to authenticated using (public.is_admin());

drop policy if exists "applications admin read" on public.join_applications;
create policy "applications admin read" on public.join_applications
  for select to authenticated using (public.is_admin());
drop policy if exists "applications admin update" on public.join_applications;
create policy "applications admin update" on public.join_applications
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "applications admin delete" on public.join_applications;
create policy "applications admin delete" on public.join_applications
  for delete to authenticated using (public.is_admin());

drop policy if exists "contact admin read" on public.contact_messages;
create policy "contact admin read" on public.contact_messages
  for select to authenticated using (public.is_admin());
drop policy if exists "contact admin update" on public.contact_messages;
create policy "contact admin update" on public.contact_messages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "contact admin delete" on public.contact_messages;
create policy "contact admin delete" on public.contact_messages
  for delete to authenticated using (public.is_admin());

-- admin_users intentionally has NO policies for any client role.

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Curated public views (definer + security_barrier; explicit safe columns)
-- ─────────────────────────────────────────────────────────────────────────────
drop view if exists public.public_members;
drop view if exists public.public_projects;
drop view if exists public.public_events;

create view public.public_members
with (security_barrier = true, security_invoker = false) as
select
  m.id,
  m.name,
  m.role,
  m.group_name,
  m.department,
  m.year,
  m.bio,
  case when m.photo_url ~* '^https://[^/\s]+' or m.photo_url ~ '^/[^/\\]' then m.photo_url else null end as photo_url,
  m.photo_path,
  case when m.github_url ~* '^https://[^/\s]+' then m.github_url else null end as github_url,
  case when m.linkedin_url ~* '^https://[^/\s]+' then m.linkedin_url else null end as linkedin_url,
  case when m.instagram_url ~* '^https://[^/\s]+' then m.instagram_url else null end as instagram_url,
  m.constellation_key,
  m.show_in_constellation,
  m.node_x,
  m.node_y,
  m.connect_to,
  m.is_active,
  m.sort_order,
  m.created_at,
  m.updated_at
from public.members m
where m.is_active = true;

create view public.public_projects
with (security_barrier = true, security_invoker = false) as
select
  p.id, p.title, p.status, p.year, p.domain, p.summary, p.stack,
  p.contributors, p.clone_cmd, p.links,
  case when p.image_url ~* '^https://[^/\s]+' or p.image_url ~ '^/[^/\\]' then p.image_url else null end as image_url,
  p.image_path, p.pipeline, p.featured, p.sort_order, p.created_at, p.updated_at
from public.projects p;

create view public.public_events
with (security_barrier = true, security_invoker = false) as
select
  e.id, e.kind, e.mode, e.title, e.description, e.starts_at, e.ends_at, e.location,
  case when e.poster_url ~* '^https://[^/\s]+' or e.poster_url ~ '^/[^/\\]' then e.poster_url else null end as poster_url,
  e.poster_path, e.capacity, e.registration_open, e.google_form_url, e.extras,
  e.created_at, e.updated_at
from public.events e;

revoke all on public.public_members, public.public_projects, public.public_events from public;
grant select on public.public_members, public.public_projects, public.public_events to anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Case-insensitive registration email uniqueness
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.event_registrations
  drop constraint if exists event_registrations_event_id_email_key;
create unique index if not exists event_registrations_event_email_ci_key
  on public.event_registrations (event_id, (pg_catalog.lower(pg_catalog.btrim(email))));

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Data-integrity CHECK constraints (added NOT VALID, then validated)
-- ─────────────────────────────────────────────────────────────────────────────
-- CHECK constraints cannot contain subqueries directly; an IMMUTABLE SQL
-- function is permitted and validates every project link uses https://.
create or replace function public.is_safe_project_links(p_links jsonb)
returns boolean
language sql
immutable
strict
parallel safe
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p_links) = 'array'
     and pg_catalog.jsonb_array_length(p_links) <= 12
     and not exists (
       select 1
         from pg_catalog.jsonb_array_elements(p_links) l
        where coalesce(l->>'href', '') !~* '^https://[^/\s]+'
           or pg_catalog.char_length(coalesce(l->>'label', '')) > 80
     );
$$;
revoke all on function public.is_safe_project_links(jsonb) from public, anon, authenticated;

do $$
begin
  -- projects
  if not exists (select 1 from pg_constraint where conname = 'projects_hardening_lengths_check') then
    alter table public.projects add constraint projects_hardening_lengths_check
      check (
        char_length(year) between 1 and 9
        and char_length(domain) <= 80
        and char_length(summary) <= 2000
        and char_length(clone_cmd) <= 300
        and contributors <= 10000
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_hardening_urls_check') then
    alter table public.projects add constraint projects_hardening_urls_check
      check (
        (image_url is null or image_url ~* '^https://[^/\s]+' or image_url ~ '^/[^/\\]')
        and (image_path is null or image_path ~ '^projects/[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$')
        and jsonb_typeof(stack) = 'array'
        and jsonb_typeof(pipeline) = 'array'
        and public.is_safe_project_links(links)
      ) not valid;
  end if;

  -- events (starts_at may be NULL for TBA events)
  if not exists (select 1 from pg_constraint where conname = 'events_hardening_fields_check') then
    alter table public.events add constraint events_hardening_fields_check
      check (
        char_length(mode) between 1 and 40
        and char_length(description) <= 5000
        and char_length(location) <= 300
        and (capacity is null or capacity <= 100000)
        and (ends_at is null or starts_at is null or ends_at >= starts_at)
        and (poster_url is null or poster_url ~* '^https://[^/\s]+' or poster_url ~ '^/[^/\\]')
        and (poster_path is null or poster_path ~ '^events/[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$')
        and jsonb_typeof(extras) = 'array'
      ) not valid;
  end if;

  -- members
  if not exists (select 1 from pg_constraint where conname = 'members_hardening_fields_check') then
    alter table public.members add constraint members_hardening_fields_check
      check (
        char_length(role) <= 160
        and char_length(department) <= 120
        and char_length(year) <= 60
        and char_length(bio) <= 2000
        and char_length(coalesce(phone, '')) <= 80
        and (email is null or (char_length(email) <= 160 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'))
        and (github_url is null or github_url ~* '^https://[^/\s]+')
        and (linkedin_url is null or linkedin_url ~* '^https://[^/\s]+')
        and (instagram_url is null or instagram_url ~* '^https://[^/\s]+')
        and (photo_url is null or photo_url ~* '^https://[^/\s]+' or photo_url ~ '^/[^/\\]')
        and (photo_path is null or photo_path ~ '^members/[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$')
        and (constellation_key is null or constellation_key ~ '^[a-z0-9][a-z0-9-]{0,60}$')
      ) not valid;
  end if;

  -- event_registrations
  if not exists (select 1 from pg_constraint where conname = 'event_registrations_hardening_lengths_check') then
    alter table public.event_registrations add constraint event_registrations_hardening_lengths_check
      check (
        char_length(email) <= 160
        and char_length(phone) <= 40
        and char_length(roll_number) <= 40
        and char_length(department) <= 80
        and char_length(year) <= 30
      ) not valid;
  end if;

  -- contact_messages
  if not exists (select 1 from pg_constraint where conname = 'contact_messages_hardening_nonempty_check') then
    alter table public.contact_messages add constraint contact_messages_hardening_nonempty_check
      check (char_length(btrim(name)) >= 1 and char_length(btrim(handle)) >= 1) not valid;
  end if;

  -- join_applications notes cap (present live; ensure on fresh DBs)
  if not exists (select 1 from pg_constraint where conname = 'join_applications_notes_check') then
    alter table public.join_applications add constraint join_applications_notes_check
      check (char_length(notes) <= 2000) not valid;
  end if;
end $$;

alter table public.projects validate constraint projects_hardening_lengths_check;
alter table public.projects validate constraint projects_hardening_urls_check;
alter table public.events validate constraint events_hardening_fields_check;
alter table public.members validate constraint members_hardening_fields_check;
alter table public.event_registrations validate constraint event_registrations_hardening_lengths_check;
-- Left NOT VALID intentionally: one legacy message has an empty name/handle.
-- Postgres still enforces NOT VALID constraints on every new INSERT/UPDATE, and
-- submit_contact_message() enforces non-empty fields as well.
alter table public.join_applications validate constraint join_applications_notes_check;

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Public submission abuse protection (hashed fixed-window ledger + RPCs)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.submission_rate_limits (
  bucket text not null,
  identity_hash text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket, identity_hash, window_start)
);
alter table public.submission_rate_limits enable row level security;
revoke all on table public.submission_rate_limits from public, anon, authenticated;

create or replace function public.enforce_submission_rate_limit(
  p_bucket text,
  p_identity text,
  p_max_hits integer,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_window timestamptz;
  v_hits integer;
begin
  v_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(pg_catalog.lower(p_identity), 'UTF8'), 'sha256'),
    'hex'
  );
  v_window := pg_catalog.to_timestamp(
    pg_catalog.floor(extract(epoch from pg_catalog.now()) / p_window_seconds) * p_window_seconds
  );

  -- Serialize concurrent requests hitting the same bucket+identity window.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_bucket || ':' || v_hash || ':' || v_window::text, 42)
  );

  insert into public.submission_rate_limits as s (bucket, identity_hash, window_start, hits)
  values (p_bucket, v_hash, v_window, 1)
  on conflict (bucket, identity_hash, window_start)
  do update set hits = s.hits + 1
  returning hits into v_hits;

  if v_hits > p_max_hits then
    raise exception 'Too many submissions. Please try again later.' using errcode = 'P0001';
  end if;

  -- Probabilistic cleanup so the ledger stays tiny without pg_cron.
  if pg_catalog.random() < 0.02 then
    delete from public.submission_rate_limits
     where window_start < pg_catalog.now() - interval '2 days';
  end if;
end;
$$;
revoke all on function public.enforce_submission_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;

create or replace function public.submit_contact_message(
  p_name text,
  p_handle text,
  p_message text,
  p_website text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_handle text := pg_catalog.btrim(coalesce(p_handle, ''));
  v_message text := pg_catalog.btrim(coalesce(p_message, ''));
  v_id uuid;
begin
  -- Honeypot: pretend success without storing bot spam.
  if pg_catalog.btrim(coalesce(p_website, '')) <> '' then
    return gen_random_uuid();
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 120
     or char_length(v_handle) < 2 or char_length(v_handle) > 160
     or char_length(v_message) < 5 or char_length(v_message) > 4000 then
    raise exception 'Invalid input: please check your name, contact handle and message.';
  end if;
  -- Reject C0 control chars (except tab/newline/CR in message).
  if v_name ~ '[[:cntrl:]]' or v_handle ~ '[[:cntrl:]]'
     or regexp_replace(v_message, '[\t\n\r]', '', 'g') ~ '[[:cntrl:]]' then
    raise exception 'Invalid input: control characters are not allowed.';
  end if;

  perform public.enforce_submission_rate_limit('contact:identity', v_handle, 5, 3600);
  perform public.enforce_submission_rate_limit('contact:global', 'all', 60, 3600);

  insert into public.contact_messages (name, handle, message, source, status)
  values (v_name, v_handle, v_message, 'website', 'new')
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.submit_join_application(
  p_name text,
  p_email text,
  p_phone text default '',
  p_roll_number text default '',
  p_department text default '',
  p_year text default '',
  p_domain text default '',
  p_motivation text default '',
  p_archetype text default '',
  p_website text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  v_phone text := pg_catalog.btrim(coalesce(p_phone, ''));
  v_roll text := pg_catalog.btrim(coalesce(p_roll_number, ''));
  v_dept text := pg_catalog.btrim(coalesce(p_department, ''));
  v_year text := pg_catalog.btrim(coalesce(p_year, ''));
  v_domain text := pg_catalog.btrim(coalesce(p_domain, ''));
  v_motivation text := pg_catalog.btrim(coalesce(p_motivation, ''));
  v_archetype text := pg_catalog.btrim(coalesce(p_archetype, ''));
  v_id uuid;
begin
  if pg_catalog.btrim(coalesce(p_website, '')) <> '' then
    return gen_random_uuid();
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Invalid name.';
  end if;
  if char_length(v_email) < 6 or char_length(v_email) > 160
     or v_email !~* '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    raise exception 'Please enter a valid email address.';
  end if;
  if char_length(v_phone) > 24 or char_length(v_roll) > 40
     or char_length(v_dept) > 80 or char_length(v_year) > 20
     or char_length(v_domain) > 60 or char_length(v_motivation) > 1000
     or char_length(v_archetype) > 80 then
    raise exception 'Invalid field length.';
  end if;
  if v_name ~ '[[:cntrl:]]' or v_phone ~ '[[:cntrl:]]' or v_roll ~ '[[:cntrl:]]'
     or v_dept ~ '[[:cntrl:]]' or v_year ~ '[[:cntrl:]]' or v_domain ~ '[[:cntrl:]]'
     or v_archetype ~ '[[:cntrl:]]'
     or regexp_replace(v_motivation, '[\t\n\r]', '', 'g') ~ '[[:cntrl:]]' then
    raise exception 'Invalid input: control characters are not allowed.';
  end if;

  perform public.enforce_submission_rate_limit('join:identity', v_email, 3, 86400);
  perform public.enforce_submission_rate_limit('join:global', 'all', 30, 3600);

  if exists (
    select 1 from public.join_applications a
    where pg_catalog.lower(pg_catalog.btrim(a.email)) = v_email
      and a.created_at > pg_catalog.now() - interval '7 days'
  ) then
    raise exception 'You already submitted an application recently.' using errcode = '23505';
  end if;

  insert into public.join_applications (
    name, email, phone, roll_number, department, year, domain,
    motivation, archetype, status, notes, source, member_id
  ) values (
    v_name, v_email, v_phone, v_roll, v_dept, v_year, v_domain,
    v_motivation, v_archetype, 'new', '', 'website', null
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.register_for_event(
  p_event_id uuid,
  p_name text,
  p_email text,
  p_phone text default '',
  p_roll_number text default '',
  p_department text default '',
  p_year text default '',
  p_notes text default '',
  p_website text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  v_phone text := pg_catalog.btrim(coalesce(p_phone, ''));
  v_roll text := pg_catalog.btrim(coalesce(p_roll_number, ''));
  v_dept text := pg_catalog.btrim(coalesce(p_department, ''));
  v_year text := pg_catalog.btrim(coalesce(p_year, ''));
  v_notes text := pg_catalog.btrim(coalesce(p_notes, ''));
  v_open boolean;
  v_id uuid;
begin
  if pg_catalog.btrim(coalesce(p_website, '')) <> '' then
    return gen_random_uuid();
  end if;

  if p_event_id is null then
    raise exception 'Event was not found.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Invalid name.';
  end if;
  if char_length(v_email) < 6 or char_length(v_email) > 160
     or v_email !~* '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    raise exception 'Please enter a valid email address.';
  end if;
  if char_length(v_phone) > 40 or char_length(v_roll) > 40
     or char_length(v_dept) > 80 or char_length(v_year) > 30
     or char_length(v_notes) > 1000 then
    raise exception 'Invalid field length.';
  end if;
  if v_name ~ '[[:cntrl:]]' or v_phone ~ '[[:cntrl:]]' or v_roll ~ '[[:cntrl:]]'
     or v_dept ~ '[[:cntrl:]]' or v_year ~ '[[:cntrl:]]'
     or regexp_replace(v_notes, '[\t\n\r]', '', 'g') ~ '[[:cntrl:]]' then
    raise exception 'Invalid input: control characters are not allowed.';
  end if;

  -- Lock the event row first: verifies registration is open and serializes with
  -- enforce_event_capacity() (same lock order, so no deadlocks).
  select e.registration_open into v_open
    from public.events e
   where e.id = p_event_id
   for update;

  if not found then
    raise exception 'Event was not found.';
  end if;
  if not v_open then
    raise exception 'Registration is closed for this event.';
  end if;

  if exists (
    select 1 from public.event_registrations r
    where r.event_id = p_event_id
      and pg_catalog.lower(pg_catalog.btrim(r.email)) = v_email
  ) then
    raise exception 'This email is already registered for this event.' using errcode = '23505';
  end if;

  perform public.enforce_submission_rate_limit('event:identity', p_event_id::text || ':' || v_email, 5, 3600);
  perform public.enforce_submission_rate_limit('event:global', p_event_id::text, 120, 3600);

  insert into public.event_registrations (
    event_id, name, email, phone, roll_number, department, year, notes, status
  ) values (
    p_event_id, v_name, v_email, v_phone, v_roll, v_dept, v_year, v_notes, 'pending'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_contact_message(text, text, text, text) from public, anon, authenticated;
revoke all on function public.submit_join_application(text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.register_for_event(uuid, text, text, text, text, text, text, text, text) from public, anon, authenticated;

grant execute on function public.submit_contact_message(text, text, text, text) to anon, authenticated;
grant execute on function public.submit_join_application(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.register_for_event(uuid, text, text, text, text, text, text, text, text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 9. Storage hardening: raster-only bucket + folder prefix + admin-only writes
-- ─────────────────────────────────────────────────────────────────────────────
update storage.buckets
   set public = true,
       file_size_limit = 5242880,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
 where id = 'media';

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'media');

drop policy if exists "media admin insert" on storage.objects;
create policy "media admin insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.is_admin()
    and (storage.foldername(name))[1] in ('projects', 'events', 'members')
    and pg_catalog.lower(storage.extension(name)) in ('png', 'jpg', 'jpeg', 'webp', 'gif')
  );

drop policy if exists "media admin update" on storage.objects;
create policy "media admin update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'media'
    and public.is_admin()
    and (storage.foldername(name))[1] in ('projects', 'events', 'members')
  )
  with check (
    bucket_id = 'media'
    and public.is_admin()
    and (storage.foldername(name))[1] in ('projects', 'events', 'members')
    and pg_catalog.lower(storage.extension(name)) in ('png', 'jpg', 'jpeg', 'webp', 'gif')
  );

drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and public.is_admin()
    and (storage.foldername(name))[1] in ('projects', 'events', 'members')
  );
