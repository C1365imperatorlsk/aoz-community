// Access to the DOM and authorization of operations are separate. A lease is
// only permission to display the last snapshot. Every write goes to the server.
const PERIOD = 4000, LEASE = 8500, READ_TIMEOUT = 12000;
const terminal = new Set([401, 403, 404]);
const isInvite = action => action === 'issue_officer' || action === 'issue_leader';
const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);
const delayFor = value => {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  return Math.max(0, Date.parse(value) - Date.now()) || 0;
};
async function fingerprint(input) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return new Uint8Array(digest).join('.');
}
function membership(data, full, room) {
  if (!isObject(data) || typeof data.access_version !== 'string' || !data.access_version ||
      !Number.isSafeInteger(data.data_revision) || data.data_revision < 0) return null;
  if (full) {
    if (data.admin != null && (!Array.isArray(data.admin) || typeof data.paused !== 'boolean' ||
        data.admin.some(r => !r?.id || !Array.isArray(r.invites)))) return null;
    room = data.room || null;
  } else if (typeof data.admin !== 'boolean' || typeof data.paused !== 'boolean') return null;
  if (!room && (!data.admin || data.role || data.seat)) return null;
  let seat = data.seat;
  if (room) {
    if (typeof room !== 'string' || !['R4', 'R5'].includes(data.role) || data.paused) return null;
    if (full) {
      if (!Array.isArray(data.people) || !Array.isArray(data.events) || !Array.isArray(data.invites) ||
          !Array.isArray(data.log) || typeof data.title !== 'string' ||
          data.people.some(p => !p?.seat || !['R4', 'R5'].includes(p.role)) ||
          data.events.some(e => !e?.id || !isObject(e.replies) || !isObject(e.roster) ||
            !Array.isArray(e.moves) || !Array.isArray(e.history))) return null;
      const me = data.people.filter(p => p.me);
      if (me.length !== 1 || me[0].role !== data.role) return null;
      seat = me[0].seat;
    }
    if (!seat || typeof seat !== 'string') return null;
  }
  return { room, role: data.role || null, seat: seat || null, admin: !!data.admin, version: data.access_version };
}

export function cabinetSession({ request, credential, change, clearProbe = () => {},
  now = () => performance.now(), later = setTimeout, cancel = clearTimeout, random = Math.random,
  identify = fingerprint }) {
  let phase = 'closed', message = '', view = null, grant = null, identity = '', tag = '';
  let generation = 0, suspended = false, lease = 0, sessionEnd = Infinity;
  let next, expiry, retryAt = 0, failures = 0, full = false, due = 0, syncing = false;
  let reading = null, readingFull = false, writing = null, pending = null, notice = '', issued = null;
  const active = () => !suspended && phase !== 'closed' && phase !== 'denied';
  const operation = () => writing ? 'pending' : pending ? 'uncertain' : syncing ? 'pending' : 'idle';
  function tell(event = '') {
    change({ phase, message, view, operation: operation(), event, issued });
  }
  function abortRead() {
    const current = reading;
    reading = null;
    readingFull = false;
    current?.abort();
  }
  function invalidate() {
    generation++;
    cancel(next);
    cancel(expiry);
    abortRead();
    writing?.abort();
    writing = null;
    identity = '';
    view = issued = null;
    lease = 0;
    clearProbe();
  }
  function end(reason = '', closed = false) {
    invalidate();
    suspended = false;
    phase = closed ? 'closed' : 'denied';
    message = reason;
    grant = pending = null;
    tag = notice = '';
    sessionEnd = Infinity;
    full = syncing = false;
    failures = 0;
    tell('purge');
  }
  function hide() {
    if (!active()) return;
    if (issued) notice = 'lostCode';
    view = issued = null;
    lease = 0;
    full = true;
    phase = 'reconnecting';
    message = pending ? 'checkingSave' : 'reconnecting';
    tell('hidden');
  }
  function current() {
    if (!active()) return false;
    if (!identity || identity !== credential()) {
      end();
      return false;
    }
    if (now() >= sessionEnd) {
      end('expiredSession');
      return false;
    }
    if (view && now() >= lease) hide();
    return true;
  }
  // Also notice account switches without relying on a Telegram-specific event.
  function guard() {
    cancel(expiry);
    if (!current()) return;
    const until = view ? lease : sessionEnd;
    expiry = later(guard, Math.max(1, Math.min(500, until - now())));
  }
  function arm(at = due) {
    cancel(next);
    if (!active() || reading || !identity) return;
    due = at;
    const wait = Math.max(due, retryAt) - now();
    next = later(poll, Math.max(0, Math.min(2147483647, wait)));
  }
  function reconnect(error, failedWrite) {
    const delay = Math.min(15000, 1000 * 2 ** Math.min(failures++, 4));
    retryAt = Math.max(retryAt, now() + (error.retry || 0));
    due = now() + Math.min(15000, delay + Math.floor(random() * 200));
    if (error.reason === 'controlMissing') hide();
    if (!view) phase = 'reconnecting';
    message = pending && (!writing || failedWrite) ? 'checkingSave' : error.reason || 'reconnecting';
    tell();
  }
  async function send(action, data, controller, operation_id) {
    const timeout = later(() => controller.abort(), operation_id ? 10000 : READ_TIMEOUT);
    // Some WebViews or adapters can outlive abort, even while decoding a body.
    // Retire that request independently and never apply the late result.
    let stop;
    const aborted = new Promise((_, reject) => {
      stop = () => reject(new Error());
      controller.signal.addEventListener('abort', stop, { once: true });
    });
    try {
      return await Promise.race([decode(), aborted]);
    } finally {
      cancel(timeout);
      controller.signal.removeEventListener('abort', stop);
    }
    async function decode() {
      const response = await request({ initData: identity, action, data,
        ...(operation_id ? { operation_id } : {}) }, controller.signal, grant);
      if (controller.signal.aborted) throw Error();
      if (!response.ok) {
        const error = Object.assign(new Error(), {
          status: response.status, retry: delayFor(response.headers?.get('Retry-After')),
        });
        if (response.status === 503 || (action === 'flag' && response.status === 400)) {
          const info = await response.json().catch(() => null);
          if (info?.error === 'pilot_control_missing') error.reason = 'controlMissing';
          if (['flagType', 'flagSize', 'flagDecode'].includes(info?.error)) error.reason = info.error;
        }
        throw error;
      }
      const result = await response.json();
      if (controller.signal.aborted || result?.ok !== true || !isObject(result.data) ||
          !Number.isSafeInteger(result.session_ms) || result.session_ms < 0) throw Error();
      return result;
    }
  }
  function cap(sent, result) {
    sessionEnd = Math.min(sessionEnd, sent + result.session_ms);
    return current();
  }
  function settle(result, recovered) {
    const previous = pending;
    pending = null;
    if (!result.data.committed && recovered) {
      notice = 'unknownSave';
    } else {
      if (result.data.pending) return end('wait');
      notice = recovered ? 'savedChange' : '';
      if (isInvite(previous.action)) {
        if (result.code && result.data.id && view && !recovered) {
          issued = { id: result.data.id, code: result.code, expires: result.data.expires };
        } else notice = 'lostCode';
      }
      if (previous.action === 'pause' || (previous.action === 'close_room' && previous.own)) {
        grant = null;
        hide();
        tell('purge');
      }
      tell({ saved: previous.action, event: previous.event });
    }
    // Disable actions until an authoritative snapshot replaces the pre-write UI.
    syncing = full = true;
    due = now();
    message = notice;
  }
  function fail(error, action) {
    if (terminal.has(error.status)) {
      if (error.status === 403 && action === 'redeem') return end('invalid');
      return end(error.status === 401 ? 'expiredSession' : grant ? 'deniedAccess' : '');
    }
    if (action && [400, 409].includes(error.status)) {
      pending = null;
      message = error.reason || (action === 'redeem' ? 'invalid' : 'check');
      if (action === 'redeem') return end(message);
      if (error.status === 409) {
        full = syncing = true;
        notice = message;
        due = now();
      }
      tell();
      return;
    }
    reconnect(error, !!action);
  }
  async function poll() {
    if (reading || !current()) return;
    if (now() < retryAt) return arm();
    // Verify independently while a form is busy. A change to our own grant
    // is serialized with the new open in the write's finally block.
    if (writing && (!view || changesGrant())) return;
    const action = writing ? 'verify' : pending ? 'operation_status' : full || !view ? 'open' : 'verify';
    const data = action === 'operation_status' ? { operation_id: pending.id } :
      action === 'verify' && grant.room ? { room: grant.room } : {};
    const controller = reading = new AbortController();
    const sent = now();
    readingFull = action === 'open';
    if (readingFull) full = false;
    try {
      const result = await send(action, data, controller);
      if (reading !== controller || !cap(sent, result)) return;
      if (action === 'operation_status') {
        if (typeof result.data.committed !== 'boolean') throw Error();
        if (!result.data.committed && pending.checks < 2) {
          // A status read may have overtaken the write on the network.
          due = now() + 1000 * ++pending.checks;
          return;
        }
        return settle(result, true);
      }
      const snapshot = action === 'open';
      const binding = membership(result.data, snapshot, grant?.room);
      if (!binding) throw Error();
      const until = Math.min(sent + LEASE, sessionEnd);
      if (now() >= until) throw Error();
      if (grant && JSON.stringify(binding) !== JSON.stringify(grant)) return end('deniedAccess');
      if (!snapshot && !view) {
        full = true;
        due = now();
        return;
      }
      grant = binding;
      lease = until;
      phase = 'authorized';
      if (snapshot) {
        view = result.data;
        if (issued) {
          const matches = pass => pass.id === issued.id && pass.status === 'issued';
          if (!view.invites?.some(matches) && !view.admin?.some(r => r.invites.some(matches))) issued = null;
        }
        syncing = full = false;
        message = notice;
        notice = '';
      } else {
        if (view.data_revision !== result.data.data_revision || !!view.paused !== !!result.data.paused) full = true;
        if (message === 'reconnecting') message = '';
      }
      failures = 0;
      due = full && !writing ? now() : sent + PERIOD;
      guard();
      tell(snapshot ? 'snapshot' : '');
    } catch (error) {
      if (reading !== controller || !current()) return;
      if (action === 'open') full = true;
      fail(error);
    } finally {
      if (reading === controller) {
        reading = null;
        readingFull = false;
        arm();
      }
    }
  }
  const changesGrant = () => pending?.action === 'pause' ||
    (pending?.action === 'close_room' && pending.own) || pending?.action === 'redeem';
  async function write(action, data) {
    if (writing || pending || syncing) return;
    if (now() < retryAt) {
      message = 'reconnecting';
      tell();
      return;
    }
    if (action === 'redeem') {
      if (phase !== 'denied' || !credential()) return;
      if (!(await begin()) || !current()) return;
    } else if (!current() || !view) return;
    const own = !!grant?.seat && data.room === grant.room;
    const id = crypto.randomUUID();
    const controller = writing = new AbortController();
    pending = { id, action, event: data.event, own, checks: 0 };
    issued = null;
    message = notice = '';
    if (changesGrant() || full || readingFull) {
      cancel(next);
      abortRead();
    }
    tell();
    const sent = now();
    try {
      const fields = own ? { ...data, expected_seat: grant.seat } : data;
      const result = await send(action, fields, controller, id);
      if (writing !== controller || !cap(sent, result)) return;
      abortRead();
      settle(result, false);
    } catch (error) {
      if (writing === controller && current()) {
        // A terminal/uncertain result supersedes an earlier probe, even
        // when a transport ignores AbortSignal and delivers it later.
        if (![400, 409].includes(error.status)) abortRead();
        fail(error, action);
      }
    } finally {
      if (writing === controller) {
        writing = null;
        tell();
        arm();
      }
    }
  }
  async function begin() {
    const id = generation;
    identity = credential();
    if (!identity) return end();
    phase = 'loading';
    message = pending ? 'checkingSave' : 'loading';
    tell();
    guard();
    let digest;
    try { digest = await identify(identity); }
    catch { if (id === generation) end('failed'); return false; }
    if (id !== generation || !current()) return false;
    if (tag && tag !== digest) return end();
    tag = digest;
    return true;
  }
  async function open() {
    end('', true);
    if (await begin() && current()) {
      full = true;
      arm(now());
    }
  }
  function suspend() {
    if (suspended || !active()) return;
    if (issued) notice = 'lostCode';
    suspended = true;
    invalidate();
    phase = 'reconnecting';
    message = pending ? 'checkingSave' : 'reconnecting';
    tell('hidden');
  }
  async function resume() {
    if (!suspended) {
      if (active()) current();
      return;
    }
    suspended = false;
    if (await begin() && current()) {
      full = true;
      arm(now());
    }
  }
  function refresh() {
    if (phase === 'denied') return open();
    if (!current() || writing || pending || reading || !tag) return;
    full = true;
    arm(now());
  }
  return {
    open, write, refresh, suspend, resume, close: () => end('', true),
    mayShow: () => current() && !!view, dismissCode: () => { issued = null; },
  };
}
