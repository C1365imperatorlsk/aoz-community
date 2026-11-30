-- Only the enabled owner can read aggregate project analytics.
create function public.aoz_admin_stats(p_actor bigint,p_period text default '7d') returns jsonb
language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare d date:=(now() at time zone 'UTC')::date; first_day date; last_day date;
begin
 if not exists(select 1 from aoz_notification_owner where singleton and admin_enabled and telegram_id=p_actor) then return jsonb_build_object('error','owner_only'); end if;
 if p_period is null or p_period not in ('today','yesterday','7d','30d','all') then return jsonb_build_object('error','invalid'); end if;
 first_day:=case p_period when 'today' then d when 'yesterday' then d-1 when '7d' then d-6 when '30d' then d-29 else coalesce((select min(day) from aoz_usage_daily),d) end;
 last_day:=case when p_period='yesterday' then d-1 else d end;
 return jsonb_build_object('from',first_day,'to',last_day,'as_of',now(),
 'first_data',(select min(day) from aoz_usage_daily),
 'metrics',coalesce((select jsonb_object_agg(metric,n) from (select metric,sum(count) n from aoz_usage_daily where day between first_day and last_day group by metric) t),'{}'::jsonb),
 'days',coalesce((select jsonb_agg(to_jsonb(t) order by day) from (select x::date as "day",coalesce((select count from aoz_usage_daily where day=x::date and metric='app_open'),0) opens,(select count from aoz_audience_period where period='day' and period_start=x::date) audience from generate_series(greatest(first_day,last_day-29),last_day,interval '1 day') x) t),'[]'::jsonb),
 'audience',jsonb_build_object('today',(select count from aoz_audience_period where period='day' and period_start=d),'yesterday',(select count from aoz_audience_period where period='day' and period_start=d-1),'week',(select count from aoz_audience_period where period='week' and period_start=date_trunc('week',d::timestamp)::date),'year',(select count from aoz_audience_period where period='year' and period_start=date_trunc('year',d::timestamp)::date)),
 'subscribers',(select jsonb_build_object('total',count(*),'active',count(*) filter(where blocked_at is null and consent_at is not null and (v3 or v1 or global_codes or news)),'blocked',count(*) filter(where blocked_at is not null),'disabled',count(*) filter(where blocked_at is null and not(v3 or v1 or global_codes or news)),'v3',count(*) filter(where blocked_at is null and consent_at is not null and v3),'v1',count(*) filter(where blocked_at is null and consent_at is not null and v1),'global',count(*) filter(where blocked_at is null and consent_at is not null and global_codes),'news',count(*) filter(where blocked_at is null and consent_at is not null and news)) from aoz_subscribers),
 'subscriber_languages',coalesce((select jsonb_object_agg(language,n) from (select language,count(*) n from aoz_subscribers where blocked_at is null and consent_at is not null and (v3 or v1 or global_codes or news) group by language) t),'{}'::jsonb),
 'mass',coalesce((select jsonb_object_agg(status,n) from (select status,count(*) n from aoz_deliveries group by status) t),'{}'::jsonb),
 'welcome',coalesce((select jsonb_object_agg(status,n) from (select status,count(*) n from aoz_welcome_first group by status) t),'{}'::jsonb));
end $$;
revoke all on function public.aoz_admin_stats(bigint,text) from public,anon,authenticated;
grant execute on function public.aoz_admin_stats(bigint,text) to service_role;
