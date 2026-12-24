-- Additive optional Serverless orchestration. Existing campaigns stay manual.
create table if not exists public.aoz_promo_worker_switch(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into public.aoz_promo_worker_switch(singleton,enabled) values(true,false) on conflict do nothing;
alter table public.aoz_promo_worker_switch enable row level security;
revoke all on public.aoz_promo_worker_switch from public,anon,authenticated;
grant select on public.aoz_promo_worker_switch to service_role;
create or replace function public.aoz_promo_worker_enabled() returns boolean language sql stable security invoker set search_path=public,pg_temp as $$select coalesce((select enabled from aoz_promo_worker_switch where singleton),false)$$;
revoke all on function public.aoz_promo_worker_enabled() from public,anon,authenticated;
grant execute on function public.aoz_promo_worker_enabled() to service_role;
alter table public.aoz_campaigns add column if not exists worker_hash text,
 add column if not exists worker_actor bigint,
 add column if not exists worker_expires_at timestamptz,
 add column if not exists worker_next_at timestamptz;

create or replace function public.aoz_promo_background_start(p_actor bigint,p_id uuid,p_key_hash text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c aoz_campaigns%rowtype;
begin
 perform pg_advisory_xact_lock(187434);
 perform pg_advisory_xact_lock(187433);
 if not coalesce((aoz_admin_access(p_actor)->>'promo')::boolean,false) then return jsonb_build_object('error','owner_only'); end if;
 if not aoz_promo_worker_enabled() then return jsonb_build_object('error','disabled'); end if;
 if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','invalid'); end if;
 select * into c from aoz_campaigns where id=p_id for update;
 if not found or c.status not in ('queued','sending') then return jsonb_build_object('error','not_active'); end if;
 if c.lease_until>now() then return jsonb_build_object('error','busy'); end if;
 -- A new explicit start can recover a missed wake; the old capability is revoked.
 update aoz_deliveries set status='uncertain',updated_at=now(),error_description='Interrupted delivery; not retried' where campaign_id=p_id and status='sending';
 update aoz_campaigns set worker_hash=p_key_hash,worker_actor=p_actor,worker_expires_at=now()+interval '24 hours',lease_id=null,lease_until=null,status='queued' where id=p_id;
 insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'background_start',jsonb_build_object('campaign',p_id,'category',c.category,'code',c.promo_code));
 return jsonb_build_object('ok',true);
end $$;

create or replace function public.aoz_promo_worker_claim(p_id uuid,p_key_hash text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c aoz_campaigns%rowtype; lease uuid; batch jsonb; due timestamptz;
begin
 perform pg_advisory_xact_lock(187433);
 if not aoz_promo_worker_enabled() then return jsonb_build_object('error','disabled'); end if;
 select * into c from aoz_campaigns where id=p_id for update;
 if not found or c.worker_hash is null or c.worker_hash is distinct from p_key_hash or c.worker_expires_at is null or c.worker_expires_at<=now() then return jsonb_build_object('error','denied'); end if;
 if c.status='completed' then return jsonb_build_object('state','completed'); end if;
 if c.status not in ('queued','sending') or not coalesce((aoz_admin_access(c.worker_actor)->>'promo')::boolean,false) then return jsonb_build_object('error','denied'); end if;
 if exists(select 1 from aoz_campaigns where lease_until>now()) then return jsonb_build_object('state','busy','delay',2); end if;
 update aoz_deliveries set status='uncertain',updated_at=now(),error_description='Interrupted delivery; not retried' where campaign_id=p_id and status='sending';
 if not exists(select 1 from aoz_deliveries where campaign_id=p_id and status='pending') then
  update aoz_campaigns set status='completed',lease_id=null,lease_until=null where id=p_id;
  return jsonb_build_object('state','completed');
 end if;
 select max(worker_next_at) into due from aoz_campaigns;
 if due>now() then return jsonb_build_object('state','wait','delay',greatest(1,ceil(extract(epoch from due-now()))::int)); end if;
 lease=gen_random_uuid();
 update aoz_campaigns set status='sending',lease_id=lease,lease_until=now()+interval '90 seconds',worker_next_at=now()+interval '1 second' where id=p_id;
 with picked as (select telegram_id from aoz_deliveries where campaign_id=p_id and status='pending' order by telegram_id limit 10 for update),
 changed as (update aoz_deliveries d set status='sending',attempts=attempts+1,updated_at=now() from picked where d.campaign_id=p_id and d.telegram_id=picked.telegram_id returning d.telegram_id)
 select coalesce(jsonb_agg(telegram_id::text order by telegram_id),'[]'::jsonb) into batch from changed;
 return jsonb_build_object('state','claimed','lease',lease,'category',c.category,'code',c.promo_code,'recipients',batch);
end $$;

create or replace function public.aoz_promo_worker_finish(p_id uuid,p_key_hash text,p_lease uuid,p_results jsonb,p_wait int)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c aoz_campaigns%rowtype; v record; done boolean; pending_count int; marked int; delay_seconds int;
begin
 perform pg_advisory_xact_lock(187433);
 select * into c from aoz_campaigns where id=p_id for update;
 if not found or c.worker_hash is distinct from p_key_hash or c.lease_id is distinct from p_lease or p_lease is null then return jsonb_build_object('error','lease'); end if;
 if p_results is null or jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)>10 then return jsonb_build_object('error','invalid'); end if;
 delay_seconds=least(86400,greatest(1,coalesce(p_wait,0)));
 for v in select * from jsonb_to_recordset(p_results) as x(id bigint,status text,error_code int,error_description text) loop
  if v.status not in ('sent','skipped','failed','uncertain','pending') or v.id is null then continue; end if;
  update aoz_deliveries set status=case when v.status='pending' and (v.error_code is distinct from 429 or attempts>=3) then 'failed' else v.status end,
   error_code=case when v.error_code between 100 and 599 then v.error_code else null end,
   error_description=left(v.error_description,256),updated_at=now()
   where campaign_id=p_id and telegram_id=v.id and status='sending';
  get diagnostics marked=row_count;
  if marked=1 and v.error_code=403 and v.status='failed' then update aoz_subscribers set blocked_at=now() where telegram_id=v.id; end if;
 end loop;
 update aoz_deliveries set status='uncertain',updated_at=now(),error_description='Interrupted delivery; not retried' where campaign_id=p_id and status='sending';
 select count(*) into pending_count from aoz_deliveries where campaign_id=p_id and status='pending'; done=pending_count=0;
 update aoz_campaigns set status=case when done then 'completed' else 'queued' end,lease_id=null,lease_until=null,
  worker_next_at=greatest(worker_next_at,now()+make_interval(secs=>delay_seconds)) where id=p_id;
 if done then insert into aoz_admin_audit(actor_id,action,details) values(c.worker_actor,'background_finish',jsonb_build_object('campaign',p_id)); end if;
 return jsonb_build_object('ok',true,'state',case when done then 'completed' else 'more' end,'delay',delay_seconds,'pending',pending_count);
end $$;

-- Preserve the existing manual batch exactly, except disallow competing claims
-- while an active background capability exists.
create or replace function public.aoz_notify_batch(p_id uuid) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c aoz_campaigns%rowtype; lease uuid; batch jsonb;
begin
 perform pg_advisory_xact_lock(187433);
 select * into c from aoz_campaigns where id=p_id for update;
 if not found or c.status not in ('queued','sending') then return jsonb_build_object('error','not_active'); end if;
 if c.worker_hash is not null and c.worker_expires_at>now() then return jsonb_build_object('error','background'); end if;
 if exists(select 1 from aoz_campaigns where worker_next_at>now()) then return jsonb_build_object('error','busy'); end if;
 if exists(select 1 from aoz_campaigns where lease_until>now()) then return jsonb_build_object('error','busy'); end if;
 update aoz_deliveries set status='uncertain',updated_at=now() where campaign_id=p_id and status='sending';
 lease=gen_random_uuid();
 update aoz_campaigns set status='sending',lease_id=lease,lease_until=now()+interval '90 seconds',worker_hash=null,worker_expires_at=null where id=p_id;
 with picked as (select telegram_id from aoz_deliveries where campaign_id=p_id and status='pending' order by telegram_id limit 3 for update),changed as (update aoz_deliveries d set status='sending',attempts=attempts+1,updated_at=now() from picked where d.campaign_id=p_id and d.telegram_id=picked.telegram_id returning d.telegram_id)
 select coalesce(jsonb_agg(telegram_id::text),'[]'::jsonb) into batch from changed;
 return jsonb_build_object('lease',lease,'category',c.category,'code',c.promo_code,'recipients',batch);
end $$;
revoke all on function public.aoz_promo_background_start(bigint,uuid,text),public.aoz_promo_worker_claim(uuid,text),public.aoz_promo_worker_finish(uuid,text,uuid,jsonb,int),public.aoz_notify_batch(uuid) from public,anon,authenticated;
grant execute on function public.aoz_promo_background_start(bigint,uuid,text),public.aoz_promo_worker_claim(uuid,text),public.aoz_promo_worker_finish(uuid,text,uuid,jsonb,int),public.aoz_notify_batch(uuid) to service_role;
-- A definite wake rejection can safely release the capability, if nobody claimed it.
create or replace function public.aoz_promo_background_release(p_actor bigint,p_id uuid,p_key_hash text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(187434);
 perform pg_advisory_xact_lock(187433);
 if not coalesce((aoz_admin_access(p_actor)->>'promo')::boolean,false) then return false; end if;
 update aoz_campaigns set worker_hash=null,worker_actor=null,worker_expires_at=null
 where id=p_id and worker_hash=p_key_hash and worker_actor=p_actor and status='queued' and lease_id is null;
 return found;
end $$;
revoke all on function public.aoz_promo_background_release(bigint,uuid,text) from public,anon,authenticated;
grant execute on function public.aoz_promo_background_release(bigint,uuid,text) to service_role;
