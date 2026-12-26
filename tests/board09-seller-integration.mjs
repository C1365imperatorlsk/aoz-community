import {createRequire} from 'node:module';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const {PGlite}=await import(process.env.AOZ_BOARD_TEST_PGLITE || '@electric-sql/pglite');

const root=fileURLToPath(new URL('..',import.meta.url));
export const origin='https://c1365imperatorlsk.github.io';
export const supabase='https://fixture.supabase.invalid';
export const owner=80001, seller=80002, buyer=80003, stranger=80004;
const token='synthetic-local-board-bot';
const serviceKey='synthetic-local-board-service';

export function signed(id,username='aoz_fixture_user',offset=0){
  const q=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)+offset),query_id:'fixture',user:JSON.stringify({id,username})});
  const canonical=[...q.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
  const key=createHmac('sha256','WebAppData').update(token).digest();
  q.set('hash',createHmac('sha256',key).update(canonical).digest('hex'));
  return q.toString();
}
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});

export async function fixture(config={}){
 const db=config.database||new PGlite();
 await db.exec(`
 CREATE ROLE anon NOLOGIN;
 CREATE ROLE authenticated NOLOGIN;
 CREATE ROLE service_role NOLOGIN;
 CREATE SCHEMA storage;
 CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE public.aoz_notification_owner(singleton boolean PRIMARY KEY,telegram_id bigint NOT NULL,admin_enabled boolean NOT NULL);
 INSERT INTO public.aoz_notification_owner VALUES(true,${owner},true);
 `);
 const apply=path=>readFile(root+'/backend/sql/'+path,'utf8').then(s=>db.exec(s));
 await apply('aoz_board_private_pilot.sql');
 await apply('aoz_board_v09.sql');
 await apply('aoz_board_v09_translation.sql');
 // The rules RPC depends on the current trade and localized-notice schema.
 await apply('aoz_board_v09_trade.sql');
 await apply('aoz_board_telegram_outbox.sql');
 await apply('aoz_board_localized_rejection_reasons.sql');
 await apply('aoz_board_versioned_rules_acceptance.sql');
 await apply('aoz_board_payment_methods_terms.sql');
 await apply('aoz_board_moderator_pending_alerts.sql');
 await apply('aoz_board_seller_consent.sql');
 await apply('aoz_board_21_languages.sql');
 if(config.team){
   for(const suffix of ['fix_read_listing_ambiguity','moderation_translation','moderation_manual_translation_limits','crypto_currency_filter','review_team'])await apply('aoz_board_'+suffix+'.sql');
   await db.exec('ALTER ROLE service_role BYPASSRLS; GRANT SELECT ON public.aoz_notification_owner TO service_role;');
 }
 const storage=new Map(), requests=[];
 let receiver;
 const originalFetch=globalThis.fetch, originalDeno=globalThis.Deno;
 const env={SUPABASE_URL:supabase,SUPABASE_SERVICE_ROLE_KEY:serviceKey,TELEGRAM_BOT_TOKEN:token,AOZ_BOARD_MAINTENANCE_SECRET:'dummy-edge-maintenance-fixture-32-bytes',
   AOZ_BOARD_TRANSLATION_WORKER_SECRET:'e'.repeat(64),...config.env};
 globalThis.Deno={serve:handler=>{receiver=handler},env:{get:key=>env[key]}};
 globalThis.fetch=async(input,init)=>{
   const request=new Request(input,init);
   const url=new URL(request.url);
   requests.push([request.method,url.origin,url.pathname]);
   if(url.origin==='https://api.telegram.org'&&url.pathname.endsWith('/getChat')){const body=await request.json();if(config.noChat===body.chat_id)return json({ok:false,error_code:403},403);return json({ok:true,result:{id:body.chat_id,type:'private',username:'seller_'+body.chat_id}});}
   if(url.origin!==supabase)throw new Error('External request forbidden in fixture');
   if(request.headers.get('authorization')!=='Bearer '+serviceKey)throw new Error('Wrong fixture service credential');
   if(url.pathname.startsWith('/rest/v1/rpc/')){
     const func=url.pathname.split('/').at(-1);
     const args=await request.json();
     const keys=Object.keys(args);
     if(!/^aoz_board(?:_[a-z0-9]+)+$/.test(func)||keys.some(k=>!/^p_[a-z0-9_]+$/.test(k)))return json({error:'wrong_fixture_rpc'},404);
     const data=keys.map(k=>args[k]!==null&&typeof args[k]==='object'&&!Array.isArray(args[k])?JSON.stringify(args[k]):args[k]);
     try{
       const {rows}=await (config.team&&db.asService?db.asService:db.query.bind(db))(
         'SELECT public.'+func+'('+keys.map((k,i)=>k+' => $'+(i+1)).join(', ')+') AS reply',data);
       return json(rows[0].reply);
     }catch(e){
       if(config.verbose)console.error('fixture RPC',func,e.message);
       return json({code:e.code,message:e.message},400);
     }
   }
   if(url.pathname.startsWith('/storage/v1/')){
     const route=url.pathname.slice('/storage/v1/'.length);
     if(route.startsWith('object/sign/')){
       const path=route.slice('object/sign/'.length);
       return storage.has(path)?json({signedURL:'/object/sign/'+path+'?token=fixture-only'}):json({error:'not_found'},404);
     }
     if(route.startsWith('object/')&&request.method==='DELETE'){
       const bucket=route.slice('object/'.length);
       const {prefixes=[]}=await request.json();
       for(const key of prefixes)storage.delete(bucket+'/'+key);
       return json(prefixes.map(name=>({name})));
     }
     if(route.startsWith('object/')&&(request.method==='POST'||request.method==='PUT')){
       storage.set(route.slice('object/'.length),Buffer.from(await request.arrayBuffer()));
       return json({Key:route});
     }
     return json({error:'bad_fixture_storage_path'},404);
   }
   if(url.pathname.startsWith('/rest/v1/aoz_notification_owner'))return json([{telegram_id:owner,admin_enabled:true}]);
   if(url.pathname.startsWith('/rest/v1/aoz_board_listings'))return json([]);
   return json({error:'unknown_fixture_route'},404);
 };
 const handle=async(payload,opts={})=>{
   if(!receiver)throw Error('Missing fixture Edge handler');
   const packet={api:9,...payload};
   return receiver(new Request(origin+'/functions/v1/aoz-board',{
     method:opts.method??'POST',headers:{origin:opts.origin??origin,'content-type':'application/json',...opts.headers},body:JSON.stringify(packet),
   }));
 };
 const require=createRequire(import.meta.url);delete require.cache[require.resolve('../backend/aoz-board/index.ts')];
 try{await import(pathToFileURL(root+'/backend/aoz-board/index.ts').href+'?fixture='+Date.now());}
 catch(e){globalThis.fetch=originalFetch;globalThis.Deno=originalDeno;await db.close();throw e;}
 return {db,env,storage,requests,signed,handle,call:async(actor,action,input={},username)=>{
   const response=await handle({initData:signed(actor,username),action,...input});
   return {httpStatus:response.status,...await response.json()};
 },close:async()=>{globalThis.fetch=originalFetch;globalThis.Deno=originalDeno;await db.close();}};
}

import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
const image='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAACAAIBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/AEr/2Q==';
test('signed Edge + actual PostgreSQL + private Storage delegation lifecycle with image and notice gate',async t=>{
 const F=await fixture({verbose:true});t.after(()=>F.close());
 const good=async(u,a,b={},name)=>{const r=await F.call(u,a,b,name);assert.equal(r.ok,true,JSON.stringify(r));return r;};
 const bad=async(u,a,b={})=>assert.equal((await F.call(u,a,b)).ok,false);
 await good(owner,'accept_rules',{rules_version:1});
 await good(owner,'set_settings',{enabled:true,public_enabled:false});
 for(const id of [seller,buyer]){await good(owner,'set_user',{telegram_id:id,role:'tester'});await good(id,'accept_rules',{rules_version:1});}
 await good(owner,'set_category',{game:'v3',category:'account_sale',enabled:true});
 const langs=['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'];
 for(const lang of langs){
  await good(buyer,'access',{lang});
  assert.equal((await F.db.query('SELECT lang FROM board09.notice_languages WHERE telegram_id=$1',[buyer])).rows[0].lang,lang);
  assert.equal((await F.db.query('SELECT board09_translation.language($1) AS lang',[lang])).rows[0].lang,lang);
 }
 await good(buyer,'access',{lang:'zh-CN'});
 assert.equal((await F.db.query('SELECT lang FROM board09.notice_languages WHERE telegram_id=$1',[buyer])).rows[0].lang,'zh-hans');
 const input={request_id:randomUUID(),terms_accepted:true,listing:{game:'v3',category:'account_sale',world:'41',title:'Synthetic city',description:'Synthetic private draft',source_lang:'de',city_level:31,power:50000,price:100,currency:'USD',contact:true},images:[image]};
 const draft=await good(seller,'delegate_create',input);assert.equal(draft.status,'awaiting_seller');assert.equal(F.storage.size,1);
 await bad(buyer,'detail',{id:draft.id});
 assert.equal((await F.db.query("SELECT count(*)::int AS n FROM public.aoz_board_v09_notices WHERE kind='moderation_pending'")).rows[0].n,0);
 const preview=await good(buyer,'delegate_preview',{token:draft.token},'seller_'+buyer);assert.equal(preview.listing.title,'Synthetic city');assert.equal(preview.urls.length,1);assert.ok(!('paths' in preview));
 await bad(stranger,'delegate_preview',{token:draft.token});
 await bad(seller,'delegate_accept',{token:draft.token,accepted:true});
 const confirmed=await good(buyer,'delegate_accept',{token:draft.token,accepted:true,seller_id:seller,username:'forged',lang:'zh-hans'},'seller_'+buyer);assert.equal(confirmed.status,'pending');
 assert.equal((await F.db.query("SELECT count(*)::int AS n FROM public.aoz_board_v09_notices WHERE kind='moderation_pending'")).rows[0].n,1);
 await bad(seller,'contact',{id:draft.id});
 await good(owner,'moderate',{id:draft.id,revision_id:draft.revision_id,decision:'approve'});
 assert.equal((await good(seller,'contact',{id:draft.id,lang:'ja'})).username,'seller_'+buyer);
 assert.equal((await F.db.query('SELECT source_lang FROM board09.revisions WHERE id=$1',[draft.revision_id])).rows[0].source_lang,'de');
 assert.equal((await F.db.query("SELECT lang FROM board09.telegram_outbox WHERE recipient_id=$1 AND kind='approved'",[buyer])).rows[0].lang,'zh-hans');
 await good(buyer,'close',{id:draft.id});await bad(seller,'contact',{id:draft.id});
});
test('Board team: signed identities, private chat, two recipients, race, restore and revocation',async t=>{
 const cfg={team:true,verbose:true,noChat:stranger};
 const F=await fixture(cfg);t.after(()=>F.close());
 const ok=async(u,a,b={},name)=>{const r=await F.call(u,a,b,name);assert.equal(r.ok,true,a+': '+JSON.stringify(r));return r;};
 const deny=async(u,a,b={})=>{const r=await F.call(u,a,b);assert.equal(r.ok,false,JSON.stringify(r));assert.ok(r.httpStatus<500);return r.error;};
 const query=async(s,p=[])=>(await F.db.query(s,p)).rows;
 const set=(id,role)=>ok(owner,'set_user',{telegram_id:id,role});
 const assignment={telegram_id:stranger,role:'moderator',verified_chat:String(stranger)};
 assert.equal((await F.handle({action:'admin',initData:signed(owner).replace('80001','80004')})).status,401);
 assert.equal((await F.handle({action:'admin',initData:signed(owner,undefined,-2100)})).status,401);
 await ok(owner,'accept_rules',{rules_version:1});
 await ok(owner,'set_settings',{enabled:true,public_enabled:false});
 await ok(owner,'set_category',{game:'v3',category:'account_sale',enabled:true});
 for(const id of [seller,buyer]){await set(id,'tester');await ok(id,'accept_rules',{rules_version:1});}
 await deny(buyer,'admin',{role:'owner',p_actor:owner});
 await deny(buyer,'set_user',assignment);
 assert.equal(await deny(owner,'set_user',assignment),'bot_unavailable');
 assert.equal((await ok(stranger,'access',{lang:'ru'})).allowed,false);
 assert.equal((await query('select * from board09.telegram_outbox')).length,0);
 cfg.noChat=0;
 await Promise.all([set(stranger,'moderator'),set(stranger,'moderator')]);
 await ok(stranger,'accept_rules',{rules_version:1,lang:'ru'});
 const jobs=()=>query("select * from board09.telegram_outbox order by next_at");
 assert.equal((await jobs()).length,1);assert.equal((await jobs())[0].lang,'ru');
 assert.equal((await ok(owner,'admin')).team[0].delivery,'queued');
 // Exercise the real dispatcher against this same DB. Both Bot API endpoints stay mocked.
 const key='c'.repeat(64),sent=[];
 await query('update board09.telegram_dispatch_config set enabled=true,secret=$1',[key]);
 let run,fail=null;
 const original=globalThis.fetch;
 globalThis.Deno.serve=fn=>{run=fn;};
 globalThis.fetch=async(url,opts)=>{
  if(String(url).startsWith(supabase+'/'))return original(url,opts);
  const p=JSON.parse(opts.body);
  if(String(url).endsWith('/getChat'))return original(url,opts);
  assert.equal(String(url),'https://api.telegram.org/bot'+token+'/sendMessage');
  sent.push(p);
  if(p.chat_id===stranger&&fail==='timeout')throw Error('unknown transport result');
  if(p.chat_id===stranger&&fail==='blocked')return json({ok:false,error_code:403},403);
  if(p.chat_id===stranger&&fail==='rate')return json({ok:false,error_code:429,parameters:{retry_after:20}},429);
  return json({ok:true,result:{message_id:sent.length}});
 };
 await import('../backend/aoz-board-telegram/index.ts?test='+Date.now());
 const tick=async()=>{
  const response=await run(new Request(supabase+'/functions/v1/aoz-board-telegram',{method:'POST',headers:{'x-aoz-dispatch-key':key}}));
  assert.equal(response.status,200);
 };
 await tick();await tick();assert.equal(sent.length,1);
 assert.equal(sent[0].text,'Вы назначены модератором доски объявлений AOZ Hub');
 assert.equal(sent[0].reply_markup.inline_keyboard[0][0].url,'https://t.me/AOZV3CommunityBot?startapp=board_admin');
 assert.equal((await ok(owner,'admin')).team[0].delivery,'sent');
 for(const a of ['set_user','set_settings','set_category','resolve_report','translation_settings'])await deny(stranger,a,{...assignment,enabled:true,role:'blocked',telegram_id:buyer});
 const access=await F.handle({api:8,action:'access',initData:signed(stranger)});
 assert.notEqual((await access.json()).allowed,true);
 const create=()=>ok(seller,'delegate_create',{request_id:randomUUID(),terms_accepted:true,listing:{game:'v3',category:'account_sale',world:'41',title:'Synthetic city',description:'Synthetic private draft',source_lang:'de',city_level:31,power:50000,price:100,currency:'USD',contact:true},images:[image]});
 const accept=d=>ok(buyer,'delegate_accept',{token:d.token,accepted:true},'seller_'+buyer);
 const draft=await create();
 const decision=(d,act,extra={})=>({id:d.id,revision_id:d.revision_id,decision:act,...extra});
 await deny(stranger,'moderate',decision(draft,'approve',{verified_seller:String(buyer)}));
 assert.equal((await jobs()).length,1);
 await accept(draft);
 const queue=(await jobs()).filter(j=>j.kind==='moderation_pending');assert.equal(queue.length,2);
 assert.deepEqual(queue.map(j=>Number(j.recipient_id)).sort(),[owner,stranger]);
 fail='blocked';await tick();await tick();
 const dispatched=(await jobs()).filter(j=>j.kind==='moderation_pending');
 assert.equal(dispatched.find(j=>Number(j.recipient_id)===owner).state,'sent');
 assert.equal(dispatched.find(j=>Number(j.recipient_id)===stranger).state,'failed');
 assert.equal(sent.length,3);fail=null;
 const panel=await ok(stranger,'admin');
 for(const k of ['members','stats','settings','reports','team','history'])assert.ok(!(k in panel));
 assert.equal(panel.pending.length,1);assert.ok(!/author_id|reporter_id|contact_username/.test(JSON.stringify(panel)));
 assert.equal(await deny(stranger,'moderate',decision(draft,'reject')),'reason_required');
 cfg.noChat=buyer;await deny(stranger,'moderate',decision(draft,'approve',{verified_seller:String(buyer)}));cfg.noChat=0;
 const approve=decision(draft,'approve');
 const responses=await Promise.all([F.call(stranger,'moderate',approve),F.call(owner,'moderate',approve)]);
 assert.equal(responses.filter(r=>r.ok).length,1,JSON.stringify(responses));
 assert.equal(responses.find(r=>!r.ok).error,'processed');
 assert.equal((await jobs()).filter(j=>j.kind==='approved').length,1);
 assert.equal((await query("select * from board09.audit where action='moderate'")).length,1);
 assert.equal((await ok(owner,'notifications')).notifications[0].data.processed,true);
 const item=(await ok(stranger,'managed')).items[0];assert.equal(item.status,'published');
 const hide=decision(item,'hide',{review_version:item.review_version});
 await ok(stranger,'moderate',hide);
 const hidden=(await ok(stranger,'managed',{hidden:true})).items[0];assert.equal(hidden.status,'hidden');
 await ok(stranger,'moderate',decision(hidden,'restore',{review_version:hidden.review_version}));
 await deny(owner,'moderate',hide);
 assert.equal((await ok(owner,'managed')).items[0].expires_at,item.expires_at);
 const second=await create();await accept(second);
 const votes=await Promise.all([F.call(owner,'moderate',decision(second,'reject',{reason:'mod_duplicate'})),F.call(stranger,'moderate',decision(second,'approve'))]);
 assert.equal(votes.filter(r=>r.ok).length,1,JSON.stringify(votes));assert.equal(votes.find(r=>!r.ok).error,'processed');
 const third=await create();await accept(third);
 await ok(stranger,'moderate',decision(third,'reject',{reason:'mod_duplicate'}));
 assert.equal((await ok(owner,'admin')).history[0].review_reason,'mod_duplicate');
 const fourth=await create();await accept(fourth);
 await set(stranger,'member');
 for(const a of ['admin','managed','moderate','moderation_alerts'])await deny(stranger,a,{...decision(fourth,'approve'),role:'owner',enabled:true});
 assert.equal((await jobs()).filter(j=>Number(j.recipient_id)===stranger&&j.state==='queued').length,0);
 assert.equal((await ok(owner,'admin')).pending.length,1);

 for(let i=0;i<4;i++)await tick();
 const oldCount=sent.filter(p=>p.chat_id===stranger).length;
 await set(stranger,'moderator');await set(stranger,'moderator');
 fail='timeout';await tick();await tick();
 assert.equal(sent.filter(p=>p.chat_id===stranger).length,oldCount+1);
 assert.equal((await ok(owner,'admin')).team[0].delivery,'uncertain');
 await set(stranger,'member');await set(stranger,'moderator');
 fail='rate';await tick();assert.equal((await ok(owner,'admin')).team[0].delivery,'queued');
 await query("update board09.telegram_outbox set next_at=now() where state='queued'");
 fail=null;await tick();await tick();assert.equal((await ok(owner,'admin')).team[0].delivery,'sent');
 assert.equal((await jobs()).filter(j=>j.kind==='moderator_assigned').length,3);

 const self=await ok(seller,'create',{seller_mode:'self',request_id:randomUUID(),terms_accepted:true,listing:{
  game:'v3',category:'account_sale',world:'42',title:'Self sale',description:'Self submission',source_lang:'en',
  city_level:30,power:50000,price:100,currency:'USD',contact:true},images:[image]},'seller_'+seller);
 const pending=(await jobs()).filter(j=>j.listing_id===self.id&&j.kind==='moderation_pending');
 assert.equal(pending.length,2);
 const rpc=async(action,input={})=>(await query('select public.aoz_board_telegram_dispatch($1,$2,$3) as reply',[key,action,JSON.stringify(input)]))[0].reply;
 await query("update board09.telegram_outbox set next_at=now()-interval '1 minute' where recipient_id=$1 and state='queued'",[stranger]);
 const leased=(await rpc('claim')).job;
 assert.equal(leased.recipient,String(stranger));
 await set(stranger,'member');
 assert.equal((await rpc('authorize',leased)).active,false);
 assert.equal((await rpc('finish',{...leased,outcome:'failed',error:'inactive'})).ok,true);
 assert.equal((await rpc('finish',{...leased,outcome:'sent',message_id:91})).ok,false);
 assert.deepEqual((await query("select has_function_privilege('anon','public.aoz_board_v09(bigint,text,text,jsonb)','EXECUTE') a,has_function_privilege('authenticated','public.aoz_board_telegram_dispatch(text,text,jsonb)','EXECUTE') b"))[0],{a:false,b:false});
 await set(stranger,'tester');await set(stranger,'moderator');
 await ok(owner,'set_user',{telegram_id:stranger,role:'member',revoke:true});
 assert.equal((await ok(stranger,'access')).role,'tester');
 await deny(stranger,'admin');
 await F.db.exec(await readFile(root+'/backend/sql/rollback/aoz_board_review_team.sql','utf8'));
 assert.equal((await ok(owner,'access')).review_team,undefined);
 assert.ok((await ok(owner,'admin')).pending.some(x=>x.id===self.id));
 assert.equal((await query('select count(*)::int as n from board09.review_team_archive'))[0].n,4);
 await F.db.exec(await readFile(root+'/backend/sql/aoz_board_review_team.sql','utf8'));
 assert.equal((await ok(owner,'access')).review_team,true);
 assert.equal((await jobs()).filter(j=>j.kind==='moderator_assigned').length,0);
});
