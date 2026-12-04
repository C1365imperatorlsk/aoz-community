import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import {test} from 'node:test';
test('News refuses unauthorized actions, translates one locale, and rechecks opt-outs before sending',async()=>{
 const token='fixture-news-token',origin='https://c1365imperatorlsk.github.io',env={TELEGRAM_BOT_TOKEN:token,SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',AOZ_NEWS_CLOUDFLARE_CONFIRMED:'true',AOZ_BOARD_TRANSLATION_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture',AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED:'true',AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED:'true'};
 const fixture='https://example.com/v1';
 let handle,record=[],translations=0;
 const previous={Deno:globalThis.Deno,fetch:globalThis.fetch};
 globalThis.Deno={env:{get:x=>env[x]},serve:f=>handle=f};
 globalThis.fetch=async(url,i)=>{
 const u=new URL(url), action=u.pathname.split('/').at(-1), b=i.body&&JSON.parse(i.body);
 if(u.hostname==='api.cloudflare.com'){
  translations++;assert.match(u.pathname,/@cf\/meta\/m2m100-1.2b$/);
  assert.equal(b.source_lang,'ru');assert.ok(!b.text.includes(fixture));
  return Response.json({success:true,result:{translated_text:b.target_lang==='ar'?'رابط جديد':'New link'}});
 }
 if(u.hostname==='api.telegram.org'){record.push(b);return Response.json({ok:true});}
 switch(action){
 case 'aoz_admin_access':return Response.json({owner:b.p_actor==='1',promo:true});
 case 'aoz_news_preview':return Response.json({counts:{ru:1,en:1,ar:1},total:2,audienceToken:'a'.repeat(32),missingLanguages:[]});
 case 'aoz_news_translate_claim':return Response.json({state:'claimed',attempt:'a'});
 case 'aoz_news_translate_finish':assert.ok(['New link','رابط جديد'].some(x=>b.p_text===x+'\n\n'+fixture));return Response.json(true);
 case 'aoz_news_batch':return Response.json({lease:'lease',category:'v1',messages:{ru:'Новость',en:'News'},recipients:['11','12','13']});
 case 'aoz_subscribers': {
  const id=u.searchParams.get('telegram_id').split('.').at(-1);
  return Response.json([{language:id==='11'?'ru':'en',consent_at:'fixture',v1:id!=='13'}]);
 }
 case 'aoz_news_delivery':return Response.json(true);
 case 'aoz_news_finish':return Response.json(null);
 case 'aoz_news_history':return Response.json([]);
 default:assert.fail('unexpected request '+action);
 }
 };
 try{
 await import('../backend/aoz-notifications/index.ts');
 const sign=(id)=>{const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});
 const key=createHmac('sha256','WebAppData').update(token).digest();
 p.append('hash',createHmac('sha256',key).update([...p].sort(([a],[b])=>a.localeCompare(b)).map(e=>e.join('=')).join('\n')).digest('hex'));return p.toString()};
 const run=(id,action,args={})=>handle(new Request(origin,{method:'POST',headers:{origin},body:JSON.stringify({initData:sign(id),action,...args})}));
 assert.equal((await run(2,'news_history')).status,403);
 assert.equal((await run(1,'news_batch',{confirm:false})).status,400);
 const msg={category:'v1',sourceLanguage:'ru',targetLanguage:'en',original:'Новая ссылка: '+fixture};
 env.AOZ_NEWS_CLOUDFLARE_CONFIRMED='false';
 assert.equal((await run(1,'news_translate',msg)).status,503);assert.equal(translations,0);
 env.AOZ_NEWS_CLOUDFLARE_CONFIRMED='true';
 assert.equal((await (await run(1,'news_translate',msg)).json()).text,'New link\n\n'+fixture);
 assert.equal((await (await run(1,'news_translate',{...msg,targetLanguage:'ar'})).json()).text,'رابط جديد\n\n'+fixture);
 assert.equal(translations,2);
 assert.equal((await run(1,'news_batch',{confirm:true,campaign:'12345678-1234-1234-1234-123456789abc'})).status,200);
 assert.deepEqual(record.map(x=>[x.chat_id,x.text]),[['11','China V1\n\nНовость'],['12','China V1\n\nNews']]);
 assert.deepEqual(record[1].reply_markup.inline_keyboard,[[{text:'Open HUB',url:'https://t.me/AOZV3CommunityBot?startapp'}],[{text:'Unsubscribe',url:'https://t.me/AOZV3CommunityBot?startapp=unsub_v1'}]]);
 assert.equal(record[0].reply_markup.inline_keyboard[0][0].text,'Открыть HUB');
 }finally{globalThis.fetch=previous.fetch;globalThis.Deno=previous.Deno;}
});
