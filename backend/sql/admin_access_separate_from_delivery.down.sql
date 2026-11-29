-- Rollback of admin_access_separate_from_delivery. Redeploy the previous Edge Functions FIRST, then run this.
-- Previous functions authorize only test_status = 'sent'; restore it so the owner keeps access after rollback.
update public.aoz_notification_owner set test_status = 'sent' where admin_enabled = true and test_status <> 'sent';
alter table public.aoz_notification_owner drop column if exists test_updated_at, drop column if exists admin_enabled;
comment on column public.aoz_notification_owner.test_status is null;
