-- Additive: keep all prior delivery status and subscription semantics.
alter table public.aoz_deliveries add column if not exists error_code integer check(error_code between 100 and 599);
alter table public.aoz_deliveries add column if not exists error_description text check(char_length(error_description)<=256);

create or replace function public.aoz_notify_report(p_actor bigint,p_id uuid,p_after bigint default 0,p_target bigint default null)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare c aoz_campaigns%rowtype; totals jsonb; total_count bigint; items jsonb; next_id text;
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then return jsonb_build_object('error','owner_only'); end if;
 select * into c from aoz_campaigns where id=p_id;
 if not found or (p_target is not null and not exists(select 1 from aoz_deliveries where campaign_id=p_id and telegram_id=p_target and status in ('failed','uncertain','skipped'))) then
  return jsonb_build_object('error','not_found');
 end if;
 select coalesce(jsonb_object_agg(status,n),'{}'::jsonb),coalesce(sum(n),0) into totals,total_count from (select status,count(*) n from aoz_deliveries where campaign_id=p_id group by status) d;
 with page as (
  select d.telegram_id,d.status,d.attempts,d.updated_at,d.error_code,d.error_description,
   coalesce(d.error_code is null and d.status='failed' and s.blocked_at is not null and abs(extract(epoch from d.updated_at-s.blocked_at))<15,false) as inferred
  from aoz_deliveries d left join aoz_subscribers s on s.telegram_id=d.telegram_id
  where d.campaign_id=p_id and d.status in ('failed','uncertain','skipped') and d.telegram_id>coalesce(p_after,0) and (p_target is null or d.telegram_id=p_target)
  order by d.telegram_id limit 51
 ), numbered as (select *,row_number() over(order by telegram_id) as rn from page)
 select coalesce(jsonb_agg(jsonb_build_object('id',telegram_id::text,'status',status,'attempts',attempts,'at',updated_at,'error_code',case when inferred then 403 else error_code end,'error_description',error_description,'inferred',inferred) order by telegram_id) filter(where rn<=50),'[]'::jsonb),
 case when count(*)>50 then (max(telegram_id) filter(where rn<=50))::text else null end
 into items,next_id from numbered;
 return jsonb_build_object('total',total_count,'counts',totals,'rows',items,'next',next_id);
end $$;
revoke all on function public.aoz_notify_report(bigint,uuid,bigint,bigint) from public,anon,authenticated;
grant execute on function public.aoz_notify_report(bigint,uuid,bigint,bigint) to service_role;
