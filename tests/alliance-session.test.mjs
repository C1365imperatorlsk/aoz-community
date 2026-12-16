import test from 'node:test';
import assert from 'node:assert/strict';
import { cabinetSession } from '../data/alliance-session.js';

const SESSION_MS = 1_800_000;

function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function clock() {
  let time = 0, sequence = 0;
  const tasks = new Map();
  const flush = () => new Promise(resolve => setImmediate(resolve));
  return {
    now: () => time,
    later(fn, delay = 0) {
      const id = ++sequence;
      tasks.set(id, { at: time + Math.max(0, delay), fn });
      return id;
    },
    cancel: id => tasks.delete(id),
    flush,
    async advance(milliseconds) {
      const target = time + milliseconds;
      await flush();
      let count = 0;
      for (;;) {
        const next = [...tasks].filter(([, task]) => task.at <= target)
          .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) break;
        assert.ok(++count < 100_000, 'Timer callbacks must make progress');
        time = next[1].at;
        tasks.delete(next[0]);
        next[1].fn();
        await flush();
      }
      time = target;
      await flush();
    },
  };
}

function snapshot(overrides = {}) {
  return {
    room: 'room-one', role: 'R4', title: 'Test alliance', tag: 'TA',
    access_version: 'access-one', data_revision: 1, admin: null, paused: false,
    people: [{ seat: 'seat-one', me: true, role: 'R4', label: 'Test member' }],
    events: [], invites: [], log: [], pin: 'Current notice', tasks: '', flag: null,
    ...overrides,
  };
}

function harness(t, options = {}) {
  const time = clock(), calls = [], states = [];
  let identity = 'test-credential-one';
  const success = (data, remaining = SESSION_MS - time.now()) => new Response(
    JSON.stringify({ ok: true, data, session_ms: Math.max(0, remaining) }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
  const failure = (status, body = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  const h = {
    time, calls, states, success, failure,
    get state() { return states.at(-1); },
    set identity(value) { identity = value; },
    respond(payload) {
      if (payload.action === 'verify') return success({
        role: 'R4', seat: 'seat-one', admin: false, paused: false,
        access_version: 'access-one', data_revision: 1,
      });
      return success(payload.action === 'open' ? snapshot() : {});
    },
  };
  h.session = cabinetSession({
    request: (payload, signal, grant) => {
      calls.push({ payload: structuredClone(payload), signal, grant: structuredClone(grant), at: time.now() });
      return h.respond(payload, signal, grant);
    },
    credential: () => identity,
    change: state => states.push(structuredClone(state)),
    now: time.now, later: time.later, cancel: time.cancel, random: () => 0,
    identify: options.identify || (async value => value),
  });
  h.open = async () => { await h.session.open(); await time.advance(0); };
  t.after(() => h.session.close());
  return h;
}

test('an open cabinet stays readable for ten idle minutes without further requests', async t => {
  const h = harness(t);
  await h.open();
  assert.equal(h.state.phase, 'authorized');
  await h.time.advance(600_000);
  assert.equal(h.calls.length, 1, 'Idle viewing must not invoke the server');
  assert.equal(h.calls[0].payload.action, 'open');
  assert.equal(h.session.mayShow(), true);
  assert.equal(h.state.view.pin, 'Current notice');
});

test('an unavailable server does not trigger requests while the user is idle', async t => {
  const h = harness(t);
  h.respond = () => h.failure(503);
  await h.open();
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 1, 'A failed read waits for an explicit recovery event');
  assert.equal(h.session.mayShow(), false);
  assert.notEqual(h.state.phase, 'denied', 'A network failure is not a membership rejection');
});

test('Retry-After blocks early manual refresh without scheduling an automatic request', async t => {
  const h = harness(t);
  const normal = h.respond;
  h.respond = () => h.failure(429, {}, { 'Retry-After': '20' });
  await h.open();
  h.respond = normal;
  h.session.refresh();
  await h.time.advance(19_000);
  assert.equal(h.calls.length, 1);
  await h.time.advance(2_000);
  assert.equal(h.calls.length, 1, 'The end of a rate limit is not a user action');
  h.session.refresh();
  await h.time.advance(0);
  assert.equal(h.calls.length, 2);
  assert.equal(h.state.phase, 'authorized');
});

test('a slow successful open remains usable without an eight-second display deadline', async t => {
  const h = harness(t), pending = deferred();
  h.respond = () => pending.promise;
  await h.open();
  await h.time.advance(9_000);
  assert.equal(h.calls.length, 1);
  pending.resolve(h.success(snapshot()));
  await h.time.flush();
  assert.equal(h.state.phase, 'authorized');
  assert.equal(h.session.mayShow(), true);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 1);
  assert.equal(h.session.mayShow(), true);
});

test('a timed-out open aborts its request and waits for manual retry', async t => {
  const h = harness(t), pending = deferred();
  const normal = h.respond;
  h.respond = () => pending.promise;
  await h.open();
  await h.time.advance(12_000);
  assert.equal(h.calls[0].signal.aborted, true);
  assert.equal(h.session.mayShow(), false);
  assert.notEqual(h.state.phase, 'denied');
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 1);
  h.respond = normal;
  h.session.refresh();
  await h.time.advance(0);
  assert.equal(h.calls.length, 2);
  assert.equal(h.state.phase, 'authorized');
  pending.resolve(h.success(snapshot({ pin: 'Obsolete response' })));
  await h.time.flush();
  assert.equal(h.state.view.pin, 'Current notice');
});

test('repeated manual refreshes share one in-flight read', async t => {
  const h = harness(t), pending = deferred();
  await h.open();
  h.respond = () => pending.promise;
  h.session.refresh();
  h.session.refresh();
  h.session.refresh();
  await h.time.advance(0);
  assert.equal(h.calls.length, 2);
  assert.equal(h.state.operation, 'pending');
  h.session.refresh();
  await h.time.advance(0);
  assert.equal(h.calls.length, 2);
  pending.resolve(h.success(snapshot({ data_revision: 2, pin: 'Updated notice' })));
  await h.time.flush();
  assert.equal(h.state.view.pin, 'Updated notice');
  assert.equal(h.state.operation, 'idle');
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
});

test('simultaneous return events wait for one identity check and one fresh read', async t => {
  const pending = deferred();
  let identifications = 0;
  const h = harness(t, { identify: value => ++identifications === 1 ? Promise.resolve(value) : pending.promise });
  await h.open();
  h.session.suspend();
  assert.equal(h.session.mayShow(), false);
  assert.equal(h.state.view, null);
  const returns = [h.session.resume(), h.session.resume(), h.session.resume()];
  await h.time.advance(0);
  assert.equal(identifications, 2);
  assert.equal(h.calls.length, 1);
  pending.resolve('test-credential-one');
  await Promise.all(returns);
  await h.time.advance(0);
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].payload.action, 'open');
  assert.equal(h.session.mayShow(), true);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
});

test('a slow write is sent once and followed by one authoritative snapshot', async t => {
  const h = harness(t), pending = deferred();
  await h.open();
  h.respond = payload => payload.action === 'board' ? pending.promise : h.success(
    snapshot({ data_revision: 2, pin: 'Saved notice' }),
  );
  const write = h.session.write('board', { room: 'room-one', pin: 'Saved notice', expected_revision: 1 });
  await h.time.advance(9_000);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board']);
  assert.equal(h.state.operation, 'pending');
  assert.equal(h.session.mayShow(), true);
  assert.equal(h.calls[1].payload.data.expected_seat, 'seat-one');
  assert.match(h.calls[1].payload.operation_id, /^[\da-f-]{36}$/i);
  pending.resolve(h.success({}));
  await write;
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'open']);
  assert.equal(h.state.view.pin, 'Saved notice');
  assert.equal(h.state.operation, 'idle');
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 3);
});

test('a lost write response is checked on demand without repeating the mutation', async t => {
  const h = harness(t), pending = deferred();
  await h.open();
  h.respond = payload => payload.action === 'new_event' ? pending.promise
    : payload.action === 'operation_status' ? h.success({ committed: true, result: {} })
      : h.success(snapshot({ data_revision: 2 }));
  const write = h.session.write('new_event', { room: 'room-one', title: 'Test event', expected_revision: 1 });
  await h.time.advance(10_000);
  await write;
  assert.equal(h.calls[1].signal.aborted, true);
  assert.equal(h.state.operation, 'uncertain');
  await h.time.advance(60_000);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'new_event']);
  h.session.refresh();
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'new_event', 'operation_status', 'open']);
  assert.equal(h.calls[2].payload.data.operation_id, h.calls[1].payload.operation_id);
  assert.equal(h.state.operation, 'idle');
  assert.equal(h.state.message, 'savedChange');
  pending.resolve(h.success({}));
  await h.time.flush();
  assert.equal(h.calls.length, 4, 'A late write response cannot cause another refresh or write');
});

test('unknown operation status uses a bounded check sequence and leaves the draft unsaved', async t => {
  const h = harness(t);
  await h.open();
  h.respond = payload => {
    if (payload.action === 'new_event') throw Error('Response lost');
    return h.success(payload.action === 'operation_status' ? { committed: false } : snapshot());
  };
  await h.session.write('new_event', { room: 'room-one', title: 'Test event', expected_revision: 1 });
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
  h.session.refresh();
  await h.time.advance(3_000);
  assert.deepEqual(h.calls.map(c => c.payload.action), [
    'open', 'new_event', 'operation_status', 'operation_status', 'operation_status', 'open',
  ]);
  assert.equal(h.state.message, 'unknownSave');
  assert.equal(h.state.operation, 'idle');
  assert.equal(h.states.some(s => s.event?.saved === 'new_event'), false);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 6);
});

test('a revision conflict refreshes the snapshot once without announcing a successful save', async t => {
  const h = harness(t);
  await h.open();
  h.respond = payload => payload.action === 'board' ? h.failure(409)
    : h.success(snapshot({ data_revision: 2, pin: 'Another member edited this' }));
  await h.session.write('board', { room: 'room-one', pin: 'My draft', expected_revision: 1 });
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'open']);
  assert.equal(h.state.view.pin, 'Another member edited this');
  assert.equal(h.state.message, 'check');
  assert.equal(h.states.some(s => s.event?.saved === 'board'), false);
  assert.equal(h.state.operation, 'idle');
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 3);
});

for (const status of [401, 403, 404]) {
  test(`a ${status} response clears protected state and stops requests`, async t => {
    const h = harness(t);
    await h.open();
    h.respond = () => h.failure(status);
    h.session.refresh();
    await h.time.advance(0);
    assert.equal(h.state.phase, 'denied');
    assert.equal(h.state.message, status === 401 ? 'expiredSession' : 'deniedAccess');
    assert.equal(h.state.view, null);
    assert.equal(h.state.event, 'purge');
    assert.equal(h.session.mayShow(), false);
    await h.time.advance(60_000);
    assert.equal(h.calls.length, 2);
  });
}

test('a revoked member cannot retain the displayed snapshot after a denied write', async t => {
  const h = harness(t);
  await h.open();
  h.respond = () => h.failure(403);
  await h.session.write('board', { room: 'room-one', pin: 'Attempted change', expected_revision: 1 });
  assert.equal(h.state.phase, 'denied');
  assert.equal(h.state.view, null);
  assert.equal(h.state.operation, 'idle');
  assert.equal(h.states.some(s => s.event?.saved === 'board'), false);
  await h.time.advance(60_000);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board']);
});

test('a validation error leaves the draft available without retrying the write', async t => {
  const h = harness(t);
  await h.open();
  h.respond = () => h.failure(400, { error: 'flagType' });
  await h.session.write('flag', { room: 'room-one', file: 'invalid-image' });
  assert.equal(h.state.message, 'flagType');
  assert.equal(h.state.operation, 'idle');
  assert.equal(h.session.mayShow(), true);
  assert.equal(h.states.some(s => s.event?.saved === 'flag'), false);
  await h.time.advance(60_000);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'flag']);
});

test('a failed post-save snapshot can be recovered manually without repeating the save', async t => {
  const h = harness(t);
  await h.open();
  h.respond = payload => payload.action === 'board' ? h.success({}) : h.failure(503);
  await h.session.write('board', { room: 'room-one', pin: 'Saved notice', expected_revision: 1 });
  await h.time.advance(0);
  assert.equal(h.state.operation, 'uncertain');
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'open']);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 3);
  h.respond = () => h.success(snapshot({ data_revision: 2, pin: 'Saved notice' }));
  h.session.refresh();
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'open', 'open']);
  assert.equal(h.state.operation, 'idle');
  assert.equal(h.state.view.pin, 'Saved notice');
});

test('a failed operation-status read pauses recovery until the next explicit refresh', async t => {
  const h = harness(t);
  await h.open();
  h.respond = payload => {
    if (payload.action === 'board') throw Error('Lost response');
    return h.failure(503);
  };
  await h.session.write('board', { room: 'room-one', pin: 'A draft', expected_revision: 1 });
  h.session.refresh();
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'operation_status']);
  assert.equal(h.state.operation, 'uncertain');
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 3);
  h.respond = payload => h.success(payload.action === 'operation_status'
    ? { committed: true } : snapshot({ data_revision: 2, pin: 'A draft' }));
  h.session.refresh();
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'operation_status', 'operation_status', 'open']);
  assert.equal(h.state.operation, 'idle');
  assert.equal(h.state.view.pin, 'A draft');
});

for (const lateStatus of [200, 403]) {
  test(`an old ${lateStatus} response cannot affect a new cabinet session`, async t => {
    const h = harness(t), oldRead = deferred();
    const normal = h.respond;
    h.respond = () => oldRead.promise;
    await h.open();
    h.session.close();
    assert.equal(h.calls[0].signal.aborted, true);
    assert.equal(h.state.view, null);
    h.respond = normal;
    await h.open();
    oldRead.resolve(lateStatus === 200 ? h.success(snapshot({ pin: 'Old session data' })) : h.failure(lateStatus));
    await h.time.flush();
    assert.equal(h.state.phase, 'authorized');
    assert.equal(h.state.view.pin, 'Current notice');
    assert.equal(h.calls.length, 2);
  });
}

test('suspension hides data, aborts a read and discards its late result', async t => {
  const h = harness(t), pending = deferred();
  const normal = h.respond;
  await h.open();
  h.respond = () => pending.promise;
  h.session.refresh();
  await h.time.advance(0);
  h.session.suspend();
  assert.equal(h.calls[1].signal.aborted, true);
  assert.equal(h.state.view, null);
  assert.equal(h.session.mayShow(), false);
  pending.resolve(h.success(snapshot({ pin: 'Obsolete background data' })));
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
  assert.equal(h.state.view, null);
  h.respond = normal;
  await h.session.resume();
  await h.time.advance(0);
  assert.equal(h.calls.length, 3);
  assert.equal(h.state.view.pin, 'Current notice');
});

for (const identity of ['', 'test-credential-two']) {
  test(`a ${identity ? 'changed account' : 'guest switch'} invalidates an in-flight open`, async t => {
    const h = harness(t), pending = deferred();
    h.respond = () => pending.promise;
    await h.open();
    h.identity = identity;
    pending.resolve(h.success(snapshot()));
    await h.time.flush();
    assert.equal(h.session.mayShow(), false);
    assert.equal(h.state.phase, 'denied');
    assert.equal(h.state.view, null);
    assert.equal(h.states.some(s => s.phase === 'authorized'), false);
    await h.time.advance(60_000);
    assert.equal(h.calls.length, 1);
  });
}

test('an account change also clears an idle snapshot without calling the server', async t => {
  const h = harness(t);
  await h.open();
  h.identity = 'test-credential-two';
  await h.time.advance(1_000);
  assert.equal(h.state.view, null);
  assert.equal(h.state.phase, 'denied');
  assert.equal(h.calls.length, 1);
});

for (const [name, replacement] of [
  ['role', { role: 'R5', people: [{ seat: 'seat-one', me: true, role: 'R5', label: 'Test member' }] }],
  ['membership', { people: [{ seat: 'seat-two', me: true, role: 'R4', label: 'Test member' }] }],
  ['room', { room: 'room-two' }],
  ['access version', { access_version: 'access-two' }],
]) {
  test(`a changed ${name} cannot reuse the previous session grant`, async t => {
    const h = harness(t);
    await h.open();
    h.respond = () => h.success(snapshot(replacement));
    h.session.refresh();
    await h.time.advance(0);
    assert.equal(h.state.phase, 'denied');
    assert.equal(h.state.message, 'deniedAccess');
    assert.equal(h.state.view, null);
    assert.equal(h.state.event, 'purge');
  });
}

test('a refresh cannot extend the original authenticated session expiry', async t => {
  const h = harness(t);
  await h.open();
  await h.time.advance(600_000);
  h.respond = () => h.success(snapshot(), SESSION_MS);
  h.session.refresh();
  await h.time.advance(0);
  assert.equal(h.calls.length, 2);
  await h.time.advance(1_200_000);
  assert.equal(h.state.phase, 'denied');
  assert.equal(h.state.message, 'expiredSession');
  assert.equal(h.state.view, null);
  assert.equal(h.session.mayShow(), false);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
});

test('a missing control record hides protected data without declaring a member revoked', async t => {
  const h = harness(t);
  await h.open();
  h.respond = () => h.failure(503, { error: 'pilot_control_missing' });
  h.session.refresh();
  await h.time.advance(0);
  assert.equal(h.state.view, null);
  assert.equal(h.session.mayShow(), false);
  assert.equal(h.state.message, 'controlMissing');
  assert.notEqual(h.state.phase, 'denied');
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
});

test('a malformed snapshot never becomes visible and is not retried indefinitely', async t => {
  const h = harness(t);
  h.respond = () => h.success(snapshot({ people: [] }));
  await h.open();
  assert.equal(h.session.mayShow(), false);
  assert.equal(h.states.some(s => s.phase === 'authorized'), false);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 1);
});

test('a pilot owner can keep the paused management view open without periodic requests', async t => {
  const h = harness(t);
  h.respond = () => h.success({
    room: null, role: null, seat: null, access_version: 'owner-access', data_revision: 1,
    admin: [{ id: 'room-one', invites: [], closed: true }], paused: true,
  });
  await h.open();
  assert.equal(h.state.phase, 'authorized');
  assert.equal(h.session.mayShow(), true);
  await h.time.advance(600_000);
  assert.equal(h.calls.length, 1);
  assert.equal(h.state.view.paused, true);
});

test('closing during asynchronous identity validation prevents the queued open', async t => {
  const identity = deferred();
  const h = harness(t, { identify: () => identity.promise });
  const opening = h.session.open();
  await h.time.advance(0);
  assert.equal(h.calls.length, 0);
  h.session.close();
  identity.resolve('test-credential-one');
  await opening;
  await h.time.advance(60_000);
  assert.equal(h.state.phase, 'closed');
  assert.equal(h.state.view, null);
  assert.equal(h.calls.length, 0);
});

test('a mutation cannot start while the authoritative snapshot is being refreshed', async t => {
  const h = harness(t), read = deferred();
  await h.open();
  h.respond = () => read.promise;
  h.session.refresh();
  await h.time.advance(0);
  await h.session.write('board', { room: 'room-one', pin: 'Stale draft', expected_revision: 1 });
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'open']);
  read.resolve(h.success(snapshot({ data_revision: 2, pin: 'New snapshot' })));
  await h.time.flush();
  assert.equal(h.state.view.pin, 'New snapshot');
  assert.equal(h.states.some(s => s.event?.saved === 'board'), false);
});

test('suspending a write preserves its receipt and checks it once on return', async t => {
  const h = harness(t), mutation = deferred();
  await h.open();
  h.respond = payload => payload.action === 'board' ? mutation.promise
    : h.success(payload.action === 'operation_status' ? { committed: true }
      : snapshot({ data_revision: 2, pin: 'Saved before suspension' }));
  const writing = h.session.write('board', { room: 'room-one', pin: 'Saved before suspension', expected_revision: 1 });
  await h.time.advance(1_000);
  h.session.suspend();
  await writing;
  assert.equal(h.calls[1].signal.aborted, true);
  assert.equal(h.state.view, null);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
  await Promise.all([h.session.resume(), h.session.resume()]);
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'board', 'operation_status', 'open']);
  assert.equal(h.calls[2].payload.data.operation_id, h.calls[1].payload.operation_id);
  assert.equal(h.state.view.pin, 'Saved before suspension');
  mutation.resolve(h.success({}));
  await h.time.flush();
  assert.equal(h.calls.length, 4);
  assert.equal(h.state.operation, 'idle');
});

test('an unresolved mutation blocks a second write until its outcome is checked', async t => {
  const h = harness(t);
  await h.open();
  h.respond = () => { throw Error('Response lost'); };
  await h.session.write('new_event', { room: 'room-one', title: 'One event', expected_revision: 1 });
  await h.session.write('new_event', { room: 'room-one', title: 'Duplicate event', expected_revision: 1 });
  await h.time.advance(60_000);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'new_event']);
  assert.equal(h.state.operation, 'uncertain');
  assert.equal(h.calls[1].payload.data.title, 'One event');
});

test('a write replaces a queued refresh even when the server rejects its input', async t => {
  const h = harness(t);
  await h.open();
  h.respond = () => h.failure(400, { error: 'flagType' });
  h.session.refresh();
  await h.session.write('flag', { room: 'room-one', file: 'invalid-image' });
  await h.time.advance(0);
  assert.deepEqual(h.calls.map(c => c.payload.action), ['open', 'flag']);
  assert.equal(h.state.message, 'flagType');
  assert.equal(h.session.mayShow(), true);
  await h.time.advance(60_000);
  assert.equal(h.calls.length, 2);
});
