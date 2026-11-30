begin;
set local role service_role;
do $$
declare o bigint; a bigint:=9223372036854700140; r jsonb; p text;
begin
 select telegram_id into o from aoz_notification_owner where singleton and admin_enabled;
 if o is null then raise exception 'owner missing'; end if;
 if exists(select 1 from aoz_admin_members where telegram_id=a) then raise exception 'test id occupied'; end if;
 if aoz_admin_stats(a,'7d')->>'error'<>'owner_only' then raise exception 'ordinary access'; end if;
 insert into aoz_admin_members(telegram_id,permissions) values(a,array['promo']);
 if aoz_admin_stats(a,'7d')->>'error'<>'owner_only' then raise exception 'staff access'; end if;
 foreach p in array array['today','yesterday','7d','30d','all'] loop
  r:=aoz_admin_stats(o,p);
  if r ? 'error' or not(r ?& array['metrics','days','audience','subscribers','subscriber_languages','mass','welcome']) then raise exception 'bad report %',p; end if;
  if jsonb_array_length(r->'days')>30 then raise exception 'oversized report'; end if;
  if (r->'subscribers'->>'total')::bigint<>(select count(*) from aoz_subscribers) then raise exception 'subscriber total mismatch'; end if;
 end loop;
 if aoz_admin_stats(o,'bad')->>'error'<>'invalid' then raise exception 'invalid period'; end if;
end $$;
select 'PASS owner-only aggregate analytics, all periods and subscriber totals' as result;
rollback;