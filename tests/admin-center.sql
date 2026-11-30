begin;
set local role service_role;
do $$
declare o bigint; a bigint:=9223372036854700130; b bigint:=9223372036854700131; h text:=repeat('a',64); r jsonb;
begin
 select telegram_id into o from aoz_notification_owner where singleton and admin_enabled;
 if o is null then raise exception 'owner missing'; end if;
 if exists(select 1 from aoz_admin_members where telegram_id in(a,b)) then raise exception 'occupied test ID'; end if;
 if (aoz_admin_access(a)->>'promo')::boolean then raise exception 'unexpected permission'; end if;
 if aoz_admin_team(a,'invite',b,h)->>'error'<>'owner_only' then raise exception 'nonowner invite'; end if;
 r:=aoz_admin_team(o,'invite',a,h);
 if r ? 'error' then raise exception 'invite failed'; end if;
 if aoz_admin_team(b,'claim',null,h)->>'error'<>'invite_invalid' then raise exception 'wrong recipient'; end if;
 if aoz_admin_team(a,'claim',null,h)->>'ok'<>'true' then raise exception 'claim failed'; end if;
 if not (aoz_admin_access(a)->>'promo')::boolean or (aoz_admin_access(a)->>'owner')::boolean then raise exception 'wrong permissions'; end if;
 if aoz_admin_team(a,'claim',null,h)->>'error'<>'invite_invalid' then raise exception 'replay'; end if;
 if aoz_admin_team(a,'list')->>'error'<>'owner_only' then raise exception 'staff list'; end if;
 perform aoz_admin_team(o,'revoke',a);
 if (aoz_admin_access(a)->>'promo')::boolean then raise exception 'revocation'; end if;
 if aoz_admin_team(a,'claim',null,h)->>'error'<>'invite_invalid' then raise exception 'replay after revoke'; end if;
 r:=aoz_admin_team(o,'invite',a,repeat('b',64));
 update aoz_admin_invites set expires_at=now()-interval '1 second' where id=(r->>'id')::uuid;
 if aoz_admin_team(a,'claim',null,repeat('b',64))->>'error'<>'invite_invalid' then raise exception 'expiry'; end if;
 r:=aoz_admin_team(o,'invite',a,repeat('c',64));
 perform aoz_admin_team(o,'cancel',null,null,(r->>'id')::uuid);
 if aoz_admin_team(a,'claim',null,repeat('c',64))->>'error'<>'invite_invalid' then raise exception 'cancel'; end if;
end $$;
select 'PASS access, owner-only invites, recipient binding, replay, revoke, expiry, cancel' as result;
rollback;