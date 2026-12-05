'use strict';

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {randomUUID, webcrypto} = require('node:crypto');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const repo = join(__dirname, '..');
const context = vm.createContext({URLSearchParams, AbortController, setTimeout, clearTimeout, TextEncoder, crypto: {randomUUID, subtle: webcrypto.subtle}});
for (const file of ['city-profile-core', 'city-import-details', 'city-profile-sync']) {
  const path = join(repo, 'data', file + '.js');
  try { vm.runInContext(readFileSync(path, 'utf8'), context); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
const {core, sync} = vm.runInContext('({core:CityProfile,sync:typeof CityProfileSync === "undefined" ? null : CityProfileSync})', context);
const {names: meta} = JSON.parse(readFileSync(join(repo, 'hub-app.html'), 'utf8').match(/^const db=(.*);$/m)[1]);
const profileAt = '2026-12-01T10:00:00.000Z';

function memory() {
  const items = new Map();
  return {getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value)};
}
function telegram(id) {
  return new URLSearchParams({user: JSON.stringify({id}), auth_date: '1796119200', hash: 'a'.repeat(64)}).toString();
}
function cloud() {
  const profiles = new Map();
  const requests = [];
  function put(group, data) {
    const profile = {data, revision: randomUUID(), updatedAt: profileAt};
    profiles.set(group, profile);
    return profile;
  }
  function request(body) {
    requests.push(body);
    const owner = JSON.parse(new URLSearchParams(body.initData).get('user')).id;
    const accountId = String(owner);
    const profile = profiles.get(body.group) ?? null;
    if (body.action === 'read') return {ok: true, accountId, profile};
    if (body.expectedRevision !== (profile?.revision ?? null)) return {ok: false, accountId, error: 'conflict', profile};
    const data = body.action === 'write' ? body.data : null;
    return {ok: true, accountId, profile: put(body.group, data)};
  }
  return {requests, put, request};
}
function fixture(server = cloud()) {
  assert.ok(sync, 'cloud sync is available');
  const disk = memory();
  const storage = sync.scopedStorage(disk, '17');
  let initData = telegram(17), online = true;
  const controller = sync.create({
    storage, meta, accountId: '17', credential: () => initData, online: () => online,
    request: async (body, signal) => server.request(body, signal)
  });
  function local(game, amount) {
    const {data, raw} = core.load(storage, meta);
    data.profiles[game].stock[0] = amount;
    assert.ok(core.save(storage, data, meta, {baseline: raw}));
  }
  function remote(amount) {
    const {levels, stock, target} = core.empty(meta).profiles.global;
    stock[0] = amount;
    return {levels, stock, target};
  }
  return {controller, storage, disk, server, local, remote,
    offline: value => { online = !value; }, switchOwner: id => { initData = telegram(id); }};
}

test('guest, Telegram accounts and the second game profile keep independent local data', () => {
  const {disk, storage, local} = fixture();
  disk.setItem(core.storageKey, 'original guest data');
  disk.setItem('aozCityCenter_v1', JSON.stringify({inventory: {global: ['77']}}));
  local('global', '100');
  local('v3', '200');
  const own = core.load(storage, meta).data.profiles;
  assert.equal(own.global.stock[0], '100');
  assert.equal(own.v3.stock[0], '200');
  assert.equal(core.load(sync.scopedStorage(disk, '23'), meta).data.profiles.global.stock[0], '');
  assert.equal(disk.getItem(core.storageKey), 'original guest data');
});

test('tabs share an exclusive local profile lock per verified account', async () => {
  const disk = memory(), calls = [];
  const locks = {request(name, callback) { calls.push(name); return Promise.resolve().then(callback); }};
  const first = sync.scopedStorage(disk, '17', locks);
  const second = sync.scopedStorage(disk, '17', locks);
  const other = sync.scopedStorage(disk, '23', locks);
  assert.equal(await first.exclusive(() => 'first'), 'first');
  assert.equal(await second.exclusive(() => 'second'), 'second');
  assert.equal(await other.exclusive(() => 'other'), 'other');
  assert.equal(calls[0], calls[1]);
  assert.notEqual(calls[0], calls[2]);
  assert.equal(sync.scopedStorage(disk, '17').exclusive(() => 'fallback'), 'fallback');
});

test('opt-in sync sends only the selected profile and supports China V1 / V3', async () => {
  const {controller, storage, server, local} = fixture();
  local('global', '777');
  local('v3', '23');
  await controller.run('global');
  assert.equal(server.requests.length, 0);
  const {data, raw} = core.load(storage, meta);
  const imported = core.applyDetails(data, 'v3', {'march.speed': {unit: 'percent', value: '4.25'}}, profileAt);
  imported.profiles.v3.systems.other = {schema: 4, contents: 'local-only'};
  assert.ok(core.save(storage, imported, meta, {baseline: raw}));
  await controller.enable('v3');
  assert.deepEqual(server.requests.map(({action, group}) => [action, group]), [['read', 'china'], ['write', 'china']]);
  const sent = server.requests[1].data;
  assert.equal(sent.stock[0], '23');
  assert.equal(sent.systems.details.stats['march.speed'].value, '4.25');
  assert.deepEqual(Object.keys(sent.systems), ['details']);
  assert.equal(Object.hasOwn(sent, 'detailsUndo'), false);
});

test('a local profile and different cloud profile require a choice and retain the discarded branch', async () => {
  const {controller, server, storage, local, remote} = fixture();
  local('global', '100');
  server.put('global', remote('300'));
  await controller.enable('global');
  assert.equal(controller.view('global').status, 'conflict');
  assert.deepEqual(server.requests.map(x => x.action), ['read']);
  await controller.resolve('global', 'cloud');
  assert.equal(core.load(storage, meta).data.profiles.global.stock[0], '300');
  assert.equal(core.parse(core.backups(storage)[0].raw, meta).profiles.global.stock[0], '100');
});

test('a stale offline edit does not overwrite another device and can be chosen explicitly', async () => {
  const {controller, server, storage, local, remote, offline} = fixture();
  server.put('global', remote('15'));
  await controller.enable('global');
  offline(true);
  local('global', '32');
  await controller.run('global');
  assert.equal(controller.view('global').status, 'offline');
  server.put('global', remote('91'));
  offline(false);
  await controller.run('global');
  assert.equal(controller.view('global').status, 'conflict');
  assert.equal(core.load(storage, meta).data.profiles.global.stock[0], '32');
  await controller.resolve('global', 'device');
  assert.equal(server.requests.at(-1).data.stock[0], '32');
  assert.equal(core.parse(core.backups(storage)[0].raw, meta).profiles.global.stock[0], '91');
});

test('a concurrent cloud delete keeps the offline profile and stops unattended uploads', async () => {
  const {controller, server, storage, local, remote} = fixture();
  server.put('global', remote('100'));
  await controller.enable('global');
  server.put('global', null);
  local('global', '41');
  await controller.run('global');
  assert.equal(controller.view('global').status, 'deleted');
  assert.equal(controller.view('global').enabled, false);
  assert.equal(core.load(storage, meta).data.profiles.global.stock[0], '41');
  const calls = server.requests.length;
  await controller.run('global');
  assert.equal(server.requests.length, calls);
});

test('a signed account change during a fetch prevents that response from changing local data', async () => {
  const server = cloud();
  let unblock;
  const receive = new Promise(resolve => { unblock = resolve; });
  const {controller, storage, remote, switchOwner} = fixture({
    requests: server.requests,
    request: async body => { await receive; return server.request(body); }
  });
  server.put('global', remote('99'));
  const enabling = controller.enable('global');
  switchOwner(42);
  unblock();
  await enabling;
  assert.equal(storage.getItem(core.storageKey), null);
});

test('an unreadable local profile and an unsupported remote profile stay untouched', async () => {
  const {controller, server, storage, local, remote} = fixture();
  storage.setItem(core.storageKey, '{"format":');
  await controller.enable('global');
  assert.equal(controller.view('global').status, 'localBlocked');
  assert.equal(server.requests.length, 0);
  assert.equal(storage.getItem(core.storageKey), '{"format":');
  local('global', '27');
  server.put('global', {...remote('99'), systems: {details: {schema: 2, stats: {}}}});
  await controller.enable('global');
  assert.equal(controller.view('global').status, 'invalidCloud');
  assert.deepEqual(server.requests.map(x => x.action), ['read']);
  assert.equal(core.load(storage, meta).data.profiles.global.stock[0], '27');
});

test('deleting a cloud profile leaves the local profile available and pauses its sync', async () => {
  const {controller, server, storage, local} = fixture();
  local('v3', '87');
  await controller.enable('v3');
  await controller.remove('v3');
  assert.equal(server.requests.at(-1).action, 'delete');
  assert.equal(server.requests.at(-1).group, 'china');
  assert.equal(controller.view('v3').status, 'deleted');
  assert.equal(core.load(storage, meta).data.profiles.v3.stock[0], '87');
});

test('choosing the cloud copy rechecks the revision before replacing this device', async () => {
  const {controller, server, storage, local, remote} = fixture();
  local('global', '100');
  server.put('global', remote('200'));
  await controller.enable('global');
  server.put('global', remote('300'));
  await controller.resolve('global', 'cloud');
  assert.equal(controller.view('global').status, 'conflict');
  assert.equal(controller.view('global').conflict.data.stock[0], '300');
  assert.equal(core.load(storage, meta).data.profiles.global.stock[0], '100');
  await controller.resolve('global', 'cloud');
  assert.equal(core.load(storage, meta).data.profiles.global.stock[0], '300');
});

test('an exact signed launch previously verified by the server can open offline', async () => {
  assert.ok(sync);
  const storage = memory();
  const initData = telegram(17);
  const requests = [];
  const request = async body => {
    requests.push(body);
    return {ok: true, accountId: '17'};
  };
  assert.equal(await sync.identify({storage, initData, request, online: () => true}), '17');
  assert.equal(await sync.identify({storage, initData, request, online: () => false}), '17');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].action, 'identify');
  assert.equal(requests[0].group, undefined);
  const modified = initData.replace(/a{64}/, 'b'.repeat(64));
  await assert.rejects(sync.identify({storage, initData: modified, request, online: () => false}), /offline/);
});

test('an unconfirmed offline delete keeps sync off and requires an explicit retry', async () => {
  const {controller, server, local, offline} = fixture();
  local('global', '37');
  await controller.enable('global');
  offline(true);
  await controller.remove('global');
  assert.equal(controller.view('global').deletePending, true);
  assert.equal(controller.view('global').enabled, false);
  const calls = server.requests.length;
  offline(false);
  await controller.run('global');
  assert.equal(server.requests.length, calls);
  await controller.remove('global');
  assert.equal(controller.view('global').status, 'deleted');
});
