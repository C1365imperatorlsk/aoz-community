'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const origin = 'https://aoz.test';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X+1kAAAAASUVORK5CYII=', 'base64');
const image = name => ({name, mimeType: 'image/png', buffer: png});
const json = (name, buffer) => ({name, mimeType: 'application/json', buffer: Buffer.from(buffer)});
const detailOCR = `const CityImportOCR={async scan(files){
  const {title,stats}=CityImportDetails; const stat=stats.find(item=>item.id==='march.speed');
  const observations=files.map(file=>CitySmartImport.observation([
    {label:title.en,value:'',header:true},
    {label:stat.labels.en,value:file.name==='left.png'?'-51.1%':'-52.8%',confidence:98}
  ],'en'));
  return {observations,rejected:[],rows:CitySmartImport.combine(observations)};
}};`;
const stockOCR = `const readStock=async()=>({
  readings:{food:StockOCR.balance('2000'),fuel:StockOCR.balance('25')},
  rejected:[],conflicts:[]
});`;

async function fixture(context, language) {
  const calls = [], requestHeaders = {'access-control-allow-origin': '*'};
  let preferences = {language, v1:true, v3:false, global_codes:false, news:true};
  await context.addInitScript(locale => localStorage.setItem('aozHubManualLang', locale), language);
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname === 'telegram.org' && url.pathname.endsWith('telegram-web-app.js')) {
      return route.fulfill({contentType:'application/javascript',body:`window.Telegram={WebApp:{
        initData:'test-fixture',initDataUnsafe:{user:{id:101,language_code:${JSON.stringify(language)}}},platform:'android',
        ready(){},expand(){},requestWriteAccess(callback){callback(true)}
      }};`});
    }
    if (url.pathname.endsWith('/aoz-notifications')) {
      if (req.method() === 'OPTIONS') {
        return route.fulfill({status:204,headers:{...requestHeaders,'access-control-allow-headers':'content-type','access-control-allow-methods':'POST'}});
      }
      const packet = req.postDataJSON();
      calls.push(packet);
      if (packet.action === 'save') preferences = packet.preferences;
      return route.fulfill({headers:requestHeaders,json:{ok:true,owner:false,promo:false,preferences}});
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/data/city-import-ocr.js') return route.fulfill({body:detailOCR,contentType:'application/javascript'});
    if (url.pathname === '/data/city-stock-ocr.js') return route.fulfill({body:stockOCR,contentType:'application/javascript'});
    const file = path.resolve(root, decodeURIComponent(url.pathname.slice(1)) || 'index.html');
    if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
    return route.fulfill({status:404});
  });
  return calls;
}

async function placeAboveNavigation(target) {
  await target.evaluate(element => {
    const nav = document.querySelector('.at-nav').getBoundingClientRect();
    scrollBy(0, element.getBoundingClientRect().bottom - nav.top + 12);
  });
}

async function withinUsableViewport(target) {
  await target.waitFor();
  assert(await target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const nav = document.querySelector('.at-nav').getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= nav.top;
  }), 'The feedback must be visible above the bottom navigation without an extra swipe');
}

async function chooseFiles(page, trigger, files) {
  const promise = page.waitForEvent('filechooser');
  await trigger.click();
  await (await promise).setFiles(files);
}

async function run() {
  const browser = await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
  try {
    for (const [width, language] of [[320,'de'],[390,'ar']]) {
      const context = await browser.newContext({viewport:{width,height:760},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
      try {
        const calls = await fixture(context, language);
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin);
        await page.evaluate(() => window.aozFinishSplash?.());
        assert.equal(await page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr');
        await page.locator('.at-navbtn.cityBetaNav').click();

        await page.locator('.cpStock').evaluate(element => { element.open = false; });
        for (const key of ['plan','stock','attributes','inventory']) {
          await page.evaluate(() => scrollTo(0, 0));
          await page.locator('[data-city-jump="' + key + '"]').tap();
          const target = page.locator('[data-city-jump-target="' + key + '"]');
          assert(await target.evaluate(element => {
            const top = element.getBoundingClientRect().top;
            return document.activeElement === element && top >= 0 &&
              top < document.querySelector('.at-nav').getBoundingClientRect().top;
          }), 'Shortcut must focus and reveal its destination: ' + key);
        }

        assert.equal(await page.locator('.cpStock').evaluate(element => element.open), true);
        const picker = page.locator('.cpStockLanguage').getByRole('combobox');
        await placeAboveNavigation(picker);
        const reference = page.locator('[data-city-inventory] .cpSmartPrimary').first();
        const absoluteY = target => target.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
        const before = await absoluteY(reference);
        await picker.tap();
        const overlay = page.locator('.cpStockLanguage').getByRole('listbox');
        await overlay.waitFor();
        assert(Math.abs(await absoluteY(reference) - before) < 1, 'Opening the stock language list must not shift the importer');
        assert(await overlay.evaluate(element => element.getBoundingClientRect().bottom <= element.parentElement.querySelector('[role=combobox]').getBoundingClientRect().top));
        await overlay.getByRole('option',{name:'English',exact:true}).tap();
        await overlay.waitFor({state:'hidden'});
        assert.equal(await page.locator('.cpStockLanguage select').inputValue(),'en');

        const restore = page.locator('[data-city-json-restore]');
        await placeAboveNavigation(restore);
        await chooseFiles(page, restore, json('invalid.json','{}'));
        await withinUsableViewport(page.locator('.cpImport [role=alert]'));

        const details = page.locator('[data-city-ocr-choose]');
        await placeAboveNavigation(details);
        await chooseFiles(page, details, [image('left.png'),image('right.png')]);
        await withinUsableViewport(page.locator('#hubCity .cpSmartHeading'));
        const field = page.locator('[data-city-ocr-stat="march.speed"]');
        assert.equal(await page.locator('[data-city-ocr-apply]').isDisabled(),true);
        await field.getByRole('button',{name:'-52.8%',exact:true}).tap();
        await page.locator('[data-city-ocr-apply]').tap();
        await page.locator('[data-city-ocr-updated]').waitFor();
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('aozMyCity_v1')).profiles.global.systems.details.stats['march.speed'].value),'-52.8');

        await placeAboveNavigation(reference);
        await chooseFiles(page, reference, image('stock.png'));
        await withinUsableViewport(page.locator('[data-city-inventory] h4'));
        await page.locator('[data-city-inventory-apply]').tap();
        assert.equal(await page.locator('[data-city-inventory-balance="fuel"]').getAttribute('data-value'),'25');

        const stored = await page.evaluate(() => localStorage.getItem('aozMyCity_v1'));
        await placeAboveNavigation(restore);
        await chooseFiles(page, restore, json('my-city.json',stored));
        await withinUsableViewport(page.locator('.cpImport > p').first());
        await page.locator('[data-city-json-cancel]').tap();
        assert.equal(await page.evaluate(() => localStorage.getItem('aozMyCity_v1')),stored);

        await page.locator('.at-navbtn').first().tap();
        await page.locator('#ntOpen').tap();
        const category = page.locator('#ntPrefs > label').first();
        await category.waitFor();
        const bounds = await category.boundingBox();
        assert(bounds.height >= 44);
        await category.tap({position:{x:Math.round(bounds.width/2),y:bounds.height-6}});
        assert.equal(await category.locator('input').isChecked(),true);
        const save = page.locator('#ntSave');
        await placeAboveNavigation(save);
        await save.tap();
        await withinUsableViewport(page.locator('#ntStatus[data-state=success]'));
        assert(calls.some(packet => packet.action === 'save' && packet.preferences.v3 === true));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
        assert.deepEqual(errors,[]);
      } finally {
        await context.close();
      }
    }
    console.log('City mobile UX: stock language overlay, visible import and backup feedback, notification touch targets and visible save, 320px German and 390px Arabic');
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error);process.exitCode=1;});
