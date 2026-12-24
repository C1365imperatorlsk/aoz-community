-- Service-only, source-bound, disabled by default. No raw credentials stored in this DB.
create table if not exists public.aoz_promo_capture_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 secret_hash text not null check(secret_hash ~ '^[0-9a-f]{64}$'),
 group_id bigint not null,
 trusted_ids bigint[] not null,
 owner_id bigint not null
);
alter table public.aoz_promo_capture_config enable row level security;
revoke all on public.aoz_promo_capture_config from public,anon,authenticated;
grant select on public.aoz_promo_capture_config to service_role;
create or replace function public.aoz_promo_capture(p_secret_hash text,p_group bigint,p_sender bigint,p_message bigint,p_code text,p_actor bigint,p_action text,p_expected integer default null,p_key_hash text default null)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare cfg aoz_promo_capture_config%rowtype; c aoz_campaigns%rowtype; q jsonb; r jsonb; n integer;
begin
 select * into cfg from aoz_promo_capture_config where singleton and enabled;
 if not found or p_secret_hash is null or p_secret_hash<>cfg.secret_hash or p_group is distinct from cfg.group_id or not coalesce(p_sender=any(cfg.trusted_ids),false) or p_actor is distinct from cfg.owner_id or p_message is null or p_message<1 or not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then
  return jsonb_build_object('error','denied');
 end if;
 if p_code is null or p_code !~ '^[A-Za-z0-9_-]{4,64}$' or p_code !~ '[A-Za-z]' then return jsonb_build_object('error','invalid'); end if;
 if not aoz_promo_worker_enabled() then return jsonb_build_object('error','disabled'); end if;
 if p_action not in ('preview','approve') then return jsonb_build_object('error','invalid'); end if;
 perform pg_advisory_xact_lock(187434);
 perform pg_advisory_xact_lock(187433);
 select * into c from aoz_campaigns where category='v3' and upper(promo_code)=upper(p_code) order by created_at limit 1;
 if found then
  -- Idempotent recovery of the exact previously approved campaign only.
  if p_action='approve' and p_key_hash is not null and c.worker_hash=p_key_hash and c.worker_actor=p_actor and c.worker_expires_at>now() then return jsonb_build_object('id',c.id,'total',(select count(*) from aoz_deliveries where campaign_id=c.id),'recovered',true); end if;
  return jsonb_build_object('error','duplicate');
 end if;
 n:=(aoz_notify_counts()->>'v3')::integer;
 if p_action='preview' then return jsonb_build_object('total',n); end if;
 if p_expected is null or p_expected<1 or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','invalid'); end if;
 if p_expected<>n then return jsonb_build_object('error','audience_changed','total',n); end if;
 q:=aoz_admin_queue_audited(p_actor,'v3',p_code,p_expected);
 if q ? 'error' then return q; end if;
 r:=aoz_promo_background_start(p_actor,(q->>'id')::uuid,p_key_hash);
 if r ? 'error' then raise exception 'capture_start_failed'; end if;
 return q;
end $$;
revoke all on function public.aoz_promo_capture(text,bigint,bigint,bigint,text,bigint,text,integer,text) from public,anon,authenticated;
grant execute on function public.aoz_promo_capture(text,bigint,bigint,bigint,text,bigint,text,integer,text) to service_role;
