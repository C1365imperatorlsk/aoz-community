import {test} from 'node:test';import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';
const origin='https://c1365imperatorlsk.github.io',token='fixture-token',cid='12345678-1234-4234-8234-123456789abc';
const sign=id=>{const q=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});const k=createHmac('sha256','WebAppData').update(token).digest();q.set('hash',createHmac('sha256',k).update([...q].sort(([a],[b])=>a.localeCompare(b)).map(x=>x.join('=')).join('\n')).digest('hex'));return q.toString();};
test('signed start only; serverless wake has scoped secret, worker never exposes recipient data',async()=>{
 let handle,enabled=false,keyHash='',secret='',wake=[],sent=[],finished=[];
 const old={Deno:globalThis.Deno,fetch:globalThis.fetch};
 globalThis.Deno={env:{get:k=>({TELEGRAM_BOT_TOKEN:token,SUPABASE_URL:'https://fake.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',AOZ_PROMO_SERVERLESS_ENABLED:String(enabled)})[k]},serve:f=>handle=f};
 globalThis.fetch=async(url,opt={})=>{const u=new URL(url),action=u.pathname.split('/').at(-1),b=opt.body?JSON.parse(opt.body):null;
 if(u.hostname==='api.telegram.org'){if(b.chat_id==='@HUBCommunityDeskbot'){wake.push(b);secret=b.text.split(' ').at(-1);return Response.json({ok:true});}sent.push(b);return Response.json({ok:true});}
 switch(action){
 case 'aoz_promo_worker_enabled':return Response.json(enabled);
 case 'aoz_admin_access':return Response.json({owner:b.p_actor==='1',promo:b.p_actor==='1'});
 case 'aoz_promo_background_start':keyHash=b.p_key_hash;return Response.json({ok:true});
 case 'aoz_promo_worker_claim':return Response.json(b.p_key_hash===keyHash?{state:'claimed',category:'v3',code:'FIXTURE',lease:'lease',recipients:['11','12']}:{error:'denied'});
 case 'aoz_subscribers':return Response.json([{language:'ru',consent_at:'fixture',v3:true}]);
 case 'aoz_promo_worker_finish':finished.push(b);return Response.json({ok:true,state:'completed',delay:1,pending:0});
 case 'aoz_notify_counts':return Response.json({});
 case 'aoz_notify_history':return Response.json([]);
 default:assert.fail('Unexpected '+action);
 }};
 try{await import('../backend/aoz-notifications/index.ts');
 const run=(id,action,args={},raw=sign(id))=>handle(new Request(origin,{method:'POST',headers:{origin},body:JSON.stringify({action,initData:raw,...args})}));
 assert.equal((await run(1,'promo_background_start',{id:cid,confirm:true})).status,503);
 assert.equal((await run(2,'promo_background_probe',{confirm:true})).status,403);
 const probe=await (await run(1,'promo_background_probe',{confirm:true})).json();assert.equal(probe.ok,true);assert.match(wake[0].text,/^\/aoz_probe [0-9a-f]{32}$/);assert.equal(sent.length,0);wake.length=0;enabled=true;
 assert.equal((await run(2,'promo_background_start',{id:cid,confirm:true})).status,403);
 assert.equal((await run(1,'promo_background_start',{id:cid})).status,400);
 const r=await (await run(1,'promo_background_start',{id:cid,confirm:true})).json();assert.equal(r.ok,true);assert.equal(wake.length,1);assert.equal(sent.length,0);assert.match(secret,/^[0-9a-f]{64}$/);assert.equal(JSON.stringify(r).includes(secret),false);
 assert.equal((await run(1,'promo_worker_tick',{id:cid,capability:'b'.repeat(64)},'')).status,403);
 const tick=await (await run(1,'promo_worker_tick',{id:cid,capability:secret},'')).json();assert.deepEqual(tick,{ok:true,state:'completed',delay:1,pending:0});assert.equal(sent.length,2);assert.equal(finished.length,1);assert.equal(finished[0].p_results[0].status,'sent');
 }finally{globalThis.Deno=old.Deno;globalThis.fetch=old.fetch;}
});
