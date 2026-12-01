/* Telegram My City sync. Profile state stays usable offline and is saved locally before any upload. */
const CityProfileSync = (() => {
  'use strict';
  const groups = {global: 'global', v3: 'china'};
  const revisions = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const ids = /^[1-9]\d{0,15}$/;
  const stats = new Map(CityImportDetails.stats.map(stat => [stat.id, stat.unit]));
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const exact = (value, keys) => record(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key));
  const stable = value => JSON.stringify(value, (_, item) => record(item) ?
    Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
  const same = (a, b) => stable(a) === stable(b);
  const off = {enabled: false, checked: false, base: null, mode: 'off'};
  function account(initData) {
    if (typeof initData !== 'string' || initData.length > 12000) return null;
    try {
      const params = new URLSearchParams(initData);
      const {id} = JSON.parse(params.get('user'));
      return Number.isSafeInteger(id) && ids.test(String(id)) && /^[0-9a-f]{64}$/.test(params.get('hash') || '') ? String(id) : null;
    } catch { return null; }
  }
  function scopedStorage(storage, accountId, locks = globalThis.navigator?.locks) {
    const keyFor = key => key + ':telegram:' + accountId;
    return {
      getItem: key => key === 'aozCityCenter_v1' ? null : storage.getItem(keyFor(key)),
      setItem: (key, value) => storage.setItem(keyFor(key), value),
      contains: key => typeof key === 'string' && key.endsWith(':telegram:' + accountId),
      exclusive: write => locks ? locks.request(keyFor(CityProfile.storageKey), write) : write()
    };
  }
  // Only the exact launch already authenticated by the server may reopen its scope offline.
  async function identify({storage, initData, request, online = () => true, signal}) {
    const accountId = account(initData);
    if (!accountId) throw new Error('auth');
    const key = 'aozMyCitySyncProof_v1:telegram:' + accountId;
    let digest;
    try {
      const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(initData)));
      digest = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      if (storage.getItem(key) === digest) return accountId;
    } catch {}
    if (!online()) throw new Error('offline');
    const reply = await request({action: 'identify', initData}, signal);
    if (reply?.ok !== true || reply.accountId !== accountId)
      throw new Error(reply?.ok === true || reply?.error === 'telegram_auth' || reply?.error === 'forbidden' ? 'auth' : 'error');
    if (digest && !signal?.aborted) {
      try { storage.setItem(key, digest); } catch {}
    }
    return accountId;
  }
  function request(endpoint) {
    return async (body, signal) => {
      const response = await fetch(endpoint, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body), signal, credentials: 'omit', cache: 'no-store'
      });
      return response.json();
    };
  }
  function project(profile, meta) {
    const {levels, target, stock, retained} = profile;
    const allLevels = {...levels, ...retained};
    const extra = Object.keys(allLevels).filter(key => !Object.hasOwn(meta, key));
    if (extra.length > 64 || extra.some(key => !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key) ||
        ['constructor', 'prototype'].includes(key) || (allLevels[key] !== null &&
          (!Number.isInteger(allLevels[key]) || allLevels[key] < 0 || allLevels[key] > 999)))) throw new Error('localBlocked');
    const data = {levels: allLevels, target, stock};
    const details = profile.systems?.details;
    if (details !== undefined) {
      if (!exact(details, ['schema', 'updatedAt', 'stats']) || details.schema !== 1 ||
          Object.entries(details.stats).some(([key, value]) => stats.get(key) !== value.unit)) throw new Error('localBlocked');
      data.systems = {details};
    }
    return data;
  }
  function remoteProfile(profile, meta, game) {
    if (profile === null) return null;
    if (!exact(profile, ['data', 'revision', 'updatedAt']) || typeof profile.revision !== 'string' ||
        !revisions.test(profile.revision) || typeof profile.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(profile.updatedAt))) throw new Error('invalidCloud');
    if (profile.data === null) return profile;
    const data = profile.data;
    if (!exact(data, data?.systems === undefined ? ['levels', 'target', 'stock'] : ['levels', 'target', 'stock', 'systems']) ||
        (data.systems !== undefined && !exact(data.systems, ['details']))) throw new Error('invalidCloud');
    const wrapped = CityProfile.empty(meta);
    wrapped.profiles[game] = data;
    const inspected = CityProfile.inspect(JSON.stringify(wrapped), meta);
    if (!['valid', 'upgraded'].includes(inspected.kind)) throw new Error('invalidCloud');
    let checked;
    try { checked = project(inspected.data.profiles[game], meta); }
    catch { throw new Error('invalidCloud'); }
    // A catalog update may add previously unknown fields. No field we received may be dropped.
    const received = {...checked, levels: {...data.levels}};
    if (!same(received, data) || Object.entries(data.levels).some(([key, value]) => checked.levels[key] !== value) ||
        !Object.hasOwn(data.levels, 'main') || (data.levels.main !== null && data.target < data.levels.main)) throw new Error('invalidCloud');
    return {...profile, data: checked};
  }
  function replaceGroup(data, game, cloud) {
    const local = data.profiles[game];
    const systems = {...local.systems};
    if (cloud.systems?.details) systems.details = cloud.systems.details;
    else delete systems.details;
    const replacement = {levels: {...cloud.levels}, target: cloud.target, stock: [...cloud.stock]};
    if (Object.keys(systems).length) replacement.systems = systems;
    if (local.detailsUndo && same(local.systems?.details, cloud.systems?.details)) replacement.detailsUndo = local.detailsUndo;
    return {...data, profiles: {...data.profiles, [game]: replacement}};
  }

  function create({storage, meta, accountId, credential, request, online = () => true,
      canReplace = () => true, onReplace = () => {}, onChange = () => {}}) {
    const sessions = Object.fromEntries(CityProfile.games.map(game => [game, {}]));
    const empty = project(CityProfile.empty(meta).profiles.global, meta);
    const active = () => !closed && account(credential()) === accountId;
    const errorNames = new Set(['localBlocked', 'invalidCloud', 'storageError', 'auth', 'offline', 'deferred', 'changed']);
    let closed = false;
    function state(game) {
      let raw;
      try {
        raw = storage.getItem('aozMyCitySync_v1:' + game);
        if (raw === null) return {raw, value: off};
        const value = JSON.parse(raw);
        if (!exact(value, ['enabled', 'checked', 'base', 'mode']) || typeof value.enabled !== 'boolean' ||
            typeof value.checked !== 'boolean' || (!value.checked && value.base !== null) ||
            !['off', 'active', 'enablePending', 'deletePending', 'deleted'].includes(value.mode) ||
            value.enabled !== ['active', 'enablePending'].includes(value.mode)) throw new Error('sync-state');
        return {raw, value: {...value, base: remoteProfile(value.base, meta, game)}};
      } catch { throw new Error('storageError'); }
    }
    function store(game, previous, value) {
      const key = 'aozMyCitySync_v1:' + game;
      if (!active()) throw new Error('changed');
      let current;
      try { current = storage.getItem(key); } catch { throw new Error('storageError'); }
      if (current !== previous.raw) throw new Error('changed');
      const raw = JSON.stringify(value);
      try {
        storage.setItem(key, raw);
        if (storage.getItem(key) !== raw) throw new Error();
      } catch { throw new Error('storageError'); }
      return {raw, value};
    }
    function latest(game, previous) {
      if (!active() || state(game).raw !== previous.raw) throw new Error('changed');
    }
    function local(game) {
      const loaded = CityProfile.load(storage, meta);
      if (loaded.state === 'storageError') throw new Error('storageError');
      if (!['new', 'saved', 'upgraded'].includes(loaded.state)) throw new Error('localBlocked');
      return {...loaded, projected: project(loaded.data.profiles[game], meta)};
    }
    function accept(game, previous, base) {
      store(game, previous, {enabled: true, checked: true, base, mode: 'active'});
      sessions[game].conflict = undefined;
      return 'synced';
    }
    function deleted(game, previous, base) {
      store(game, previous, {enabled: false, checked: true, base, mode: 'deleted'});
      sessions[game].conflict = undefined;
      return 'deleted';
    }
    function conflict(game, previous, remote) {
      sessions[game].conflict = remote;
      sessions[game].conflictRaw = previous.raw;
      return 'conflict';
    }
    function currentConflict(game, previous) {
      const session = sessions[game];
      if (session.conflictRaw !== previous.raw) session.conflict = undefined;
      return session.conflict;
    }
    function applyRemote(game, previous, current, remote) {
      return storage.exclusive(() => {
        if (!canReplace()) throw new Error('deferred');
        latest(game, previous);
        if (storage.getItem(CityProfile.storageKey) !== current.raw) throw new Error('changed');
        const next = replaceGroup(current.data, game, remote.data);
        if (!CityProfile.save(storage, next, meta, {ifCurrent: current.raw, backup: true, reason: current.baseline === null ? 'original' : 'sync'}))
          throw new Error('storageError');
        onReplace();
        return accept(game, previous, remote);
      });
    }
    async function call(game, previous, action, extra = {}) {
      latest(game, previous);
      if (!online()) throw new Error('offline');
      const controller = new AbortController();
      const session = sessions[game];
      session.controller = controller;
      const deadline = setTimeout(() => controller.abort(), 15000);
      let reply;
      try {
        reply = await request({action, initData: credential(), group: groups[game], ...extra}, controller.signal);
      } finally {
        clearTimeout(deadline);
        session.controller = undefined;
      }
      latest(game, previous);
      if (reply?.error === 'telegram_auth' || reply?.error === 'forbidden') throw new Error('auth');
      if (reply?.error === 'invalid' || reply?.error === 'too_large') throw new Error('invalidCloud');
      if (!reply || (reply.ok !== true && reply.error !== 'conflict')) throw new Error('error');
      if (reply.accountId !== accountId) throw new Error('auth');
      return {profile: remoteProfile(reply.profile, meta, game), conflict: reply.ok !== true};
    }
    function mutation(expected) { return {expectedRevision: expected?.revision ?? null, mutationId: crypto.randomUUID()}; }
    async function upload(game, previous, data, base, explicit = false) {
      const result = await call(game, previous, 'write', {...mutation(base), data});
      if (result.profile?.data && same(result.profile.data, data)) return accept(game, previous, result.profile);
      if (!result.conflict) throw new Error('invalidCloud');
      if (result.profile && result.profile.data === null && !explicit &&
          previous.value.mode !== 'enablePending') return deleted(game, previous, result.profile);
      return conflict(game, previous, result.profile);
    }
    async function read(game, previous) {
      const {profile: remote, conflict: failed} = await call(game, previous, 'read');
      if (failed) throw new Error('invalidCloud');
      const current = local(game);
      const {base, checked, mode} = previous.value;
      if (remote && remote.data === null) {
        if (mode === 'enablePending') return same(current.projected, empty) ?
          accept(game, previous, remote) : conflict(game, previous, remote);
        if (remote.revision !== base?.revision) return deleted(game, previous, remote);
      }
      if (remote?.data && same(current.projected, remote.data)) return accept(game, previous, remote);
      if (same(current.projected, checked ? (base?.data || empty) : empty)) {
        return remote?.data ? applyRemote(game, previous, current, remote) : accept(game, previous, remote);
      }
      if (remote === null && !checked || checked && (remote?.revision ?? null) === (base?.revision ?? null))
        return upload(game, previous, current.projected, remote);
      return conflict(game, previous, remote);
    }
    async function task(game, operation) {
      const session = sessions[game];
      if (!session || !active() || session.busy) return;
      session.busy = true;
      onChange(game);
      try {
        session.status = await operation();
      } catch (error) {
        session.status = errorNames.has(error.message) ? error.message : online() ? 'error' : 'offline';
      } finally {
        session.busy = false;
        if (active()) {
          try { session.statusRaw = state(game).raw; } catch {}
          onChange(game);
        }
        if (session.again && active()) {
          session.again = false;
          schedule(game, true);
        }
      }
    }
    function run(game) {
      return task(game, async () => {
        const previous = state(game);
        if (!previous.value.enabled) return previous.value.mode;
        if (currentConflict(game, previous) !== undefined) return 'conflict';
        const current = local(game);
        const {base, mode, checked} = previous.value;
        if (mode === 'active' && checked && !same(current.projected, base?.data || empty))
          return upload(game, previous, current.projected, base);
        return read(game, previous);
      });
    }
    function enable(game) {
      return task(game, async () => {
        const previous = state(game);
        local(game);
        const enabled = store(game, previous, {...previous.value, enabled: true, mode: 'enablePending'});
        sessions[game].conflict = undefined;
        return read(game, enabled);
      });
    }
    function pause(game) {
      return task(game, () => {
        const previous = state(game);
        store(game, previous, {...previous.value, enabled: false, mode: 'off'});
        sessions[game].conflict = undefined;
        return 'off';
      });
    }
    function resolve(game, choice) {
      return task(game, async () => {
        const previous = state(game);
        const remote = currentConflict(game, previous);
        if (!previous.value.enabled || remote === undefined) return previous.value.mode;
        if (choice === 'cloud') {
          const result = await call(game, previous, 'read');
          if (result.conflict) throw new Error('invalidCloud');
          if (result.profile?.revision !== remote?.revision) return conflict(game, previous, result.profile);
          if (!result.profile?.data) return deleted(game, previous, result.profile);
          return applyRemote(game, previous, local(game), result.profile);
        }
        const current = local(game);
        if (remote?.data) {
          const backup = CityProfile.serialize(replaceGroup(current.data, game, remote.data), meta);
          const kept = await storage.exclusive(() => {
            latest(game, previous);
            return CityProfile.keepBackup(storage, backup, 'sync');
          });
          if (!kept) throw new Error('storageError');
        }
        return upload(game, previous, current.projected, remote, true);
      });
    }
    function remove(game) {
      return task(game, async () => {
        const previous = state(game);
        const conflictProfile = currentConflict(game, previous);
        const pending = store(game, previous, {...previous.value, enabled: false, mode: 'deletePending'});
        sessions[game].conflict = undefined;
        const base = conflictProfile !== undefined ? conflictProfile : pending.value.checked ? pending.value.base :
          (await call(game, pending, 'read')).profile;
        const result = await call(game, pending, 'delete', mutation(base));
        if (result.profile?.data) {
          if (!result.conflict) throw new Error('invalidCloud');
          store(game, pending, {...pending.value, checked: true, base: result.profile});
          return 'deleteConflict';
        }
        return deleted(game, pending, result.profile);
      });
    }
    function view(game) {
      try {
        const previous = state(game), {value} = previous, session = sessions[game];
        const conflict = value.enabled ? currentConflict(game, previous) : undefined;
        const status = session.statusRaw === previous.raw && (session.status !== 'conflict' || conflict !== undefined) ?
          session.status : undefined;
        return {enabled: value.enabled, status: session.busy ? 'syncing' : status ||
          (value.mode === 'active' ? 'pending' : value.mode),
          conflict, canDelete: value.mode !== 'deleted', deletePending: value.mode === 'deletePending',
          updatedAt: value.base?.updatedAt};
      } catch { return {enabled: false, status: 'storageError'}; }
    }
    function schedule(game, changed = false, force = false) {
      let previous;
      try { previous = state(game); } catch { return; }
      const {value} = previous, session = sessions[game];
      if (!active() || !value.enabled || currentConflict(game, previous) !== undefined) return;
      if (changed) {
        try {
          const current = local(game);
          if (value.checked && same(current.projected, value.base?.data || empty) && !session.busy) return;
        } catch { return; }
      } else if (!force && session.startedAt && Date.now() - session.startedAt < 30000 &&
          !['offline', 'error', 'auth', 'deferred', 'changed'].includes(session.status)) return;
      if (session.busy) {
        if (changed) session.again = true;
        return;
      }
      clearTimeout(session.timer);
      session.timer = setTimeout(() => {
        session.startedAt = Date.now();
        run(game);
      }, changed ? 1100 : 0);
    }
    function close() {
      closed = true;
      for (const session of Object.values(sessions)) {
        clearTimeout(session.timer);
        session.controller?.abort();
      }
    }
    return Object.freeze({view, run, enable, pause, resolve, remove, schedule, close});
  }
  return Object.freeze({account, identify, scopedStorage, request, create});
})();
