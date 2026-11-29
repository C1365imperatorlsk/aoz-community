'use strict';
// Data-safety scenarios for "My city": no failure path may silently replace an existing stored profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const db = JSON.parse(html.match(/^const db=(.*);$/m)[1]);
const meta = db.names;
const read = n => fs.readFileSync(path.join(root, 'data/city-profile-' + n + '.js'), 'utf8');
let checks = 0;
const plain = x => x === undefined ? "<undefined>" : JSON.parse(JSON.stringify(x));
const equal = (a, b, m) => { assert.deepEqual(plain(a), plain(b), m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

// ---------- DOM stand-in rich enough for the city UI ----------
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.attributes = {}; this._text = ''; this.parent = null; this.hidden = false; this.value = ''; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return [this._text, ...this.children.filter(c => !c.hidden).map(c => c.textContent)].filter(Boolean).join(' '); }
  append(...items) { for (const i of items) { if (i && typeof i === 'object') i.parent = this; } this.children.push(...items); }
  before(...items) { this.parent?.append(...items); }
  add(item) { item.parent = this; this.children.push(item); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  replaceChildren(...items) { this._text = ''; this.children = []; this.append(...items); }
  closest(tag) { let e = this; while (e && e.tag !== tag) e = e.parent; return e; }
  click() { if (this.tag === 'a') downloads.push(this.download); }
  setCustomValidity() {}
  focus() {} select() {}
}
const downloads = [];
function walk(el, all = []) { all.push(el); for (const c of el.children) if (c && typeof c === 'object') walk(c, all); return all; }

function context(extra = {}) {
  return vm.createContext({
    document: {createElement: tag => new Element(tag)},
    Option: function (text, value) { const e = new Element('option'); e.textContent = text; e.value = value; return e; },
    URL: {createObjectURL: () => 'blob:x', revokeObjectURL() {}}, Blob: function (parts) { this.parts = parts; },
    setTimeout: () => 0, Intl, Date, JSON, Math, Number, Object, Array, String, Error, RegExp, ...extra
  });
}
const ctx = context();
vm.runInContext(read('core') + '\n' + read('locales') + '\n' + read('ui') + '\nthis.out={core:CityProfile,ui:CityProfileUI,words:cityProfileWords};', ctx);
const {core, ui, words} = ctx.out;
const languages = Object.keys(words);

// Code of the published 0.7.109 release, used for update and rollback compatibility.
const oldSource = execFileSync('git', ['show', 'd4b3a7f1537fa84b81b0392f00da1f57e27bc2b6:data/city-profile-core.js'], {cwd: root, encoding: 'utf8'});
const oldCtx = vm.createContext({});
vm.runInContext(oldSource + '\nthis.old=CityProfile;', oldCtx);
const old = oldCtx.old;

function store(initial = {}, faults = {}) {
  const m = new Map(Object.entries(initial)), writes = [];
  return {
    m, writes,
    getItem(k) { if (faults.get?.(k)) throw Error('denied'); return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { if (faults.set?.(k, v)) throw Error('quota'); writes.push(k); m.set(k, String(v)); }
  };
}
function sample() {
  const d = core.empty(meta);
  core.setLevel(d.profiles.global, 'main', 30, meta); core.setLevel(d.profiles.global, 'wall', 29, meta);
  d.profiles.global.stock = ['1000', '0', '', '55', '', '7'];
  core.setLevel(d.profiles.v3, 'main', 12, meta); d.version = 'v3';
  return d;
}
const backupsOf = s => JSON.parse(s.m.get(core.backupKey)).items;

// 1. Application update: a profile written by 0.7.109 loads unchanged and stays readable by 0.7.109 (rollback).
{
  const s = store(); ok(old.save(s, sample(), meta));
  const before = s.m.get(core.storageKey), loaded = core.load(s, meta);
  equal(loaded.state, 'saved'); equal(loaded.writable, true); equal(loaded.baseline, before); equal(loaded.data, sample());
  loaded.data.profiles.global.stock[1] = '5';
  ok(core.save(s, loaded.data, meta, {baseline: loaded.baseline}));
  equal(s.m.has(core.backupKey), false, 'own previous write needs no extra copy');
  const back = old.load(s, meta); equal(back.state, 'saved'); equal(back.data.profiles.global.stock[1], '5');
}
// 2. New building added to the catalogue: all existing values survive, the new one is "not specified".
{
  const s = store(); ok(old.save(s, sample(), meta));
  const before = s.m.get(core.storageKey);
  const extended = {...meta, hangar: {max: 30, ru: 'Ангар', en: 'Hangar'}};
  const loaded = core.load(s, extended);
  equal(loaded.state, 'upgraded'); equal(loaded.writable, true); equal(loaded.baseline, null);
  equal(loaded.data.profiles.global.levels.hangar, null);
  for (const k of Object.keys(meta)) equal(loaded.data.profiles.global.levels[k], sample().profiles.global.levels[k]);
  equal(loaded.data.profiles.global.stock, sample().profiles.global.stock); equal(loaded.data.version, 'v3');
  equal(s.m.get(core.storageKey), before, 'loading never writes');
  ok(core.save(s, loaded.data, extended, {baseline: loaded.baseline}));
  equal(backupsOf(s).map(x => x.raw), [before], 'original kept before the first write');
  equal(core.load(s, extended).state, 'saved', 'reload after upgrade');
  equal(old.load(s, meta).state, 'saved', 'older release still reads the upgraded text');
}
// 3. Building removed and later restored: its level is retained, never dropped.
{
  const s = store(); ok(core.save(s, sample(), meta));
  const reduced = Object.fromEntries(Object.entries(meta).filter(([k]) => k !== 'wall'));
  const a = core.load(s, reduced); equal(a.state, 'saved');
  ok(core.save(s, a.data, reduced, {baseline: a.baseline}));
  equal(JSON.parse(s.m.get(core.storageKey)).profiles.global.retained, {wall: 29});
  const b = core.load(s, meta); equal(b.data.profiles.global.levels.wall, 29); ok(['saved', 'upgraded'].includes(b.state));
}
// 4. Schema changes: migrations, failed migrations and newer formats.
{
  const raw = JSON.stringify(sample());
  const up = {schema: 2, migrations: {1: v => ({...v, schema: 2})}};
  const m = core.inspect(raw, meta, up); equal(m.kind, 'upgraded'); equal(m.data.schema, 2);
  for (const bad of [{1: () => { throw Error('x'); }}, {1: v => ({...v, schema: 3})}, {1: () => null}, {}]) {
    equal(core.inspect(raw, meta, {schema: 2, migrations: bad}).kind, 'unreadable', 'failed migration is not applied');
  }
  const s = store({[core.storageKey]: raw}), l = core.load(s, meta, {schema: 2, migrations: {1: () => { throw Error('x'); }}});
  equal(l.state, 'loadError'); equal(l.writable, false); equal(s.writes, []);
  const newer = store({[core.storageKey]: JSON.stringify({...sample(), schema: 7, extra: {x: 1}})});
  const n = core.load(newer, meta); equal(n.state, 'newer'); equal(n.writable, false);
  equal(n.data.profiles.global.levels.main, 30, 'newer data is shown for reference'); equal(newer.writes, []);
}
// 5. Damaged and invalid stored data.
{
  const good = JSON.stringify(sample());
  for (const raw of ['invalid', good.slice(0, good.length / 2), 'null', '[]', '{"format":"other"}', JSON.stringify({...sample(), schema: 0}), JSON.stringify({...sample(), schema: '1'}), 'x'.repeat(100001)]) {
    const s = store({[core.storageKey]: raw}), l = core.load(s, meta);
    equal(l.state, 'loadError'); equal(l.writable, false); equal(l.raw, raw); equal(s.writes, [], 'load never writes');
  }
  const damaged = sample();
  damaged.profiles.global.levels.wall = '30'; damaged.profiles.global.levels.workshop = 12; damaged.profiles.global.stock[2] = '1e6';
  damaged.profiles.v3.target = 999; delete damaged.profiles.global.levels.camp;
  const s = store({[core.storageKey]: JSON.stringify(damaged)}), l = core.load(s, meta);
  equal(l.state, 'repaired'); equal(l.lost, 4); equal(l.writable, true);
  equal(l.data.profiles.global.levels.main, 30); equal(l.data.profiles.global.levels.wall, null); equal(l.data.profiles.global.levels.camp, null);
  equal(l.data.profiles.global.stock, ['1000', '0', '', '55', '', '7']); equal(l.data.profiles.v3.target, 13); equal(l.data.version, 'v3');
  ok(core.save(s, l.data, meta, {baseline: l.baseline}));
  equal(backupsOf(s)[0].raw, JSON.stringify(damaged)); equal(backupsOf(s)[0].reason, 'overwrite');
  for (const mutate of [x => { x.profiles.global.target = 0; }, x => { x.profiles.global.levels.main = -4; }, x => { x.profiles.global.stock = 'abc'; }, x => { x.version = 'cn'; }, x => { x.profiles.v3 = 5; }, x => { x.profiles = []; }]) {
    const bad = sample(); mutate(bad); const r = core.inspect(JSON.stringify(bad), meta);
    equal(r.kind, 'repaired'); ok(r.lost >= 1); core.validate(r.data, meta); checks++;
  }
}
// 6. Storage unavailable or full.
{
  const denied = store({}, {get: () => true}); const l = core.load(denied, meta);
  equal(l.state, 'storageError'); equal(l.writable, false);
  const s = store({[core.storageKey]: 'damaged text'}, {set: k => k === core.backupKey});
  equal(core.save(s, sample(), meta, {baseline: null}), false, 'no write when the copy cannot be kept');
  equal(s.m.get(core.storageKey), 'damaged text');
  ok(core.save(s, sample(), meta, {baseline: null, force: true}), 'explicit override after download');
  const full = store({}, {set: () => true}); equal(core.save(full, sample(), meta), false);
  const lying = store(); lying.setItem = () => {}; equal(core.save(lying, sample(), meta), false);
}
// 7. Backup store: capped, deduplicated, damaged slot preserved, another tab's newer write kept.
{
  const s = store({[core.backupKey]: 'not json'});
  ok(core.keepBackup(s, 'a', 'test')); equal(backupsOf(s).map(x => x.raw), ['a', 'not json']);
  ok(core.keepBackup(s, 'a', 'test')); equal(backupsOf(s).length, 2);
  for (const t of ['b', 'c', 'd']) core.keepBackup(s, t, 'test');
  equal(backupsOf(s).map(x => x.raw), ['d', 'c', 'b']); equal(core.backups(s).length, 3);
  const tab = store(); const first = core.load(tab, meta); ok(core.save(tab, sample(), meta, {baseline: first.baseline}));
  const mine = core.serialize(sample(), meta), other = sample(); other.profiles.global.stock[0] = '42';
  ok(core.save(tab, other, meta, {baseline: mine}));
  const mineAgain = sample(); mineAgain.profiles.global.stock[0] = '1';
  ok(core.save(tab, mineAgain, meta, {baseline: mine}), 'stale tab writes only after keeping the other tab text');
  equal(core.backups(tab)[0].raw, core.serialize(other, meta));
}
// ---------- Interface: every state in every language ----------
function mount(code, s) {
  const container = new Element('div'), langRef = {code};
  const api = ui.install({root: container, meta, table: db.global, engines: {
    floors: () => ({}), cityPlan: () => ({total: [1, 0, 0, 0, 0], badges: 0, steps: [], targets: {main: 31}, missing: [], cycles: [], review: []})
  }, lang: () => langRef.code, buildingName: k => meta[k][langRef.code] || meta[k].en, resourceNames: () => ['a', 'b', 'c', 'd', 'e', 'f'], fmt: String, storage: s});
  const q = () => walk(container);
  return {container, api, langRef,
    status: () => q().find(e => e.className?.startsWith('cpStatus')),
    buttons: text => q().filter(e => e.tag === 'button' && e.textContent === text),
    field: key => q().find(e => e.dataset.cityField === key),
    stock: i => q().find(e => e.dataset.cityStock === String(i)), all: q};
}
const states = {
  saved: () => store({[core.storageKey]: JSON.stringify(sample())}),
  fresh: () => store(),
  upgraded: () => store({[core.storageKey]: JSON.stringify((() => { const d = sample(); delete d.profiles.global.levels.wall; delete d.profiles.v3.levels.wall; return d; })())}),
  repaired: () => store({[core.storageKey]: JSON.stringify((() => { const d = sample(); d.profiles.global.levels.wall = 'x'; return d; })())}),
  loadError: () => store({[core.storageKey]: '{broken'}),
  newer: () => store({[core.storageKey]: JSON.stringify({...sample(), schema: 9})}),
  storageError: () => store({}, {get: () => true, set: () => true})
};
let screens = 0;
for (const code of languages) {
  for (const [key, make] of Object.entries(states)) {
    const s = make(), before = new Map(s.m), view = mount(code, s);
    equal(view.status().textContent, words[code][key], code + ' ' + key);
    equal(view.status().className.includes('warn'), ['repaired', 'loadError', 'newer', 'storageError'].includes(key));
    const text = view.container.textContent;
    ok(!/undefined|null|NaN/.test(text), 'no placeholder text ' + code + ' ' + key);
    const recoveryShown = view.buttons(words[code].resume).length === 1;
    equal(recoveryShown, ['loadError', 'newer'].includes(key));
    // A player edit in a blocked state must not touch storage.
    const field = view.stock(1); field.value = '77'; field.oninput();
    if (['loadError', 'newer', 'storageError'].includes(key)) {
      equal([...s.m.entries()], [...before.entries()], 'blocked state keeps storage ' + key);
      equal(view.status().textContent, words[code][key]);
    } else {
      equal(JSON.parse(s.m.get(core.storageKey)).profiles[core.load(s, meta).data.version].stock[1], '77');
      equal(view.status().textContent, words[code].saved);
      if (key === 'upgraded' || key === 'repaired') equal(core.backups(s)[0].raw, before.get(core.storageKey));
    }
    // Language switch re-renders every label in the new language.
    const next = languages[(languages.indexOf(code) + 1) % languages.length];
    view.langRef.code = next; view.api.render();
    ok(view.container.textContent.includes(words[next].title));
    screens++;
  }
}
// Recovery actions: download original, continue (copy kept), restore previous copy, import keeps a copy.
for (const code of languages) {
  const s = store({[core.storageKey]: '{broken'}), view = mount(code, s);
  downloads.length = 0;
  view.buttons(words[code].downloadOriginal)[0].onclick(); equal(downloads.length, 1); ok(downloads[0].includes('original'));
  view.buttons(words[code].resume)[0].onclick();
  equal(view.status().textContent, words[code].saved); equal(core.backups(s)[0].raw, '{broken'); equal(core.backups(s)[0].reason, 'recovery');
  equal(view.buttons(words[code].resume).length, 0);
  // Restore the previous copy: it is damaged, so the player is told and nothing changes.
  const current = s.m.get(core.storageKey);
  view.buttons(words[code].restorePrevious)[0].onclick();
  ok(view.container.textContent.includes(words[code].previousInvalid)); equal(s.m.get(core.storageKey), current);
  // Valid previous copy: restore asks for confirmation, then keeps the replaced profile.
  const s2 = store({[core.storageKey]: JSON.stringify(sample())}), v2 = mount(code, s2);
  const edited = v2.stock(0); edited.value = '5'; edited.oninput();
  const afterEdit = s2.m.get(core.storageKey);
  core.keepBackup(s2, JSON.stringify(sample()), 'test');
  v2.api.render();
  v2.buttons(words[code].restorePrevious)[0].onclick();
  ok(v2.container.textContent.includes(words[code].importReady)); equal(s2.m.get(core.storageKey), afterEdit, 'no change before confirmation');
  v2.buttons(words[code].apply)[0].onclick();
  equal(JSON.parse(s2.m.get(core.storageKey)).profiles.global.stock[0], '1000');
  equal(core.backups(s2)[0].raw, afterEdit); equal(core.backups(s2)[0].reason, 'restore');
  ok(v2.container.textContent.includes(words[code].previous));
  // Backup cannot be kept: the recovery panel stays and storage is untouched.
  const s3 = store({[core.storageKey]: '{broken'}, {set: () => true}), v3 = mount(code, s3);
  v3.buttons(words[code].resume)[0].onclick();
  equal(v3.status().textContent, words[code].backupFailed); equal(s3.m.get(core.storageKey), '{broken');
  equal(v3.buttons(words[code].resume).length, 1);
  screens += 3;
}
// Arabic copies keep right-to-left text and Western digits are only used in data.
for (const key of ['upgraded', 'repaired', 'newer', 'storageError', 'backupFailed', 'blocked', 'resume', 'resumeHint', 'previous', 'previousInvalid']) {
  ok(/[؀-ۿ]/.test(words.ar[key]), 'Arabic text ' + key);
  for (const code of languages) if (code !== 'en') ok(words[code][key] !== words.en[key], 'translated ' + code + ' ' + key);
}
console.log(JSON.stringify({checks, screens, languages: languages.length, states: Object.keys(states).length}));
