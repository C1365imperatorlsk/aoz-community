/* Local city profiles. Game costs and prerequisites stay in the existing building engine. */
const CityProfile = (() => {
  'use strict';
  const storageKey = 'aozMyCity_v1';
  // Copies of stored texts are kept here before anything replaces them. Older app versions ignore this key.
  const backupKey = 'aozMyCity_v1_backups';
  // Current data schema. The stored format is unchanged from 0.7.107, so rolling back the app stays safe.
  const schema = 1;
  // Upgrade steps for future formats: {n: value => value with schema n + 1}. Each step must not drop fields.
  const migrations = Object.freeze({});
  // Rotating copies of earlier own saves, plus pinned copies of original texts that were never confirmed valid.
  const maxText = 100000, maxBackups = 3, maxPinned = 3;
  const pinnedReasons = ['original', 'unknown'];
  const games = ['global', 'v3'];
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const record = o => o !== null && typeof o === 'object' && !Array.isArray(o);
  const clone = value => JSON.parse(JSON.stringify(value));
  function emptyProfile(meta) {
    return {levels: Object.fromEntries(Object.keys(meta).map(k => [k, null])), target: 1, stock: Array(6).fill('')};
  }
  function empty(meta, version = schema) {
    return {format: 'aoz-city-profile', schema: version, version: 'global', profiles: Object.fromEntries(games.map(g => [g, emptyProfile(meta)]))};
  }
  function validLevel(k, n, meta) {
    return own(meta, k) && Number.isInteger(n) && n >= (k === 'main' ? 1 : 0) && n <= meta[k].max && (k !== 'workshop' || n === 0 || n >= 13);
  }
  function validStock(n) { return typeof n === 'string' && /^(?:\d{1,15})?$/.test(n); }
  // Levels of buildings that the current catalogue does not know are kept untouched instead of being dropped.
  const validRetained = n => n === null || (Number.isInteger(n) && n >= 0 && n <= 999);
  function retainedLevels(p, meta) {
    const out = {};
    const add = (k, n) => { if (!own(meta, k) && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(k) && validRetained(n) && Object.keys(out).length < 64) out[k] = n; };
    if (record(p.retained)) for (const [k, n] of Object.entries(p.retained)) add(k, n);
    if (record(p.levels)) for (const [k, n] of Object.entries(p.levels)) add(k, n);
    return out;
  }
  function attachRetained(target, retained) { if (Object.keys(retained).length) target.retained = retained; }
  const statId = /^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*){1,5}$/;
  const decimal = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,8})?$/;
  const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString() === date;
  const decimalValue = n => typeof n === 'string' && decimal.test(n);
  function validStat(value) {
    if (!record(value)) return false;
    const keys = Object.keys(value);
    switch (value.unit) {
      case 'percent': return keys.length === 2 && decimalValue(value.value);
      case 'integer': return keys.length === 2 && decimalValue(value.value) && !value.value.includes('.');
      case 'ratio': return keys.length === 3 && decimalValue(value.value) && decimalValue(value.percent);
      case 'interval': return keys.length === 3 && decimalValue(value.value) && typeof value.seconds === 'string' && /^[1-9]\d{0,8}$/.test(value.seconds);
      case 'split':
      case 'hourly':
        return keys.length >= 2 && keys.every(k => k === 'unit' ||
          ((k === 'bonus' || k === 'base') && decimalValue(value[k]) && (k !== 'base' || !value[k].startsWith('-')) &&
           (value.unit !== 'split' || !value[k].includes('.'))));
      default: return false;
    }
  }
  function validStats(stats, allowNull) {
    if (!record(stats)) return false;
    const entries = Object.entries(stats);
    return entries.length > 0 && entries.length <= 160 &&
      entries.every(([key, value]) => key.length <= 72 && statId.test(key) && (allowNull && value === null || validStat(value)));
  }
  // System payloads have their own versions. Keep other systems intact while validating Details.
  function systemPayload(value, depth = 0) {
    if (value === null || typeof value === 'boolean' || Number.isFinite(value)) return true;
    if (typeof value === 'string') return value.length <= 1000;
    if (depth >= 8) return false;
    if (Array.isArray(value)) return value.length <= 256 && value.every(item => systemPayload(item, depth + 1));
    return record(value) && Object.keys(value).length <= 256 && Object.entries(value).every(([key, item]) =>
      /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,71}$/.test(key) && !['constructor', 'prototype'].includes(key) && systemPayload(item, depth + 1));
  }
  function extensions(source, target) {
    let lost = 0;
    if (own(source, 'systems')) {
      const systems = {};
      if (!record(source.systems)) lost++;
      else for (const [id, value] of Object.entries(source.systems)) {
        const detail = id === 'details' && value?.schema === 1;
        if (!/^[a-z][a-zA-Z0-9]{0,47}$/.test(id) || ['constructor', 'prototype'].includes(id) ||
            !record(value) || !Number.isSafeInteger(value.schema) || value.schema < 1 || Object.keys(systems).length >= 24 ||
            !systemPayload(value) || (detail && (!validDate(value.updatedAt) || !validStats(value.stats, false)))) {
          lost++; continue;
        }
        systems[id] = clone(value);
      }
      if (JSON.stringify(systems).length > 26000) lost++;
      else if (Object.keys(systems).length) target.systems = systems;
    }
    if (own(source, 'detailsUndo')) {
      const undo = source.detailsUndo, details = target.systems?.details;
      if (!record(undo) || details?.schema !== 1 || undo.at !== details.updatedAt ||
          (undo.previousAt !== null && !validDate(undo.previousAt)) || !validStats(undo.before, true) ||
          (undo.previousAt === null && (Object.keys(undo.before).length !== Object.keys(details.stats).length ||
            Object.values(undo.before).some(value => value !== null))) ||
          !Object.keys(undo.before).every(id => own(details.stats, id))) lost++;
      else target.detailsUndo = {at: undo.at, previousAt: undo.previousAt, before: clone(undo.before)};
    }
    return lost;
  }
  function validate(value, meta, expected = schema) {
    if (!record(value) || value.format !== 'aoz-city-profile' || value.schema !== expected || !games.includes(value.version) || !record(value.profiles)) throw new Error('city-format');
    const out = empty(meta, expected);
    out.version = value.version;
    for (const game of games) {
      const p = own(value.profiles, game) && value.profiles[game];
      if (!record(p) || !record(p.levels) || !Array.isArray(p.stock) || p.stock.length !== 6 || !p.stock.every(validStock) || !Number.isInteger(p.target) || p.target < 1 || p.target > meta.main.max) throw new Error('city-profile');
      // A building that returns to the catalogue gets its retained level back.
      const levels = record(p.retained) ? {...p.retained, ...p.levels} : p.levels;
      for (const k of Object.keys(meta)) {
        if (!own(levels, k)) throw new Error('city-levels');
        const n = levels[k];
        if (n !== null && !validLevel(k, n, meta)) throw new Error('city-level');
        out.profiles[game].levels[k] = n;
      }
      if (p.levels.main !== null && p.target < p.levels.main) throw new Error('city-target');
      out.profiles[game].target = p.target;
      out.profiles[game].stock = [...p.stock];
      attachRetained(out.profiles[game], retainedLevels(p, meta));
      if (extensions(p, out.profiles[game])) throw new Error('city-systems');
    }
    return out;
  }
  // Field-by-field recovery. Missing fields (for example a newly added building) are not counted as lost.
  function salvage(value, meta, expected) {
    const out = empty(meta, expected);
    let lost = 0;
    if (games.includes(value.version)) out.version = value.version; else lost++;
    const profiles = record(value.profiles) ? value.profiles : (lost++, {});
    for (const game of games) {
      const p = own(profiles, game) ? profiles[game] : undefined, target = out.profiles[game];
      // A missing game profile or a missing levels/stock/target block is damage, not a new field.
      if (!record(p)) { lost++; continue; }
      const stored = record(p.levels) ? p.levels : (lost++, {});
      const levels = record(p.retained) ? {...p.retained, ...stored} : stored;
      for (const k of Object.keys(meta)) {
        if (!own(levels, k)) continue;
        const n = levels[k];
        if (n === null || validLevel(k, n, meta)) target.levels[k] = n; else lost++;
      }
      if (Array.isArray(p.stock)) p.stock.forEach((n, i) => { if (i < 6 && validStock(n)) target.stock[i] = n; else lost++; });
      else lost++;
      const main = target.levels.main;
      if (Number.isInteger(p.target) && p.target >= 1 && p.target <= meta.main.max && (main === null || p.target >= main)) target.target = p.target;
      else { lost++; target.target = main === null ? 1 : Math.min(meta.main.max, main + 1); }
      attachRetained(target, retainedLevels({levels: stored, retained: p.retained}, meta));
      lost += extensions(p, target);
    }
    return {data: out, lost};
  }
  function migrate(value, target, steps) {
    let current = value;
    for (let n = current.schema; n < target; n++) {
      const step = steps[n];
      if (typeof step !== 'function') throw new Error('city-migration');
      current = step(clone(current));
      if (!record(current) || current.format !== 'aoz-city-profile' || current.schema !== n + 1) throw new Error('city-migration');
    }
    return current;
  }
  /* Classifies a stored text without changing storage.
     valid: exact current format; upgraded: readable after migration or with newly added fields;
     repaired: some stored values were invalid and reset; newer: written by a later app version; unreadable. */
  function inspect(raw, meta, options = {}) {
    const target = options.schema ?? schema, steps = options.migrations ?? migrations;
    let value;
    try {
      if (typeof raw !== 'string' || raw.length > maxText) throw new Error('city-size');
      value = JSON.parse(raw);
    } catch { return {kind: 'unreadable'}; }
    if (!record(value) || value.format !== 'aoz-city-profile' || !Number.isInteger(value.schema) || value.schema < 1) return {kind: 'unreadable'};
    if (value.schema > target) {
      // Shown for reference only; the caller must not save over it automatically.
      let data = null;
      try { data = salvage(value, meta, target).data; } catch {}
      return {kind: 'newer', data};
    }
    let migrated = false;
    if (value.schema < target) {
      try { value = migrate(value, target, steps); migrated = true; } catch { return {kind: 'unreadable'}; }
    }
    try {
      const data = validate(value, meta, target);
      // canonical is false when re-saving would not reproduce the stored text exactly (extra or dropped fields);
      // the caller then keeps a copy of the original before the first write.
      return {kind: migrated ? 'upgraded' : 'valid', data, lost: 0, canonical: !migrated && JSON.stringify(storedForm(data)) === raw};
    } catch {}
    try {
      const {data, lost} = salvage(value, meta, target);
      validate(data, meta, target);
      return {kind: lost ? 'repaired' : 'upgraded', data, lost};
    } catch { return {kind: 'unreadable'}; }
  }
  function parse(text, meta) {
    if (typeof text !== 'string' || text.length > maxText) throw new Error('city-size');
    return validate(JSON.parse(text), meta);
  }
  // Stored form: levels of buildings unknown to the catalogue stay inside levels, so every release keeps reading them.
  function storedForm(data) {
    const out = clone(data);
    for (const game of games) {
      const p = out.profiles[game];
      if (record(p.retained)) { p.levels = {...p.levels, ...p.retained}; delete p.retained; }
    }
    return out;
  }
  function serialize(data, meta, space) {
    const text = JSON.stringify(storedForm(validate(data, meta)), null, space);
    if (text.length > maxText) throw new Error('city-size');
    return text;
  }
  function readBackups(storage) {
    const text = storage.getItem(backupKey);
    if (text === null) return [];
    try {
      const value = JSON.parse(text);
      if (record(value) && value.format === 'aoz-city-profile-backups' && Array.isArray(value.items)) {
        return value.items.filter(x => record(x) && typeof x.raw === 'string').map(x => ({at: typeof x.at === 'string' ? x.at : null, reason: typeof x.reason === 'string' ? x.reason : 'unknown', raw: x.raw}));
      }
    } catch {}
    // An unreadable backup slot is itself kept as one entry, never discarded silently.
    return [{at: null, reason: 'unknown', raw: text}];
  }
  function backups(storage) { try { return readBackups(storage); } catch { return []; } }
  function keepBackup(storage, raw, reason) {
    try {
      const items = readBackups(storage);
      if (items.some(x => x.raw === raw)) return true;
      const all = [{at: new Date().toISOString(), reason, raw}, ...items];
      // Pinned originals are never pushed out by ordinary saves; only older ordinary copies rotate.
      const pinned = all.filter(x => pinnedReasons.includes(x.reason)).slice(0, maxPinned);
      const regular = all.filter(x => !pinnedReasons.includes(x.reason)).slice(0, maxBackups);
      const text = JSON.stringify({format: 'aoz-city-profile-backups', items: all.filter(x => pinned.includes(x) || regular.includes(x))});
      // No fallback that rewrites the list with fewer copies: if this does not fit, nothing is replaced.
      storage.setItem(backupKey, text);
      return storage.getItem(backupKey) === text;
    } catch { return false; }
  }
  function load(storage, meta, options) {
    const data = empty(meta);
    let raw;
    try { raw = storage.getItem(storageKey); } catch { return {data, state: 'storageError', writable: false, baseline: null, raw: null}; }
    if (raw === null) {
      try {
        // Only actual inventory entries are reused. A calculator range is not a city level.
        const legacy = JSON.parse(storage.getItem('aozCityCenter_v1') || 'null');
        for (const game of games) {
          const values = legacy?.inventory?.[game];
          if (Array.isArray(values)) data.profiles[game].stock = Array.from({length: 6}, (_, i) => validStock(values[i]) ? values[i] : '');
        }
      } catch {}
      return {data, state: 'new', writable: true, baseline: null, raw: null};
    }
    const result = inspect(raw, meta, options);
    if (result.kind === 'valid') return {data: result.data, state: 'saved', writable: true, baseline: result.canonical ? raw : null, raw};
    if (result.kind === 'upgraded' || result.kind === 'repaired') {
      // baseline stays null: the first save keeps a verified copy of the original text before writing.
      return {data: result.data, state: result.kind, writable: true, baseline: null, raw, lost: result.lost};
    }
    if (result.kind === 'newer') return {data: result.data || data, state: 'newer', writable: false, baseline: null, raw};
    return {data, state: 'loadError', writable: false, baseline: null, raw};
  }
  /* Never replaces a stored text that this page has not written or read as valid without first keeping a
     verified copy of it. options.baseline: text last read or written; options.backup: always keep a copy
     (import or restore); options.reason: label of the copy ('original' copies are pinned). */
  function save(storage, data, meta, options = {}) {
    let text;
    try { text = serialize(data, meta); } catch { return false; }
    try {
      const current = storage.getItem(storageKey);
      if (own(options, 'ifCurrent') && current !== options.ifCurrent) return false;
      if (current !== null && current !== text && (options.backup || current !== options.baseline)) {
        if (!keepBackup(storage, current, options.reason || 'overwrite')) return false;
      }
      if (own(options, 'ifCurrent') && storage.getItem(storageKey) !== options.ifCurrent) return false;
      storage.setItem(storageKey, text);
      return storage.getItem(storageKey) === text;
    } catch { return false; }
  }
  function applyDetails(data, game, changes, at = new Date().toISOString()) {
    if (!games.includes(game) || !validDate(at) || !validStats(changes, false)) throw new Error('city-details');
    const next = clone(data), profile = next.profiles[game], previous = profile.systems?.details;
    if (previous && previous.schema !== 1) throw new Error('city-details-newer');
    const stats = previous?.stats || {}, before = {};
    for (const [id, entry] of Object.entries(changes)) {
      const old = own(stats, id) ? stats[id] : null;
      if (old && old.unit !== entry.unit) throw new Error('city-details-unit');
      const value = {...old, ...entry};
      if (JSON.stringify(old, ['unit', 'value', 'base', 'bonus', 'percent', 'seconds']).replace(/"-0"/g, '"0"') ===
          JSON.stringify(value, ['unit', 'value', 'base', 'bonus', 'percent', 'seconds']).replace(/"-0"/g, '"0"')) continue;
      before[id] = old;
      stats[id] = value;
    }
    if (!Object.keys(before).length) return null;
    if (!validStats(stats, false)) throw new Error('city-details-size');
    profile.systems = {...profile.systems, details: {...previous, schema: 1, updatedAt: at, stats}};
    profile.detailsUndo = {at, previousAt: previous?.updatedAt || null, before};
    return next;
  }
  function undoDetails(data, game) {
    if (!games.includes(game)) return null;
    const next = clone(data), p = next.profiles[game], details = p.systems?.details, undo = p.detailsUndo;
    if (!undo || details?.schema !== 1 || details.updatedAt !== undo.at) return null;
    for (const [id, previous] of Object.entries(undo.before)) {
      if (previous === null) delete details.stats[id];
      else details.stats[id] = previous;
    }
    if (!Object.keys(details.stats).length) {
      delete p.systems.details;
      if (!Object.keys(p.systems).length) delete p.systems;
    } else details.updatedAt = undo.previousAt;
    delete p.detailsUndo;
    return next;
  }
  function setLevel(profile, k, n, meta) {
    if (n !== null && !validLevel(k, n, meta)) throw new Error('city-level');
    if (!own(meta, k)) throw new Error('city-building');
    const wasUnknown = profile.levels.main === null;
    profile.levels[k] = n;
    if (k === 'main' && n !== null) profile.target = Math.max(profile.target, wasUnknown ? Math.min(meta.main.max, n + 1) : n);
  }
  function normalizeStock(value) {
    if (typeof value !== 'string') return null;
    const digits = value.replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) - (c <= '٩' ? 1632 : 1776))).replace(/\s/g, '');
    return validStock(digits) ? digits : null;
  }
  function estimate(profile, meta, table, engines) {
    const hall = profile.levels.main;
    if (hall === null) return {state: 'needsHall'};
    const invalid = Object.keys(meta).filter(k => k !== 'main' && profile.levels[k] !== null && profile.levels[k] > hall);
    if (invalid.length) return {state: 'invalidLevels', invalid};
    const base = engines.floors(table, hall);
    const current = {...base, ...Object.fromEntries(Object.entries(profile.levels).filter(([, v]) => v !== null))};
    const plan = engines.cityPlan(table, hall, profile.target, current);
    const needed = Object.keys(plan.targets).filter(k => k !== 'main');
    const assumed = needed.filter(k => profile.levels[k] === null);
    const lower = needed.filter(k => profile.levels[k] !== null && profile.levels[k] < (base[k] || 0));
    return {state: 'ready', plan, current, assumed, lower, base};
  }
  function budget(plan, stock) {
    return [...plan.total, plan.badges].map((cost, i) => {
      const have = stock[i] === '' ? null : Number(stock[i]);
      return {cost, have, missing: cost === 0 ? 0 : have === null ? null : Math.max(0, cost - have)};
    });
  }
  return Object.freeze({storageKey, backupKey, schema, games, empty, validate, inspect, parse, serialize, load, save, backups, keepBackup, setLevel, normalizeStock, estimate, budget, applyDetails, undoDetails});
})();
