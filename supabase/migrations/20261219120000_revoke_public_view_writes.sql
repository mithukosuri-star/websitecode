-- Coder Club BBIT — close public-view write access (C1) and function ACL drift (H2).
-- Public views are owner-executed, so they must expose SELECT only; view writes
-- would otherwise bypass base-table RLS. Apply to a disposable/staging project,
-- verify with supabase/tests/rls.sql, then schedule production application.
-- This migration is idempotent and has not been applied to production.

revoke all on table
  public.public_members,
  public.public_events,
  public.public_projects
from public, anon, authenticated;

grant select on table
  public.public_members,
  public.public_events,
  public.public_projects
to anon, authenticated;

-- This immutable helper has no external caller requirement; it is used by
-- database constraints/triggers and must not be callable through PostgREST RPC.
revoke all on function public.is_safe_project_links(jsonb)
from public, anon, authenticated;
