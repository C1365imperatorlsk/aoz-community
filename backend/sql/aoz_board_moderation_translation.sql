BEGIN;
ALTER TABLE board09_translation.jobs ADD COLUMN IF NOT EXISTS moderation_revision_id uuid;
CREATE OR REPLACE FUNCTION board09_translation.revision_source(p_actor bigint, p_listing uuid, p_revision uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_role text;
BEGIN
 IF p_revision IS NULL THEN RETURN public.aoz_board_v09_translation_source(p_actor,p_listing); END IF;
 v_role:=public.aoz_board_v09_role(p_actor);
 IF v_role NOT IN ('owner','moderator') OR NOT coalesce(board09.allowed(p_actor,v_role),false)
 OR NOT EXISTS(SELECT 1 FROM board09.rules_acceptances WHERE telegram_id=p_actor AND rules_version=1)
 THEN RETURN jsonb_build_object('ok',false,'error','not_found'); END IF;
 RETURN coalesce((SELECT jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'title',r.title,'description',r.description,'source_lang',r.source_lang)
 FROM board09.listings l JOIN board09.revisions r ON r.listing_id=l.id
 WHERE l.id=p_listing AND r.id=p_revision AND l.state<>'deleted'
 AND (r.state='pending' OR (r.state='approved' AND l.published_revision_id=r.id AND l.state='published'))),
 jsonb_build_object('ok',false,'error','not_found'));
END $function$
;
CREATE OR REPLACE FUNCTION board09_translation.get_revision(p_actor bigint, p_listing uuid, p_lang text, p_enqueue boolean, p_revision uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
 v_source := board09_translation.revision_source(p_actor,p_listing,p_revision);
 if v_source->>'ok' is distinct from 'true' then
   return jsonb_build_object('ok',false,'error','not_found');
 end if;
 v_from := NULL;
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
 insert into board09_translation.jobs (cache_key,actor_id,listing_id,target_lang,moderation_revision_id)
 values (v_key,p_actor,p_listing,v_to,p_revision)
 on conflict (cache_key) do update
 set actor_id=excluded.actor_id, listing_id=excluded.listing_id, moderation_revision_id=excluded.moderation_revision_id, state='pending'
 where board09_translation.jobs.state in ('pending','stale');
 return jsonb_build_object('ok',true,'state','pending');
end
$function$
;
CREATE OR REPLACE FUNCTION public.aoz_board_v09_translation_claim()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
   v_source := board09_translation.revision_source(v_task.actor_id,v_task.listing_id,v_task.moderation_revision_id);
   v_from := NULL;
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
$function$
;
CREATE OR REPLACE FUNCTION public.aoz_board_v09_translation_get(p_actor bigint, p_listing uuid, p_lang text, p_enqueue boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 SELECT board09_translation.get_revision(p_actor,p_listing,p_lang,p_enqueue,NULL::uuid)
$function$
;
CREATE OR REPLACE FUNCTION public.aoz_board_v09_moderation_translation(p_actor bigint, p_listing uuid, p_revision uuid, p_lang text, p_enqueue boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_revision IS NULL THEN RETURN jsonb_build_object('ok',false,'error','not_found'); END IF;
 RETURN board09_translation.get_revision(p_actor,p_listing,p_lang,p_enqueue,p_revision);
END $function$
;
REVOKE ALL ON FUNCTION board09_translation.revision_source(bigint,uuid,uuid),board09_translation.get_revision(bigint,uuid,text,boolean,uuid),public.aoz_board_v09_moderation_translation(bigint,uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09_translation.revision_source(bigint,uuid,uuid),board09_translation.get_revision(bigint,uuid,text,boolean,uuid),public.aoz_board_v09_moderation_translation(bigint,uuid,uuid,text,boolean) TO service_role;
COMMIT;
