'use strict';
// M3: runs the real Edge Function sources against an in-memory database and a fake Telegram API.
// No network access: every outbound request goes to the stubs below; nothing reaches real subscribers.
process.removeAllListeners('warning');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {stripTypeScriptTypes} = require('node:module');
const root = path.join(__dirname, '..');
const TOKEN = '123456:TEST-ONLY-TOKEN', BASE = 'https://db.test', SERVICE = 'service-test', ORIGIN = 'https://c1365imperatorlsk.github.io';
const OWNER = 7000000001, STRANGER = 7000000002;
let checks = 0;
const equal = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

function initData(id, {forge = false, age = 0} = {}) {
  const q = new URLSearchParams({auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'AAE', user: JSON.stringify({id, username: 'tester'})});
  const dcs = [...q.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, v]) => k + '=' + v).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const hash = crypto.createHmac('sha256', secret).update(dcs).digest('hex');
  q.set('hash', forge ? hash.replace(/^./, c => c === 'a' ? 'b' : 'a') : hash);
  return q.toString();
}
// --- minimal PostgREST filter evaluator for the expressions the functions use ---
function cond(row, field, op, value) {
  const v = row[field];
  if (op === 'eq') return String(v) === value;
  if (op === 'lt') return v !== null && v !== undefined && Date.parse(v) < Date.parse(value);
  if (op === 'is') return value === 'null' ? v === null || v === undefined : String(v) === value;
  if (op === 'in') return value.replace(/^\(|\)$/g, '').split(',').includes(String(v));
  throw Error('op ' + op);
}
function splitTop(s) { const out = []; let depth = 0, cur = ''; for (const c of s) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; }
function logic(row, expr) {
  const m = expr.match(/^(and|or)\((.*)\)$/);
  if (m) { const parts = splitTop(m[2]).map(p => logic(row, p)); return m[1] === 'and' ? parts.every(Boolean) : parts.some(Boolean); }
  const [field, op, ...rest] = expr.split('.');
  return cond(row, field, op, rest.join('.'));
}
function matches(row, params) {
  for (const [k, v] of params) {
    if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue;
    if (k === 'or' || k === 'and') { if (!logic(row, k + v)) return false; continue; }
    const [op, ...rest] = v.split('.');
    if (!cond(row, k, op, rest.join('.'))) return false;
  }
  return true;
}
function world(owner) {
  const db = {owner: owner ? [{...owner}] : [], subscribers: [{telegram_id: OWNER, language: 'ru', v3: true, v1: false, global_codes: false, news: false, consent_at: '2026-11-25T00:00:00Z', blocked_at: null}], listings: [], welcome: [], tickets: []};
  const telegram = [], unexpected = [];
  let telegramMode = 'ok';
  const pick = (row, params) => { const s = params.get('select'); return s ? Object.fromEntries(s.split(',').map(k => [k, row[k] === undefined ? null : row[k]])) : row; };
  async function fetch(url, init = {}) {
    url = String(url);
    if (url.startsWith('https://api.telegram.org/bot' + TOKEN + '/')) {
      const method = url.split('/').pop();
      let body = init.body;
      if (typeof body === 'string') body = JSON.parse(body); else if (body && typeof body.get === 'function') body = {chat_id: body.get('chat_id'), text: body.get('text'), caption: body.get('caption')};
      telegram.push({method, body});
      if (telegramMode === 'throw') throw Error('network');
      if (method === 'getMe') return new Response(JSON.stringify({ok: true, result: {username: 'AOZV3CommunityBot'}}));
      if (telegramMode === 'failed') return new Response(JSON.stringify({ok: false, error_code: 400}), {status: 400});
      if (telegramMode === 'garbage') return new Response('not json', {status: 502});
      return new Response(JSON.stringify({ok: true, result: true}));
    }
    if (!url.startsWith(BASE + '/rest/v1/')) { unexpected.push(url); throw Error('unexpected network ' + url); }
    assert.equal(init.headers?.apikey, SERVICE);
    const u = new URL(url), table = u.pathname.replace('/rest/v1/', ''), method = init.method || 'GET', params = u.searchParams;
    const json = (x, status = 200) => new Response(x === null ? null : JSON.stringify(x), {status});
    if (table === 'rpc/aoz_admin_access') {
      if (db.owner.some(row => !Object.hasOwn(row, 'admin_enabled'))) return json({message: 'column does not exist'}, 400);
      const {p_actor} = JSON.parse(init.body);
      const allowed = db.owner.some(row => row.singleton && row.admin_enabled === true && String(row.telegram_id) === String(p_actor));
      return json({owner: allowed, promo: allowed});
    }
    if (table === 'rpc/aoz_notify_counts') return json({total: 1, v3: 1, v1: 0, global: 0, news: 0});
    if (table === 'rpc/aoz_notify_history') return json([]);
    if (table === 'rpc/aoz_feedback_claim') return json(true);
    const rows = {aoz_notification_owner: db.owner, aoz_subscribers: db.subscribers, aoz_board_listings: db.listings, aoz_welcome_first: db.welcome, aoz_feedback_tickets: db.tickets}[table];
    if (!rows) return json({message: 'unknown table'}, 404);
    if (method === 'GET') {
      for (const k of (params.get('select') || '').split(',')) if (k && rows[0] && table === 'aoz_notification_owner' && !(k in rows[0])) return json({message: 'column does not exist'}, 400);
      return json(rows.filter(r => matches(r, params)).map(r => pick(r, params)));
    }
    if (method === 'PATCH') {
      const body = JSON.parse(init.body), hit = rows.filter(r => matches(r, params));
      for (const r of hit) Object.assign(r, body);
      return json(/return=representation/.test(init.headers?.Prefer || '') ? hit.map(r => ({...r})) : null, /return=representation/.test(init.headers?.Prefer || '') ? 200 : 204);
    }
    if (method === 'POST') {
      const body = JSON.parse(init.body), key = params.get('on_conflict'), found = key && rows.find(r => String(r[key]) === String(body[key]));
      if (table === 'aoz_feedback_tickets') {
        const ticket = {id: crypto.randomUUID(), ...body};
        rows.push(ticket);
        return json([ticket], 201);
      }
      if (found) Object.assign(found, body); else rows.push({...body});
      return json(null, 201);
    }
    return json({message: 'method'}, 405);
  }
  return {db, telegram, unexpected, fetch, set mode(v) { telegramMode = v; }};
}
const sources = {};
function load(name, file = path.join(root, 'backend', name, 'index.ts')) {
  const source = fs.readFileSync(file, 'utf8');
  const providerImport = 'import { createTranslationProvider } from "../aoz-board-translator/providers.ts";';
  const code = stripTypeScriptTypes(source.replace(providerImport, ''));
  const {createTranslationProvider} = require('../backend/aoz-board-translator/providers.ts');
  return async (w, body, {raw = false, headers = {}} = {}) => {
    let handler;
    const context = vm.createContext({
      Deno: {serve: h => { handler = h; }, env: {get: k => ({TELEGRAM_BOT_TOKEN: TOKEN, SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: SERVICE})[k]}},
      createTranslationProvider, fetch: w.fetch, crypto: globalThis.crypto, Response, Request, Headers, URL, URLSearchParams, TextEncoder, TextDecoder, AbortSignal, FormData, File, Blob,
      setTimeout: (f) => { f(); return 0; }, console: {warn(...a) { if (process.env.DEBUG) console.error("fn warn", ...a); }, log() {}}, Date, JSON, Math, Number, String, Object, Array, Set, Map, Promise, Error, Uint8Array, ArrayBuffer, RegExp
    });
    vm.runInContext(code, context);
    const req = raw ? body : new Request('https://fn.test/', {method: 'POST', headers: {origin: ORIGIN, 'content-type': 'application/json', ...headers}, body: JSON.stringify(body)});
    const res = await handler(req);
    const text = await res.text();
    return {status: res.status, body: text ? JSON.parse(text) : null};
  };
}
const fn = Object.fromEntries(['aoz-notifications', 'aoz-board', 'aoz-command-menu', 'aoz-notification-pilot', 'aoz-feedback'].map(n => [n, load(n)]));
const statuses = ['ready', 'sending', 'sent', 'failed', 'uncertain'];
function feedbackRequest(id, version = '0.7.110', build) {
  const f = new FormData();
  f.set('initData', initData(id)); f.set('type', 'bug'); f.set('section', 'city'); f.set('description', 'Test'); f.set('language', 'ru'); f.set('version', version);
  if (build) f.set('build', build);
  return new Request('https://fn.test/', {method: 'POST', headers: {origin: ORIGIN}, body: f});
}
(async () => {
  // 1. Authorization matrix for every admin-gated function.
  let matrix = 0;
  for (const test_status of statuses) for (const admin_enabled of [true, false]) for (const caller of [OWNER, STRANGER]) {
    const expected = admin_enabled && caller === OWNER;
    const owner = {singleton: true, telegram_id: OWNER, claimed_at: '2026-11-25T00:00:00Z', test_status, admin_enabled, test_updated_at: null};
    let w = world(owner), r = await fn['aoz-notifications'](w, {initData: initData(caller), action: 'admin'});
    equal(r.status, expected ? 200 : 403, `notifications ${test_status} ${admin_enabled} ${caller}`);
    r = await fn['aoz-notifications'](w, {initData: initData(caller), action: 'status'});
    equal(r.body.owner, expected);
    w = world(owner); r = await fn['aoz-board'](w, {initData: initData(caller), action: 'access'});
    equal(r.body.allowed, expected);
    r = await fn['aoz-board'](w, {initData: initData(caller), action: 'list'});
    equal(r.status, expected ? 200 : 403);
    // Without confirmation the menu function stops right after authorization: 400 means "authorized", 403 means refused.
    w = world(owner); r = await fn['aoz-command-menu'](w, {initData: initData(caller), action: 'check'});
    equal(r.status, expected ? 400 : 403); equal(w.telegram.length, 0, 'no Telegram call without confirmation');
    // Feedback goes to the owner whenever admin access is enabled, regardless of the last test result.
    w = world(owner); r = await fn['aoz-feedback'](w, feedbackRequest(caller), {raw: true});
    equal(r.status, admin_enabled ? 200 : 503);
    if (admin_enabled) { equal(w.telegram.length, 1); equal(String(w.telegram[0].body.chat_id), String(OWNER), 'feedback only to the owner'); }
    for (const x of [w]) equal(x.unexpected, []);
    matrix++;
  }
  for (const [build, expectedVersion] of [
    ['0.8.0-preview.4', '0.8.0-preview.4'],
    ['0.8.1-preview.4', '0.8.0'],
    [undefined, '0.8.0']
  ]) {
    const w = world({singleton: true, telegram_id: OWNER, admin_enabled: true});
    const request = feedbackRequest(STRANGER, '0.8.0', build);
    const response = await fn['aoz-feedback'](w, request, {raw: true});
    equal(response.status, 200);
    ok(w.telegram[0].body.text.includes('Версия: ' + expectedVersion + ' |'));
  }
  // 2. Telegram signature checks are unchanged.
  for (const name of ['aoz-notifications', 'aoz-board', 'aoz-command-menu', 'aoz-notification-pilot']) {
    const w = world({singleton: true, telegram_id: OWNER, test_status: 'sent', admin_enabled: true});
    for (const data of [initData(OWNER, {forge: true}), initData(OWNER, {age: 4000}), '', 'hash=' + 'a'.repeat(64)]) {
      const r = await fn[name](w, {initData: data, action: 'admin'}); equal(r.status, 401, name); equal(r.body.error, 'telegram_auth');
    }
    const r = await fn[name](w, {initData: initData(OWNER), action: 'admin'}, {headers: {origin: 'https://evil.test'}});
    equal(r.status, 403);
  }
  // 3. Owner test message: failure never removes access; interrupted sends can be retried safely.
  const pilot = async (owner, mode, caller = OWNER) => {
    const w = world(owner); w.mode = mode;
    const r = await fn['aoz-notification-pilot'](w, {initData: initData(caller), action: 'test'});
    return {r, w, owner: w.db.owner[0]};
  };
  const base = {singleton: true, telegram_id: OWNER, claimed_at: '2026-11-25T00:00:00Z'};
  const ago = s => new Date(Date.now() - s * 1000).toISOString();
  const cases = [
    [{test_status: 'ready', admin_enabled: false, test_updated_at: null}, 'ok', 200, 'sent', false],
    [{test_status: 'ready', admin_enabled: false, test_updated_at: null}, 'failed', 502, 'failed', false],
    [{test_status: 'failed', admin_enabled: true, test_updated_at: ago(60)}, 'failed', 502, 'failed', true],
    [{test_status: 'failed', admin_enabled: true, test_updated_at: ago(60)}, 'ok', 200, 'sent', true],
    [{test_status: 'uncertain', admin_enabled: true, test_updated_at: ago(60)}, 'throw', 502, 'uncertain', true],
    [{test_status: 'uncertain', admin_enabled: true, test_updated_at: ago(60)}, 'garbage', 502, 'uncertain', true],
    [{test_status: 'sending', admin_enabled: true, test_updated_at: ago(30)}, 'ok', 409, 'sending', true],
    [{test_status: 'sending', admin_enabled: true, test_updated_at: ago(600)}, 'ok', 200, 'sent', true],
    [{test_status: 'sending', admin_enabled: true, test_updated_at: null}, 'failed', 502, 'failed', true],
    [{test_status: 'sent', admin_enabled: true, test_updated_at: ago(600)}, 'ok', 409, 'sent', true]
  ];
  for (const [state, mode, status, after, admin] of cases) {
    const {r, w, owner} = await pilot({...base, ...state}, mode);
    equal(r.status, status, JSON.stringify(state) + ' ' + mode);
    equal(owner.test_status, after); equal(owner.admin_enabled, admin, 'access after ' + JSON.stringify(state) + ' ' + mode);
    if (status !== 409) { equal(w.telegram.length, 1); equal(String(w.telegram[0].body.chat_id), String(OWNER), 'test only to the owner'); ok(owner.test_updated_at); }
    else equal(w.telegram.length, 0);
    // After any test outcome the owner keeps (or not) admin access exactly as the flag says.
    const n = await fn['aoz-notifications'](w, {initData: initData(OWNER), action: 'admin'});
    equal(n.status, admin ? 200 : 403);
  }
  {
    const {r, w} = await pilot({...base, test_status: 'failed', admin_enabled: true, test_updated_at: null}, 'ok', STRANGER);
    equal(r.status, 403); equal(r.body.error, 'owner_only'); equal(w.telegram.length, 0);
  }
  // 4. Contrast with the previous functions (backup copies): they lock the owner out after a failed test.
  const backup = process.env.AOZ_BACKUP_DIR;
  let previous = 'not run';
  if (backup && fs.existsSync(path.join(backup, 'aoz-notifications/index.ts'))) {
    const oldNotify = load('old', path.join(backup, 'aoz-notifications/index.ts'));
    const w = world({...base, test_status: 'failed'});
    equal((await oldNotify(w, {initData: initData(OWNER), action: 'admin'})).status, 403, 'previous version reproduces M3');
    previous = 'M3 reproduced on previous version';
  }
  // 5. Deploying functions before the migration fails closed (no admin access), it never opens access.
  {
    const w = world({...base, test_status: 'sent'});
    const r = await fn['aoz-notifications'](w, {initData: initData(OWNER), action: 'admin'});
    equal(r.status, 500); equal(w.telegram.length, 0);
  }
  console.log(JSON.stringify({checks, matrix, pilotCases: cases.length + 1, previous}));
})().catch(e => { console.error(e); process.exit(1); });
function ok(v, m) { assert.ok(v, m); checks++; }
