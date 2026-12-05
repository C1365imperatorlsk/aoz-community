import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import {createTranslationWorker} from '../backend/aoz-board-translator/worker.ts';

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
 await apply('aoz_board_hub_locales.sql');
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
const F=await fixture({verbose:true});
const {call,db}=F;
const results=[];
const check=async(name,fn)=>{
 try{await fn();results.push({name,ok:true});console.log('PASS',name);}
 catch(e){results.push({name,ok:false});console.error('FAIL',name,e.message);throw e;}
};
const good=async(actor,action,input,username)=>{
 const r=await call(actor,action,input,username);assert.ok(r.httpStatus>=200&&r.httpStatus<300&&r.ok!==false,action+' '+JSON.stringify(r));return r;
};
const wrong=async(actor,action,input)=>{
 const r=await call(actor,action,input);assert.ok(r.httpStatus>=400||r.ok===false,action+' unexpectedly succeeded '+JSON.stringify(r));return r;
};
const listing={game:'v3',category:'rss_sale',world:'202',title:'Local classified listing',description:'A synthetic description with no personal data.',source_lang:'en',price:29.5,currency:'USD',resource_type:'food',resource_amount:32000,contact:true};
const findId=r=>r.id??r.listing?.id;
const findRevision=r=>r.revision_id??r.listing?.revision_id;
const textOf=r=>r.listing?.title??r.title;
const moderation=(id,revision_id,decision)=>({id,revision_id,decision,reason:decision==='reject'?'policy':undefined});
let id,reviewId,created;
try{
 await check('Closed defaults and non-owner cannot configure access',async()=>{
   const grant=await call(stranger,'access');assert.equal(grant.allowed??grant.access?.allowed??false,false);
   await wrong(stranger,'set_settings',{enabled:true,public_enabled:true});
 });
 await check('Owner accepts current rules and configures the closed trade cohort',async()=>{
   const before=await wrong(owner,'translation_settings',{enabled:true});
   assert.equal(before.httpStatus,403);
   assert.equal(before.error,'rules_required');
   const acceptRules=async actor=>{
     const access=await good(actor,'access',{});
     assert.ok(Number.isInteger(access.rules_version));
     const accepted=await good(actor,'accept_rules',{rules_version:access.rules_version});
     assert.equal(accepted.rules_accepted,true);
   };
   await acceptRules(owner);
   const board=await good(owner,'set_settings',{enabled:true,public_enabled:false});
   assert.deepEqual(board.settings,{enabled:true,public_enabled:false});
   await good(owner,'set_user',{telegram_id:seller,role:'tester'});
   await good(owner,'set_user',{telegram_id:buyer,role:'tester'});
   await acceptRules(seller);
   await acceptRules(buyer);
   await good(owner,'set_category',{game:'v3',category:'rss_sale',enabled:true});
   await good(owner,'set_category',{game:'v1',category:'rss_sale',enabled:false});
   await wrong(owner,'set_category',{game:'global',category:'account_sale',enabled:true});
   await wrong(stranger,'list',{});
 });
 await check('All 20 board locales round-trip through approved access and notice preferences',async()=>{
   const source=await readFile(root+'/data/hub-locales.js','utf8');
   const locales=vm.runInNewContext(source+'\nHubLocales.supported');
   assert.equal(new Set(locales).size,20);
   for(const lang of locales){
     await good(buyer,'access',{lang});
     const {rows}=await db.query('SELECT lang FROM board09.notice_languages WHERE telegram_id=$1',[buyer]);
     assert.deepEqual(rows,[{lang}]);
   }
   await good(buyer,'access',{lang:'en'});
 });
 await check('Create rejects disabled category and is idempotent',async()=>{
   const disabled=await wrong(seller,'create',{request_id:randomUUID(),listing:{...listing,game:'v1'},images:[]});
   assert.equal(disabled.error,'category_disabled');
   const body={request_id:randomUUID(),listing,images:[]};
   created=await good(seller,'create',body);
   id=findId(created);reviewId=findRevision(created);
   assert.ok(id,'missing listing identifier: '+JSON.stringify(created));
   const again=await good(seller,'create',body);
   assert.equal(findId(again),id);
   await wrong(buyer,'detail',{id,lang:'en'});
   await wrong(buyer,'contact',{id});
   await wrong(buyer,'moderate',moderation(id,reviewId,'approve'));
 });
 await check('Owner approval publishes to the cohort and exposes opted-in Telegram contact',async()=>{
   await good(owner,'moderate',moderation(id,reviewId,'approve'));
   const feed=await good(buyer,'list',{game:'v3',category:'rss_sale',q:'Local classified',lang:'en'});
   assert.ok(feed.listings?.some(item=>item.id===id),JSON.stringify(feed));
   const d=await good(buyer,'detail',{id,lang:'en'});
   assert.equal(textOf(d),listing.title);
   await good(buyer,'contact',{id});
   await wrong(stranger,'detail',{id,lang:'en'});
 });
 await check('Editing keeps prior approved content visible until moderation',async()=>{
   const edited={...listing,title:'Local revised announcement'};
   const r=await good(seller,'edit',{id,request_id:randomUUID(),listing:edited,images:[]});
   const old=await good(buyer,'detail',{id,lang:'en'});
   assert.equal(textOf(old),listing.title);
   await good(owner,'moderate',moderation(id,findRevision(r),'approve'));
   const now=await good(buyer,'detail',{id,lang:'en'});
   assert.equal(textOf(now),edited.title);
 });
 await check('Unavailable provider leaves the original and never enqueues a job',async()=>{
   await good(owner,'translation_settings',{enabled:true});
   const state=await good(buyer,'detail',{id,lang:'ar'});
   assert.equal(state.translation?.state,'disabled');
   assert.ok(textOf(state));
   assert.equal((await db.query('SELECT count(*)::int AS n FROM board09_translation.jobs')).rows[0].n,0);
   await wrong(buyer,'translation_settings',{enabled:true});
 });

 let externalFixtureCalls=0;
 const workerFetch=async(input,init)=>{
   const target=new URL(input);
   if(target.hostname!=='generativelanguage.googleapis.com')return globalThis.fetch(input,init);
   externalFixtureCalls++;
   return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({title:'نتيجة اختبار',description:'وصف الاختبار'})}]}}]});
 };
 const worker=createTranslationWorker(name=>F.env[name],workerFetch);
 const work=async()=>await (await worker(new Request('https://worker.test.invalid/',{
   method:'POST',headers:{'x-aoz-board-worker-secret':F.env.AOZ_BOARD_TRANSLATION_WORKER_SECRET},
 }))).json();

 await check('Queue is deduplicated, provider cache survives disable and decorates the matching listing',async()=>{
   Object.assign(F.env,{AOZ_BOARD_TRANSLATION_PROVIDER:'gemini',AOZ_BOARD_GEMINI_FREE_CONFIRMED:'true',
     GEMINI_API_KEY:'fixture-only',GEMINI_TRANSLATOR_MODEL:'gemini-fixture'});
   for(let i=0;i<2;i++)assert.equal((await good(buyer,'detail',{id,lang:'ar'})).translation?.state,'pending');
   assert.equal((await db.query('SELECT count(*)::int AS n FROM board09_translation.jobs')).rows[0].n,1);
   assert.equal((await work()).translated,1);
   assert.equal(externalFixtureCalls,1);
   const translated=await good(buyer,'detail',{id,lang:'ar'});
   assert.equal(translated.translation?.title,'نتيجة اختبار');
   const listingOnFeed=(await good(buyer,'list',{game:'v3',lang:'ar'})).listings.find(entry=>entry.id===id);
   assert.equal(listingOnFeed.translation?.title,'نتيجة اختبار');
   await good(owner,'translation_settings',{enabled:false});
   delete F.env.AOZ_BOARD_TRANSLATION_PROVIDER;
   assert.equal((await good(buyer,'detail',{id,lang:'ar'})).translation?.title,'نتيجة اختبار');
   assert.equal((await good(buyer,'detail',{id,lang:'it'})).translation?.state,'disabled');
   assert.equal((await work()).state,'disabled');
   assert.equal(externalFixtureCalls,1);
 });

 await check('Usage accounting alerts at 70, 85 and 95 percent and stops without provider call at hard limit',async()=>{
   await good(owner,'translation_settings',{enabled:true});
   F.env.AOZ_BOARD_TRANSLATION_PROVIDER='gemini';
   await db.exec("UPDATE board09_translation.daily_usage SET units=1899999 WHERE usage_day=(now() AT TIME ZONE 'UTC')::date;");
   assert.equal((await good(buyer,'detail',{id,lang:'it'})).translation?.state,'pending');
   assert.equal((await work()).translated,1);
   const settings=await good(owner,'translation_settings',{});
   assert.deepEqual(settings.alerts,[70,85,95]);
   const notices=await good(owner,'notifications',{});
   assert.deepEqual(notices.notifications.filter(value=>value.kind==='translation_quota').map(value=>Number(value.data.percent)).sort((x,y)=>x-y),[70,85,95]);
   await db.exec("UPDATE board09_translation.daily_usage SET units=1950000 WHERE usage_day=(now() AT TIME ZONE 'UTC')::date;");
   assert.equal((await good(buyer,'detail',{id,lang:'es'})).translation?.state,'pending');
   assert.equal((await work()).state,'quota');
   assert.equal(externalFixtureCalls,2);
 });

 if(process.env.AOZ_BOARD_TEST_PLAYWRIGHT)await check('Chromium loads the real board via signed Edge and checks the current build and returns denied links home',async()=>{
   const {chromium}=await import(process.env.AOZ_BOARD_TEST_PLAYWRIGHT);
   const site='https://candidate.board.test.invalid';
   F.env.AOZ_BOARD_V09_ORIGIN=site;
   const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
   const errors=[];
   const open=async(language,actor,direct='')=>{
     const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
     await context.addInitScript(({site,initData,language,direct})=>{
       localStorage.setItem('aozHubManualLang',language);
       window.AOZ_BOARD09_CONFIG={endpoint:site+'/functions/v1/aoz-board',
         launchUrl:'https://t.me/qa_board_fixture_bot?startapp'};
       window.Telegram={WebApp:{initData,initDataUnsafe:{start_param:direct},ready(){},
         BackButton:{show(){},hide(){},onClick(){}}}};
     },{site,initData:F.signed(actor),language,direct});
     await context.route('**/*',async route=>{
       const url=new URL(route.request().url());
       if(url.origin!==site){
         if(url.pathname.endsWith('/aoz-board'))return route.fulfill({json:{ok:true,allowed:false}});
         return route.fulfill({status:200,body:''});
       }
       if(url.pathname==='/functions/v1/aoz-board'){
         const response=await F.handle(route.request().postDataJSON(),{origin:site});
         return route.fulfill({status:response.status,body:await response.text(),headers:Object.fromEntries(response.headers)});
       }
       if(url.pathname==='/'||url.pathname==='/hub-app.html')return route.fulfill({path:resolve(root,'hub-app.html')});
       if(/^\/(data|assets)\//.test(url.pathname)||url.pathname==='/biolab-preview.html'){
         return route.fulfill({path:resolve(root,url.pathname.slice(1))});
       }
       return route.fulfill({status:404,body:''});
     });
     const page=await context.newPage();
     page.on('pageerror',e=>errors.push(e.message));
     await page.goto(site);
     return {context,page};
   };
   try{
     const english=await open('en',buyer);
     const page=english.page;
     await page.locator('#board09Open').waitFor();
     assert.equal(await page.locator('#foot').textContent(), 'AOZ COMMUNITY • '+await page.evaluate(()=>hubBuildVersion));
     const pin=page.locator('#hubHome .at-pin[aria-pressed=true]').first();
     assert.equal(await pin.evaluate(node=>getComputedStyle(node).color),'rgb(255, 81, 91)');
     await page.locator('#board09Open').click();
     await page.locator('#hubBoard09').getByText('Local revised announcement',{exact:true}).waitFor();
     await english.context.close();

     const arabic=await open('ar',buyer,'board_'+id);
     await arabic.page.locator('#hubBoard09').getByText('نتيجة اختبار',{exact:true}).waitFor();
     assert.equal(await arabic.page.locator('html').getAttribute('dir'),'rtl');
     const width=await arabic.page.evaluate(()=>document.documentElement.scrollWidth);
     assert.ok(width<=390,'Board caused horizontal overflow');
     if(process.env.AOZ_BOARD_TEST_SCREENSHOT)await arabic.page.screenshot({path:process.env.AOZ_BOARD_TEST_SCREENSHOT});
     await arabic.context.close();

     const closed=await open('en',stranger,'board_'+id);
     await closed.page.locator('#hubHome').waitFor({state:'visible'});
     assert.equal(await closed.page.locator('#board09Open').isVisible(),false);
     assert.equal(await closed.page.locator('#hubBoard09').isVisible(),false);
     assert.equal(await closed.page.locator('#hubBoard09').textContent(),'');
     await closed.context.close();
     assert.deepEqual(errors,[]);
   }finally{delete F.env.AOZ_BOARD_V09_ORIGIN;await browser.close();}
 });

 await check('30-day expiry and owner closure are enforced before contact delivery',async()=>{
   const result=await good(buyer,'detail',{id,lang:'en'});
   assert.ok(result.listing?.expires_at??result.expires_at);
   await good(seller,'delete',{id,request_id:randomUUID()});
   await wrong(buyer,'detail',{id,lang:'en'});
   await wrong(buyer,'contact',{id});
 });
 console.log(JSON.stringify({results,externalRequests:F.requests.filter(r=>r[1]!=='https://fixture.supabase.invalid').length}));
}finally{await F.close();}
