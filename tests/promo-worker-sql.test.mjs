import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.AOZ_PGLITE_MODULE||'@electric-sql/pglite');
const cid='12345678-1234-4234-8234-123456789abc',key='a'.repeat(64);
test('background campaign requires operator, excludes old manual sends, leases batches, retries only confirmed flood limits',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table aoz_campaigns(id uuid primary key,category text,promo_code text,status text,created_at timestamptz,lease_until timestamptz,lease_id uuid);
 create table aoz_deliveries(campaign_id uuid,telegram_id bigint,status text,attempts int default 0,updated_at timestamptz,error_code int,error_description text,primary key(campaign_id,telegram_id));
 create table aoz_subscribers(telegram_id bigint primary key,language text,v3 boolean,v1 boolean,global_codes boolean,news boolean,consent_at timestamptz,blocked_at timestamptz);
 create function aoz_admin_access(p_actor bigint) returns jsonb language sql as $$select jsonb_build_object('owner',p_actor=1,'promo',p_actor in(1,2))$$;
 create table aoz_admin_audit(actor_id bigint,action text,details jsonb);
 grant select,update,insert on aoz_campaigns,aoz_deliveries,aoz_subscribers,aoz_admin_audit to service_role;
 create function aoz_notify_batch(p_id uuid) returns jsonb language sql as $$select '{"legacy":true}'::jsonb$$;
 insert into aoz_campaigns values ('${cid}','v3','FIXTURE','queued',now(),null,null);
 insert into aoz_deliveries select '${cid}',n,'pending',0,now(),null,null from generate_series(1,12)n;
 insert into aoz_subscribers select n,'ru',n<>3,true,true,false,now(),null from generate_series(1,12)n;`);
 await db.exec(readFileSync(new URL('../backend/sql/notification_background_worker.sql',import.meta.url),'utf8'));
 const rpc=async(name,args)=>(await db.query('select '+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as r',args)).rows[0].r;
 assert.equal((await rpc('aoz_promo_background_start',[9,cid,key])).error,'owner_only');
 assert.equal((await rpc('aoz_promo_background_start',[1,cid,key])).error,'disabled');await db.exec('update aoz_promo_worker_switch set enabled=true');
 assert.equal((await rpc('aoz_promo_background_start',[1,cid,key])).ok,true);
 assert.equal((await rpc('aoz_notify_batch',[cid])).error,'background');
 assert.equal((await rpc('aoz_promo_worker_claim',[cid,'b'.repeat(64)])).error,'denied');
 const job=await rpc('aoz_promo_worker_claim',[cid,key]);assert.equal(job.recipients.length,10);
 assert.equal((await rpc('aoz_promo_worker_claim',[cid,key])).state,'busy');
 const outcomes=job.recipients.map(id=>({id,status:id==='2'?'pending':id==='3'?'skipped':id==='4'?'uncertain':'sent',error_code:id==='2'?429:null,error_description:id==='2'?'Too many requests':null}));
 assert.equal((await rpc('aoz_promo_worker_finish',[cid,key,job.lease,JSON.stringify(outcomes),3])).ok,true);
 assert.equal((await rpc('aoz_promo_worker_claim',[cid,key])).state,'wait');
 await db.exec("update aoz_campaigns set worker_next_at=now()-interval '1 second'");
 const next=await rpc('aoz_promo_worker_claim',[cid,key]);assert.deepEqual(next.recipients,['2','11','12']);assert.equal((await rpc('aoz_promo_worker_finish',[cid,key,job.lease,JSON.stringify(outcomes),0])).error,'lease');
 await db.exec("update aoz_campaigns set lease_until=now()-interval '1 second'");
 const afterCrash=await rpc('aoz_promo_worker_claim',[cid,key]);assert.equal(afterCrash.state,'completed');
 const result=(await db.query("select status,count(*)::int n from aoz_deliveries group by status order by status")).rows;assert.deepEqual(result,[{status:'sent',n:7},{status:'skipped',n:1},{status:'uncertain',n:4}]);
 await db.exec('set role anon');await assert.rejects(rpc('aoz_promo_worker_claim',[cid,key]),/permission denied/);
 }finally{await db.close()}
});
test('100-recipient paced local end-to-end simulation',async()=>{
 const {deliverPromoBatch}=await import('../backend/aoz-notifications/promo-worker.ts');
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table aoz_campaigns(id uuid primary key,category text,promo_code text,status text,created_at timestamptz,lease_until timestamptz,lease_id uuid);
 create table aoz_deliveries(campaign_id uuid,telegram_id bigint,status text,attempts int default 0,updated_at timestamptz,error_code int,error_description text,primary key(campaign_id,telegram_id));
 create table aoz_subscribers(telegram_id bigint primary key,language text,v3 boolean,v1 boolean,global_codes boolean,news boolean,consent_at timestamptz,blocked_at timestamptz);
 create function aoz_admin_access(p_actor bigint) returns jsonb language sql as $$select jsonb_build_object('owner',p_actor=1,'promo',p_actor=1)$$;
 create table aoz_admin_audit(actor_id bigint,action text,details jsonb);
 insert into aoz_campaigns values ('${cid}','v3','FIXTURE','queued',now(),null,null);
 insert into aoz_deliveries select '${cid}',n,'pending',0,now(),null,null from generate_series(1,100)n;
 insert into aoz_subscribers select n,'ru',true,true,true,false,now(),null from generate_series(1,100)n;`);
 await db.exec(readFileSync(new URL('../backend/sql/notification_background_worker.sql',import.meta.url),'utf8'));
 const rpc=async(name,args)=>(await db.query('select '+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as r',args)).rows[0].r;
 await db.exec('update aoz_promo_worker_switch set enabled=true');await rpc('aoz_promo_background_start',[1,cid,key]);const sent=new Set(),start=Date.now();let batches=0;
 for(let i=0;i<25;i++){const job=await rpc('aoz_promo_worker_claim',[cid,key]);if(job.state==='completed')break;
 if(job.state==='wait'||job.state==='busy'){await new Promise(r=>setTimeout(r,job.delay*1000+20));continue}
 batches++;
 const result=await deliverPromoBatch({category:job.category,recipientIds:job.recipients,read:async()=>({consent_at:true,v3:true,language:'ru'}),send:async id=>{assert.equal(sent.has(id),false);sent.add(id);await new Promise(r=>setTimeout(r,80));return {httpOk:true,body:{ok:true}}}});
 const end=await rpc('aoz_promo_worker_finish',[cid,key,job.lease,JSON.stringify(result.rows),result.wait]);
 if(end.state==='completed')break;
 await new Promise(r=>setTimeout(r,end.delay*1000+20));
 }
 const elapsed=(Date.now()-start)/1000;
 assert.equal(sent.size,100);assert.equal(batches,10);assert.ok(elapsed>=9);
 console.log(JSON.stringify({syntheticRecipients:100,batches,elapsedSeconds:elapsed,realTelegramSends:0}));
 }finally{await db.close()}
});
