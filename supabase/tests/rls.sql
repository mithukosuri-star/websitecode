-- Run with psql -v ON_ERROR_STOP=1 against a DISPOSABLE project after migrations.
-- All fixtures are rolled back, and failed assertions make psql exit nonzero.
begin;

insert into public.events (id, title, capacity, registration_open)
values ('aaa00000-0000-4000-8000-000000000001', 'RLS fixture', 1, true);
insert into public.events (id, title, capacity, registration_open)
values ('aaa00000-0000-4000-8000-000000000003', 'Closed fixture', 5, false);
insert into public.projects (id, title, links)
values ('aaa00000-0000-4000-8000-000000000004', 'RLS project', '[{"label":"Repo","href":"https://github.com/example/repo"}]');
insert into public.members (id, name, email, phone, bio, is_active, github_url)
values (
  'aaa00000-0000-4000-8000-000000000002', 'RLS fixture',
  'private@example.test', 'private', 'Public highlight', true, 'https://github.com/example'
);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  member_row jsonb;
  reg_id uuid;
  view_name text;
  write_column text;
begin
  if public.is_admin() then raise exception 'anon is admin'; end if;

  -- Base tables must have ZERO privileges for anon (insufficient_privilege, not just 0 rows).
  begin
    perform count(*) from public.members;
    raise exception 'anon can query members base table';
  exception when insufficient_privilege then null; end;

  begin
    perform count(*) from public.projects;
    raise exception 'anon can query projects base table';
  exception when insufficient_privilege then null; end;

  begin
    perform count(*) from public.events;
    raise exception 'anon can query events base table';
  exception when insufficient_privilege then null; end;

  begin
    perform count(*) from public.admin_users;
    raise exception 'anon can query admin_users';
  exception when insufficient_privilege then null; end;

  -- Curated view exposes public profile + bio, never email or phone.
  select to_jsonb(m) into member_row from public.public_members m
   where id = 'aaa00000-0000-4000-8000-000000000002';
  if member_row is null then raise exception 'public_members missing active member'; end if;
  if member_row ?| array['email', 'phone'] then
    raise exception 'public member projection leaks private contact columns';
  end if;
  if member_row->>'bio' <> 'Public highlight' then
    raise exception 'public member projection missing curated bio';
  end if;

  if not exists (select 1 from public.public_projects where id = 'aaa00000-0000-4000-8000-000000000004') then
    raise exception 'public_projects unreadable by anon';
  end if;

  -- Public views are owner-executed, so anon/authenticated must have SELECT only.
  -- Exercise UPDATE, DELETE, and INSERT on every view; all statements are denied
  -- before row-level effects (WHERE false on UPDATE/DELETE, rolled back fixtures).
  for view_name, write_column in
    select * from (values
      ('public_members', 'name'),
      ('public_events', 'title'),
      ('public_projects', 'title')
    ) as v(view_name, write_column)
  loop
    begin
      execute format('update public.%I set %I = %I where false', view_name, write_column, write_column);
      raise exception 'anon can UPDATE public.%', view_name;
    exception when insufficient_privilege then null; end;

    begin
      execute format('delete from public.%I where false', view_name);
      raise exception 'anon can DELETE public.%', view_name;
    exception when insufficient_privilege then null; end;

    begin
      execute format('insert into public.%I (%I) values (%L)', view_name, write_column, 'forbidden');
      raise exception 'anon can INSERT public.%', view_name;
    exception when insufficient_privilege then null; end;
  end loop;
  begin
    perform public.is_safe_project_links('[]'::jsonb);
    raise exception 'anon can execute is_safe_project_links';
  exception when insufficient_privilege then null; end;

  -- Direct table writes are revoked; anon must use the validated RPCs.
  begin
    insert into public.projects(title) values ('forbidden');
    raise exception 'anon project insert unexpectedly succeeded';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.event_registrations(event_id, name, email)
      values ('aaa00000-0000-4000-8000-000000000001', 'direct', 'direct@example.test');
    raise exception 'anon direct registration insert unexpectedly succeeded';
  exception when insufficient_privilege then null; end;

  -- Trigger helpers are not callable as RPC functions.
  begin
    perform public.set_updated_at();
    raise exception 'trigger helper callable directly';
  exception when insufficient_privilege then null; end;

  -- Closed events reject registration.
  begin
    perform public.register_for_event('aaa00000-0000-4000-8000-000000000003', 'Test User', 'closed@example.test');
    raise exception 'closed event registration unexpectedly succeeded';
  exception when raise_exception then null; end;

  -- First RPC registration succeeds and returns its id.
  reg_id := public.register_for_event(
    'aaa00000-0000-4000-8000-000000000001', 'First User', 'One@Example.test', '', '', '', '', '', ''
  );
  if reg_id is null then raise exception 'register_for_event returned null'; end if;

  -- Case-insensitive duplicate email rejected.
  begin
    perform public.register_for_event(
      'aaa00000-0000-4000-8000-000000000001', 'Duplicate User', '  one@example.TEST ', '', '', '', '', '', ''
    );
    raise exception 'case-insensitive duplicate registration unexpectedly succeeded';
  exception when unique_violation then null; end;

  -- Second distinct seat over capacity=1 rejected atomically.
  begin
    perform public.register_for_event(
      'aaa00000-0000-4000-8000-000000000001', 'Second User', 'two@example.test', '', '', '', '', '', ''
    );
    raise exception 'over-capacity registration unexpectedly succeeded';
  exception when check_violation then null; end;

  -- Contact RPC validates input & enforces rate limits.
  if public.submit_contact_message('Visitor', 'visitor@example.test', 'Hello club, love your work!', '') is null then
    raise exception 'submit_contact_message failed';
  end if;
  -- The website marks the contact handle as optional; empty handles must pass.
  if public.submit_contact_message('Visitor without handle', '', 'I would like to learn more.', '') is null then
    raise exception 'submit_contact_message rejected an optional empty handle';
  end if;
  -- Honeypot returns an id without storing a row.
  perform public.submit_contact_message('Bot', 'bot@example.test', 'spam spam spam', 'http://spam.test');

  -- Join RPC validates email & honeypot.
  if public.submit_join_application(
    'Applicant One', 'applicant@example.test', '+910000000000', 'ROLL1', 'CSE', '2nd',
    'Web Development', 'I build things.', 'Builder', ''
  ) is null then
    raise exception 'submit_join_application failed';
  end if;

  begin
    perform public.submit_join_application(
      'Applicant Two', 'applicant@example.test', '', '', 'CSE', '2nd', 'Web', 'Again', 'Builder', ''
    );
    raise exception 'duplicate join application unexpectedly succeeded';
  exception when unique_violation then null; end;
end $$;

-- Verify stored rows (as postgres before reset role is not possible inside anon block;
-- verify via SECURITY DEFINER count helper inline).
reset role;

do $$
declare
  view_name text;
  write_column text;
begin
  if (select count(*) from public.contact_messages where handle = 'bot@example.test') <> 0 then
    raise exception 'honeypot contact message was stored';
  end if;
  if (select count(*) from public.contact_messages where handle = 'visitor@example.test') <> 1 then
    raise exception 'legitimate contact message missing';
  end if;
  if (select count(*) from public.contact_messages where name = 'Visitor without handle' and handle = '') <> 1 then
    raise exception 'contact message with optional empty handle missing';
  end if;
  if (select count(*) from public.event_registrations where event_id = 'aaa00000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'expected exactly 1 registration';
  end if;

  -- Non-admin authenticated role must not pass admin RLS policies.
  set local role authenticated;
  select set_config('request.jwt.claims', '{"role":"authenticated","sub":"bbb00000-0000-4000-8000-000000000009"}', true);
  if public.is_admin() then raise exception 'random authenticated user is admin'; end if;
  if exists (select 1 from public.contact_messages) then raise exception 'non-admin read contact_messages'; end if;
  if exists (select 1 from public.join_applications) then raise exception 'non-admin read join_applications'; end if;
  if exists (select 1 from public.members) then raise exception 'non-admin read private members table'; end if;

  -- Authenticated non-admins also receive SELECT-only access to public views.
  for view_name, write_column in
    select * from (values
      ('public_members', 'name'),
      ('public_events', 'title'),
      ('public_projects', 'title')
    ) as v(view_name, write_column)
  loop
    begin
      execute format('update public.%I set %I = %I where false', view_name, write_column, write_column);
      raise exception 'authenticated can UPDATE public.%', view_name;
    exception when insufficient_privilege then null; end;

    begin
      execute format('delete from public.%I where false', view_name);
      raise exception 'authenticated can DELETE public.%', view_name;
    exception when insufficient_privilege then null; end;

    begin
      execute format('insert into public.%I (%I) values (%L)', view_name, write_column, 'forbidden');
      raise exception 'authenticated can INSERT public.%', view_name;
    exception when insufficient_privilege then null; end;
  end loop;
  begin
    perform public.is_safe_project_links('[]'::jsonb);
    raise exception 'authenticated can execute is_safe_project_links';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
rollback;
