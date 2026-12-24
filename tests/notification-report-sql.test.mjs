import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const {PGlite}=await import(process.env.AOZ_PGLITE_MODULE||'@electric-sql/pglite');
test('owner-only report infers only time-matched historic 403 and pages exception rows',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table aoz_campaigns(id uuid primary key,category text,promo_code text,status text,created_at timestamptz);
 create table aoz_deliveries(campaign_id uuid,telegram_id bigint,status text,attempts int,updated_at timestamptz);
 create table aoz_subscribers(telegram_id bigint primary key,blocked_at timestamptz);
 create function aoz_admin_access(p_actor bigint) returns jsonb language sql as $$select jsonb_build_object('owner',p_actor=1,'promo',p_actor in(1,2))$$;
 grant select on aoz_campaigns,aoz_deliveries,aoz_subscribers to service_role;
 insert into aoz_campaigns values ('12345678-1234-4234-8234-123456789abc','v3','FIXTURE','completed',now());
 insert into aoz_deliveries select '12345678-1234-4234-8234-123456789abc',n,case when n=60 then 'sent' else 'failed' end,1,now() from generate_series(1,60)n;
 insert into aoz_subscribers values (1,now()),(2,now()-interval '1 day');`);
 await db.exec(await readFileSync(new URL('../backend/sql/notification_delivery_report.sql',import.meta.url),'utf8'));
 await db.exec("update aoz_deliveries set error_code=429,error_description='Too Many Requests' where telegram_id=3; set role service_role");
 const call=async(actor,after=0,target=null)=>(await db.query("select aoz_notify_report($1,'12345678-1234-4234-8234-123456789abc',$2,$3) as r",[actor,after,target])).rows[0].r;
 assert.deepEqual(await call(2),{error:'owner_only'});const r=await call(1);
 assert.equal(r.total,60);assert.equal(r.counts.sent,1);assert.equal(r.rows.length,50);assert.equal(r.next,'50');
 assert.equal(r.rows[0].error_code,403);assert.equal(r.rows[0].inferred,true);assert.equal(r.rows[1].error_code,null);assert.equal(r.rows[2].error_code,429);assert.equal(r.rows[2].inferred,false);
 assert.equal((await call(1,50)).rows.length,9);assert.deepEqual(await call(1,0,60),{error:'not_found'});assert.equal((await call(1,0,1)).rows[0].id,'1');
 await db.exec('reset role; set role anon');await assert.rejects(call(1),/permission denied/);
 }finally{await db.close()}
});
