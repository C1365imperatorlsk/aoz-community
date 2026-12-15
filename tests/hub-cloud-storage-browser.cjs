'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const site = 'https://c1365imperatorlsk.github.io/aoz-community/';
const cityKey = 'aozHubCloud_v1:7001:setting:aozMyCity_v1';
const signed = id => 'hash=fixture&user=' + encodeURIComponent(JSON.stringify({id}));

async function main() {
  const browser = await chromium.launch({executablePath: process.env.AOZ_CHROMIUM, args: ['--no-sandbox']});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:'reduce', serviceWorkers:'block'});
    let account = 7001, stall = true, release;
    const sentStock = [];
    let releaseWrite, firstWrite;
    const holdWrite = new Promise(resolve => { releaseWrite = resolve; });
    const intercepted = new Promise(resolve => { firstWrite = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    const errors = [];

    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname === 'telegram.org') {
        const app = JSON.stringify({platform:'android',initData:signed(account),initDataUnsafe:{user:{id:account,language_code:'en'}}});
        return route.fulfill({contentType:'application/javascript',
          body:'window.Telegram={WebApp:Object.assign('+app+',{ready(){},expand(){}})};'});
      }
      if (url.href.startsWith(site)) {
        if (url.pathname.endsWith('/load-gate.png')) {
          await gate;
          return route.fulfill({status:404,body:''}).catch(() => {});
        }
        const relative = decodeURIComponent(url.pathname.slice('/aoz-community/'.length)) || 'index.html';
        const file = path.resolve(root,relative);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          return route.fulfill({status:404,body:''});
        }
        if (relative === 'index.html' && stall) {
          const html = fs.readFileSync(file,'utf8').replace('</body>','<img src="load-gate.png" hidden></body>');
          return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
        }
        return route.fulfill({path:file});
      }
      const headers = {'access-control-allow-origin':'*'};
      if (url.pathname.endsWith('/aoz-hub-sync-beta') && request.method() === 'POST') {
        const message = request.postDataJSON();
        const owner = JSON.parse(new URLSearchParams(message.initData).get('user')).id;
        if (message.action === 'write') {
          const value = message.data.aozMyCity_v1;
          sentStock.push(value ? JSON.parse(value).profiles.global.stock[0] : null);
          // Keep the first write on reopen pending until the quota check is complete.
          if (!stall && owner === 7001) {
            firstWrite();
            await holdWrite;
          }
          return route.abort('failed');
        }
        return route.fulfill({headers,json:{ok:true,accountId:String(owner),profile:null}});
      }
      return route.fulfill({headers,json:{ok:false}});
    });

    async function open() {
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(site,{waitUntil:'commit'});
      await page.waitForURL('**/preview/hub-cloud.html?*',{waitUntil:'commit'});
      await page.locator('#aozSplash').waitFor({state:'hidden'});
      const app = page.frameLocator('iframe[title="AOZ Community Hub"]');
      await app.locator('#hubCity').evaluate(() => hubShow('city'));
      return {page, app, stock:app.locator('#hubCity [data-city-stock="0"]'), label:app.locator('#hubCity .cpStatus')};
    }

    const early = await open();
    assert.equal(await early.stock.evaluate(() => document.readyState),'interactive');
    await early.stock.fill('4321');
    assert.equal(await early.label.textContent(),'Changes saved');
    assert.equal(await early.page.evaluate(key=>JSON.parse(localStorage.getItem(key)).profiles.global.stock[0],cityKey),'4321');
    await early.page.close();
    stall = false;
    release();

    const reopened = await open();
    assert.equal(await reopened.stock.inputValue(),'4321');
    await reopened.page.evaluate(key=>{
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(name,value) {
        if(name===key)throw new DOMException('fixture quota exceeded','QuotaExceededError');
        return set.call(this,name,value);
      };
    },cityKey);
    await reopened.stock.fill('1234');
    assert.match(await reopened.label.textContent(),/Unable to save changes/i);
    assert.equal(await reopened.page.evaluate(key=>JSON.parse(localStorage.getItem(key)).profiles.global.stock[0],cityKey),'4321');
    assert.equal(await reopened.page.locator('#status').isVisible(),false);
    // The failed write is retried on a timer. Wait for a retry and inspect what it sent.
    await Promise.race([intercepted, new Promise((_,reject) => {
      setTimeout(()=>reject(new Error('Expected a pending cloud write')),12000).unref();
    })]);
    const retried = reopened.page.waitForRequest(req => req.url().endsWith('/aoz-hub-sync-beta') &&
      req.method()==='POST' && req.postDataJSON().action==='write', {timeout:12000});
    releaseWrite();
    const saved = JSON.parse((await retried).postDataJSON().data.aozMyCity_v1);
    assert.equal(saved.profiles.global.stock[0],'4321');
    assert.ok(sentStock.every(value => value === '4321'), 'Only persisted city data may be retried');
    await reopened.page.close();

    account = 7002;
    const switched = await open();
    assert.equal(await switched.stock.inputValue(),'');
    assert.equal(await switched.page.evaluate(key=>JSON.parse(localStorage.getItem(key)).profiles.global.stock[0],cityKey),'4321');
    assert.deepEqual(errors,[]);
    console.log('Cloud storage: pre-load edit persists on reopen, local refusal is explicit, second account is isolated');
  } finally {
    await browser.close();
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
