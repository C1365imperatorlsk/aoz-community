-- Server-side append-only administrative journal. No invitation secrets or recipient lists.
create table public.aoz_admin_audit (
 id bigint generated always as identity primary key,
 created_at timestamptz not null default now(),
 actor_id bigint not null check(actor_id>0),
 action text not null check(action in ('invite','claim','revoke','cancel','queue','batch_start','batch_finish')),
 details jsonb not null default '{}'::jsonb
);
alter table public.aoz_admin_audit enable row level security;
revoke all on public.aoz_admin_audit from public,anon,authenticated,service_role;
grant select,insert on public.aoz_admin_audit to service_role;
grant usage,select on sequence public.aoz_admin_audit_id_seq to service_role;
create function public.aoz_admin_audit_list(p_actor bigint,p_before bigint default null) returns jsonb
language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare items jsonb;
begin
 if not exists(select 1 from aoz_notification_owner where singleton and admin_enabled and telegram_id=p_actor) then return jsonb_build_object('error','owner_only'); end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id::text,'at',created_at,'actor',actor_id::text,'action',action,'details',details) order by id desc),'[]'::jsonb) into items
 from (select * from aoz_admin_audit where p_before is null or id<p_before order by id desc limit 51) s;
 return jsonb_build_object('items',case when jsonb_array_length(items)>50 then items-50 else items end,'next',case when jsonb_array_length(items)>50 then items->49->>'id' else null end);
end $$;
create function public.aoz_admin_team_audited(p_actor bigint,p_action text,p_target bigint default null,p_hash text default null,p_invite uuid default null) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r jsonb; target bigint:=p_target;
begin
 perform pg_advisory_xact_lock(187434);
 if p_action='cancel' then select target_id into target from aoz_admin_invites where id=p_invite and claimed_at is null and revoked_at is null; end if;
 r:=aoz_admin_team(p_actor,p_action,p_target,p_hash,p_invite);
 if not(r ? 'error') and p_action in ('invite','claim','revoke','cancel') then
  insert into aoz_admin_audit(actor_id,action,details) values(p_actor,p_action,jsonb_strip_nulls(jsonb_build_object('target',case when p_action='claim' then p_actor::text else target::text end,'invite_id',case when p_action='invite' then r->>'id' when p_action='cancel' then p_invite::text else null end)));
 end if;
 return r;
end $$;
create function public.aoz_admin_queue_audited(p_actor bigint,p_category text,p_code text,p_expected integer) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r jsonb;
begin
 perform pg_advisory_xact_lock(187434);
 if not coalesce((aoz_admin_access(p_actor)->>'promo')::boolean,false) then return jsonb_build_object('error','owner_only'); end if;
 r:=aoz_notify_queue(p_category,p_code,p_expected);
 if not(r ? 'error') then insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'queue',jsonb_build_object('campaign',r->>'id','category',p_category,'code',p_code,'total',r->'total')); end if;
 return r;
end $$;
create function public.aoz_admin_batch_audited(p_actor bigint,p_id uuid) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r jsonb;
begin
 perform pg_advisory_xact_lock(187434);
 if not coalesce((aoz_admin_access(p_actor)->>'promo')::boolean,false) then return jsonb_build_object('error','owner_only'); end if;
 r:=aoz_notify_batch(p_id);
 if not(r ? 'error') then insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'batch_start',jsonb_build_object('campaign',p_id,'lease',r->>'lease','category',r->>'category','code',r->>'code','total',jsonb_array_length(r->'recipients'))); end if;
 return r;
end $$;
create function public.aoz_admin_finish_audited(p_actor bigint,p_id uuid,p_lease uuid) returns void
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c aoz_campaigns%rowtype; totals jsonb;
begin
 perform pg_advisory_xact_lock(187433);
 select * into c from aoz_campaigns where id=p_id and lease_id=p_lease for update;
 if not found then return; end if;
 -- Allow the actor who started the batch to finalize it even if access was revoked in-flight.
 if not exists(select 1 from aoz_admin_audit where actor_id=p_actor and action='batch_start' and details->>'campaign'=p_id::text and details->>'lease'=p_lease::text) then raise exception 'invalid_batch_actor'; end if;
 perform aoz_notify_finish(p_id,p_lease);
 select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) into totals from (select status,count(*) n from aoz_deliveries where campaign_id=p_id group by status) s;
 insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'batch_finish',jsonb_build_object('campaign',p_id,'category',c.category,'code',c.promo_code,'status',(select status from aoz_campaigns where id=p_id),'totals',totals));
end $$;
revoke all on function public.aoz_admin_audit_list(bigint,bigint),public.aoz_admin_team_audited(bigint,text,bigint,text,uuid),public.aoz_admin_queue_audited(bigint,text,text,integer),public.aoz_admin_batch_audited(bigint,uuid),public.aoz_admin_finish_audited(bigint,uuid,uuid) from public,anon,authenticated;
grant execute on function public.aoz_admin_audit_list(bigint,bigint),public.aoz_admin_team_audited(bigint,text,bigint,text,uuid),public.aoz_admin_queue_audited(bigint,text,text,integer),public.aoz_admin_batch_audited(bigint,uuid),public.aoz_admin_finish_audited(bigint,uuid,uuid) to service_role;
