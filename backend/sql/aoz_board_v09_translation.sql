-- Apply after the board 0.9 core migration. Translation starts disabled.
begin;

create schema board09_translation;
revoke all on schema board09_translation from public, anon, authenticated;
grant usage on schema board09_translation to service_role;

create table board09_translation.settings (
 singleton boolean primary key default true check (singleton),
 enabled boolean not null default false
);
insert into board09_translation.settings default values;

create table board09_translation.jobs (
 id uuid primary key default gen_random_uuid(),
 cache_key text not null unique,
 actor_id bigint not null,
 listing_id uuid not null,
 target_lang text not null check (target_lang in ('ru','en','es','vi','ar','zh','hr','it','pt')),
 state text not null default 'pending' check (state in ('pending','leased','ready','failed','stale')),
 attempts integer not null default 0 check (attempts between 0 and 2),
 not_before timestamptz not null default now(),
 created_at timestamptz not null default now(),
 lease uuid,
 lease_until timestamptz,
 check ((state = 'leased') = (lease is not null and lease_until is not null))
);
create index aoz_board_v09_translation_pending_idx
 on board09_translation.jobs(not_before, created_at, id) where state = 'pending';
create index aoz_board_v09_translation_leased_idx
 on board09_translation.jobs(lease_until) where state = 'leased';

create table board09_translation.cache (
 cache_key text primary key,
 title text not null check (length(title) between 1 and 1000),
 description text not null check (length(description) <= 10000),
 created_at timestamptz not null default now()
);

-- Azure meters UTF-16 units per target. A charged or potentially charged attempt
-- is never refunded. One ledger supports both UTC-month and rolling safety caps.
create table board09_translation.daily_usage (
 usage_day date primary key,
 units integer not null check (units between 0 and 1950000)
);
create table board09_translation.alerts (
 month date not null,
 threshold integer not null check (threshold in (70,85,95)),
 primary key (month, threshold)
);

alter table board09_translation.settings enable row level security;
alter table board09_translation.jobs enable row level security;
alter table board09_translation.cache enable row level security;
alter table board09_translation.daily_usage enable row level security;
alter table board09_translation.alerts enable row level security;
revoke all on all tables in schema board09_translation from public, anon, authenticated;
grant select, insert, update on all tables in schema board09_translation to service_role;

create function board09_translation.language(p_value text) returns text
language sql immutable set search_path = '' as $$
 select case pg_catalog.lower(p_value)
  when 'zh-hant' then 'zh' when 'zh-tw' then 'zh'
  when 'zh' then 'zh' when 'ru' then 'ru' when 'en' then 'en'
  when 'es' then 'es' when 'vi' then 'vi' when 'ar' then 'ar'
  when 'hr' then 'hr' when 'it' then 'it'
  when 'pt' then 'pt' when 'pt-br' then 'pt' when 'pt-pt' then 'pt'
 end
$$;

create function board09_translation.clean(p_value text) returns text
language sql immutable set search_path = '' as $$
 select pg_catalog.btrim(pg_catalog.regexp_replace(
   pg_catalog.regexp_replace(
     pg_catalog.regexp_replace(coalesce(p_value,''), '[[:alnum:]_.+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}', '[•••]', 'gi'),
     '(https?://|www\.|t\.me/|telegram\.me/)[^[:space:]]+|@[[:alnum:]_]{3,}', '[•••]', 'gi'),
   '(^|[^[:alnum:]])\+?[0-9]([ .()\-]*[0-9]){6,}([^[:alnum:]]|$)', '\1[•••]\3', 'g'))
$$;

create function board09_translation.units(p_value text) returns integer
language sql immutable strict set search_path = '' as $$
 select pg_catalog.char_length(p_value)
   + pg_catalog.char_length(pg_catalog.regexp_replace(p_value, U&'[^\+010000-\+10FFFF]', '', 'g'))
$$;

create function board09_translation.content_key(p_title text, p_description text, p_from text, p_to text)
returns text language sql immutable set search_path = '' as $$
 select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
   pg_catalog.jsonb_build_array('translation-redaction1',p_from,p_to,p_title,p_description)::text, 'UTF8')), 'hex')
$$;

create function public.aoz_board_v09_translation_get(p_actor bigint, p_listing uuid, p_lang text, p_enqueue boolean default true)
returns jsonb language plpgsql set search_path = '' as $$
declare
 v_source jsonb;
 v_from text;
 v_to text := board09_translation.language(p_lang);
 v_title text;
 v_description text;
 v_key text;
 v_cached board09_translation.cache%rowtype;
 v_state text;
 v_enabled boolean;
begin
 if v_to is null then return jsonb_build_object('ok',false,'error','invalid'); end if;
 v_source := public.aoz_board_v09_translation_source(p_actor,p_listing);
 if v_source->>'ok' is distinct from 'true' then
   return jsonb_build_object('ok',false,'error','not_found');
 end if;
 v_from := board09_translation.language(v_source->>'source_lang');
 if v_from = v_to then return jsonb_build_object('ok',true,'state','original'); end if;
 v_title := board09_translation.clean(v_source->>'title');
 v_description := board09_translation.clean(v_source->>'description');
 if v_title = '' or length(v_title) > 100 or length(v_description) > 1500 then
   return jsonb_build_object('ok',true,'state','unavailable');
 end if;
 v_key := board09_translation.content_key(v_title,v_description,v_from,v_to);
 select * into v_cached from board09_translation.cache where cache_key=v_key;
 if found then
   return jsonb_build_object('ok',true,'state','ready','revision_id',v_source->>'revision_id','title',v_cached.title,'description',v_cached.description);
 end if;

 if p_enqueue is distinct from true then return jsonb_build_object('ok',true,'state','disabled'); end if;

 -- Lock only the miss path. The same short lock protects the work queue cap,
 -- admission accounting and administrator toggle from concurrent workers.
 select enabled into v_enabled from board09_translation.settings where singleton for update;
 if not v_enabled then return jsonb_build_object('ok',true,'state','disabled'); end if;
 select * into v_cached from board09_translation.cache where cache_key=v_key;
 if found then
   return jsonb_build_object('ok',true,'state','ready','revision_id',v_source->>'revision_id','title',v_cached.title,'description',v_cached.description);
 end if;
 select state into v_state from board09_translation.jobs where cache_key=v_key;
 if v_state = 'failed' then return jsonb_build_object('ok',true,'state','unavailable'); end if;
 if v_state = 'leased' then return jsonb_build_object('ok',true,'state','pending'); end if;
 if v_state is distinct from 'pending'
    and (select count(*) from board09_translation.jobs where state='pending') >= 500 then
   return jsonb_build_object('ok',true,'state','unavailable');
 end if;
 insert into board09_translation.jobs (cache_key,actor_id,listing_id,target_lang)
 values (v_key,p_actor,p_listing,v_to)
 on conflict (cache_key) do update
 set actor_id=excluded.actor_id, listing_id=excluded.listing_id, state='pending'
 where board09_translation.jobs.state in ('pending','stale');
 return jsonb_build_object('ok',true,'state','pending');
end
$$;

create function public.aoz_board_v09_translation_admin(p_actor bigint, p_enabled boolean default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
 v_day date := (now() at time zone 'UTC')::date;
 v_month date := date_trunc('month',v_day::timestamp)::date;
 v_enabled boolean;
 v_used bigint;
 v_rolling bigint;
 v_alerts jsonb;
begin
 if public.aoz_board_v09_role(p_actor) is distinct from 'owner' then
   return jsonb_build_object('ok',false,'error','forbidden');
 end if;
 if p_enabled is null then
   select enabled into v_enabled from board09_translation.settings where singleton;
 else
   update board09_translation.settings set enabled=p_enabled where singleton returning enabled into v_enabled;
 end if;
 select coalesce(sum(units) filter (where usage_day >= v_month),0),
        coalesce(sum(units),0)
 into v_used,v_rolling
 from board09_translation.daily_usage where usage_day between v_day-31 and v_day;
 select coalesce(jsonb_agg(threshold order by threshold),'[]'::jsonb)
 into v_alerts from board09_translation.alerts where month=v_month;
 return jsonb_build_object('ok',true,'enabled',v_enabled,'month',v_month,
   'used',v_used,'rolling_used',v_rolling,'quota',2000000,'hard_limit',1950000,
   'remaining',greatest(1950000-greatest(v_used,v_rolling),0),'alerts',v_alerts);
end
$$;

create function public.aoz_board_v09_translation_cached(p_actor bigint, p_ids uuid[], p_lang text)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
 v_to text := board09_translation.language(p_lang);
 v_listing uuid;
 v_source jsonb;
 v_from text;
 v_key text;
 v_cached board09_translation.cache%rowtype;
 v_found jsonb := '[]'::jsonb;
begin
 if v_to is null or p_ids is null or cardinality(p_ids)>20 then
   return jsonb_build_object('ok',false,'error','invalid');
 end if;
 for v_listing in select distinct unnest(p_ids) loop
   v_source := public.aoz_board_v09_translation_source(p_actor,v_listing);
   if v_source->>'ok' is distinct from 'true' then continue; end if;
   v_from := board09_translation.language(v_source->>'source_lang');
   if v_from=v_to then continue; end if;
   v_key := board09_translation.content_key(board09_translation.clean(v_source->>'title'),
     board09_translation.clean(v_source->>'description'),v_from,v_to);
   select * into v_cached from board09_translation.cache where cache_key=v_key;
   if found then
     v_found := v_found || jsonb_build_array(jsonb_build_object('id',v_listing,'state','ready','revision_id',v_source->>'revision_id',
       'title',v_cached.title,'description',v_cached.description));
   end if;
 end loop;
 return jsonb_build_object('ok',true,'translations',v_found);
end
$$;

create function public.aoz_board_v09_translation_claim()
returns jsonb language plpgsql set search_path = '' as $$
declare
 v_day date := (now() at time zone 'UTC')::date;
 v_month date := date_trunc('month',v_day::timestamp)::date;
 v_used bigint;
 v_rolling bigint;
 v_enabled boolean;
 v_source jsonb;
 v_task board09_translation.jobs%rowtype;
 v_title text;
 v_description text;
 v_from text;
 v_units integer;
 v_threshold integer;
 v_inserted integer;
 v_lease uuid;
begin
 select enabled into v_enabled from board09_translation.settings where singleton for update;
 if not v_enabled then return jsonb_build_object('state','disabled'); end if;
 -- A worker that may have contacted the provider is never automatically reissued.
 update board09_translation.jobs set state='failed',lease=null,lease_until=null
 where state='leased' and lease_until <= now();
 select coalesce(sum(units) filter (where usage_day >= v_month),0),coalesce(sum(units),0)
 into v_used,v_rolling
 from board09_translation.daily_usage where usage_day between v_day-31 and v_day;
 if greatest(v_used,v_rolling) >= 1950000 then return jsonb_build_object('state','quota'); end if;
 for v_task in select * from board09_translation.jobs
   where state='pending' and not_before<=now()
   order by not_before,created_at,id limit 10 for update skip locked
 loop
   v_source := public.aoz_board_v09_translation_source(v_task.actor_id,v_task.listing_id);
   v_from := board09_translation.language(v_source->>'source_lang');
   v_title := board09_translation.clean(v_source->>'title');
   v_description := board09_translation.clean(v_source->>'description');
   if v_source->>'ok' is distinct from 'true' or v_title = ''
      or board09_translation.content_key(v_title,v_description,v_from,v_task.target_lang) <> v_task.cache_key then
     update board09_translation.jobs set state='stale' where id=v_task.id;
     continue;
   end if;
   if v_task.attempts >= 2 then
     update board09_translation.jobs set state='failed' where id=v_task.id;
     continue;
   end if;
   v_units := board09_translation.units(v_title) + board09_translation.units(v_description);
   if greatest(v_used,v_rolling)+v_units > 1950000 then
     return jsonb_build_object('state','quota');
   end if;
   insert into board09_translation.daily_usage as d(usage_day,units)
   values (v_day,v_units)
   on conflict (usage_day) do update set units=d.units+excluded.units;
   v_used := v_used+v_units;
   for v_threshold in select unnest(array[70,85,95]) loop
     if v_used >= 2000000::bigint*v_threshold/100 then
       insert into board09_translation.alerts(month,threshold)
       values (v_month,v_threshold) on conflict do nothing;
       get diagnostics v_inserted=row_count;
       if v_inserted=1 then
         insert into public.aoz_board_v09_notices(recipient_id,kind,listing_id,data)
         values (null,'translation_quota',null,jsonb_build_object(
           'month',v_month,'percent',v_threshold,'used',v_used,'quota',2000000));
       end if;
     end if;
   end loop;
   v_lease := gen_random_uuid();
   update board09_translation.jobs
   set state='leased',attempts=attempts+1,lease=v_lease,lease_until=now()+interval '1 minute'
   where id=v_task.id;
   return jsonb_build_object('state','claimed','id',v_task.id,'lease',v_lease,
     'from',v_from,'to',v_task.target_lang,'title',v_title,'description',v_description);
 end loop;
 return jsonb_build_object('state','empty');
end
$$;

create function public.aoz_board_v09_translation_complete(
 p_id uuid, p_lease uuid, p_outcome text,
 p_title text default null, p_description text default null, p_retry_seconds integer default 60
) returns boolean language plpgsql set search_path = '' as $$
declare
 v_task board09_translation.jobs%rowtype;
 v_retry boolean;
begin
 if p_outcome is null or p_outcome not in ('ready','failed','rate_limited') then return false; end if;
 select * into v_task from board09_translation.jobs
 where id=p_id and state='leased' and lease=p_lease and lease_until>now() for update;
 if not found then return false; end if;
 if p_outcome='ready' then
   if nullif(btrim(p_title),'') is null or length(p_title)>1000
      or p_description is null or length(p_description)>10000 then return false; end if;
   insert into board09_translation.cache(cache_key,title,description)
   values (v_task.cache_key,p_title,p_description) on conflict (cache_key) do nothing;
 end if;
 -- Only an explicit provider rejection (HTTP 429) allows a single delayed retry.
 -- Even then, the worker must obtain another reservation before retrying.
 v_retry := p_outcome='rate_limited' and v_task.attempts<2;
 update board09_translation.jobs
 set state=case when v_retry then 'pending' when p_outcome='ready' then 'ready' else 'failed' end,
     not_before=case when v_retry then now()+make_interval(secs=>greatest(60,least(3600,coalesce(p_retry_seconds,60)))) else not_before end,
     lease=null,lease_until=null
 where id=p_id;
 return true;
end
$$;

revoke all on all functions in schema board09_translation from public, anon, authenticated;
grant execute on all functions in schema board09_translation to service_role;
revoke all on function public.aoz_board_v09_translation_get(bigint,uuid,text,boolean) from public, anon, authenticated;
revoke all on function public.aoz_board_v09_translation_admin(bigint,boolean) from public, anon, authenticated;
revoke all on function public.aoz_board_v09_translation_cached(bigint,uuid[],text) from public, anon, authenticated;
revoke all on function public.aoz_board_v09_translation_claim() from public, anon, authenticated;
revoke all on function public.aoz_board_v09_translation_complete(uuid,uuid,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.aoz_board_v09_translation_get(bigint,uuid,text,boolean) to service_role;
grant execute on function public.aoz_board_v09_translation_admin(bigint,boolean) to service_role;
grant execute on function public.aoz_board_v09_translation_cached(bigint,uuid[],text) to service_role;
grant execute on function public.aoz_board_v09_translation_claim() to service_role;
grant execute on function public.aoz_board_v09_translation_complete(uuid,uuid,text,text,text,integer) to service_role;

commit;
