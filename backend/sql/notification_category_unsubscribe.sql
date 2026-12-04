-- Targeted, idempotent opt-out. Keep historical consent and welcome records.
create or replace function public.aoz_notify_unsubscribe_category(p_id bigint, p_category text)
returns void
language plpgsql security invoker set search_path=public,pg_temp
as $$
begin
 if p_id is null or p_id <= 0 or p_category is null or p_category not in ('v1','v3','global','news') then
  raise exception 'invalid_category';
 end if;
 update public.aoz_subscribers
 set v1=case when p_category='v1' then false else v1 end,
     v3=case when p_category='v3' then false else v3 end,
     global_codes=case when p_category='global' then false else global_codes end,
     news=case when p_category='news' then false else news end,
     updated_at=now()
 where telegram_id=p_id
 and case p_category when 'v1' then v1 when 'v3' then v3 when 'global' then global_codes when 'news' then news end;
end;
$$;
revoke all on function public.aoz_notify_unsubscribe_category(bigint,text) from public,anon,authenticated;
grant execute on function public.aoz_notify_unsubscribe_category(bigint,text) to service_role;
