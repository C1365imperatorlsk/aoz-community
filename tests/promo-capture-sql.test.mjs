import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.AOZ_PGLITE_MODULE||'@electric-sql/pglite');
const sql=file=>readFileSync(new URL(file,import.meta.url),'utf8');
test('only scope-bound source, case-independent duplicate, approval and replay; no sends',async()=>{
 const db=new PGlite();try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create table aoz_campaigns(id uuid primary key default gen_random_uuid(),category text,promo_code text,status text,created_at timestamptz default now(),unique(category,promo_code));
 create table aoz_deliveries(campaign_id uuid,telegram_id bigint,status text default 'pending',attempts int default 0,updated_at timestamptz,error_code int,error_description text,primary key(campaign_id,telegram_id));
 create table aoz_subscribers(telegram_id bigint primary key,language text,v3 boolean,v1 boolean,global_codes boolean,news boolean,consent_at timestamptz,blocked_at timestamptz);
 create function aoz_admin_access(p_actor bigint) returns jsonb language sql as $$select jsonb_build_object('owner',p_actor=1,'promo',p_actor in(1,2))$$;
 create table aoz_admin_audit(actor_id bigint,action text,details jsonb);
 insert into aoz_subscribers select n,'ru',n<>3,true,true,false,now(),null from generate_series(1,5)n;
 insert into aoz_campaigns(category,promo_code,status) values('v3','DFLB1224','completed');
 `);
 await db.exec(sql('../backend/sql/notification_campaign_queue.sql'));
 // audited adapter production-equivalent queue scope; worker has its own authorization check.
 await db.exec("create function aoz_admin_queue_audited(p_actor bigint,p_category text,p_code text,p_expected integer) returns jsonb language sql as $$select aoz_notify_queue(p_category,p_code,p_expected)$$");
 await db.exec(sql('../backend/sql/notification_background_worker.sql'));
 await db.exec(sql('../backend/sql/promo_capture.sql'));
 const token='a'.repeat(64),key='b'.repeat(64);
 const rpc=async(args)=>(await db.query('select aoz_promo_capture('+args.map((_,i)=>'$'+(i+1)).join(',')+') as r',args)).rows[0].r;
 const make=(patch={})=>{let o={token,group:-1006030999561,sender:9061504828,msg:123,code:'NEW2026',actor:1,action:'preview',expected:null,key:null,...patch};return Object.values(o)};
 assert.equal((await rpc(make())).error,'denied');
 await db.query('insert into aoz_promo_capture_config values(true,true,$1,-1006030999561,array[9061504828::bigint],1)',[token]);
 assert.equal((await rpc(make())).error,'disabled');
 await db.exec('update aoz_promo_worker_switch set enabled=true');
 for(const p of [{token:'c'.repeat(64)},{group:-1001},{sender:7},{actor:2},{msg:0}])assert.equal((await rpc(make(p))).error,'denied');
 assert.equal((await rpc(make({code:'dflb1224'}))).error,'duplicate');
 assert.equal((await rpc(make())).total,4);
 assert.equal((await rpc(make({action:'approve',expected:2,key}))).error,'audience_changed');
 const q=await rpc(make({action:'approve',expected:4,key}));assert.ok(q.id);assert.equal(q.total,4);
 assert.equal((await rpc(make({action:'approve',expected:4,key}))).id,q.id);
 assert.equal((await rpc(make({action:'approve',expected:4,key:'d'.repeat(64)}))).error,'duplicate');
 assert.equal((await db.query("select count(*)::int n from aoz_campaigns")).rows[0].n,2);
 assert.equal((await db.query("select count(*)::int n from aoz_deliveries")).rows[0].n,4);
 await db.exec('set role anon');
 await assert.rejects(rpc(make()),/permission denied/);
 }finally{await db.close()}
});
