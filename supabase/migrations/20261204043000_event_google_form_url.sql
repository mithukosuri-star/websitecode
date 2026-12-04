-- Allow attaching a Google Form to any organized club event so public visitors
-- can fill it out on the website and responses land directly in Google Forms.
alter table public.events
  add column if not exists google_form_url text
    check (
      google_form_url is null
      or (
        char_length(google_form_url) <= 2048
        and google_form_url ~* '^https://(docs\.google\.com/(a/[^/]+/)?forms/|forms\.gle/)'
      )
    );
