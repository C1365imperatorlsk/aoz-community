import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
test('board filter labels are translated in every supported language', async () => {
  const read = name => readFile(new URL('../data/' + name, import.meta.url), 'utf8');
  const scope = vm.createContext({});
  vm.runInContext(await read('board09-locales.js'), scope);
  const locales = scope.AOZBoard09Locales;
  const ui = await read('board09.js');
  const filter = ui.slice(ui.indexOf('function filterForm()'), ui.indexOf('function listingMetadata'));
  const keys = [...filter.matchAll(/\[\s*['"]([A-Za-z0-9_]+)['"]\s*,\s*['"][a-z][a-z_]+['"]\s*,\s*\{/g)].map(m => m[1]);
  assert.equal(keys.length, 12);
  for (const key of ['tradeSide','tradeSubject','resourceType','resourceAmount','category_account_buy','category_rss_buy','category_rss_sale']) assert.ok(locales.has('en',key));
  assert.equal(locales.languages.length, 21);
  for (const key of locales.keys) assert.ok(locales.has('pt', key), 'pt:' + key);
  for (const lang of locales.languages) for (const key of keys) {
    assert.ok(locales.has(lang, key), lang + ':' + key);
    assert.notEqual(locales.t(lang,key), locales.t(lang,'error_default'), lang + ':' + key);
  }
});

test('Georgian board copy has every English key and the same parameters', async () => {
  const scope = vm.createContext({});
  for (const name of ['hub-locales.js','board09-locales.js']) {
    vm.runInContext(await readFile(new URL('../data/' + name, import.meta.url), 'utf8'), scope);
  }
  const locales = scope.AOZBoard09Locales;
  assert.equal(locales.bcp47('ka-GE'),'ka');
  const tokens = {count:'XcountX',done:'XdoneX',total:'XtotalX',percent:'XpercentX',version:'XversionX',username:'XusernameX'};
  const placeholders = text => text.match(/X\w+?X/g)?.sort() || [];
  for (const key of locales.keys) {
    assert.ok(locales.has('ka',key),key);
    const translated = locales.t('ka',key,tokens);
    assert.deepEqual(placeholders(translated),placeholders(locales.t('en',key,tokens)),key);
    if (!key.startsWith('game_')) assert.match(translated,/[ა-ჰ]/u,key);
  }
});

test('all 21 Hub languages contain every board message and identical placeholders',async()=>{
 const scope=vm.createContext({});
 for(const file of ['hub-locales.js','board09-locales.js'])vm.runInContext(await readFile(new URL('../data/'+file,import.meta.url),'utf8'),scope);
 const locales=scope.AOZBoard09Locales,expected=vm.runInContext('HubLocales.supported',scope);
 assert.deepEqual([...locales.languages],[...expected]);assert.equal(expected.length,21);
 const values=Object.fromEntries('count done total percent version username game category value min max'.split(' ').map(k=>[k,'X'+k+'X']));
 const markers=s=>s.match(/X\w+?X/g)?.sort()||[];
 for(const lang of expected)for(const key of locales.keys){
  assert.ok(locales.has(lang,key),lang+':'+key);
  assert.deepEqual(markers(locales.t(lang,key,values)),markers(locales.t('en',key,values)),lang+':'+key);
 }
 assert.equal(locales.bcp47('zh-CN'),'zh-Hans');
 assert.equal(locales.bcp47('zh-TW'),'zh-Hant');
});
