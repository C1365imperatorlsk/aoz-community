// Exercise the actual Hub and cabinet UI with every network request intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const home = 'https://c1365imperatorlsk.github.io/aoz-community/';
const clockStart = new Date('2026-12-16T08:00:00.000Z');
const fixtureRoom = () => ({
  room: 'fixture-room', role: 'R5', title: 'Fixture alliance', tag: 'TST',
  flag: '', pin: 'Original board', tasks: 'Original tasks', paused: false,
  access_version: 'fixture-access-1', data_revision: 1,
  people: [
    { seat: 'fixture-leader', role: 'R5', label: 'Test leader', me: true },
    { seat: 'fixture-officer', role: 'R4', label: 'Test officer', me: false },
  ],
  events: [], invites: [], log: [],
});
const telegramFixture = `(() => {
  const events = new Map();
  window.fixtureTelegramEvent = (name) => {
    if (name === 'deactivated') window.Telegram.WebApp.isActive = false;
    if (name === 'activated') window.Telegram.WebApp.isActive = true;
    for (const fn of events.get(name) || []) fn();
  };
  window.Telegram = { WebApp: {
    platform: 'android', isActive: true,
    initData: 'hash=fixture-only&user=%7B%22id%22%3A7001%7D',
    initDataUnsafe: { user: { id: 7001, language_code: 'ru' } },
    ready() {}, expand() {}, requestWriteAccess(fn) { fn(true); },
    onEvent(name, fn) {
      if (!events.has(name)) events.set(name, new Set());
      events.get(name).add(fn);
    },
    offEvent(name, fn) { events.get(name)?.delete(fn); },
  } };
})();`;

async function until(check, label, ms = 5000) {
  const started = Date.now();
  while (Date.now() - started < ms) {
    if (await check()) return;
    await wait(10);
  }
  assert.fail(label);
}

async function fixture(browser, width = 390) {
  const context = await browser.newContext({
    viewport: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  const calls = [], external = [], errors = [], resources = [];
  let room = fixtureRoom(), behavior = null;
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    const headers = { 'access-control-allow-origin': '*' };
    if (url.hostname === 'telegram.org') {
      return route.fulfill({ contentType: 'application/javascript', body: telegramFixture });
    }
    if (url.href.startsWith(home) && request.method() === 'GET') {
      resources.push(url.href);
      const relative = decodeURIComponent(url.pathname.slice('/aoz-community/'.length)) || 'index.html';
      const file = path.resolve(root, relative);
      if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ path: file });
      }
      external.push(url.href);
      return route.fulfill({ status: 404, body: '' });
    }
    if (url.hostname === 'uumrupvxvlwwofsydgqd.supabase.co' && url.pathname.startsWith('/functions/v1/')) {
      if (request.method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: { ...headers,
          'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' } });
      }
      const body = request.postDataJSON();
      if (url.pathname.endsWith('/aoz-alliance-pilot')) {
        calls.push(structuredClone(body));
        if (behavior && await behavior(route, body, headers) !== false) return;
        let data;
        if (body.action === 'open') data = room;
        else if (body.action === 'verify') data = {
          role: room.role, seat: 'fixture-leader', admin: false, paused: false,
          access_version: room.access_version, data_revision: room.data_revision,
        };
        else if (body.action === 'board') {
          room = { ...room, pin: body.data.pin, tasks: body.data.tasks, data_revision: room.data_revision + 1 };
          data = {};
        } else if (body.action === 'operation_status') data = { committed: false };
        else return route.fulfill({ status: 400, headers, json: { ok: false } });
        return route.fulfill({ headers, json: { ok: true, data, session_ms: 1800000 } });
      }
      if (url.pathname.endsWith('/aoz-hub-sync-beta')) {
        return route.fulfill({ headers, json: { ok: true, accountId: '7001', profile: null } });
      }
      const reply = url.pathname.endsWith('/aoz-board')
        ? { ok: true, api: 9, allowed: false, rules_version: 1, rules_accepted: false, role: 'user', categories: [] }
        : { ok: true, owner: false, promo: false, preferences: body?.preferences || null };
      return route.fulfill({ headers, json: reply });
    }
    external.push(url.href);
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() !== 'error') return;
    const expectedTransportFailure = entry.location().url.endsWith('/aoz-alliance-pilot') &&
      /^Failed to load resource: (net::ERR_FAILED|the server responded with a status of (403|503))/.test(entry.text());
    if (!expectedTransportFailure) errors.push(entry.text());
  });
  await page.clock.install({ time: clockStart });
  await page.goto(home);
  const frame = page.frameLocator('iframe[title="AOZ Community Hub"]');
  await frame.locator('#aozAlliancePilotEntry').waitFor();
  await page.evaluate(() => window.aozFinishSplash?.());
  await frame.locator('body').evaluate(() => window.aozFinishSplash?.());
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10000));
  const dialog = frame.locator('#aozAlliancePilotDialog');
  async function advance(ms = 1) { await page.clock.runFor(ms); await wait(15); }
  async function settled(check, label) {
    await until(async () => { await advance(); return check(); }, label);
  }
  async function opened() {
    await frame.locator('#aozAlliancePilotEntry').evaluate(node => node.click());
    await advance();
    await settled(async () => await dialog.locator('.ap-identity').count() === 1, 'Cabinet must load a verified snapshot');
    assert.equal(calls.length, 1, 'Opening the cabinet requests one snapshot');
  }
  async function ready(count) {
    await settled(async () => calls.length >= count && await dialog.getAttribute('aria-busy') !== 'true',
      'Expected requests complete and controls become usable');
    assert.equal(calls.length, count, 'The UI sends only the requested operations');
  }
  async function refresh() {
    const expected = calls.length + 1;
    await dialog.locator('.ap-header button').first().evaluate(button => button.click());
    await ready(expected);
  }
  async function draft(text) {
    await dialog.locator('form[data-op="board"]').evaluate(form => { form.closest('details').open = true; });
    await dialog.locator('form[data-op="board"] textarea[name="pin"]').fill(text);
  }
  return { context, page, frame, dialog, calls, external, errors, resources, advance, settled, opened,
    ready, refresh, draft,
    room: () => room, replaceRoom: value => { room = value; },
    behave: value => { behavior = value; },
    async clean() {
      assert.deepEqual(errors, [], 'No uncaught application errors');
      assert.deepEqual(external, [], 'No unhandled or remote requests');
    },
  };
}

async function actionsAndDrafts(browser) {
  const f = await fixture(browser);
  try {
    await f.opened();
    const pin = () => f.dialog.locator('form[data-op="board"] textarea[name="pin"]');
    const draft = 'A draft kept while checking access';
    await f.draft(draft);
    await f.dialog.locator('.ap-header button').first().evaluate(button => {
      for (let i = 0; i < 25; i++) button.click();
    });
    await f.ready(2);
    assert.equal(await pin().inputValue(), draft, 'Manual refresh retains the edited form');
    assert.deepEqual(f.calls.map(call => call.action), ['open', 'open']);

    await f.dialog.locator('[data-tab="events"]').evaluate(button => button.click());
    await f.ready(3);
    assert.equal(await f.dialog.locator('[data-tab="events"]').getAttribute('aria-current'), 'page');
    assert.equal(await f.dialog.locator('form[data-op="new_event"]').count(), 1);
    await f.dialog.locator('[data-tab="board"]').evaluate(button => button.click());
    await f.ready(4);
    assert.equal(await pin().inputValue(), draft, 'Tab navigation retains the draft');
    assert(f.calls.every(call => call.action === 'open'), 'Navigation requests snapshots without a verify preflight');

    await f.dialog.locator('form[data-op="board"]').evaluate(form => form.requestSubmit());
    await f.ready(6);
    assert.deepEqual(f.calls.slice(4).map(call => call.action), ['board', 'open']);
    assert.equal(f.room().pin, draft);
    assert.equal(f.calls[4].data.expected_seat, 'fixture-leader');
    assert.equal(f.calls[4].data.expected_revision, 1);
    assert.match(f.calls[4].operation_id, /^[0-9a-f-]{36}$/);
    assert.equal(await pin().inputValue(), draft, 'The confirmed server snapshot shows the saved edit');
    await f.advance(60000);
    assert.equal(f.calls.length, 6, 'A completed save does not restart background traffic');
    await f.clean();
    console.log('PASS actions: repeated refresh coalesces, tabs refresh once, draft survives, one write plus one snapshot');
  } finally { await f.context.close(); }
}

async function lifecycle(browser) {
  const f = await fixture(browser);
  try {
    await f.opened();
    await f.draft('Draft across app suspension');
    const dispatch = (fn, argument) => f.frame.locator('body').evaluate(fn, argument);
    for (const kind of ['network', 'visibility', 'focus', 'telegram']) {
      const before = f.calls.length;
      await dispatch((_, kind) => {
        if (kind === 'network') window.dispatchEvent(new Event('offline'));
        if (kind === 'visibility') {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }
        if (kind === 'focus') window.dispatchEvent(new Event('blur'));
        if (kind === 'telegram') window.parent.fixtureTelegramEvent('deactivated');
      }, kind);
      assert.equal(await f.dialog.locator('.ap-identity').count(), 0, kind + ': private UI clears immediately');
      await f.advance(60000);
      assert.equal(f.calls.length, before, kind + ': suspension sends no requests');
      await f.frame.locator('body').evaluate((_, kind) => {
        if (kind === 'visibility') Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        if (kind === 'telegram') window.parent.fixtureTelegramEvent('activated');
        window.dispatchEvent(new Event('online'));
        document.dispatchEvent(new Event('visibilitychange'));
        document.dispatchEvent(new Event('resume'));
        window.dispatchEvent(new Event('focus'));
      }, kind);
      await f.ready(before + 1);
      assert.equal(await f.dialog.locator('form[data-op="board"] textarea[name="pin"]').inputValue(),
        'Draft across app suspension', kind + ': same user gets their draft back after a fresh snapshot');
      await dispatch(() => {
        window.dispatchEvent(new Event('online'));
        window.dispatchEvent(new Event('focus'));
        document.dispatchEvent(new Event('visibilitychange'));
        window.parent.fixtureTelegramEvent('activated');
      });
      await f.advance(1000);
      assert.equal(f.calls.length, before + 1, kind + ': redundant resume signals do not fetch again');
    }
    await f.clean();
    console.log('PASS lifecycle: offline, hidden document, blur and Telegram deactivate clear UI; each return coalesces to one open');
  } finally { await f.context.close(); }
}

async function failedRefresh(browser) {
  const f = await fixture(browser);
  try {
    await f.opened();
    await f.draft('Do not lose this unsaved form');
    f.behave((route, body, headers) => route.fulfill({ status: 503, headers, json: { ok: false } }));
    await f.refresh();
    assert.equal(await f.dialog.locator('.ap-identity').count(), 0, 'An unavailable refresh hides unverified private data');
    assert.match(await f.dialog.textContent(), /Обновите кабинет/);
    assert.equal(await f.dialog.locator('.ap-header button').first().isEnabled(), true, 'Manual retry remains available');
    await f.advance(300000);
    assert.equal(f.calls.length, 2, 'A failed request does not enter an automatic retry loop');
    f.behave(null);
    await f.refresh();
    assert.equal(await f.dialog.locator('form[data-op="board"] textarea[name="pin"]').inputValue(),
      'Do not lose this unsaved form');
    await f.clean();
    console.log('PASS failure: no retries during five minutes offline; manual refresh restores the draft');
  } finally { await f.context.close(); }
}

async function ambiguousSave(browser) {
  const f = await fixture(browser);
  try {
    await f.opened();
    await f.draft('A write whose response was lost');
    let operation;
    f.behave((route, body, headers) => {
      if (body.action === 'board') {
        operation = body.operation_id;
        f.replaceRoom({ ...f.room(), pin: body.data.pin, tasks: body.data.tasks, data_revision: 2 });
        return route.abort('failed');
      }
      if (body.action === 'operation_status') {
        assert.equal(body.data.operation_id, operation, 'Recovery checks the original operation identifier');
        return route.fulfill({ headers, json: { ok: true, data: { committed: true }, session_ms: 1800000 } });
      }
      return false;
    });
    await f.dialog.locator('form[data-op="board"]').evaluate(form => form.requestSubmit());
    await f.settled(async () => f.calls.length === 2 && await f.dialog.locator('.ap-header button').first().isEnabled(),
      'A lost write response enables checking its result');
    assert.equal(await f.dialog.locator('.ap-identity').count(), 0);
    await f.advance(120000);
    assert.deepEqual(f.calls.map(call => call.action), ['open', 'board'], 'The write is never replayed on a timer');
    await f.dialog.locator('.ap-header button').first().evaluate(button => button.click());
    await f.ready(4);
    assert.deepEqual(f.calls.map(call => call.action), ['open', 'board', 'operation_status', 'open']);
    assert.equal(await f.dialog.locator('form[data-op="board"] textarea[name="pin"]').inputValue(),
      'A write whose response was lost');
    assert.equal(f.calls.filter(call => call.action === 'board').length, 1, 'Exactly one server write');
    await f.clean();
    console.log('PASS uncertain save: no automatic replay, explicit status check recovers the one committed write');
  } finally { await f.context.close(); }
}

async function deniedAndLateReply(browser) {
  const f = await fixture(browser);
  let release;
  try {
    await f.opened();
    await f.draft('Private draft to be discarded on denial');
    let delayed = false;
    f.behave(async (route, body, headers) => {
      if (!delayed) {
        delayed = true;
        const data = structuredClone(f.room());
        await new Promise(resolve => { release = async () => {
          await route.fulfill({ headers, json: { ok: true, data, session_ms: 1800000 } }).catch(() => {});
          resolve();
        }; });
        return;
      }
      return route.fulfill({ status: 403, headers, json: { ok: false } });
    });
    await f.dialog.locator('.ap-header button').first().evaluate(button => button.click());
    await f.settled(() => f.calls.length === 2 && !!release, 'Refresh is held while another access check supersedes it');
    await f.frame.locator('body').evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal(await f.dialog.locator('.ap-identity').count(), 0);
    await f.frame.locator('body').evaluate(() => window.dispatchEvent(new Event('focus')));
    await f.ready(3);
    assert.equal(await f.dialog.locator('.ap-identity').count(), 0, 'Confirmed denial keeps the room hidden');
    assert.equal(await f.dialog.locator('form[data-op="board"]').count(), 0);
    await release();
    release = null;
    await f.advance(1000);
    assert.equal(await f.dialog.locator('.ap-identity').count(), 0, 'An old successful response cannot undo denial');
    f.behave(null);
    await f.refresh();
    assert.equal(await f.dialog.locator('form[data-op="board"] textarea[name="pin"]').inputValue(), 'Original board',
      'Re-entering after denial does not restore the purged draft');
    await f.clean();
    console.log('PASS denial: 403 purges private forms and drafts; delayed older success cannot resurrect them');
  } finally {
    if (release) await release();
    await f.context.close();
  }
}

async function localeMatrix(browser) {
  const f = await fixture(browser);
  try {
    await f.opened();
    const { words, lockedCopy } = await import(pathToFileURL(path.join(root, 'data/alliance-pilot-locales.js')));
    const locales = await f.frame.locator('html').evaluate(() => HubLocales.all.map(({ id, tag }) => ({ id, tag })));
    assert.equal(locales.length, 21, 'The matrix covers the current released locales');
    for (const width of [320, 390, 412]) {
      await f.page.setViewportSize({ width, height: 844 });
      for (const { id, tag } of locales) {
        for (const key of ['retry', 'failed', 'unknownSave', 'checkingSave', 'expiredSession', 'deniedAccess']) {
          assert.equal(typeof words[id][key], 'string', id + ': missing localized state ' + key);
          assert(words[id][key].trim());
        }
        await f.frame.locator('html').evaluate((html, language) => { html.lang = language; }, id);
        await f.settled(async () => await f.dialog.getAttribute('lang') === tag, id + ': language change updates the open cabinet');
        assert.equal(await f.dialog.getAttribute('dir'), id === 'ar' ? 'rtl' : 'ltr');
        assert.equal(await f.dialog.getAttribute('aria-label'), lockedCopy[id][0]);
        assert.equal(await f.dialog.locator('.ap-header button').first().getAttribute('aria-label'), words[id].retry);
        for (const key of ['board', 'events', 'members']) {
          assert.equal(await f.dialog.locator('[data-tab="' + key + '"]').textContent(), words[id][key]);
        }
        const geometry = await f.dialog.evaluate(dialog => {
          const body = dialog.querySelector('.ap-body'), rect = dialog.getBoundingClientRect();
          return { left: rect.left, right: rect.right, viewport: innerWidth,
            width: body.clientWidth, scroll: body.scrollWidth, height: rect.height };
        });
        assert(geometry.height > 200, id + ': the cabinet is not blank');
        assert(geometry.left >= -1 && geometry.right <= geometry.viewport + 1, id + ': dialog fits mobile width ' + width);
        assert(geometry.scroll <= geometry.width + 1, id + ': no horizontal content overflow at ' + width);
      }
    }
    assert.equal(f.calls.length, 1, 'Changing language or viewport causes no server reads');
    await f.clean();
    const modules = f.resources.filter(url => /\/data\/(hub-sync-launch|alliance-pilot|alliance-session)\.js\?/.test(url));
    console.log('PASS locales: 21 languages × 3 widths, Arabic RTL, translated controls, no overflow or extra requests');
    console.log('Loaded cabinet modules:', [...new Set(modules)].join(', '));
  } finally { await f.context.close(); }
}

async function idleAndExpiry(browser) {
  const f = await fixture(browser);
  try {
    await f.opened();
    await f.advance(5000);
    assert.equal(f.calls.length, 1, 'An idle cabinet must not poll after four seconds');
    await f.advance(595000);
    assert.equal(f.calls.length, 1, 'Ten minutes of idle viewing send no additional cabinet requests');
    assert.equal(await f.dialog.locator('.ap-identity').count(), 1, 'Idle viewing preserves the loaded board');
    assert.equal(await f.dialog.locator('.ap-identity h2').textContent(), 'Fixture alliance [TST]');
    await f.advance(1201000);
    assert.equal(f.calls.length, 1, 'Local session expiry never makes a renewal request');
    assert.equal(await f.dialog.locator('.ap-identity').count(), 0, 'Expired session clears private data locally');
    await f.clean();
    console.log('PASS idle: one open, zero extra calls after 10 minutes; local expiry clears private UI without a request');
  } finally { await f.context.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.AOZ_CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    await idleAndExpiry(browser);
    await actionsAndDrafts(browser);
    await lifecycle(browser);
    await failedRefresh(browser);
    await ambiguousSave(browser);
    await deniedAndLateReply(browser);
    await localeMatrix(browser);
  }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
