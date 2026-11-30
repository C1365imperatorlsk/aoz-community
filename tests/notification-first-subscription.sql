-- Run in a disposable transaction, no Telegram calls.
begin;
do $$
declare uid bigint:=9223372036854700123; n int; expected uuid;
begin
 if exists(select 1 from aoz_subscribers where telegram_id=uid) or exists(select 1 from aoz_welcome_first where telegram_id=uid) then raise exception 'test ID occupied'; end if;
 select c.id into expected from aoz_campaigns c where c.category='v3' and c.promo_code is not null and
 (c.status in ('queued','sending') or (c.status='completed' and exists(select 1 from aoz_deliveries d where d.campaign_id=c.id and d.status='sent'))) order by c.created_at desc,c.id desc limit 1;
 perform aoz_notify_save_first(uid,'ru',true,false,false,false,true);
 if not exists(select 1 from aoz_welcome_first where telegram_id=uid and category='v3' and campaign_id is not distinct from expected and status=case when expected is null then 'no_code' else 'pending' end) then raise exception 'first subscription failed'; end if;
 perform aoz_notify_save_first(uid,'ru',false,false,false,false,false);
 perform aoz_notify_save_first(uid,'ar',true,false,false,false,true);
 if (select count(*) from aoz_welcome_first where telegram_id=uid)<>1 or exists(select 1 from aoz_welcome_first where telegram_id=uid and status='pending') then raise exception 'resubscribe failed'; end if;
 perform aoz_notify_save_first(uid,'ar',true,true,true,false,true);
 if (select count(*) from aoz_welcome_first where telegram_id=uid)<>3 then raise exception 'category isolation failed'; end if;
 if (select language from aoz_subscribers where telegram_id=uid)<>'ar' then raise exception 'language failed'; end if;
 raise notice 'PASS first, unsubscribe, resubscribe, category isolation and language';
end $$;
rollback;