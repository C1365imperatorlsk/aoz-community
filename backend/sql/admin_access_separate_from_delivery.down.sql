-- Rollback of admin_access_separate_from_delivery. Redeploy the previous Edge Functions FIRST, then run this.
-- Previous functions authorize only test_status = 'sent'; map the access flag onto it so access stays as it was:
-- enabled owner -> 'sent'; revoked owner -> 'failed' (the previous pilot cannot re-run a test from 'failed').
update public.aoz_notification_owner set test_status = 'sent' where admin_enabled and test_status <> 'sent';
update public.aoz_notification_owner set test_status = 'failed' where not admin_enabled and test_status = 'sent';
alter table public.aoz_notification_owner drop column if exists test_updated_at, drop column if exists admin_enabled;
comment on column public.aoz_notification_owner.test_status is null;
