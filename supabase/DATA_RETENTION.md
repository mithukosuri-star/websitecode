# Personal-data retention and manual purge runbook

This document is an operational safeguard, not an automated database job. **No purge is scheduled or executed by this repository.** Retention targets below are the proposed defaults from the security review and must be checked against any BBIT/club, event, or applicable legal requirements before first use. Keep data longer only for a documented purpose; do not use this runbook to purge `members`, `events`, or unrelated records.

## Proposed retention targets

| Data | Target | Expiry rule |
| --- | --- | --- |
| Event registrations | Event end + 12 months | `events.ends_at` (fall back to `starts_at`) is more than 12 months ago |
| Join applications | 12 months | `created_at` is more than 12 months ago |
| Contact messages | 6 months | `created_at` is more than 6 months ago |
| Submission rate-limit ledger | 2 days | Existing SQL cleanup behavior; contains hashed identities only |

A row subject to a legal hold, unresolved complaint, active application, or other documented business need must be excluded until that need ends. The application and registration forms collect personal data; restrict exports and purge evidence to authorized administrators and never record raw PII in the audit note.

## Manual review procedure

1. Confirm the retention targets with the club's designated data owner and check for holds or unresolved cases.
2. Run the preview counts below in the Supabase SQL editor on staging first, then on production. These statements are read-only.
3. Verify a current restorable backup/PITR point and record the operator, timestamp, target cutoffs, and row counts in the club's approved change/audit log. Do not include names, emails, phones, roll numbers, message contents, or application motivations.
4. If the counts and scope are approved, run the corresponding DELETE statements in a transaction during a low-traffic window. Review `RETURNING id` counts before committing. Roll back on any unexpected row or count. Do not schedule automation until this process has been exercised and approved separately.
5. Confirm the deleted rows are absent, record final counts, and retain the change note without personal data.

### Read-only preview counts

```sql
select count(*) as expired_registrations
from public.event_registrations r
join public.events e on e.id = r.event_id
where coalesce(e.ends_at, e.starts_at) < now() - interval '12 months';

select count(*) as expired_applications
from public.join_applications
where created_at < now() - interval '12 months';

select count(*) as expired_contact_messages
from public.contact_messages
where created_at < now() - interval '6 months';
```

### Purge transaction template (review and approve before use)

Run on staging first. The statements intentionally end with `ROLLBACK`; an operator must inspect the returned IDs/counts, re-run with the reviewed cutoffs, and explicitly choose `COMMIT` only after approval and backup verification. This template is not run by CI or application code.

```sql
begin;

delete from public.event_registrations r
using public.events e
where e.id = r.event_id
  and coalesce(e.ends_at, e.starts_at) < now() - interval '12 months'
returning r.id;

delete from public.join_applications
where created_at < now() - interval '12 months'
returning id;

delete from public.contact_messages
where created_at < now() - interval '6 months'
returning id;

rollback;
```

Do not include the event/member/project tables or media storage in this purge. Event registrations are linked with `ON DELETE CASCADE`; this runbook deletes registrations directly and does not delete events.
