-- The public contact form labels its contact handle as optional. Keep the
-- database validation aligned: an empty handle is valid, while non-empty
-- handles still have the existing length cap and identity rate limit.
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
     or (v_handle <> '' and char_length(v_handle) < 2)
     or char_length(v_handle) > 160
     or char_length(v_message) < 5 or char_length(v_message) > 4000 then
    raise exception 'Invalid input: please check your name, contact handle and message.';
  end if;
  -- Reject C0 control chars (except tab/newline/CR in message).
  if v_name ~ '[[:cntrl:]]' or v_handle ~ '[[:cntrl:]]'
     or regexp_replace(v_message, '[\t\n\r]', '', 'g') ~ '[[:cntrl:]]' then
    raise exception 'Invalid input: control characters are not allowed.';
  end if;

  -- The Edge Function applies a per-IP limit. Only use a per-identity SQL
  -- limit when a visitor supplied an identity; empty handles are not one
  -- shared identity for every visitor.
  if v_handle <> '' then
    perform public.enforce_submission_rate_limit('contact:identity', v_handle, 5, 3600);
  end if;
  perform public.enforce_submission_rate_limit('contact:global', 'all', 60, 3600);

  insert into public.contact_messages (name, handle, message, source, status)
  values (v_name, v_handle, v_message, 'website', 'new')
  returning id into v_id;

  return v_id;
end;
$$;
