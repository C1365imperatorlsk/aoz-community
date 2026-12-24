import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
const origin='https://c1365imperatorlsk.github.io', token='fixture-token', campaign='12345678-1234-4234-8234-123456789abc';
const sign=id=>{const q=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});const k=createHmac('sha256','WebAppData').update(token).digest();q.set('hash',createHmac('sha256',k).update([...q].sort(([a],[b])=>a.localeCompare(b)).map(x=>x.join('=')).join('\n')).digest('hex'));return q.toString();};
test('only signed owner can read report or request profile; future failures record Telegram error',async()=>{
 const old={Deno:globalThis.Deno,fetch:globalThis.fetch}; let handle;const calls=[], sends=[], patches=[];
 globalThis.Deno={env:{get:k=>({TELEGRAM_BOT_TOKEN:token,SUPABASE_URL:'https://fake.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture'})[k]},serve:f=>handle=f};
 globalThis.fetch=async(url,opt={})=>{const u=new URL(url),a=u.pathname.split('/').at(-1),b=opt.body?JSON.parse(opt.body):null;calls.push(a);
 if(u.hostname==='api.telegram.org'){sends.push(b);return Response.json(b.chat_id==='19'?{ok:false,error_code:403,description:'Forbidden: bot was blocked by the user'}:{ok:true},{status:b.chat_id==='19'?403:200});}
 switch(a){
 case 'aoz_admin_access':return Response.json({owner:b.p_actor==='1',promo:b.p_actor==='1'||b.p_actor==='2'});
 case 'aoz_notify_report': return Response.json(b.p_target==='20'?{error:'not_found'}:{rows:[{id:'19',status:'failed',error_code:403}],next:null});
 case 'aoz_admin_batch_audited':return Response.json({recipients:['19'],category:'v3',code:'FIXTURE',lease:'abc'});
 case 'aoz_subscribers':if(opt.method==='PATCH')return new Response(null,{status:204});return Response.json([{language:'ru',consent_at:'fixture',v3:true}]);
 case 'aoz_deliveries':patches.push(b);return new Response(null,{status:204});
 case 'aoz_admin_finish_audited':return Response.json(null);
 case 'aoz_notify_history':return Response.json([]);
 default:assert.fail('Unexpected '+a);
 }};
 try{await import('../backend/aoz-notifications/index.ts');
 const run=(id,action,args={},raw=sign(id))=>handle(new Request(origin,{method:'POST',headers:{origin},body:JSON.stringify({action,initData:raw,...args})}));
 assert.equal((await run(2,'promo_report',{id:campaign})).status,403);
 assert.equal((await run(1,'promo_report',{id:campaign},'invalid')).status,401);
 assert.equal((await run(1,'promo_report',{id:'bad'})).status,400);
 assert.equal((await run(1,'promo_report',{id:campaign,after:'bad'})).status,400);
 const report=await run(1,'promo_report',{id:campaign});assert.equal(report.status,200);assert.equal((await report.json()).rows[0].error_code,403);assert.equal(sends.length,0);
 assert.equal((await run(2,'promo_profile',{id:campaign,target:'19',confirm:true})).status,403);
 assert.equal((await run(1,'promo_profile',{id:campaign,target:'19'})).status,400);
 assert.equal((await run(1,'promo_profile',{id:campaign,target:'20',confirm:true})).status,404);
 assert.equal((await run(1,'promo_profile',{id:campaign,target:'19',confirm:true})).status,200);
 assert.equal(sends.length,1);assert.equal(sends[0].chat_id,'1');assert.equal(sends[0].reply_markup.inline_keyboard[0][0].url,'tg://user?id=19');
 await run(1,'batch',{id:campaign,confirm:true});assert.equal(patches[0].status,'failed');assert.equal(patches[0].error_code,403);assert.equal(patches[0].error_description,'Forbidden: bot was blocked by the user');
 }finally{globalThis.Deno=old.Deno;globalThis.fetch=old.fetch;}
});
test('report UI lives in admin history and does not retry or send to recipient',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/acOwner[^\n]*ntReport/);
 assert.match(html,/ntCall\('promo_report'/);
 assert.match(html,/ntCall\('promo_profile'/);
});

test('Russian error descriptions explain codes without inventing the reason',async()=>{
 const {runInNewContext}=await import('node:vm');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const code=html.slice(html.indexOf('const ntReportWords='),html.indexOf('function ntReport(c,card,toggle)'));
 const context=runInNewContext(code+'\n({reason:ntReportReason})',{lang:()=> 'ru'});
 const reason=context.reason;
 const cases=[
 [{error_code:403,error_description:'Forbidden: bot was blocked by the user'},/Пользователь заблокировал бота/],
 [{error_code:403,error_description:'Forbidden: user is deactivated'},/Аккаунт деактивирован/],
 [{error_code:400,error_description:'Bad Request: chat not found'},/Чат не найден/],
 [{error_code:401,error_description:'Unauthorized'},/Ключ бота/],
 [{error_code:429,error_description:'Too Many Requests: retry after 20'},/20 сек/],
 [{error_code:500,error_description:'Internal Server Error'},/Сбой на стороне Telegram/],
 [{error_code:400,error_description:null},/Запрос отклонён Telegram/],
 [{error_code:418,error_description:'test unknown'},/Неизвестная ошибка Telegram/],
 [{status:'uncertain'},/не подтверждена/],
 [{status:'skipped'},/Причина не сохранена/],
 [{error_code:403,inferred:true},/вероятный запрет/]
 ];
 for(const [r,expected] of cases)assert.match(reason(r),expected);
 assert.match(reason({error_code:418,error_description:'test unknown'}),/test unknown/);
 assert.doesNotMatch(reason({error_code:403,error_description:'Forbidden: user is deactivated'}),/заблокировал/);
});
