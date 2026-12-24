import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createTranslationWorker} from '../backend/aoz-board-translator/worker.ts';

const workerSecret='f'.repeat(64);
const fixtureClaim={
  state:'claimed',id:'11111111-1111-1111-1111-111111111111',
  lease:'22222222-2222-2222-2222-222222222222',
  from:'en',to:'zh',title:'Synthetic listing',description:'Synthetic text',
};
const baseEnv={
  AOZ_BOARD_TRANSLATION_WORKER_SECRET:workerSecret,
  SUPABASE_URL:'https://board.test.invalid',
  SUPABASE_SERVICE_ROLE_KEY:'fixture-only',
};
function fixture(options={},providerReply=()=>Response.json({})){
  const calls=[];
  const env={...baseEnv,...options};
  const fetcher=async(url,init)=>{
    const u=new URL(url), body=JSON.parse(init.body);
    calls.push({u, body, headers:new Headers(init.headers)});
    if(u.pathname.endsWith('_claim')) {
      const claimed=calls.filter(c=>c.u.pathname.endsWith('_claim')).length;
      return Response.json(claimed===1?fixtureClaim:{state:'empty'});
    }
    if(u.pathname.endsWith('_complete'))return Response.json(true);
    return providerReply();
  };
  const handler=createTranslationWorker(name=>env[name],fetcher);
  const run=(secret=workerSecret,proof)=>handler(new Request('https://worker.test.invalid', {
    method:'POST', headers:proof===undefined?{'x-aoz-board-worker-secret':secret}:{'x-aoz-board-internal-proof':proof},
  }));
  return {calls,run};
}
const gemini={
  AOZ_BOARD_TRANSLATION_PROVIDER:'gemini',AOZ_BOARD_GEMINI_FREE_CONFIRMED:'true',
  GEMINI_API_KEY:'fixture-key',GEMINI_TRANSLATOR_MODEL:'gemini-fixture',
};
const geminiSuccess=()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({
  title:'測試標題',description:'測試說明',
})}]}}]});
const azure={
  AOZ_BOARD_TRANSLATION_PROVIDER:'azure',AOZ_BOARD_TRANSLATION_F0_CONFIRMED:'true',
  AZURE_TRANSLATOR_KEY:'fixture-key',
};

test('worker rejects an unauthenticated call before touching quota or provider',async()=>{
  const f=fixture(gemini,geminiSuccess);
  assert.equal((await f.run('a'.repeat(64))).status,403);
  assert.equal(f.calls.length,0);
});

test('no provider or unconfirmed free tier leaves the board offline without reservations',async()=>{
  for(const config of [{},{...gemini,AOZ_BOARD_GEMINI_FREE_CONFIRMED:'false'},{...azure,AZURE_TRANSLATOR_KEY:''}]){
    const f=fixture(config);
    const r=await f.run();assert.equal(r.status,200);
    assert.equal((await r.json()).state,'disabled');
    assert.equal(f.calls.length,0);
  }
});

test('Gemini receives just moderated text and languages through a fixed endpoint',async()=>{
  const f=fixture(gemini,geminiSuccess);
  const r=await f.run();assert.equal(r.status,200);
  assert.equal((await r.json()).translated,1);
  const call=f.calls.find(c=>c.u.hostname==='generativelanguage.googleapis.com');
  assert.equal(call.u.pathname,'/v1beta/models/gemini-fixture:generateContent');
  assert.equal(call.u.search,'');
  assert.equal(call.headers.get('x-goog-api-key'),'fixture-key');
  assert.equal(call.headers.get('authorization'),null);
  assert.deepEqual(JSON.parse(call.body.contents[0].parts[0].text),{from:'en',to:'zh-Hant',title:fixtureClaim.title,description:fixtureClaim.description});
  assert.equal(Object.hasOwn(call.body,'tools'),false);
  const completion=f.calls.find(c=>c.u.pathname.endsWith('_complete')).body;
  assert.equal(completion.p_title,'測試標題');
  assert.equal(completion.p_outcome,'ready');
});

test('invalid model name does not allocate a translation job',async()=>{
  const f=fixture({...gemini,GEMINI_TRANSLATOR_MODEL:'gemini-../test'},geminiSuccess);
  assert.equal((await (await f.run()).json()).state,'disabled');
  assert.equal(f.calls.length,0);
});

test('invalid Gemini output is archived as failed and does not retry immediately',async()=>{
  const f=fixture(gemini,()=>Response.json({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[]}}]}));
  assert.equal((await (await f.run()).json()).state,'failed');
  assert.equal(f.calls.filter(c=>c.u.pathname.endsWith('_claim')).length,1);
  assert.equal(f.calls.find(c=>c.u.pathname.endsWith('_complete')).body.p_outcome,'failed');
});

test('provider rate limit preserves bounded retry state without an immediate second call',async()=>{
  const f=fixture(gemini,()=>new Response(null,{status:429,headers:{'Retry-After':'99999'}}));
  assert.equal((await (await f.run()).json()).state,'rate_limited');
  const completion=f.calls.find(c=>c.u.pathname.endsWith('_complete')).body;
  assert.equal(completion.p_retry_seconds,3600);
  assert.equal(f.calls.filter(c=>c.u.hostname==='generativelanguage.googleapis.com').length,1);
});

test('Azure remains replaceable without changing the worker or cache DTO',async()=>{
  const f=fixture(azure,()=>Response.json([
    {translations:[{to:'zh-Hant',text:'測試標題'}]},{translations:[{to:'zh-Hant',text:'測試說明'}]},
  ]));
  assert.equal((await (await f.run()).json()).translated,1);
  const call=f.calls.find(c=>c.u.hostname==='api.cognitive.microsofttranslator.com');
  assert.equal(call.u.searchParams.get('to'),'zh-Hant');
  assert.equal(call.headers.get('Ocp-Apim-Subscription-Key'),'fixture-key');
  assert.deepEqual(call.body,[{Text:fixtureClaim.title},{Text:fixtureClaim.description}]);
});

const cf = {
  AOZ_BOARD_TRANSLATION_PROVIDER:'cloudflare',
  AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED:'true',
  AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED:'true',
  CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),
  CLOUDFLARE_API_TOKEN:'fixture-only-token',
};
const cfText=JSON.stringify({title:'測試標題',description:'測試說明'});
test('Cloudflare fails closed until tariff and budget are confirmed',async()=>{
  for(const env of [{...cf,AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED:'false'},{...cf,AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED:'false'},{...cf,CLOUDFLARE_ACCOUNT_ID:'../invalid'},{...cf,CLOUDFLARE_API_TOKEN:''}]){
    const f=fixture(env);assert.equal((await (await f.run()).json()).state,'disabled');assert.equal(f.calls.length,0);
  }
});
test('Cloudflare uses fixed Gemma endpoint and minimal moderated input',async()=>{
  const f=fixture(cf,()=>Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:cfText}}]}}));
  assert.equal((await (await f.run()).json()).translated,1);
  const c=f.calls.find(x=>x.u.hostname==='api.cloudflare.com');
  assert.equal(c.u.pathname,'/client/v4/accounts/'+'a'.repeat(32)+'/ai/run/@cf/google/gemma-4-26b-a4b-it');
  assert.equal(c.headers.get('authorization'),'Bearer fixture-only-token');assert.equal(c.u.search,'');
  assert.deepEqual(JSON.parse(c.body.messages[1].content),{from:'en',to:'zh-Hant',title:fixtureClaim.title,description:fixtureClaim.description});
  assert.equal(c.body.store,false);assert.equal(c.body.max_completion_tokens,2048);
  assert.equal(Object.hasOwn(c.body,'response_format'),false);
  assert.equal(c.body.chat_template_kwargs.enable_thinking,false);
  assert.match(c.body.messages[0].content,/single-word ordinary titles/);
  assert.equal(Object.hasOwn(c.body,'tools'),false);
});
test('Cloudflare accepts legacy JSON response but rejects malformed or truncated output',async()=>{
  const good=fixture(cf,()=>Response.json({success:true,result:{response:cfText}}));
  assert.equal((await (await good.run()).json()).translated,1);
  for(const reply of [
    {success:false,result:{response:cfText}},
    {success:true,result:{response:'not JSON'}},
    {success:true,result:{choices:[{finish_reason:'length',message:{content:cfText}}]}},
    {success:true,result:{response:JSON.stringify({title:'x',description:'y',extra:'z'})}}
  ]){
    const f=fixture(cf,()=>Response.json(reply));
    assert.equal((await (await f.run()).json()).state,'failed');
    assert.equal(f.calls.filter(c=>c.u.pathname.endsWith('_claim')).length,1);
  }
});
test('Cloudflare rate limit is deferred, not immediately retried',async()=>{
  const f=fixture(cf,()=>new Response(null,{status:429,headers:{'Retry-After':'120'}}));
  assert.equal((await (await f.run()).json()).state,'rate_limited');
  assert.equal(f.calls.find(c=>c.u.pathname.endsWith('_complete')).body.p_retry_seconds,120);
  assert.equal(f.calls.filter(c=>c.u.hostname==='api.cloudflare.com').length,1);
});

test('Cloudflare uses budgeted claim before contacting provider',async()=>{
  const f=fixture(cf,()=>Response.json({success:true,result:{response:cfText}}));
  assert.equal((await (await f.run()).json()).translated,1);
  assert.ok(f.calls[0].u.pathname.endsWith('_cloudflare_claim'));
  assert.equal(f.calls.filter(c=>c.u.pathname.endsWith('translation_claim')).length,0);
});

test('internal server proof works without a manually configured worker secret',async()=>{
 const proof=createHmac('sha256',baseEnv.SUPABASE_SERVICE_ROLE_KEY).update('aoz-board-translator/internal/v1').digest('hex');
 const f=fixture({...cf,AOZ_BOARD_TRANSLATION_WORKER_SECRET:'invalid'},()=>Response.json({success:true,result:{response:cfText}}));
 assert.equal((await f.run('', 'a'.repeat(64))).status,403);
 assert.equal((await f.run('',baseEnv.SUPABASE_SERVICE_ROLE_KEY)).status,403);
 assert.equal(f.calls.length,0);
 assert.equal((await (await f.run('',proof)).json()).translated,1);
 assert.ok(f.calls[0].u.pathname.endsWith('_cloudflare_claim'));
});

 test('Cloudflare accepts fenced JSON and structured legacy response',async()=>{
  for(const response of ['```json\n'+cfText+'\n```',JSON.parse(cfText)]){
   const f=fixture(cf,()=>Response.json({success:true,result:{response,usage:{prompt_tokens:100,completion_tokens:30,total_tokens:130,neurons:2}}}));
   assert.equal((await (await f.run()).json()).translated,1);
  }
 });

test('all 21 board locales map to supported translation provider targets, including distinct Chinese scripts',async()=>{
 const {createTranslationProvider}=await import('../backend/aoz-board-translator/providers.ts');
 const targets={ru:'ru',en:'en',es:'es',vi:'vi',ar:'ar',zh:'zh-Hant',hr:'hr',it:'it',pt:'pt',de:'de',nl:'nl',fr:'fr','zh-hans':'zh-Hans',ja:'ja',ko:'ko',th:'th',tr:'tr',pl:'pl',ms:'ms',id:'id',ka:'ka'};
 for(const [lang,target] of Object.entries(targets)){
  let called=0;const provider=createTranslationProvider(name=>azure[name],async(url,opts)=>{
   called++;assert.equal(new URL(url).searchParams.get('to'),target);
   const body=JSON.parse(opts.body);assert.deepEqual(body.map(x=>x.Text),['Fixture title','Fixture description']);
   return Response.json(body.map(()=>({translations:[{to:target,text:'Synthetic translation'}]})));
  });
  const result=await provider({from:'en',to:lang,title:'Fixture title',description:'Fixture description'});
  assert.equal(called,1,lang);assert.equal(result.outcome,'ready',lang);
 }
});
