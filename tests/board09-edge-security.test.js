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

function fixture(rpc = () => json({ok:true}), storage = () => assert.fail('Unexpected Storage call')) {
  const calls = [];
  let handler;
  vm.runInNewContext(source, {
    Deno: {
      serve: fn => { handler = fn; },
      env: {get: key => ({
        TELEGRAM_BOT_TOKEN: TOKEN,
        SUPABASE_URL: BASE,
        SUPABASE_SERVICE_ROLE_KEY: SERVICE
      })[key]}
    },
    fetch: async (input, options = {}) => {
      const url = new URL(input);
      const headers = new Headers(options.headers);
      const payload = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
      calls.push({path: url.pathname, origin: url.origin, payload});
      assert.equal(url.origin, BASE);
      assert.equal(headers.get('apikey'), SERVICE);
      if (url.pathname === '/rest/v1/aoz_notification_owner') {
        return json([{telegram_id: OWNER, admin_enabled: true}]);
      }
      if (url.pathname === '/rest/v1/rpc/aoz_board_v09') return rpc(payload);
      if (url.pathname.startsWith('/storage/v1/')) return storage(url, payload);
      assert.fail(`Unexpected external call ${url.pathname}`);
    },
    crypto: webcrypto, Response, Request, Headers, URL, URLSearchParams, TextEncoder, TextDecoder,
    AbortSignal, Uint8Array, ArrayBuffer, atob, btoa, console: {log() {}, warn() {}, error() {}}
  }, {filename: 'aoz-board/index.ts'});
  assert.equal(typeof handler, 'function');
  return {
    calls,
    async request(body, {origin = ORIGIN, method = 'POST', raw = false} = {}) {
      const headers = {'content-type': 'application/json'};
      if (origin !== null) headers.origin = origin;
      const request = new Request('https://edge-test.invalid/aoz-board', {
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

test('non-JPEG uploads are refused before a revision or Storage object is written', async () => {
  const f = fixture();
  const response = await f.request({api: 9, action: 'create', initData: initData(SELLER),
    images: ['bm90IGEganBlZw==']});
  assert.equal(response.status, 400);
  assert.deepEqual(f.calls, []);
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
