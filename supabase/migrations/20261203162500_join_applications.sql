-- On-site membership applications submitted from the public Join form.
-- Applied to project qdwbpalyfcgasqmrukvg as migration `join_applications`.

create table public.join_applications (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 160),
  phone text not null default '' check (char_length(phone) <= 24),
  roll_number text not null default '' check (char_length(roll_number) <= 40),
  department text not null default '' check (char_length(department) <= 80),
  year text not null default '' check (char_length(year) <= 20),
  domain text not null default 'Web Development' check (char_length(domain) <= 60),
  motivation text not null default '' check (char_length(motivation) <= 1000),
  archetype text not null default '' check (char_length(archetype) <= 80),
  status text not null default 'new'
    check (status in ('new', 'shortlisted', 'accepted', 'rejected')),
  notes text not null default '' check (char_length(notes) <= 2000),
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (email)
);

alter table public.join_applications enable row level security;

create trigger join_applications_updated_at before update on public.join_applications
  for each row execute function public.set_updated_at();

-- Anyone may apply, but only as a fresh 'new' application. There is no public
-- SELECT policy, so applicants cannot enumerate other people's details.
create policy "applications public insert" on public.join_applications
  for insert to anon, authenticated
  with check (status = 'new' and source = 'website');

create policy "applications admin read" on public.join_applications
  for select to authenticated using (public.is_admin());

create policy "applications admin update" on public.join_applications
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "applications admin delete" on public.join_applications
  for delete to authenticated using (public.is_admin());

create index join_applications_status_idx
  on public.join_applications (status, created_at desc);
create index join_applications_created_idx
  on public.join_applications (created_at desc);
