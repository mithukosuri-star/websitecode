-- Review against the target database before applying: older deployments may already
-- have a join_applications table that was not represented in the repository.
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
  notes text not null default '',
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.join_applications add column if not exists member_id uuid references public.members(id) on delete set null;
create unique index if not exists join_applications_member_id_key on public.join_applications(member_id) where member_id is not null;
alter table public.join_applications enable row level security;
drop trigger if exists join_applications_updated_at on public.join_applications;
create trigger join_applications_updated_at before update on public.join_applications
  for each row execute function public.set_updated_at();
-- Remove any policies left by an untracked deployment before defining the contract.
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'join_applications' loop
    execute format('drop policy %I on public.join_applications', p.policyname);
  end loop;
end $$;
create policy "applications public insert" on public.join_applications for insert to anon, authenticated
  with check (status = 'new' and notes = '' and source = 'website' and member_id is null);
create policy "applications admin read" on public.join_applications for select to authenticated using (public.is_admin());
create policy "applications admin update" on public.join_applications for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "applications admin delete" on public.join_applications for delete to authenticated using (public.is_admin());
revoke all on public.join_applications from anon, authenticated;
grant insert (name, email, phone, roll_number, department, year, domain, motivation, archetype, status, source) on public.join_applications to anon, authenticated;
grant select, update, delete on public.join_applications to authenticated;

-- A curated view, rather than a row policy, controls which columns are public.
-- Existing bios may contain application text, so they are deliberately excluded.
drop policy if exists "members public read active" on public.members;
create or replace view public.public_members with (security_barrier = true) as
 select id, name, role, group_name, department, year, photo_url, photo_path,
        github_url, linkedin_url, instagram_url, constellation_key,
        show_in_constellation, node_x, node_y, connect_to, is_active, sort_order, created_at, updated_at
 from public.members where is_active = true;
revoke all on public.public_members from public;
grant select on public.public_members to anon, authenticated;

-- Serialize acceptance for the same application and create a private, inactive
-- member until an administrator has reviewed consent and the public profile.
create or replace function public.accept_application(p_application_id uuid, p_notes text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare app public.join_applications%rowtype; result_id uuid;
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  select * into app from public.join_applications where id = p_application_id for update;
  if not found then raise exception 'Application not found'; end if;
  result_id := app.member_id;
  if result_id is null then
    insert into public.members(name, email, phone, role, group_name, department, year, bio, is_active, show_in_constellation)
    values (app.name, app.email, coalesce(app.phone, ''),
      case when coalesce(app.domain, '') = '' then 'Member' else app.domain || ' Builder' end,
      'Member', coalesce(app.department, ''), coalesce(app.year, ''), '', false, false)
    returning id into result_id;
  end if;
  update public.join_applications set status = 'accepted', notes = coalesce(p_notes, ''), member_id = result_id where id = app.id;
  return result_id;
end $$;
revoke all on function public.accept_application(uuid, text) from public;
grant execute on function public.accept_application(uuid, text) to authenticated;

-- Lock the event row to serialize sign-ups and capacity changes. Pending,
-- confirmed and attended registrations occupy seats; cancelled/waitlisted do not.
create or replace function public.enforce_event_capacity()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare event_capacity integer; occupied integer;
begin
  if new.status not in ('pending', 'confirmed', 'attended') then return new; end if;
  select capacity into event_capacity from public.events where id = new.event_id for update;
  if event_capacity is null then return new; end if;
  select count(*) into occupied from public.event_registrations
    where event_id = new.event_id and status in ('pending', 'confirmed', 'attended')
      and id <> new.id;
  if occupied >= event_capacity then raise exception 'This event is full' using errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists registrations_capacity on public.event_registrations;
create trigger registrations_capacity before insert or update of event_id, status on public.event_registrations
 for each row execute function public.enforce_event_capacity();
