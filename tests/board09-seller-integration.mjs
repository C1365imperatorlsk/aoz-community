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
 const db=new PGlite();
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
   if(url.origin==='https://api.telegram.org'&&url.pathname.endsWith('/getChat')){const body=await request.json();return json({ok:true,result:{id:body.chat_id,type:'private',username:'seller_'+body.chat_id}});}
   if(url.origin!==supabase)throw new Error('External request forbidden in fixture');
   if(request.headers.get('authorization')!=='Bearer '+serviceKey)throw new Error('Wrong fixture service credential');
   if(url.pathname.startsWith('/rest/v1/rpc/')){
     const func=url.pathname.split('/').at(-1);
     const args=await request.json();
     const keys=Object.keys(args);
     if(!/^aoz_board(?:_[a-z0-9]+)+$/.test(func)||keys.some(k=>!/^p_[a-z0-9_]+$/.test(k)))return json({error:'wrong_fixture_rpc'},404);
     const data=keys.map(k=>args[k]!==null&&typeof args[k]==='object'&&!Array.isArray(args[k])?JSON.stringify(args[k]):args[k]);
     try{
       const {rows}=await db.query(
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
