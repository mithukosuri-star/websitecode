-- The public contact form allows an empty contact handle. Keep the
-- hardening constraint strict for supplied values, while preserving legacy
-- invalid rows under the existing NOT VALID behavior.
alter table public.contact_messages
  drop constraint if exists contact_messages_hardening_nonempty_check;

alter table public.contact_messages
  add constraint contact_messages_hardening_nonempty_check
  check (
    char_length(btrim(name)) >= 1
    and (
      char_length(btrim(handle)) = 0
      or char_length(btrim(handle)) >= 2
    )
  ) not valid;
