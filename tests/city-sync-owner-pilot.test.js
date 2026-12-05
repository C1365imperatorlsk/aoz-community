'use strict';

const assert = require('node:assert/strict');
const {createHmac, webcrypto} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ORIGIN = 'https://c1365imperatorlsk.github.io';
const TOKEN = '1:fixture-only';
const BASE = 'https://db.fixture.invalid';
const SERVICE = 'fixture-service-role';
const OWNER = 9001;
const MUTATION = '2c82ba27-f78f-41d4-af22-05c06dff2675';
const REVISION = 'c114aac9-fc8f-4b4f-a864-ba3d37e91163';
const AT = '2026-12-01T12:00:00.000Z';
const root = path.join(__dirname, '..');
const read = file => readFileSync(path.join(root, file), 'utf8');
const rawDb = read('hub-app.html').match(/^const db=(\{[^\n]+\});$/m);
const buildings = JSON.parse(rawDb[1]).names;
const details = vm.runInNewContext(read('data/city-import-details.js') + '\nCityImportDetails');

function initData(id = OWNER, {age = 0, token = TOKEN, start = 'citypilot'} = {}) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000) - age),
    query_id: 'city-sync-fixture',
    start_param: start,
    signature: 'fixture-signature',
    user: JSON.stringify({id, username: 'fixture_player'})
  });
  const checkString = [...params.keys()].sort().map(key => `${key}=${params.get(key)}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  params.append('hash', createHmac('sha256', secret).update(checkString).digest('hex'));
  return params.toString();
}

function payload() {
  return {levels: {...Object.fromEntries(Object.keys(buildings).map(key => [key, null])), main: 20, legacyTestBuilding: 77},
    target: 21, stock: ['', '0', '2', '300', '123456789098765', '']};
}

function fixture(runRpc = () => ({ok: true, profile: null}), env = {}) {
  let handle;
  const calls = [];
  const source = stripTypeScriptTypes(read('backend/aoz-city-sync-owner-pilot/index.ts'));
  vm.runInNewContext(source, {
    Deno: {
      serve(callback) { handle = callback; },
      env: {get(name) { return {TELEGRAM_BOT_TOKEN: TOKEN, SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ...env}[name]; }}
    },
    async fetch(url, options) {
      const headers = new Headers(options.headers);
      const address = new URL(url);
      if (address.pathname === '/rest/v1/aoz_notification_owner') {
        assert.equal(options.method,'GET');
        assert.equal(headers.get('authorization'), `Bearer ${SERVICE}`);
        assert.equal(address.searchParams.get('select'),'singleton');
        assert.equal(address.searchParams.get('admin_enabled'),'eq.true');
        assert.equal(address.searchParams.get('singleton'),'eq.true');
        if (env.ownerCheckFails) return Response.json({}, {status:503});
        return Response.json(address.searchParams.get('telegram_id') === 'eq.' + OWNER ? [{singleton:true}] : []);
      }
      assert.equal(url, `${BASE}/rest/v1/rpc/aoz_city_sync_profile`);
      assert.equal(options.method, 'POST');
      assert.equal(headers.get('authorization'), `Bearer ${SERVICE}`);
      assert.equal(headers.get('apikey'), SERVICE);
      const input = JSON.parse(options.body);
      calls.push(input);
      const result = await runRpc(input);
      return result instanceof Response ? result : Response.json(result);
    },
    crypto: webcrypto, Response, Request, Headers, URL, URLSearchParams, TextEncoder, TextDecoder, AbortSignal, Uint8Array
  }, {filename: 'aoz-city-sync/index.ts'});
  return {
    calls,
    async call(data, {origin = ORIGIN, method = 'POST', raw = false, contentType = 'application/json'} = {}) {
      const headers = {'content-type': contentType};
      if (origin !== null) headers.origin = origin;
      const request = new Request('https://edge.fixture.invalid/aoz-city-sync', {
        method, headers, body: ['OPTIONS', 'GET'].includes(method) ? undefined : raw ? data : JSON.stringify(data)
      });
      const result = await handle(request);
      return {status: result.status, headers: result.headers, body: await result.json().catch(() => null)};
    }
  };
}

test('the verified Telegram owner and requested group scope the only data call', async () => {
  const edge = fixture();
  const response = await edge.call({action: 'read', group: 'china', initData: initData()});
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {ok: true, accountId: String(OWNER), profile: null});
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(edge.calls, [{p_action: 'read', p_group: 'china', p_owner: String(OWNER),
    p_expected_revision: null, p_mutation_id: null, p_data: null}]);
});

test('invalid, stale, future and ambiguous Telegram sessions are rejected before accessing profiles', async () => {
  const edge = fixture();
  const signed = initData();
  const replacedUser = signed.replace(encodeURIComponent(String(OWNER)), '9002');
  for (const credential of ['', initData(OWNER, {age: 1801}), initData(OWNER, {age: -120}),
    initData(OWNER, {token: 'different-bot-token'}), replacedUser, `${signed}&user=%7B%22id%22%3A9002%7D`,
    `${signed}&hash=${new URLSearchParams(signed).get('hash')}`, initData(-1), initData('9001')]) {
    const result = await edge.call({action: 'read', group: 'global', initData: credential});
    assert.deepEqual([result.status, result.body], [401, {ok: false, error: 'telegram_auth'}]);
  }
  assert.deepEqual(edge.calls, []);
});

test('authorized identity does not read profile storage', async () => {
  const edge = fixture(undefined, {AOZ_CITY_SYNC_READ_ONLY: 'true'});
  const request = {action: 'identify', initData: initData()};
  const identified = await edge.call(request);
  assert.equal(identified.status, 200);
  assert.deepEqual(identified.body, {ok: true, accountId: String(OWNER)});
  assert.equal((await edge.call({...request, initData: ''})).status, 401);
  assert.equal((await edge.call({...request, initData: initData(OWNER, {age: 1900})})).status, 401);
  assert.equal((await edge.call({...request, group: 'global'})).status, 400);
  assert.equal((await edge.call({...request, accountId: '9002'})).status, 400);
  assert.deepEqual(edge.calls, []);
});

test('foreign origins, oversized bodies and unexpected request fields are rejected before accessing profiles', async () => {
  const edge = fixture();
  const request = {action: 'read', group: 'china', initData: initData()};
  const preflight = await edge.call(undefined, {method: 'OPTIONS'});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), ORIGIN);
  assert.equal(preflight.headers.get('access-control-max-age'), '600');
  for (const options of [{origin: null}, {origin: 'https://foreign.fixture.invalid'}, {method: 'GET'}]) {
    assert.equal((await edge.call(request, options)).status, 403);
  }
  assert.equal((await edge.call(' '.repeat(65537), {raw: true})).status, 413);
  assert.equal((await edge.call(request, {contentType: 'text/plain'})).status, 400);
  for (const field of [{group: 'v1'}, {group: 'v3'}, {owner: '9002'}, {initDataUnsafe: {user: {id: 9002}}}, {data: payload()}]) {
    assert.equal((await edge.call({...request, ...field})).status, 400);
  }
  assert.deepEqual(edge.calls, []);
});

test('all current Details fields and city levels can round trip in one scoped write', async () => {
  const fields = {
    integer: {unit: 'integer', value: '42'}, percent: {unit: 'percent', value: '-45.321'},
    ratio: {unit: 'ratio', value: '10', percent: '8.32'}, interval: {unit: 'interval', value: '2', seconds: '61'},
    hourly: {unit: 'hourly', base: '1.02', bonus: '2.53'}, split: {unit: 'split', bonus: '-8'}
  };
  const stats = Object.fromEntries(details.stats.map(({id, unit}) => [id, fields[unit]]));
  const levels = Object.fromEntries(Object.entries(buildings).map(([key, {max}]) => [key, max]));
  const data = {...payload(), levels: {...levels, legacyTestBuilding: 77}, target: buildings.main.max,
    systems: {details: {schema: 1, updatedAt: AT, stats}}};
  const edge = fixture(input => ({ok: true, profile: {data: input.p_data, revision: REVISION, updatedAt: AT}}));
  const response = await edge.call({action: 'write', group: 'global', initData: initData(), data,
    expectedRevision: null, mutationId: MUTATION});
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {ok: true, accountId: String(OWNER), profile: {data, revision: REVISION, updatedAt: AT}});
  assert.deepEqual(edge.calls, [{p_owner: String(OWNER), p_group: 'global', p_action: 'write', p_data: data,
    p_expected_revision: null, p_mutation_id: MUTATION}]);
});

test('unsupported systems, incorrect stat types, free text and invalid city values are rejected', async () => {
  const edge = fixture();
  const request = {action: 'write', group: 'global', initData: initData(), expectedRevision: null, mutationId: MUTATION};
  const city = payload();
  const withDetails = (stats, override = {}) => ({...city, systems: {details: {schema: 1, updatedAt: AT, stats, ...override}}});
  const valid = {'march.speed': {unit: 'percent', value: '1'}};
  for (const data of [
    {...city, image: 'binary'}, {...city, detailsUndo: {}}, {...city, systems: {future: {schema: 1}}},
    withDetails(valid, {schema: 2}), withDetails(valid, {updatedAt: '2026-02-30T12:00:00.000Z'}),
    withDetails(valid, {image: 'binary'}), withDetails({'unknown.value': {unit: 'percent', value: '1'}}),
    withDetails({'march.speed': {unit: 'integer', value: '42'}}), withDetails({'march.speed': {unit: 'percent', value: 'text'}}),
    withDetails({'march.count': {unit: 'split', base: '-1'}}), {...city, target: 19}, {...city, target: 42},
    {...city, levels: {...city.levels, workshop: 12}}, {...city, levels: {...city.levels, core: 2}},
    {...city, levels: {...city.levels, legacyTestBuilding: 'text'}}, {...city, levels: {main: 20}},
    {...city, stock: ['', 'x', '', '', '', '']}, {...city, stock: ['', '1234567890123456', '', '', '', '']}
  ]) {
    const result = await edge.call({...request, data});
    assert.equal(result.status, 400, JSON.stringify(data));
  }
  assert.equal((await edge.call({...request, data: city, mutationId: 'not-an-id'})).status, 400);
  assert.equal((await edge.call({...request, data: city, expectedRevision: 2})).status, 400);
  assert.deepEqual(edge.calls, []);
});

test('a stale delete returns the current server version and the verified owner', async () => {
  const profile = {data: null, revision: REVISION, updatedAt: AT};
  const edge = fixture(() => ({ok: false, error: 'conflict', profile}));
  const result = await edge.call({action: 'delete', initData: initData(), group: 'global',
    expectedRevision: REVISION, mutationId: MUTATION});
  assert.equal(result.status, 409);
  assert.deepEqual(result.body, {ok: false, error: 'conflict', accountId: String(OWNER), profile});
  assert.deepEqual(edge.calls, [{p_owner: String(OWNER), p_action: 'delete', p_group: 'global',
    p_expected_revision: REVISION, p_mutation_id: MUTATION, p_data: null}]);
});

test('a database error stays generic and does not expose credentials or stored data', async () => {
  const edge = fixture(() => new Response('fixture-private-data', {status: 502}));
  const result = await edge.call({action: 'read', group: 'global', initData: initData()});
  assert.equal(result.status, 503);
  assert.deepEqual(result.body, {ok: false, error: 'unavailable'});
});

test('emergency read-only mode allows own-profile retrieval while pausing writes and deletions', async () => {
  const edge = fixture(undefined, {AOZ_CITY_SYNC_READ_ONLY: 'true'});
  const request = {action: 'read', initData: initData(), group: 'global'};
  assert.equal((await edge.call(request)).status, 200);
  const mutation = {...request, expectedRevision: null, mutationId: MUTATION};
  assert.equal((await edge.call({...mutation, action: 'write', data: payload()})).status, 503);
  assert.equal((await edge.call({...mutation, action: 'delete'})).status, 503);
  assert.deepEqual(edge.calls.map(call => call.p_action), ['read']);
});

test('valid signatures from other Telegram users cannot identify, read, write, or delete', async () => {
 const edge=fixture();
 for(const action of ['identify','read','write','delete']){
  const request={action,initData:initData(9002)};
  if(action!=='identify')request.group='global';
  if(action==='write'||action==='delete'){request.expectedRevision=null;request.mutationId=MUTATION;}
  if(action==='write')request.data=payload();
  assert.equal((await edge.call(request)).status,403);
 }
 assert.equal(edge.calls.length,0);
});
test('non-pilot and unverifiable eligibility fail closed',async()=>{
 const edge=fixture();
 assert.equal((await edge.call({action:'identify',initData:initData(OWNER,{start:'ordinary'})})).status,403);
 const unavailable=fixture(undefined,{ownerCheckFails:true});
 assert.equal((await unavailable.call({action:'read',group:'global',initData:initData()})).status,503);
 assert.equal(unavailable.calls.length,0);
});
