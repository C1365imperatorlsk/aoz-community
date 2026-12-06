'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

const root = path.join(__dirname, '..');
const {names: meta, global: table} = JSON.parse(fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/^const db=(.*);$/m)[1]);
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.attrs = {}; this._text = ''; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return [this._text, ...this.children.map(c => c.textContent)].join(' '); }
  append(...items) { for (const item of items) item.parent = this; this.children.push(...items); }
  add(item) { this.append(item); }
  setAttribute(key, value) { this.attrs[key] = value; }
  replaceChildren(...items) { this.textContent = ''; this.append(...items); }
  closest(tag) { return this.tag === tag ? this : this.parent?.closest(tag); }
  click() { return this.onclick?.(); }
}
const context = vm.createContext({document: {createElement: tag => new Element(tag)}, Option: function(text, value) {
  const el = new Element('option'); el.textContent = text; el.value = value; return el;
}});
vm.runInContext(['core', 'locales', 'ui'].map(n => fs.readFileSync(path.join(root, 'data/city-profile-' + n + '.js'), 'utf8')).join('\n'), context);
const {core, ui} = vm.runInContext('({core:CityProfile,ui:CityProfileUI})', context);
const raw = hall => {
  const p = core.empty(meta);
  p.profiles.global.levels.main = hall;
  p.profiles.global.target = hall;
  return core.serialize(p, meta);
};
const given = ({shell = true, scoped = {}, backupFail = false, deferredLock = false, locale = 'en'} = {}) => {
  const data = new Map([[core.storageKey, raw(15)]]);
  let identity = {accountId: 'A', label: 'Test account A', revision: '22'};
  let credential = 'launch1', unlock;
  const host = new Element('div');
  const storage = {getItem: k => data.get(k) ?? null, setItem: (k, v) => {
    if (backupFail && k !== core.storageKey) throw new Error('quota');
    data.set(k, v);
  }};
  if (deferredLock) storage.exclusive = fn => new Promise(resolve => { unlock = () => resolve(fn()); });
  ui.install({root: host, meta, table, stockLocale: () => locale, engines: {floors: () => ({}), cityPlan: () => ({total: [0,0,0,0,0], badges: 0, steps: [], targets: {}, missing: [], cycles: [], review: []})}, lang: () => 'en', buildingName: String, resourceNames: () => ['Food','Oil','Steel','Minerals','Uranium','Badges'], fmt: String, storage,
    telegramCredential: () => credential, ...(shell ? {recoveryIdentity: () => identity} : {}), ...scoped});
  function descendants(el) { return [el, ...el.children.flatMap(descendants)]; }
  const find = predicate => descendants(host).find(predicate);
  const open = () => find(e => 'cityJsonRestore' in e.dataset).click();
  const choose = text => {
    const el = find(e => e.type === 'file');
    el.files = [{name: 'my-city.json', size: typeof text === 'string' ? Buffer.byteLength(text) : 123, text: () => text}];
    return el.onchange();
  };
  return {data, host, find, open, choose, unlock: () => unlock(), setIdentity: value => { identity = value; },
    refresh: () => { credential = 'launch2'; },
    apply: () => find(e => 'cityJsonConfirm' in e.dataset)?.click(),
    cancel: () => find(e => 'cityJsonCancel' in e.dataset)?.click()};
};

test('verified JSON preview identifies destination and does not write until confirmation; preserves prior profile', async () => {
  const env = given();
  env.open(); await env.choose(raw(26));
  assert.match(env.host.textContent, /Telegram:.*Test account A/);
  assert.match(env.host.textContent, /my-city\.json/);
  const preview = env.find(e => e.tag === 'textarea' && e.readOnly);
  assert.equal(JSON.parse(preview.value).profiles.global.levels.main, 26);
  assert.equal(env.data.get(core.storageKey), raw(15));
  const first = env.find(e => 'cityJsonConfirm' in e.dataset);
  await env.apply();
  assert.equal(env.data.get(core.storageKey), raw(26));
  assert.ok([...env.data.values()].filter(v => v !== raw(26)).some(v => JSON.parse(v).items?.some(i => i.raw === raw(15))));
  // Old detached control cannot replay the replacement.
  await first.click();
  assert.equal(env.data.get(core.storageKey), raw(26));
});

test('cancel and unavailable verified identity cannot apply; local web import still works', async () => {
  const env = given();
  env.open(); await env.choose(raw(26)); env.cancel(); await env.apply();
  assert.equal(env.data.get(core.storageKey), raw(15));
  env.setIdentity(null); env.open();
  assert.match(env.host.textContent, /Verify your Telegram/);
  await env.choose(raw(26)); await env.apply();
  assert.equal(env.data.get(core.storageKey), raw(15));
  const local = given({shell:false});
  local.open(); await local.choose(raw(26));
  assert.doesNotMatch(local.host.textContent, /Telegram:/);
  await local.apply();
  assert.equal(local.data.get(core.storageKey), raw(26));
});

test('account changes while file is being read and credential refresh on confirmation invalidate it', async () => {
  const env = given(); env.open();
  let finish;
  const reading = env.choose(new Promise(resolve => { finish = resolve; }));
  env.setIdentity({accountId: 'B', label: 'Test account B', revision: '22'});
  finish(raw(26)); await reading;
  assert.equal(env.find(e => 'cityJsonConfirm' in e.dataset), undefined);
  assert.doesNotMatch(env.host.textContent, /my-city\.json/);
  env.open(); await env.choose(raw(26)); env.refresh();
  await env.apply();
  assert.equal(env.data.get(core.storageKey), raw(15));
  assert.match(env.host.textContent, /profile or account changed/);
});

test('revisions are rechecked after acquiring storage lock; failed backup leaves original current', async () => {
  const env = given({deferredLock: true}); env.open(); await env.choose(raw(26));
  const applying = env.apply();
  env.data.set(core.storageKey, raw(27));
  env.unlock(); await applying;
  assert.equal(env.data.get(core.storageKey), raw(27));
  const cloud = given(); cloud.open(); await cloud.choose(raw(26));
  cloud.setIdentity({accountId:'A', label:'Test account A', revision:'23'});
  await cloud.apply();
  assert.equal(cloud.data.get(core.storageKey), raw(15));
  const denied = given({backupFail: true}); denied.open(); await denied.choose(raw(26)); await denied.apply();
  assert.equal(denied.data.get(core.storageKey), raw(15));
});

test('preview locale selects recovery messages on all 20 application languages', async () => {
  const supported = vm.runInContext(fs.readFileSync(path.join(root, 'data/hub-locales.js'), 'utf8') + '\nHubLocales.supported', context);
  const buttons = new Set(), guestLabels = new Set();
  const sessionHint = vm.runInContext(fs.readFileSync(path.join(root, 'data/hub-sync-storage.js'), 'utf8') + '\nHubGuestNotice.text', context);
  const archiveLabels = vm.runInContext('cityConflictFileWords', context);
  for (const locale of supported) {
    assert.equal(archiveLabels[locale].filter(Boolean).length, 5);
    guestLabels.add(sessionHint(locale));
    const env = given({locale});
    const label = env.find(e => 'cityJsonRestore' in e.dataset).textContent.trim();
    assert.ok(label.includes('JSON'));
    buttons.add(label);
    env.open(); await env.choose(raw(26));
    assert.match(env.host.textContent, /Test account A/);
  }
  assert.equal(buttons.size, 20);
  assert.equal(guestLabels.size, 20);
});

const conflictFile = JSON.stringify({format: 'aoz-hub-conflict-backup', schema: 2, accountId: 'A',
  local: {[core.storageKey]: raw(26)}, cloud: {[core.storageKey]: raw(21)}});
const destination = {accountId: 'A', label: 'Test account A', revision: '22',
  readCityArchive: f => ({local: f.local[core.storageKey], cloud: f.cloud[core.storageKey]})};
const pickSide = (env, side) => env.find(e => e.dataset.cityArchiveSide === side)?.click();

test('choosing and rechoosing an archive side never commits before confirmation; stale and failed backups abort', async () => {
  for (const mode of ['cancel', 'stale', 'backupFail', 'apply']) {
    const env = given({backupFail: mode === 'backupFail'});
    env.setIdentity(destination); env.open(); await env.choose(conflictFile);
    assert.equal(env.find(e => 'cityJsonConfirm' in e.dataset), undefined);
    pickSide(env, 'local');
    const detached = env.find(e => 'cityJsonConfirm' in e.dataset);
    pickSide(env, 'cloud');
    await detached.click();
    assert.equal(env.data.get(core.storageKey), raw(15));
    if (mode === 'cancel') env.cancel();
    if (mode === 'stale') env.setIdentity({...destination, accountId: 'B', label: 'Test B'});
    await env.apply();
    assert.equal(env.data.get(core.storageKey), raw(mode === 'apply' ? 21 : 15));
  }
});

test('missing city versions are labelled and cannot be restored; a damaged side invalidates the whole file', async () => {
  const env = given(); env.setIdentity(destination);
  const archive = JSON.parse(conflictFile);
  archive.local[core.storageKey] = null;
  env.open(); await env.choose(JSON.stringify(archive));
  assert.equal(env.find(e => e.dataset.cityArchiveSide === 'local').disabled, true);
  assert.match(env.host.textContent, /no city profile/);
  pickSide(env, 'local');
  assert.equal(env.find(e => 'cityJsonConfirm' in e.dataset), undefined);
  archive.local[core.storageKey] = raw(26).replace('"target":26', '"target":-1');
  env.open(); await env.choose(JSON.stringify(archive));
  assert.equal(env.find(e => 'cityArchiveSide' in e.dataset), undefined);
  assert.equal(env.data.get(core.storageKey), raw(15));
});


test('larger two-copy archives fit while ordinary profiles retain their file size limit', async () => {
  const env = given(); env.setIdentity(destination);
  const padding = ' '.repeat(100001);
  env.open(); await env.choose(padding + conflictFile);
  assert.ok(env.find(e => e.dataset.cityArchiveSide === 'cloud'));
  for (const oversized of [padding + raw(26), ' '.repeat(512 * 1024) + conflictFile]) {
    env.open(); await env.choose(oversized);
    assert.equal(env.find(e => 'cityJsonConfirm' in e.dataset || 'cityArchiveSide' in e.dataset), undefined);
    assert.equal(env.data.get(core.storageKey), raw(15));
  }
});
