-- First subscription is permanent per Telegram identity and promo category.
create table public.aoz_welcome_first (
 telegram_id bigint not null check (telegram_id>0),
 category text not null check(category in ('v3','v1','global')),
 first_at timestamptz not null default now(),
 campaign_id uuid references public.aoz_campaigns(id) on delete set null,
 status text not null check(status in ('existing','no_code','covered','pending','sending','sent','failed','skipped','uncertain')),
 updated_at timestamptz not null default now(),
 primary key(telegram_id,category)
);
alter table public.aoz_welcome_first enable row level security;
revoke all on public.aoz_welcome_first from public,anon,authenticated;
grant select,insert,update on public.aoz_welcome_first to service_role;
-- Preserve known historic subscriptions. For previously disabled users whose old
-- categories are not recoverable, prefer no surprise sends on reactivation.
insert into public.aoz_welcome_first(telegram_id,category,status)
select s.telegram_id,x.category,'existing'
from public.aoz_subscribers s cross join lateral
(values ('v3',s.v3),('v1',s.v1),('global',s.global_codes)) x(category,enabled)
where x.enabled or (not s.v3 and not s.v1 and not s.global_codes and not s.news)
union
select d.telegram_id,c.category,'existing' from public.aoz_deliveries d
join public.aoz_campaigns c on c.id=d.campaign_id where c.category in ('v3','v1','global')
on conflict do nothing;
create or replace function public.aoz_notify_save_first(
 p_id bigint,p_language text,p_v3 boolean,p_v1 boolean,p_global boolean,p_news boolean,p_consent boolean
) returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare x record; c record; enabled boolean;
begin
 if p_id is null or p_id<=0 or p_language is null or p_language not in ('ru','en','es','vi','ar','zh','hr','it')
 or p_v3 is null or p_v1 is null or p_global is null or p_news is null then raise exception 'invalid'; end if;
 enabled:=p_v3 or p_v1 or p_global or p_news;
 if enabled and p_consent is distinct from true then raise exception 'consent'; end if;
 -- Same lock as broadcast queue: a subscriber belongs either to the frozen
 -- mass audience or the personal delivery, never both for the same campaign.
 perform pg_advisory_xact_lock(187433);
 insert into public.aoz_subscribers(telegram_id,language,v3,v1,global_codes,news,consent_at,updated_at,blocked_at)
 values(p_id,p_language,p_v3,p_v1,p_global,p_news,case when enabled then now() else null end,now(),null)
 on conflict(telegram_id) do update set language=excluded.language,v3=excluded.v3,v1=excluded.v1,
 global_codes=excluded.global_codes,news=excluded.news,consent_at=excluded.consent_at,updated_at=excluded.updated_at,blocked_at=null;
 for x in select * from (values ('v3',p_v3),('v1',p_v1),('global',p_global)) v(category,enabled)
 loop
  if not x.enabled then
   update public.aoz_welcome_first set status='skipped',updated_at=now()
   where telegram_id=p_id and category=x.category and status='pending';
   continue;
  end if;
  if exists(select 1 from public.aoz_welcome_first where telegram_id=p_id and category=x.category) then continue; end if;
  -- A campaign already accepted for delivery counts, including one in progress.
  -- Completed campaigns must have at least one confirmed sent message.
  select cc.id,cc.promo_code into c from public.aoz_campaigns cc
  where cc.category=x.category and cc.promo_code is not null and
   (cc.status in ('queued','sending') or (cc.status='completed' and exists
    (select 1 from public.aoz_deliveries dd where dd.campaign_id=cc.id and dd.status='sent')))
  order by cc.created_at desc,cc.id desc limit 1;
  if not found then
   insert into public.aoz_welcome_first(telegram_id,category,status) values(p_id,x.category,'no_code');
  elsif exists(select 1 from public.aoz_deliveries where campaign_id=c.id and telegram_id=p_id) then
   insert into public.aoz_welcome_first(telegram_id,category,campaign_id,status) values(p_id,x.category,c.id,'covered');
  else
   insert into public.aoz_welcome_first(telegram_id,category,campaign_id,status) values(p_id,x.category,c.id,'pending');
  end if;
 end loop;
end $$;
revoke all on function public.aoz_notify_save_first(bigint,text,boolean,boolean,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.aoz_notify_save_first(bigint,text,boolean,boolean,boolean,boolean,boolean) to service_role;
