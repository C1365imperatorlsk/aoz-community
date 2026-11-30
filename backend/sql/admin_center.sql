create table public.aoz_admin_members (
 telegram_id bigint primary key check(telegram_id>0),
 permissions text[] not null check(permissions = array['promo']::text[]),
 granted_at timestamptz not null default now(),
 revoked_at timestamptz
);
create table public.aoz_admin_invites (
 id uuid primary key default gen_random_uuid(),
 token_hash text unique not null check(token_hash ~ '^[0-9a-f]{64}$'),
 target_id bigint not null check(target_id>0),
 permissions text[] not null check(permissions = array['promo']::text[]),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '24 hours'),
 claimed_at timestamptz,
 revoked_at timestamptz
);
alter table public.aoz_admin_members enable row level security;
alter table public.aoz_admin_invites enable row level security;
revoke all on public.aoz_admin_members,public.aoz_admin_invites from public,anon,authenticated;
grant select,insert,update on public.aoz_admin_members,public.aoz_admin_invites to service_role;
create function public.aoz_admin_access(p_actor bigint) returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object('owner',exists(select 1 from aoz_notification_owner where singleton and admin_enabled and telegram_id=p_actor),
 'promo',exists(select 1 from aoz_notification_owner where singleton and admin_enabled) and
 (exists(select 1 from aoz_notification_owner where singleton and admin_enabled and telegram_id=p_actor) or exists(select 1 from aoz_admin_members where telegram_id=p_actor and revoked_at is null and 'promo'=any(permissions))));
$$;
create function public.aoz_admin_team(p_actor bigint,p_action text,p_target bigint default null,p_hash text default null,p_invite uuid default null) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare owner_id bigint; invite_row aoz_admin_invites%rowtype;
begin
 perform pg_advisory_xact_lock(187434);
 select telegram_id into owner_id from aoz_notification_owner where singleton and admin_enabled;
 if owner_id is null or p_actor is null or p_actor<=0 then return jsonb_build_object('error','owner_only'); end if;
 if p_action='claim' then
  if p_actor=owner_id or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','invite_invalid'); end if;
  update aoz_admin_invites set claimed_at=now() where token_hash=p_hash and target_id=p_actor and claimed_at is null and revoked_at is null and expires_at>now() returning * into invite_row;
  if not found then return jsonb_build_object('error','invite_invalid'); end if;
  insert into aoz_admin_members(telegram_id,permissions) values(p_actor,invite_row.permissions)
   on conflict(telegram_id) do update set permissions=excluded.permissions,granted_at=now(),revoked_at=null;
  return jsonb_build_object('ok',true);
 end if;
 if p_actor<>owner_id then return jsonb_build_object('error','owner_only'); end if;
 if p_action='list' then
  return jsonb_build_object('members',coalesce((select jsonb_agg(jsonb_build_object('id',telegram_id::text,'permissions',permissions,'granted_at',granted_at,'active',revoked_at is null) order by granted_at desc) from aoz_admin_members),'[]'::jsonb),
  'invites',coalesce((select jsonb_agg(jsonb_build_object('id',id,'target',target_id::text,'expires_at',expires_at) order by created_at desc) from aoz_admin_invites where claimed_at is null and revoked_at is null and expires_at>now()),'[]'::jsonb));
 elsif p_action='invite' then
  if p_target is null or p_target<=0 or p_target=owner_id or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','invalid'); end if;
  if exists(select 1 from aoz_admin_members where telegram_id=p_target and revoked_at is null) then return jsonb_build_object('error','already_member'); end if;
  update aoz_admin_invites set revoked_at=now() where target_id=p_target and claimed_at is null and revoked_at is null;
  insert into aoz_admin_invites(token_hash,target_id,permissions) values(p_hash,p_target,array['promo']) returning * into invite_row;
  return jsonb_build_object('id',invite_row.id,'expires_at',invite_row.expires_at);
 elsif p_action='revoke' then
  if p_target is null or p_target=owner_id then return jsonb_build_object('error','invalid'); end if;
  update aoz_admin_members set revoked_at=now() where telegram_id=p_target and revoked_at is null;
  update aoz_admin_invites set revoked_at=now() where target_id=p_target and claimed_at is null and revoked_at is null;
  return jsonb_build_object('ok',true);
 elsif p_action='cancel' then
  update aoz_admin_invites set revoked_at=now() where id=p_invite and claimed_at is null and revoked_at is null;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','invalid');
end $$;
revoke all on function public.aoz_admin_access(bigint),public.aoz_admin_team(bigint,text,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.aoz_admin_access(bigint),public.aoz_admin_team(bigint,text,bigint,text,uuid) to service_role;
