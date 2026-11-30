create table public.aoz_feedback_tickets (
 id uuid primary key default gen_random_uuid(),
 telegram_id bigint not null check(telegram_id>0),
 username text,
 category text not null check(category in ('bug','calc','translation','idea','other')),
 section text not null,
 description text not null check(char_length(description) between 1 and 600),
 language text not null,
 version text not null,
 has_photo boolean not null default false,
 owner_delivery text not null default 'pending' check(owner_delivery in ('pending','sent','failed','uncertain')),
 owner_message_id bigint,
 status text not null default 'new' check(status in ('new','working','closed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reply_text text check(char_length(reply_text) between 1 and 2000),
 reply_state text check(reply_state in ('sending','sent','failed','uncertain'))
);
alter table public.aoz_feedback_tickets enable row level security;
revoke all on public.aoz_feedback_tickets from public,anon,authenticated;
grant select,insert,update on public.aoz_feedback_tickets to service_role;
create index aoz_feedback_tickets_created_idx on public.aoz_feedback_tickets(created_at desc,id desc);
alter table public.aoz_admin_audit drop constraint aoz_admin_audit_action_check;
alter table public.aoz_admin_audit add constraint aoz_admin_audit_action_check check(action in ('invite','claim','revoke','cancel','queue','batch_start','batch_finish','feedback_status','feedback_reply_start','feedback_reply_finish'));
create function public.aoz_admin_feedback(p_actor bigint,p_action text,p_ticket uuid default null,p_status text default null,p_text text default null,p_before timestamptz default null,p_cursor uuid default null) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare t aoz_feedback_tickets%rowtype; items jsonb; counts jsonb;
begin
 if not exists(select 1 from aoz_notification_owner where singleton and admin_enabled and telegram_id=p_actor) then return jsonb_build_object('error','owner_only'); end if;
 if p_action='list' then
  if p_status is not null and p_status not in ('new','working','closed') then return jsonb_build_object('error','invalid'); end if;
  select coalesce(jsonb_agg(to_jsonb(q)-'telegram_id' || jsonb_build_object('telegram_id',q.telegram_id::text) order by q.created_at desc,q.id desc),'[]'::jsonb) into items from
  (select * from aoz_feedback_tickets where (p_status is null or status=p_status) and (p_before is null or (created_at,id)<(p_before,p_cursor)) order by created_at desc,id desc limit 21) q;
  select jsonb_build_object('new',count(*) filter(where status='new'),'working',count(*) filter(where status='working'),'closed',count(*) filter(where status='closed')) into counts from aoz_feedback_tickets;
  return jsonb_build_object('items',case when jsonb_array_length(items)>20 then items-20 else items end,'next',case when jsonb_array_length(items)>20 then jsonb_build_object('at',items->19->>'created_at','id',items->19->>'id') else null end,'counts',counts);
 end if;
 select * into t from aoz_feedback_tickets where id=p_ticket for update;
 if not found then return jsonb_build_object('error','not_found'); end if;
 if p_action='status' then
  if p_status is null or p_status not in ('new','working','closed') then return jsonb_build_object('error','invalid'); end if;
  if t.status<>p_status then
   update aoz_feedback_tickets set status=p_status,updated_at=now() where id=t.id;
   insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'feedback_status',jsonb_build_object('ticket',t.id,'status',p_status));
  end if;
  return jsonb_build_object('ok',true);
 elsif p_action='reply_start' then
  if p_text is null or char_length(btrim(p_text)) not between 1 and 2000 then return jsonb_build_object('error','invalid'); end if;
  if t.reply_state is not null then return jsonb_build_object('error','already_replied'); end if;
  update aoz_feedback_tickets set reply_text=btrim(p_text),reply_state='sending',updated_at=now() where id=t.id;
  insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'feedback_reply_start',jsonb_build_object('ticket',t.id));
  return jsonb_build_object('target',t.telegram_id::text,'language',t.language,'text',btrim(p_text));
 elsif p_action='reply_finish' then
  if p_status is null or p_status not in ('sent','failed','uncertain') or t.reply_state is distinct from 'sending' then return jsonb_build_object('error','invalid'); end if;
  update aoz_feedback_tickets set reply_state=p_status,updated_at=now() where id=t.id;
  insert into aoz_admin_audit(actor_id,action,details) values(p_actor,'feedback_reply_finish',jsonb_build_object('ticket',t.id,'status',p_status));
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','invalid');
end $$;
revoke all on function public.aoz_admin_feedback(bigint,text,uuid,text,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.aoz_admin_feedback(bigint,text,uuid,text,text,timestamptz,uuid) to service_role;
