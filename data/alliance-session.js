// A snapshot stays local until an explicit refresh, suspension or session end.
// Every server operation still authorizes the current user independently.
const READ_TIMEOUT = 12000;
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
function membership(data) {
  if (!isObject(data) || typeof data.access_version !== 'string' || !data.access_version ||
      !Number.isSafeInteger(data.data_revision) || data.data_revision < 0) return null;
  if (data.admin != null && (!Array.isArray(data.admin) || typeof data.paused !== 'boolean' ||
      data.admin.some(r => !r?.id || !Array.isArray(r.invites)))) return null;
  const room = data.room || null;
  if (!room && (!data.admin || data.role || data.seat)) return null;
  let seat = data.seat;
  if (room) {
    if (typeof room !== 'string' || !['R4', 'R5'].includes(data.role) || data.paused) return null;
    if (!Array.isArray(data.people) || !Array.isArray(data.events) || !Array.isArray(data.invites) ||
        !Array.isArray(data.log) || typeof data.title !== 'string' ||
        data.people.some(p => !p?.seat || !['R4', 'R5'].includes(p.role)) ||
        data.events.some(e => !e?.id || !isObject(e.replies) || !isObject(e.roster) ||
          !Array.isArray(e.moves) || !Array.isArray(e.history))) return null;
    const me = data.people.filter(p => p.me);
    if (me.length !== 1 || me[0].role !== data.role) return null;
    seat = me[0].seat;
    if (!seat || typeof seat !== 'string') return null;
  }
  return { room, role: data.role || null, seat: seat || null, admin: !!data.admin, version: data.access_version };
}

export function cabinetSession({ request, credential, change, clearProbe = () => {},
  now = () => performance.now(), later = setTimeout, cancel = clearTimeout,
  identify = fingerprint }) {
  let phase = 'closed', message = '', view = null, grant = null, identity = '', tag = '';
  let generation = 0, suspended = false, starting = false, sessionEnd = Infinity;
  let next, expiry, retryAt = 0, due = Infinity, syncing = false;
  let reading = null, writing = null, pending = null, notice = '', issued = null;
  const active = () => !suspended && phase !== 'closed' && phase !== 'denied';
  const operation = () => writing || reading || starting ? 'pending' : pending || syncing ? 'uncertain' : 'idle';
  function tell(event = '') {
    change({ phase, message, view, operation: operation(), event, issued });
  }
  function abortRead() {
    const current = reading;
    reading = null;
    current?.abort();
  }
  function invalidate() {
    generation++;
    cancel(next);
    cancel(expiry);
    abortRead();
    writing?.abort();
    writing = null;
    starting = false;
    identity = '';
    view = issued = null;
    due = Infinity;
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
    syncing = false;
    tell('purge');
  }
  function hide() {
    if (!active()) return;
    if (issued) notice = 'lostCode';
    view = issued = null;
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
    return true;
  }
  // Also notice account switches without relying on a Telegram-specific event.
  function guard() {
    cancel(expiry);
    if (!current()) return;
    // This guard is entirely local: it never refreshes data or calls the API.
    expiry = later(guard, Math.max(1, Math.min(500, sessionEnd - now())));
  }
  function arm(at = due) {
    cancel(next);
    if (!active() || reading || starting || !identity || !Number.isFinite(at)) return;
    due = at;
    next = later(readState, Math.max(0, Math.min(2147483647, due - now())));
  }
  function reconnect(error) {
    retryAt = Math.max(retryAt, now() + (error.retry || 0));
    // A failed request waits for refresh or a lifecycle event. In particular,
    // neither a network outage nor Retry-After starts an idle retry loop.
    due = Infinity;
    hide();
    message = error.reason || (pending ? 'unknownSave' : 'failed');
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
    syncing = true;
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
        syncing = true;
        notice = message;
        due = now();
      }
      tell();
      return;
    }
    reconnect(error);
  }
  async function readState() {
    if (reading || !current()) return;
    due = Infinity;
    if (now() < retryAt) return reconnect({});
    if (writing || starting) return;
    const action = pending ? 'operation_status' : 'open';
    const data = pending ? { operation_id: pending.id } : {};
    const controller = reading = new AbortController();
    const sent = now();
    message = pending ? 'checkingSave' : notice;
    tell();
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
      const binding = membership(result.data);
      if (!binding) throw Error();
      if (grant && JSON.stringify(binding) !== JSON.stringify(grant)) return end('deniedAccess');
      grant = binding;
      phase = 'authorized';
      view = result.data;
      if (issued) {
        const matches = pass => pass.id === issued.id && pass.status === 'issued';
        if (!view.invites?.some(matches) && !view.admin?.some(r => r.invites.some(matches))) issued = null;
      }
      syncing = false;
      message = notice;
      notice = '';
      guard();
      tell('snapshot');
    } catch (error) {
      if (reading !== controller || !current()) return;
      fail(error);
    } finally {
      if (reading === controller) {
        reading = null;
        tell();
        arm();
      }
    }
  }
  async function write(action, data) {
    if (writing || pending || syncing || reading || starting) return;
    if (now() < retryAt) {
      message = 'failed';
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
    // The write replaces any queued refresh; its result decides whether a
    // fresh snapshot or an explicit operation-status check is needed next.
    cancel(next);
    due = Infinity;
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
    starting = true;
    phase = 'loading';
    message = pending ? 'checkingSave' : 'loading';
    tell();
    guard();
    let digest;
    try { digest = await identify(identity); }
    catch { if (id === generation) end('failed'); return false; }
    finally { if (id === generation) starting = false; }
    if (id !== generation || !current()) return false;
    if (tag && tag !== digest) return end();
    tag = digest;
    return true;
  }
  async function open() {
    end('', true);
    if (await begin() && current()) {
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
      arm(now());
    }
  }
  function refresh() {
    if (phase === 'denied') return open();
    if (!current() || writing || reading || starting || !tag) return;
    arm(now());
  }
  return {
    open, write, refresh, suspend, resume, close: () => end('', true),
    mayShow: () => current() && !!view, dismissCode: () => { issued = null; },
  };
}
