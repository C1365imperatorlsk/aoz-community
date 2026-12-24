'use strict';

const assert = require('node:assert/strict');
const {createHmac, webcrypto} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = stripTypeScriptTypes(readFileSync(path.resolve(__dirname, '../backend/aoz-board/index.ts'), 'utf8'));
const ORIGIN = 'https://c1365imperatorlsk.github.io';
const TOKEN = '1:testing-only';
const BASE = 'https://board-test.invalid';
const SERVICE = 'test-service-key';
const OWNER = 7001;
const SELLER = 7002;

function initData(id, overrides = {}) {
  const user = {id, username: 'fixture_account', ...overrides.user};
  const q = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000) - (overrides.age ?? 0)),
    query_id: 'board-fixture',
    user: JSON.stringify(user)
  });
  const checkString = [...q.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  q.set('hash', createHmac('sha256', secret).update(checkString).digest('hex'));
  return q.toString();
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {status});
}

function fixture(rpc = () => json({ok:true}), storage = () => assert.fail('Unexpected Storage call'), env = {}, telegramStub = null) {
  const calls = [], tasks = [], proofs = [];
  let handler;
  vm.runInNewContext(source, {
    Deno: {
      serve: fn => { handler = fn; },
      env: {get: key => ({
        TELEGRAM_BOT_TOKEN: TOKEN,
        SUPABASE_URL: BASE,
        SUPABASE_SERVICE_ROLE_KEY: SERVICE,
        ...env
      })[key]}
    },
    fetch: async (input, options = {}) => {
      const url = new URL(input);
      const headers = new Headers(options.headers);
      const payload = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
      calls.push({path: url.pathname, origin: url.origin, payload});
      if(url.origin==='https://api.telegram.org'&&telegramStub){assert.equal(url.pathname,'/bot'+TOKEN+'/getChat');return telegramStub(payload);}
      assert.equal(url.origin, BASE);
      if(url.pathname==='/functions/v1/aoz-board-translator'){
        proofs.push(headers.get('x-aoz-board-internal-proof'));
        assert.equal(headers.get('authorization'),null);
        assert.equal(headers.get('apikey'),null);
        return json({ok:true,state:'empty'});
      }
      assert.equal(headers.get('apikey'), SERVICE);
      if (url.pathname === '/rest/v1/aoz_notification_owner') {
        return json([{telegram_id: OWNER, admin_enabled: true}]);
      }
      if (url.pathname.startsWith('/rest/v1/rpc/')) return rpc(payload, url.pathname.split('/').at(-1));
      if (url.pathname.startsWith('/storage/v1/')) return storage(url, payload, headers);
      assert.fail(`Unexpected external call ${url.pathname}`);
    },
    EdgeRuntime:{waitUntil:p=>tasks.push(p)},
    crypto: webcrypto, Response, Request, Headers, URL, URLSearchParams, TextEncoder, TextDecoder,
    AbortSignal, Uint8Array, ArrayBuffer, atob, btoa, console: {log() {}, warn() {}, error() {}}
  }, {filename: 'aoz-board/index.ts'});
  assert.equal(typeof handler, 'function');
  return {
    calls, tasks, proofs,
    async request(body, {origin = ORIGIN, method = 'POST', raw = false, route = '', authorization} = {}) {
      const headers = {'content-type': 'application/json'};
      if (origin !== null) headers.origin = origin;
      if (authorization !== undefined) headers.authorization = authorization;
      const request = new Request('https://edge-test.invalid/aoz-board' + route, {
        method, headers, body: method === 'GET' || method === 'OPTIONS' ? undefined : raw ? body : JSON.stringify(body)
      });
      const response = await handler(request);
      const payload = await response.text();
      return {status: response.status, headers: response.headers, body: payload ? JSON.parse(payload) : null};
    }
  };
}

test('board v0.9 requires the intended origin and a valid, fresh Telegram identity', async () => {
  const f = fixture();
  const params = {api: 9, action: 'access', initData: initData(SELLER)};
  for (const options of [{origin: null}, {origin: 'https://foreign.invalid'}, {method: 'GET'}]) {
    assert.ok((await f.request(params, options)).status >= 400);
  }
  for (const signed of ['', initData(SELLER, {age: 3600}), initData(SELLER, {age: -120}),
    params.initData.replace(/hash=[\da-f]/, 'hash=z')]) {
    assert.equal((await f.request({...params, initData: signed})).status, 401);
  }
  assert.deepEqual(f.calls, []);
});

test('an explicit test origin only serves v0.9 and does not change the legacy pilot origin', async () => {
  const origin = 'https://board-preview.invalid';
  const f = fixture(() => json({ok: true, allowed: false}), undefined, {AOZ_BOARD_V09_ORIGIN: origin});
  const verified = {action: 'access', initData: initData(SELLER)};
  const preflight = await f.request(null, {origin, method: 'OPTIONS'});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.equal((await f.request(verified, {origin})).status, 403);
  assert.equal((await f.request({...verified, api: 9}, {origin: ORIGIN})).status, 403);
  assert.deepEqual(f.calls, []);
  const access = await f.request({...verified, api: 9}, {origin});
  assert.equal(access.status, 200);
  assert.equal(access.headers.get('access-control-allow-origin'), origin);
  assert.equal(access.body.allowed, false);
  assert.equal((await f.request(verified)).status, 200);
  assert.equal(f.calls.length, 2);
});

test('invalid v0.9 configuration and an untrusted preflight do not grant access', async () => {
  const f = fixture(undefined, undefined, {AOZ_BOARD_V09_ORIGIN: 'https://board-preview.invalid/extra'});
  const options = {origin: 'https://foreign.invalid', method: 'OPTIONS'};
  const response = await f.request(null, options);
  assert.notEqual(response.headers.get('access-control-allow-origin'), options.origin);
  assert.equal((await f.request({api: 9, action: 'access', initData: initData(SELLER)})).status, 403);
  assert.deepEqual(f.calls, []);
});

test('legacy pilot remains owner-only even when called by a verified seller', async () => {
  const f = fixture();
  let response = await f.request({action: 'access', initData: initData(SELLER)});
  assert.equal(response.status, 200);
  assert.equal(response.body.allowed, false);
  response = await f.request({action: 'list', initData: initData(SELLER)});
  assert.equal(response.status, 403);
  response = await f.request({action: 'access', initData: initData(OWNER)});
  assert.equal(response.status, 200);
  assert.equal(response.body.allowed, true);
  assert.equal(f.calls.length, 3);
  assert.ok(f.calls.every(call => call.path === '/rest/v1/aoz_notification_owner'));
});

test('board v0.9 uses only the verified actor and username and keeps initData out of RPC', async () => {
  const f = fixture(() => json({ok: true, allowed: false}));
  const raw = initData(SELLER, {user: {username: 'verified_fixture'}});
  const response = await f.request({api: 9, action: 'access', initData: raw});
  assert.equal(response.status, 200);
  assert.equal(response.body.allowed, false);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(f.calls.length, 1);
  const [call] = f.calls;
  assert.equal(call.path, '/rest/v1/rpc/aoz_board_v09');
  assert.equal(String(call.payload.p_actor), String(SELLER));
  assert.equal(call.payload.p_action, 'access');
  assert.equal(call.payload.p_username, 'verified_fixture');
  assert.ok(!JSON.stringify(call.payload).includes(raw));

  const mismatched = await f.request({api: 9, action: 'access', initData: raw, telegram_id: OWNER,
    p_actor: OWNER, p_username: 'unverified_fixture'});
  if (mismatched.status >= 400) assert.equal(f.calls.length, 1);
  else {
    assert.equal(f.calls.length, 2);
    assert.equal(String(f.calls[1].payload.p_actor), String(SELLER));
    assert.equal(f.calls[1].payload.p_username, 'verified_fixture');
  }
});

test('all board locales reach the RPC as supported language codes', async () => {
  const f = fixture(() => json({ok: true, allowed: false}));
  const identity = initData(SELLER, {user: {language_code: 'en'}});
  for (const code of ['ru', 'en', 'es', 'vi', 'ar', 'zh-Hant', 'hr', 'it', 'pt', 'pt-BR', 'pt-PT', 'de', 'nl', 'fr', 'zh-hans', 'zh-CN', 'ja', 'ko', 'th', 'tr', 'pl', 'ms', 'id', 'ka']) {
    const response = await f.request({api: 9, action: 'access', initData: identity, lang: code});
    assert.equal(response.status, 200);
    assert.equal(f.calls.at(-1).payload.p_input.lang, code === 'zh-Hant' ? 'zh' : code === 'zh-CN'?'zh-hans':code.startsWith('pt') ? 'pt' : code);
  }
  const unsupported = await f.request({api: 9, action: 'access', initData: identity, lang: 'xx-XX'});
  assert.equal(unsupported.status, 200);
  assert.equal(f.calls.at(-1).payload.p_input.lang, 'en');
});

test('board v0.9 rejects an oversized request without reaching the database or Storage', async () => {
  const f = fixture();
  const body = JSON.stringify({api: 9, action: 'create', initData: initData(SELLER), data: 'x'.repeat(3_000_000)});
  const response = await f.request(body, {raw: true});
  assert.ok([400, 413].includes(response.status));
  assert.deepEqual(f.calls, []);
});

test('only the Edge upload workflow can invoke its internal transitions', async () => {
  const f = fixture();
  for (const action of ['finalize_upload', 'abort_upload']) {
    const response = await f.request({api: 9, action, initData: initData(SELLER)});
    assert.ok(response.status >= 400);
  }
  assert.deepEqual(f.calls, []);
});

test('maintenance requires its own credential even for the verified pilot owner', async () => {
  const secret = 'fixture-maintenance-only-32-bytes-0123';
  const f = fixture(undefined, undefined, {AOZ_BOARD_MAINTENANCE_SECRET: secret});
  const body = {initData: initData(OWNER)};
  const route = '/maintenance';
  for (const authorization of [undefined, 'Bearer fixture-unrelated']) {
    const response = await f.request(body, {route, authorization});
    assert.equal(response.status, 403);
    assert.equal(response.body.error, 'forbidden');
  }
  assert.deepEqual(f.calls, []);
});

test('photos are signed only after SQL authorizes a live listing and use a short deadline', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const revision = '22222222-2222-4222-8222-222222222222';
  const object = `${id}/${revision}/0.jpg`;
  const signed = `/object/sign/aoz-board-v09-private/${object}?token=fixture`;
  const deny = fixture(() => json({ok: false, error: 'not_found'}));
  let response = await deny.request({api: 9, action: 'images', id, initData: initData(SELLER)});
  assert.equal(response.status, 404);
  assert.equal(deny.calls.length, 1);
  const expires = new Date(Date.now() + 40_000).toISOString();
  const allow = fixture(
    () => json({ok: true, paths: [object], expires_at: expires}),
    (url, payload) => {
      assert.equal(url.pathname, `/storage/v1/object/sign/aoz-board-v09-private/${object}`);
      assert.ok(Number.isInteger(payload.expiresIn) && payload.expiresIn > 0 && payload.expiresIn <= 40);
      return json({signedURL: signed});
    }
  );
  response = await allow.request({api: 9, action: 'images', id, initData: initData(SELLER)});
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {ok: true, urls: [`${BASE}/storage/v1${signed}`]});
  assert.equal(allow.calls.length, 2);
});

test('an expired listing yields no new signed links', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const revision = '22222222-2222-4222-8222-222222222222';
  const f = fixture(() => json({
    ok: true,
    paths: [`${id}/${revision}/0.jpg`],
    expires_at: new Date(Date.now() - 1_000).toISOString(),
  }));
  const response = await f.request({api: 9, action: 'images', id, initData: initData(SELLER)});
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {ok: false, error: 'not_found'});
  assert.equal(f.calls.length, 1);
});

test('non-JPEG uploads are refused before a revision or Storage object is written', async () => {
  const f = fixture();
  const response = await f.request({api: 9, action: 'create', initData: initData(SELLER),
    images: ['bm90IGEganBlZw==']});
  assert.equal(response.status, 400);
  assert.deepEqual(f.calls, []);
});

test('five approved JPEG uploads are written privately before finalizing the revision', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const revision = '22222222-2222-4222-8222-222222222222';
  const image = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAACAAIBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/AEr/2Q==';
  const paths = Array.from({length: 5}, (_, n) => `${id}/${revision}/${n}.jpg`);
  const uploaded = [];
  const f = fixture(({p_action, p_input: input}) => {
    if (p_action === 'create') {
      assert.equal(input.image_count, paths.length);
      assert.equal(input.image_digests.length, paths.length);
      assert.equal(input.images, undefined);
      assert.ok(input.image_digests.every(digest => /^[0-9a-f]{64}$/.test(digest)));
      return json({ok: true, id, revision_id: revision, status: 'uploading', paths});
    }
    assert.equal(p_action, 'finalize_upload');
    assert.deepEqual(uploaded.sort(), paths);
    return json({ok: true, status: 'pending'});
  }, (url, payload, headers) => {
    const prefix = '/storage/v1/object/aoz-board-v09-private/';
    assert.ok(url.pathname.startsWith(prefix));
    assert.equal(headers.get('content-type'), 'image/jpeg');
    assert.equal(headers.get('x-upsert'), 'false');
    assert.deepEqual(Buffer.from(payload), Buffer.from(image, 'base64'));
    uploaded.push(url.pathname.slice(prefix.length));
    return json({ok: true});
  });
  const payload = {api: 9, action: 'create', initData: initData(SELLER), images: Array(5).fill(image)};
  const response = await f.request(payload);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {ok: true, id, revision_id: revision, status: 'pending'});
  assert.equal(f.calls.length, 7);
  const excessive = await f.request({...payload, images: Array(6).fill(image)});
  assert.equal(excessive.status, 400);
  assert.equal(f.calls.length, 7);
});

test('board v0.9 keeps private backend errors out of the HTTP response', async () => {
  const f = fixture(() => json({message: 'internal-only-fixture'}, 500));
  const response = await f.request({api: 9, action: 'list', initData: initData(SELLER)});
  assert.ok(response.status >= 400);
  const safeBody = JSON.stringify(response.body);
  for (const privateValue of ['internal-only-fixture', SERVICE, TOKEN]) {
    assert.ok(!safeBody.includes(privateValue));
  }
});

test('translations decorate only the approved listing revision returned to the viewer', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const old = '22222222-2222-4222-8222-222222222222';
  const current = '33333333-3333-4333-8333-333333333333';
  const listing = {id, revision_id: current, title: 'current original'};
  const params = {api: 9, id, initData: initData(SELLER)};
  const withTranslation = revision_id => fixture((payload, rpc) => {
    const translation = {id, revision_id, state: 'ready', title: 'cached title', description: 'cached description'};
    if (rpc === 'aoz_board_v09') return json(payload.p_action === 'list' ? {ok: true, listings: [listing]} : {ok: true, listing});
    if (rpc === 'aoz_board_v09_translation_cached') return json({ok: true, translations: [translation]});
    if (rpc === 'aoz_board_v09_translation_get') return json({ok: true, ...translation});
    return assert.fail(`Unexpected fixture RPC ${rpc}`);
  });
  const stale = withTranslation(old);
  const fresh = withTranslation(current);
  const staleFeed = await stale.request({...params, action: 'list'});
  const staleDetail = await stale.request({...params, action: 'detail'});
  assert.deepEqual(staleFeed.body.listings, [listing]);
  assert.deepEqual(staleDetail.body.translation, {state: 'unavailable'});

  const freshFeed = await fresh.request({...params, action: 'list'});
  const freshDetail = await fresh.request({...params, action: 'detail'});
  const cache = {state: 'ready', title: 'cached title', description: 'cached description'};
  assert.deepEqual(freshFeed.body.listings, [{...listing, translation: cache}]);
  assert.deepEqual(freshDetail.body.translation, cache);
});

test('five Chrome canvas photos reach Storage with their color profile metadata stripped', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const revision_id = '22222222-2222-4222-8222-222222222222';
  const chromeJpeg = '/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAcFBQYFBAcGBgYIBwcICxILCwoKCxYPEA0SGhYbGhkWGRgcICgiHB4mHhgZIzAkJiorLS4tGyIyNTEsNSgsLSz/2wBDAQcICAsJCxULCxUsHRkdLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCz/wAARCAAYACADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAYH/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8ApALVnoAAAAAD/9k=';
  const bytes = Buffer.from(chromeJpeg, 'base64');
  const profile = Buffer.from('ICC_PROFILE\0');
  assert.ok(bytes.includes(profile));
  const paths = Array.from({length: 5}, (_, index) => `${id}/${revision_id}/${index}.jpg`);
  const stored = [];
  const f = fixture(payload => {
    if (payload.p_action === 'create') {
      assert.equal(payload.p_input.image_count, 5);
      assert.equal(new Set(payload.p_input.image_digests).size, 1);
      assert.match(payload.p_input.image_digests[0], /^[a-f0-9]{64}$/);
      return json({ok: true, id, revision_id, paths, status: 'uploading'});
    }
    assert.deepEqual(payload.p_input, {id, revision_id});
    assert.equal(payload.p_action, 'finalize_upload');
    assert.equal(stored.length, 5);
    return json({ok: true, id, revision_id, status: 'pending'});
  }, (url, payload) => {
    const jpeg = Buffer.from(payload);
    assert.equal(url.pathname, '/storage/v1/object/aoz-board-v09-private/' + paths[stored.length]);
    assert.ok(jpeg.length < bytes.length);
    assert.ok(!jpeg.includes(profile));
    assert.deepEqual([...jpeg.subarray(0, 2)], [0xff, 0xd8]);
    assert.deepEqual([...jpeg.subarray(-2)], [0xff, 0xd9]);
    stored.push(jpeg);
    return json({});
  });
  const response = await f.request({api: 9, action: 'create', initData: initData(SELLER), images: Array(5).fill(chromeJpeg)});
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {ok: true, id, revision_id, status: 'pending'});
});

test('authorized detail queues translation without custom worker secret and signs internal wake',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const f=fixture((payload,rpc)=>{
   if(rpc==='aoz_board_v09')return json({ok:true,listing:{id}});
   if(rpc==='aoz_board_v09_translation_get'){
     assert.equal(payload.p_enqueue,true);
     return json({ok:true,state:'pending'});
   }
   return assert.fail(rpc);
 },undefined,{
  AOZ_BOARD_TRANSLATION_PROVIDER:'cloudflare',
  AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED:'true',
  AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED:'true',
  CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-token',
  AOZ_BOARD_TRANSLATION_WORKER_SECRET:'invalid'
 });
 const req={api:9,action:'detail',id,lang:'ru',initData:initData(SELLER)};
 assert.equal((await f.request({...req,initData:''})).status,401);
 assert.equal(f.tasks.length,0);
 const res=await f.request(req);
 assert.equal(res.body.translation.state,'pending');
 await Promise.all(f.tasks);
 assert.deepEqual(f.proofs,[createHmac('sha256',SERVICE).update('aoz-board-translator/internal/v1').digest('hex')]);
});

test('delegated confirmation uses only signed seller identity and verifies Telegram ID',async()=>{
 const token='aaaaaaaa-0000-4000-8000-000000000001';
 const f=fixture((input,name)=>{
   assert.equal(name,'aoz_board_v09_delegate');assert.equal(String(input.p_actor),String(SELLER));assert.equal(input.p_username,'verified_fixture');
   if(input.p_action==='delegate_preview')return json({ok:true,listing:{id:token}});
   assert.equal(input.p_action,'delegate_accept');return json({ok:true,status:'pending'});
 },undefined,{},payload=>{
   assert.equal(payload.chat_id,SELLER);return json({ok:true,result:{id:SELLER,type:'private',username:'verified_fixture'}});
 });
 const raw=initData(SELLER,{user:{username:'verified_fixture'}});
 const r=await f.request({api:9,action:'delegate_accept',initData:raw,token,accepted:true,seller_id:OWNER,username:'forged_user'});
 assert.equal(r.body.status,'pending');assert.ok(f.calls.some(x=>x.origin==='https://api.telegram.org'));
});
test('contact opens only current username for immutable seller ID',async()=>{
 const id='aaaaaaaa-0000-4000-8000-000000000001';
 const raw=initData(SELLER);
 for(const [returned,ok] of [[OWNER,true],[SELLER,false]]){
   const f=fixture((input,name)=>{assert.equal(name,'aoz_board_v09_delegate');assert.equal(input.p_action,'contact_target');return json({ok:true,seller_id:String(OWNER),username:'stale_old'});},undefined,{},p=>json({ok:true,result:{id:returned,type:'private',username:'current_name'}}));
   const r=await f.request({api:9,action:'contact',initData:raw,id});
   assert.equal(r.body.ok,ok);if(ok)assert.equal(r.body.username,'current_name');else assert.ok(!('username' in r.body));
 }
});

test('new self publication requires reachable signed Telegram identity before upload',async()=>{
 const payload={api:9,action:'create',seller_mode:'self',initData:initData(SELLER,{user:{username:'verified_fixture'}}),listing:{contact:true},images:[]};
 const f=fixture(()=>assert.fail('Unverified seller cannot reserve draft'),undefined,{},() => json({ok:true,result:{id:OWNER,type:'private',username:'someone_else'}}));
 const response=await f.request(payload);
 assert.equal(response.status,409);assert.equal(response.body.error,'contact_unavailable');
 const missing=await f.request({...payload,listing:{contact:false}});assert.equal(missing.status,409);
});
