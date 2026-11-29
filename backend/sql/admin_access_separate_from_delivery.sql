-- M3: administrative access no longer depends on the owner test-message status.
-- Additive and idempotent. Apply BEFORE deploying the updated Edge Functions; older functions ignore the new columns.
alter table public.aoz_notification_owner
  add column if not exists admin_enabled boolean not null default false,
  add column if not exists test_updated_at timestamptz;
-- Keep current access exactly as it is: only an owner whose test delivery succeeded is enabled.
update public.aoz_notification_owner set admin_enabled = true where test_status = 'sent' and admin_enabled = false;
comment on column public.aoz_notification_owner.admin_enabled is 'Administrative access. Changed only deliberately by the project owner (service role); delivery results never revoke it.';
comment on column public.aoz_notification_owner.test_status is 'Technical result of the owner-only test message. Not used for authorization.';
comment on column public.aoz_notification_owner.test_updated_at is 'Time of the last test status change; a sending state older than two minutes may be retried by the owner.';
