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
  assert.equal(locales.languages.length, 9);
  for (const key of locales.keys) assert.ok(locales.has('pt', key), 'pt:' + key);
  for (const lang of locales.languages) for (const key of keys) {
    assert.ok(locales.has(lang, key), lang + ':' + key);
    assert.notEqual(locales.t(lang,key), locales.t(lang,'error_default'), lang + ':' + key);
  }
});
