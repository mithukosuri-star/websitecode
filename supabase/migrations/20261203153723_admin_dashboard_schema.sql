-- Coder Club BBIT · admin dashboard schema
--
-- Applied to project qdwbpalyfcgasqmrukvg as migration `admin_dashboard_schema`.
-- KEEP IN SYNC with the live database; this file is the reviewable copy.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────
-- Admin registry.
-- RLS is enabled with NO client policies, so anon/authenticated can never
-- read, insert, update or delete here. Only the service_role (server side)
-- can grant administrator rights — a user can never promote themselves.
-- ─────────────────────────────────────────────────────────────
create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Projects
-- ─────────────────────────────────────────────────────────────
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  status text not null default 'In progress'
    check (status in ('Live', 'In progress', 'Completed', 'Archived')),
  year text not null default to_char(now(), 'YYYY'),
  domain text not null default 'Web Development',
  summary text not null default '',
  stack jsonb not null default '[]'::jsonb,
  contributors integer not null default 1 check (contributors >= 0),
  clone_cmd text not null default '',
  links jsonb not null default '[]'::jsonb,
  image_url text,
  image_path text,
  pipeline jsonb not null default '[]'::jsonb,
  featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.projects enable row level security;
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create policy "projects public read" on public.projects
  for select to anon, authenticated using (true);
create policy "projects admin insert" on public.projects
  for insert to authenticated with check (public.is_admin());
create policy "projects admin update" on public.projects
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "projects admin delete" on public.projects
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Events
-- ─────────────────────────────────────────────────────────────
create table public.events (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'Weekly class'
    check (kind in ('Weekly class', 'College seminar', 'Workshop', 'Hackathon', 'Meetup', 'Other')),
  mode text not null default 'Offline',
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  starts_at timestamptz,
  ends_at timestamptz,
  location text not null default '',
  poster_url text,
  poster_path text,
  capacity integer check (capacity is null or capacity >= 0),
  registration_open boolean not null default true,
  extras jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.events enable row level security;
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

create policy "events public read" on public.events
  for select to anon, authenticated using (true);
create policy "events admin insert" on public.events
  for insert to authenticated with check (public.is_admin());
create policy "events admin update" on public.events
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "events admin delete" on public.events
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Members
-- ─────────────────────────────────────────────────────────────
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text,
  role text not null default 'Member',
  group_name text not null default 'Member'
    check (group_name in ('Leadership', 'Domain leads', 'Faculty & mentors', 'Core team', 'Member')),
  department text not null default '',
  year text not null default '',
  bio text not null default '',
  photo_url text,
  photo_path text,
  github_url text,
  linkedin_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.members enable row level security;
create trigger members_updated_at before update on public.members
  for each row execute function public.set_updated_at();

-- Public site only ever sees active members; admins see everything.
create policy "members public read active" on public.members
  for select to anon, authenticated using (is_active = true);
create policy "members admin read all" on public.members
  for select to authenticated using (public.is_admin());
create policy "members admin insert" on public.members
  for insert to authenticated with check (public.is_admin());
create policy "members admin update" on public.members
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "members admin delete" on public.members
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Event registrations
-- ─────────────────────────────────────────────────────────────
create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null default '',
  roll_number text not null default '',
  department text not null default '',
  year text not null default '',
  notes text not null default '' check (char_length(notes) <= 1000),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'waitlisted', 'cancelled', 'attended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, email)
);
alter table public.event_registrations enable row level security;
create trigger event_registrations_updated_at before update on public.event_registrations
  for each row execute function public.set_updated_at();

-- Anyone may register, but only into an open event and only as 'pending'.
create policy "registrations public insert" on public.event_registrations
  for insert to anon, authenticated
  with check (
    status = 'pending'
    and exists (
      select 1 from public.events e
      where e.id = event_id and e.registration_open = true
    )
  );
create policy "registrations admin read" on public.event_registrations
  for select to authenticated using (public.is_admin());
create policy "registrations admin update" on public.event_registrations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "registrations admin delete" on public.event_registrations
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Contact messages
-- ─────────────────────────────────────────────────────────────
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null default '' check (char_length(name) <= 120),
  handle text not null default '' check (char_length(handle) <= 160),
  message text not null check (char_length(message) between 1 and 4000),
  source text not null default 'website',
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
create trigger contact_messages_updated_at before update on public.contact_messages
  for each row execute function public.set_updated_at();

create policy "contact public insert" on public.contact_messages
  for insert to anon, authenticated with check (status = 'new');
create policy "contact admin read" on public.contact_messages
  for select to authenticated using (public.is_admin());
create policy "contact admin update" on public.contact_messages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "contact admin delete" on public.contact_messages
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Storage: public-read `media` bucket, admin-only writes.
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "media public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'media');
create policy "media admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy "media admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());
create policy "media admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

create index projects_sort_idx on public.projects (sort_order, created_at desc);
create index events_starts_idx on public.events (starts_at desc);
create index members_sort_idx on public.members (sort_order, created_at desc);
create index registrations_event_idx on public.event_registrations (event_id, created_at desc);
create index registrations_status_idx on public.event_registrations (status);
create index contact_status_idx on public.contact_messages (status, created_at desc);
