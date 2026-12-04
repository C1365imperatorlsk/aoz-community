-- Run in a preview database or disposable transaction, after the migration.
begin;
insert into public.aoz_subscribers(telegram_id,language,v1,v3,global_codes,news,consent_at,updated_at,blocked_at) values
(1900000041,'en',true,true,true,true,'2026-01-15','2026-01-15','2026-01-20'),
(1900000042,'en',true,true,true,true,'2026-01-15','2026-01-15',null);
set local role service_role;
select public.aoz_notify_unsubscribe_category(1900000041,'v1');
select public.aoz_notify_unsubscribe_category(1900000041,'v1');
reset role;
do $$
declare r public.aoz_subscribers%rowtype;
begin
 select * into strict r from public.aoz_subscribers where telegram_id=1900000041;
 if r.v1 or not (r.v3 and r.global_codes and r.news) then raise exception 'Unsubscribe changed more than V1'; end if;
 if r.consent_at is distinct from '2026-01-15'::timestamptz or r.blocked_at is distinct from '2026-01-20'::timestamptz or r.language<>'en'
 then raise exception 'Unsubscribe changed metadata'; end if;
 if not (select v1 from public.aoz_subscribers where telegram_id=1900000042) then raise exception 'Unsubscribe changed another subscriber'; end if;
 if has_function_privilege('anon','public.aoz_notify_unsubscribe_category(bigint,text)','execute')
 or has_function_privilege('authenticated','public.aoz_notify_unsubscribe_category(bigint,text)','execute')
 then raise exception 'Anonymous caller can directly unsubscribe someone else'; end if;
end;
$$;
rollback;
