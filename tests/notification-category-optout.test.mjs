import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const endpoint = 'https://c1365imperatorlsk.github.io';
const token = 'fake-optout-test-token';
const signed = (start, override) => {
 const q = new URLSearchParams({ auth_date: String(Math.floor(Date.now()/1000)), user:'{"id":17}', start_param:start });
 const key = createHmac('sha256','WebAppData').update(token).digest();
 q.append('hash',createHmac('sha256',key).update([...q].sort(([a],[b])=>a.localeCompare(b)).map(x=>x.join('=')).join('\n')).digest('hex'));
 if(override) q.set('start_param',override); return q.toString();
};
test('signed targeted unsubscribe does not call full save, skip other flags, or send', async () => {
 let handle; let calls=[]; const preference={language:'ru',v1:true,v3:true,global_codes:false,news:true,blocked_at:null};
 const old={Deno:globalThis.Deno,fetch:globalThis.fetch};
 globalThis.Deno={env:{get:key=>({TELEGRAM_BOT_TOKEN:token,SUPABASE_URL:'https://local.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-key'})[key]},serve:fn=>handle=fn};
 globalThis.fetch=async(url,init)=>{
  const method=new URL(url).pathname.split('/').at(-1);
  calls.push(method);
  if(method==='aoz_admin_access') return Response.json({owner:false,promo:false});
  if(method==='aoz_notify_unsubscribe_category'){assert.deepEqual(JSON.parse(init.body),{p_id:'17',p_category:'v1'});preference.v1=false;return Response.json(null);}
  if(method==='aoz_subscribers') return Response.json([preference]);
  assert.fail(url);
 };
 try{
  await import('../backend/aoz-notifications/index.ts');
  const run=(initData,category='v1',confirm=true)=>handle(new Request(endpoint,{method:'POST',headers:{origin:endpoint},body:JSON.stringify({action:'unsubscribe_category',category,confirm,initData})}));
  const ok=await run(signed('unsub_v1')); assert.equal(ok.status,200);
  const data=await ok.json(); assert.equal(data.ok,true);
  assert.deepEqual(data.preferences,{language:'ru',v1:false,v3:true,global_codes:false,news:true,blocked:false});
  assert.equal((await run(signed('unsub_v1'))).status,200);
  const before=calls.filter(x=>x==='aoz_notify_unsubscribe_category').length;
  assert.equal((await run(signed('unsub_v3'))).status,400);
  assert.equal((await run(signed('unsub_v1'),'v1',false)).status,400);
  assert.equal((await run(signed('unsub_v1','unsub_news'),'news')).status,401);
  assert.equal(calls.filter(x=>x==='aoz_notify_unsubscribe_category').length,before);
 } finally {globalThis.Deno=old.Deno;globalThis.fetch=old.fetch;}
});
test('SQL only updates subscriber flags and grants execution only to service role',()=>{
 const sql=readFileSync(new URL('../backend/sql/notification_category_unsubscribe.sql',import.meta.url),'utf8');
 for(const [column,value] of [['v1','v1'],['v3','v3'],['global_codes','global'],['news','news']]) assert.match(sql,new RegExp(column+"\\s*=\\s*(?:case when p_category='"+value+"' then false else "+column+" end)"));
 assert.doesNotMatch(sql,/aoz_welcome|consent_at\s*=|blocked_at\s*=/i);
 assert.match(sql,/revoke all[\s\S]+from public,anon,authenticated/);
 assert.match(sql,/grant execute[\s\S]+to service_role/);
});
