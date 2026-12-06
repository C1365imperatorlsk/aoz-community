'use strict';

const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {after, before, test} = require('node:test');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const site = 'https://c1365imperatorlsk.github.io/aoz-community/';
const cityKey = 'aozMyCity_v1';
const guestNotice = /до закрытия/i;
let browser;

before(async () => {
  browser = await chromium.launch({executablePath: process.env.AOZ_CHROMIUM, args: ['--no-sandbox']});
});
after(async () => { await browser?.close(); });

async function device(t, profiles, id, authenticated = true) {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, locale: 'ru-RU',
    reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: true});
  const state = {authenticated};
  const errors = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    const headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'};
    if (url.hostname === 'telegram.org') {
      const user = {id: Number(id), language_code: 'ru'};
      const initData = new URLSearchParams({hash: 'fixture', user: JSON.stringify(user)}).toString();
      return route.fulfill({contentType: 'application/javascript', body:
        'window.Telegram={WebApp:Object.assign(' + JSON.stringify({initData, initDataUnsafe: {user}, platform: 'fixture'}) +
        ',{ready(){}, expand(){}})};'});
    }
    if (url.href.startsWith(site)) {
      const relative = decodeURIComponent(url.pathname.slice(new URL(site).pathname.length));
      const file = path.resolve(root, relative || 'index.html');
      if (file.startsWith(root + path.sep) && (await fs.stat(file).catch(() => null))?.isFile())
        return route.fulfill({path: file, ...(file.endsWith('.mjs') && {contentType: 'text/javascript'})});
      return route.fulfill({status: 404, body: ''});
    }
    if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
    if (url.pathname.endsWith('/aoz-hub-sync-beta') && req.method() === 'POST') {
      const send = json => route.fulfill({headers, json});
      if (!state.authenticated) return send({ok: false, error: 'telegram_auth'});
      const msg = req.postDataJSON();
      if (msg.action === 'write') {
        const current = profiles.get(id) || null;
        if (msg.expectedRevision !== (current?.revision ?? null))
          return send({ok: false, error: 'conflict', accountId: id, profile: current});
        profiles.set(id, {revision: randomUUID(), updatedAt: new Date().toISOString(), data: msg.data});
      }
      return send({ok: true, accountId: id, profile: msg.action === 'identify' ? null : profiles.get(id) || null});
    }
    return route.fulfill({headers, json: {ok: false}});
  });
  state.open = async existingPage => {
    const page = existingPage || await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(site, {waitUntil: 'commit'});
    await page.waitForURL(state.authenticated ? '**/preview/hub-cloud.html?*' : '**/index.html?*aozLocal=1*', {waitUntil: 'commit'});
    if (state.authenticated) await page.locator('#aozSplash').waitFor({state: 'hidden'});
    const app = state.authenticated ? page.frameLocator('iframe[title="AOZ Community Hub"]') : page;
    await app.locator('.at-navbtn').filter({hasText: 'Мой город'}).click();
    const stock = app.locator('#hubCity [data-city-stock="2"]');
    await stock.waitFor();
    return {page, app, stock};
  };
  return state;
}

async function until(read, expected) {
  for (let i = 0; i < 150; i++) {
    if ((await read()) === expected) return;
    await delay(100);
  }
  assert.equal(await read(), expected);
}

async function build(s) {
  await s.app.locator('#hubBuild').evaluate(() => hubShow('build'));
  await s.app.locator('#calc').click();
  return s.app.locator('#hubBuild .bcResource input').first();
}

async function nearField(field) {
  return field.evaluate(el => {
    el.scrollIntoView({block: 'center'});
    const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/);
    return ids.map(id => document.getElementById(id)).filter(hint => {
      if (!hint) return false;
      const rect = hint.getBoundingClientRect();
      return rect.height && rect.bottom > 0 && rect.top < innerHeight;
    }).map(hint => hint.innerText).join(' ');
  });
}

test('guest edits show their lifetime at the field, expire on close and stay separate from durable account edits', async t => {
  const profiles = new Map(), id = '7001', d = await device(t, profiles, id, false);
  let s = await d.open();
  await s.stock.fill('90213');
  assert.match(await s.app.locator('.cpStatus').innerText(), guestNotice);
  assert.match(await nearField(s.stock), guestNotice);
  const quantity = await build(s);
  await quantity.fill('12345');
  assert.match(await s.app.locator('.bcSaved').innerText(), guestNotice);
  assert.match(await nearField(quantity), guestNotice);
  assert.match(await nearField(s.app.locator('#from + .hub-picker .hub-picker-trigger')), guestNotice);
  await s.page.close();
  s = await d.open();
  assert.equal(await s.stock.inputValue(), '');
  assert.equal(await (await build(s)).inputValue(), '');
  assert.equal(profiles.size, 0);
  // Switch directly from a nonempty guest session to the authenticated shell in the same WebView.
  await (await build(s)).fill('56789');
  await s.app.locator('.at-navbtn').filter({hasText: 'Мой город'}).click();
  await s.stock.fill('99887');
  d.authenticated = true;
  s = await d.open(s.page);
  assert.equal(await s.stock.inputValue(), '');
  const verifiedInventory = await build(s);
  assert.equal(await verifiedInventory.inputValue(), '');
  await verifiedInventory.fill('10025');
  assert.doesNotMatch(await s.app.locator('.bcSaved').innerText(), guestNotice);
  await s.app.locator('.at-navbtn').filter({hasText: 'Мой город'}).click();
  await s.stock.fill('64321');
  assert.match(await s.app.locator('.cpStatus').innerText(), /изменения сохранены/i);
  await s.page.close();
  s = await d.open();
  assert.equal(await s.stock.inputValue(), '64321');
  assert.equal(await (await build(s)).inputValue(), '10025');
});

const stockIn = data => data?.[cityKey] && JSON.parse(data[cityKey]).profiles.global.stock[2];
const previousCopies = (s, id) => s.page.evaluate(({key, id}) =>
  JSON.parse(localStorage.getItem('aozHubPreviewDevice_v1:' + id + ':' + key + '_backups'))?.items.map(i => i.raw) || [],
  {key: cityKey, id});
async function chooseFile(s, content) {
  const [picker] = await Promise.all([s.page.waitForEvent('filechooser'), s.app.locator('[data-city-json-restore]').click()]);
  await picker.setFiles({name: 'city-copy.json', mimeType: 'application/json', buffer: Buffer.from(content)});
}
async function restoreSide(s, archive, side, expected) {
  const original = await s.stock.inputValue();
  await chooseFile(s, archive);
  const options = s.app.locator('[data-city-archive-side]');
  await options.first().waitFor();
  assert.equal(await options.count(), 2);
  const parsed = JSON.parse(archive);
  for (const source of ['local', 'cloud']) {
    const preview = s.app.locator('[data-city-archive-preview="' + source + '"]');
    assert.ok((await preview.innerText()).includes(stockIn(parsed[source])));
  }
  assert.equal(await s.app.locator('[data-city-json-confirm]').count(), 0);
  await s.app.locator('[data-city-archive-side="' + side + '"]').click();
  assert.equal(await s.stock.inputValue(), original);
  await s.app.locator('[data-city-json-confirm]').click();
  await until(() => s.stock.inputValue(), expected);
}

test('download from a real conflict, preview and restore on two accounts, preserving the old profile', async t => {
  const profiles = new Map(), runs = [];
  for (const [id, initial, local, cloud] of [['7001', '110', '121', '131'], ['7002', '220', '242', '262']]) {
    const left = await device(t, profiles, id), right = await device(t, profiles, id);
    const a = await left.open();
    await a.stock.fill(initial);
    await until(() => stockIn(profiles.get(id)?.data), initial);
    const b = await right.open();
    await until(() => b.stock.inputValue(), initial);
    await a.stock.fill(cloud);
    await until(() => stockIn(profiles.get(id)?.data), cloud);
    await b.stock.fill(local);
    const review = b.page.locator('#syncReview');
    await review.waitFor();
    const [download] = await Promise.all([b.page.waitForEvent('download'), review.getByRole('button', {name: 'Скачать обе копии'}).click()]);
    const archive = await fs.readFile(await download.path(), 'utf8');
    const copies = JSON.parse(archive);
    assert.equal(stockIn(copies.local), local);
    assert.equal(stockIn(copies.cloud), cloud);
    await review.locator('[data-sync-group="city"]').selectOption('cloud');
    await review.getByRole('button', {name: 'Применить выбор'}).click();
    await review.waitFor({state: 'hidden'});
    await b.app.locator('.at-navbtn').filter({hasText: 'Мой город'}).click();
    await until(() => b.stock.inputValue(), cloud);
    // Restore the download on the other device, which has no local history of this review.
    await restoreSide(a, archive, 'local', local);
    assert.ok((await previousCopies(a, id)).some(raw => stockIn({[cityKey]: raw}) === cloud));
    await until(() => stockIn(profiles.get(id)?.data), local);
    await restoreSide(a, archive, 'cloud', cloud);
    assert.ok((await previousCopies(a, id)).some(raw => stockIn({[cityKey]: raw}) === local));
    await until(() => stockIn(profiles.get(id)?.data), cloud);
    assert.equal(copies.accountId, id);
    runs.push({a, b, archive, local, cloud, id});
  }
  const [first, second] = runs;
  const backupCount = (await previousCopies(second.a, second.id)).length;
  const broken = JSON.parse(second.archive);
  broken.local[cityKey] = '{';
  for (const file of [first.archive, JSON.stringify(broken), '{']) {
    await chooseFile(second.a, file);
    const warning = second.a.app.locator('.cpImport [role="alert"]');
    await warning.waitFor();
    if (file === first.archive) assert.match(await warning.innerText(), /аккаунту Telegram/);
    assert.equal(await second.a.app.locator('[data-city-archive-side], [data-city-json-confirm]').count(), 0);
    assert.equal(await second.a.stock.inputValue(), second.cloud);
  }
  assert.equal((await previousCopies(second.a, second.id)).length, backupCount);
  const legacy = JSON.parse(first.archive);
  legacy.schema = 1;
  delete legacy.accountId;
  await chooseFile(second.a, JSON.stringify(legacy));
  await second.a.app.locator('.cpImport [role="alert"]').waitFor();
  await restoreSide(first.b, JSON.stringify(legacy), 'local', first.local);
  const ordinary = JSON.parse(second.archive).local[cityKey];
  await chooseFile(second.a, ordinary);
  await second.a.app.locator('[data-city-json-confirm]').click();
  await until(() => second.a.stock.inputValue(), second.local);
});
