begin;
set local role service_role;
do $$
declare o bigint; a bigint:=9223372036854700160; t uuid; r jsonb;
begin
 select telegram_id into o from aoz_notification_owner where singleton and admin_enabled;
 if o is null then raise exception 'owner missing'; end if;
 insert into aoz_feedback_tickets(telegram_id,category,section,description,language,version) values(a,'bug','general','ISOLATED_TEST','ru','0.8.0') returning id into t;
 if aoz_admin_feedback(a,'list')->>'error'<>'owner_only' then raise exception 'public access'; end if;
 r:=aoz_admin_feedback(o,'list',null,'new');if not exists(select 1 from jsonb_array_elements(r->'items') e where e->>'id'=t::text) then raise exception 'list missing';end if;
 r:=aoz_admin_feedback(o,'status',t,'working');if r ? 'error' then raise exception 'status';end if;
 r:=aoz_admin_feedback(o,'reply_start',t,null,'test reply');if r->>'target'<>a::text then raise exception 'reply recipient';end if;
 if aoz_admin_feedback(o,'reply_start',t,null,'test again')->>'error'<>'already_replied' then raise exception 'duplicate';end if;
 r:=aoz_admin_feedback(o,'reply_finish',t,'sent');if r ? 'error' then raise exception 'finish';end if;
 if (select count(*) from aoz_admin_audit where details->>'ticket'=t::text)<>3 then raise exception 'audit';end if;
end $$;
select 'PASS owner-only inbox, status, reply claim, duplicate protection and audit' as result;
rollback;