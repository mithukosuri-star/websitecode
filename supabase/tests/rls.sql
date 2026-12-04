-- Run with psql -v ON_ERROR_STOP=1 against a DISPOSABLE project after migrations.
-- All fixtures are rolled back, and failed assertions make psql exit nonzero.
begin;
insert into public.events (id, title, capacity, registration_open)
values ('aaa00000-0000-4000-8000-000000000001', 'RLS fixture', 1, true);
insert into public.members (id, name, email, phone, bio, is_active)
values ('aaa00000-0000-4000-8000-000000000002', 'RLS fixture', 'private@example.test', 'private', 'private', true);
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare member_row jsonb;
begin
  if public.is_admin() then raise exception 'anon is admin'; end if;
  if exists (select 1 from public.members) then raise exception 'anon can read private member rows'; end if;
  if exists (select 1 from public.join_applications) then raise exception 'anon can read applications'; end if;
  if exists (select 1 from public.contact_messages) then raise exception 'anon can read messages'; end if;
  if exists (select 1 from public.event_registrations) then raise exception 'anon can read registrations'; end if;
  select to_jsonb(m) into member_row from public.public_members m where id = 'aaa00000-0000-4000-8000-000000000002';
  if member_row is null or member_row ?| array['email', 'phone', 'bio'] then raise exception 'public member projection is unsafe'; end if;
  begin
    insert into public.projects(title) values ('forbidden');
    raise exception 'anon project insert unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
  insert into public.event_registrations(event_id, name, email)
    values ('aaa00000-0000-4000-8000-000000000001', 'one', 'one@example.test');
  begin
    insert into public.event_registrations(event_id, name, email)
      values ('aaa00000-0000-4000-8000-000000000001', 'two', 'two@example.test');
    raise exception 'over-capacity registration unexpectedly succeeded';
  exception when check_violation then null; end;
end $$;
reset role;
rollback;
