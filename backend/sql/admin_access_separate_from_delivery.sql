-- M3: administrative access no longer depends on the owner test-message status.
-- Additive and idempotent. Apply BEFORE deploying the updated Edge Functions; older functions ignore the new columns.
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'aoz_notification_owner' and column_name = 'admin_enabled') then
    alter table public.aoz_notification_owner add column admin_enabled boolean not null default false;
    -- The singleton row exists only for the owner who claimed it with the one-time code (claim window closed
    -- 2026-11-27). Enable that owner regardless of the last test result, so an owner already locked out by a failed
    -- or stuck test regains access. Done only when the column is created: re-running never undoes a revocation.
    update public.aoz_notification_owner set admin_enabled = true where singleton;
  end if;
end $$;
alter table public.aoz_notification_owner add column if not exists test_updated_at timestamptz;
comment on column public.aoz_notification_owner.admin_enabled is 'Administrative access. Changed only by the project owner with SQL (service role); no Edge Function writes it. Revoke: set false.';
comment on column public.aoz_notification_owner.test_status is 'Technical result of the owner-only test message. Not used for authorization.';
comment on column public.aoz_notification_owner.test_updated_at is 'Time of the last test status change; a sending state older than two minutes may be retried by the owner.';
