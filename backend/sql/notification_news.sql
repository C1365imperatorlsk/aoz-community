-- Separate owner-only news queue. Existing preference and promo data is unchanged.
create table public.aoz_news_campaigns (
 id uuid primary key default gen_random_uuid(),
 category text not null check(category in ('v1','v3','global','hub')),
 messages jsonb not null,
 signature text not null unique,
 created_at timestamptz not null default now(),
 lease uuid, lease_until timestamptz
);
create table public.aoz_news_deliveries (
 campaign_id uuid not null references public.aoz_news_campaigns(id) on delete cascade,
 telegram_id bigint not null,
 status text not null default 'pending' check(status in ('pending','sending','sent','failed','skipped','uncertain')),
 primary key(campaign_id,telegram_id)
);
alter table public.aoz_news_campaigns enable row level security;
alter table public.aoz_news_deliveries enable row level security;
revoke all on public.aoz_news_campaigns, public.aoz_news_deliveries from public, anon, authenticated;
grant select,insert,update,delete on public.aoz_news_campaigns, public.aoz_news_deliveries to service_role;

create function public.aoz_news_eligible(p_category text)
returns table(telegram_id bigint,language text) language sql stable security invoker set search_path=public,pg_temp as $$
 select s.telegram_id,case when s.language in ('ru','en','es','vi','ar','zh','hr','it','pt') then s.language else 'en' end
 from aoz_subscribers s where s.consent_at is not null and s.blocked_at is null
 and case p_category when 'v1' then s.v1 when 'v3' then s.v3 when 'global' then s.global_codes when 'hub' then s.news else false end
$$;

create function public.aoz_news_preview(p_actor bigint,p_category text,p_messages jsonb)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare n int; fingerprint text; langs jsonb;
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then return jsonb_build_object('error','owner_only'); end if;
 if p_category is null or p_category not in ('v1','v3','global','hub') or jsonb_typeof(p_messages) is distinct from 'object'
 then return jsonb_build_object('error','invalid'); end if;
 if p_messages='{}' or exists(select 1 from jsonb_each(p_messages) j(k,v)
 where k not in ('ru','en','es','vi','ar','zh','hr','it','pt') or jsonb_typeof(v)<>'string' or length(btrim(v#>>'{}')) not between 1 and 1000)
 then return jsonb_build_object('error','invalid'); end if;
 with audience as materialized (select * from aoz_news_eligible(p_category))
 select count(*), md5(jsonb_build_array(p_category,p_messages,coalesce(jsonb_agg(jsonb_build_array(telegram_id,language) order by telegram_id),'[]'))::text),
 coalesce((select jsonb_object_agg(language,people) from (select language,count(*) people from audience group by language)a),'{}')
 into n,fingerprint,langs from audience;
 return jsonb_build_object('total',n,'audienceToken',fingerprint,'languages',langs,'counts',langs,
 'missingLanguages',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(langs) k where not p_messages ? k),'[]'));
end $$;

create function public.aoz_news_queue(p_actor bigint,p_category text,p_messages jsonb,p_preview text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare v jsonb; cid uuid; n integer; signature text; frozen jsonb;
begin
 perform pg_advisory_xact_lock(187434);
 v:=aoz_news_preview(p_actor,p_category,p_messages);
 if v ? 'error' then return v; end if;
 if p_preview is distinct from v->>'audienceToken' then return jsonb_build_object('error','audience_changed'); end if;
 if (v->>'total')::integer<1 then return jsonb_build_object('error','no_recipients'); end if;
 if jsonb_array_length(v->'missingLanguages')>0 then return jsonb_build_object('error','translation_missing'); end if;
 -- Capture the exact same set again, including language; queue only that snapshot.
 select coalesce(jsonb_agg(jsonb_build_array(telegram_id,language) order by telegram_id),'[]') into frozen from aoz_news_eligible(p_category);
 if md5(jsonb_build_array(p_category,p_messages,frozen)::text) is distinct from p_preview then
 return jsonb_build_object('error','audience_changed'); end if;
 signature:=md5(jsonb_build_array(p_category,p_messages)::text);
 insert into aoz_news_campaigns(category,messages,signature) values(p_category,p_messages,signature) on conflict do nothing returning id into cid;
 if cid is null then return jsonb_build_object('error','duplicate'); end if;
 insert into aoz_news_deliveries(campaign_id,telegram_id) select cid,(r->>0)::bigint from jsonb_array_elements(frozen) r;
 get diagnostics n=row_count;
 return jsonb_build_object('id',cid,'total',n);
end $$;

create function public.aoz_news_batch(p_actor bigint,p_id uuid)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c aoz_news_campaigns%rowtype; current_lease uuid; recipients jsonb;
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then return jsonb_build_object('error','owner_only'); end if;
 perform pg_advisory_xact_lock(187434);
 if exists(select 1 from aoz_news_campaigns where lease_until>now()) then return jsonb_build_object('error','busy'); end if;
 select * into c from aoz_news_campaigns where id=p_id for update;
 if not found then return jsonb_build_object('error','not_active'); end if;
 update aoz_news_deliveries set status='uncertain' where campaign_id=p_id and status='sending';
 update aoz_news_deliveries d set status='skipped' where campaign_id=p_id and status='pending'
 and not exists(select 1 from aoz_news_eligible(c.category) e where e.telegram_id=d.telegram_id and c.messages ? e.language);
 current_lease:=gen_random_uuid();
 with picked as (select telegram_id from aoz_news_deliveries where campaign_id=p_id and status='pending' order by telegram_id limit 3 for update),
 claimed as (update aoz_news_deliveries d set status='sending' from picked where d.campaign_id=p_id and d.telegram_id=picked.telegram_id returning d.telegram_id)
 select coalesce(jsonb_agg(telegram_id::text order by telegram_id),'[]') into recipients from claimed;
 if jsonb_array_length(recipients)=0 then return jsonb_build_object('recipients',recipients); end if;
 update aoz_news_campaigns set lease=current_lease,lease_until=now()+interval '90 seconds' where id=p_id;
 return jsonb_build_object('lease',current_lease,'category',c.category,'messages',c.messages,'recipients',recipients);
end $$;

create function public.aoz_news_delivery(p_actor bigint,p_id uuid,p_lease uuid,p_target bigint,p_status text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) or p_status is null or p_status not in ('sent','failed','skipped','uncertain') then return false; end if;
 update aoz_news_deliveries set status=p_status where campaign_id=p_id and telegram_id=p_target and status='sending'
 and exists(select 1 from aoz_news_campaigns where id=p_id and lease=p_lease);
 return found;
end $$;
create function public.aoz_news_finish(p_actor bigint,p_id uuid,p_lease uuid)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then return; end if;
 perform pg_advisory_xact_lock(187434);
 update aoz_news_campaigns set lease=null,lease_until=null where id=p_id and lease=p_lease;
 if found then update aoz_news_deliveries set status='uncertain' where campaign_id=p_id and status='sending'; end if;
end $$;
create function public.aoz_news_history(p_actor bigint)
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select case when not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then jsonb_build_object('error','owner_only') else
 coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
 select c.id,c.category,c.created_at,case when c.lease_until>now() then 'sending' when count(*) filter(where d.status in ('pending','sending')) >0 then 'queued' else 'completed' end status,
 count(*) as total,count(*) filter(where d.status='pending' or (d.status='sending' and (c.lease_until is null or c.lease_until<=now()))) as pending,
 count(*) filter(where d.status='sent') as sent,count(*) filter(where d.status='skipped') as skipped,
 count(*) filter(where d.status='failed') as failed,count(*) filter(where d.status='uncertain') as uncertain
 from aoz_news_campaigns c join aoz_news_deliveries d on c.id=d.campaign_id group by c.id order by c.created_at desc limit 25
 )r),'[]') end
$$;
revoke all on function public.aoz_news_eligible(text),public.aoz_news_preview(bigint,text,jsonb),public.aoz_news_queue(bigint,text,jsonb,text),public.aoz_news_batch(bigint,uuid),public.aoz_news_delivery(bigint,uuid,uuid,bigint,text),public.aoz_news_finish(bigint,uuid,uuid),public.aoz_news_history(bigint) from public,anon,authenticated;
grant execute on function public.aoz_news_eligible(text),public.aoz_news_preview(bigint,text,jsonb),public.aoz_news_queue(bigint,text,jsonb,text),public.aoz_news_batch(bigint,uuid),public.aoz_news_delivery(bigint,uuid,uuid,bigint,text),public.aoz_news_finish(bigint,uuid,uuid),public.aoz_news_history(bigint) to service_role;

-- Auto-translation uses the same reserved budget as the board, not an extra paid lane.
create table public.aoz_news_translation_cache (
 key text primary key check(key ~ '^[a-f0-9]{64}$'),
 status text not null check(status in ('working','failed','ready')),
 attempt uuid not null,
 result text,
 updated_at timestamptz not null default now()
);
alter table public.aoz_news_translation_cache enable row level security;
revoke all on public.aoz_news_translation_cache from public,anon,authenticated;
grant select,insert,update,delete on public.aoz_news_translation_cache to service_role;
create function public.aoz_news_translate_claim(p_actor bigint,p_key text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare d date:=(now() at time zone 'UTC')::date; c aoz_news_translation_cache%rowtype; a uuid;
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false) then return jsonb_build_object('state','unavailable'); end if;
 if p_key is null or p_key !~ '^[a-f0-9]{64}$' then return jsonb_build_object('state','unavailable'); end if;
 if to_regclass('board09_translation.cloudflare_daily_budget') is null or to_regclass('board09_translation.settings') is null then return jsonb_build_object('state','unavailable'); end if;
 -- Same lock as board reservation.
 perform 1 from board09_translation.settings where singleton for update;
 if not found then return jsonb_build_object('state','unavailable'); end if;
 select * into c from aoz_news_translation_cache where key=p_key;
 if c.status='ready' then return jsonb_build_object('state','ready','text',c.result); end if;
 if c.updated_at>now()-interval '15 minutes' then return jsonb_build_object('state',case when c.status='working' then 'in_progress' else 'failed' end); end if;
 if coalesce((select reserved_neurons from board09_translation.cloudflare_daily_budget where usage_day=d),0)+200>9500
 then return jsonb_build_object('state','quota'); end if;
 insert into board09_translation.cloudflare_daily_budget as b(usage_day,reserved_neurons) values(d,200)
 on conflict(usage_day) do update set reserved_neurons=b.reserved_neurons+excluded.reserved_neurons;
 a:=gen_random_uuid();
 insert into aoz_news_translation_cache(key,status,attempt) values(p_key,'working',a)
 on conflict(key) do update set status='working',attempt=excluded.attempt,result=null,updated_at=now();
 return jsonb_build_object('state','claimed','attempt',a);
end $$;
create function public.aoz_news_translate_finish(p_actor bigint,p_key text,p_attempt uuid,p_text text) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if not coalesce((aoz_admin_access(p_actor)->>'owner')::boolean,false)
 or (p_text is not null and length(btrim(p_text)) not between 1 and 1000) then return false; end if;
 update aoz_news_translation_cache set status=case when p_text is null then 'failed' else 'ready' end,result=p_text,updated_at=now()
 where key=p_key and attempt=p_attempt and status='working';
 return found;
end $$;
revoke all on function public.aoz_news_translate_claim(bigint,text),public.aoz_news_translate_finish(bigint,text,uuid,text) from public,anon,authenticated;
grant execute on function public.aoz_news_translate_claim(bigint,text),public.aoz_news_translate_finish(bigint,text,uuid,text) to service_role;
