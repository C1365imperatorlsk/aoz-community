const assert = require('node:assert/strict');
const test = require('node:test');
const { inspectSource, placeholderTokens } = require('../scripts/localization/inventory.cjs');

test('reads keyed locale dictionaries, locale leaves, and array/pipe positions without executing source', () => {
  const source = `
    throw Error("do not execute");
    const keys = 'hello bye'.split(' ');
    const labels = { en: { menu: { open: 'Open', empty: '' } }, ru: { menu: { open: 'Открыть', empty: 'Пусто' } }, es: { menu: { open: 'Abrir' } } };
    const names = { town: { en: 'City Hall', ru: 'Мэрия', es: 'Ayuntamiento', max: 40 } };
    const array = { en: ['Yes', 'No'], ru: ['Да', 'Нет'], es: ['Sí', 'No'] };
    const pipe = { en: 'Hello|Bye', ru: 'Привет|Пока', es: 'Hola|Adiós' };
    const lang = { en: "eng", ru: "rus", es: "spa" };
    const model = { en: { code: 'eng', direction: 'ltr' }, ru: { code: 'rus', direction: 'ltr' }, es: { code: 'spa', direction: 'ltr' } };
    const dynamic = { en: get(), ru: 'Тест', es: 'Prueba' };
  `;
  const { rows, deferred } = inspectSource(source, 'fixture.js');
  const open = rows.find(r => r.id.includes('labels.menu.open'));
  assert.deepEqual(open.values, { en: 'Open', es: 'Abrir', ru: 'Открыть' });
  assert(!Object.hasOwn(rows.find(r => r.id.includes('labels.menu.empty')).values, 'en'));
  assert(rows.some(r => r.id.includes('names.town') && r.values.en === 'City Hall'));
  assert(rows.some(r => r.id.includes('array[1]') && r.values.ru === 'Нет'));
  assert(rows.some(r => r.id.includes('pipe[1]') && r.values.es === 'Adiós'));
  assert(!rows.some(r => r.id.includes('lang')));
  assert(!rows.some(r => r.id.includes('model')));
  assert(deferred.some(r => r.id.includes('dynamic')));
});

test('distinguishes multiple HTML script bodies, offsets line numbers, skips external and JSON scripts', () => {
  const html = `<!doctype html>
<script src="/data/x.js"></script>
<script type="application/json">{"ru":"ни","en":"no","es":"no"}</script>
<script>
const one = { ru: 'Тест', en: 'First', es: 'Primero' };
</script>
<script type="module">const one = { ru: 'Тест', en: 'Later', es: 'Después' };</script>`;
  const { rows, deferred } = inspectSource(html, 'fixture.html');
  assert.deepEqual(rows.map(r => r.line), [5, 7]);
  assert.equal(new Set(rows.map(r => r.id)).size, 2);
  assert(deferred.some(r => r.reason.includes('markup')));
});

test('matches named placeholders as a multiset, but ignores literal percentages and URLs', () => {
  assert.deepEqual(placeholderTokens('20% / %2$s / {{one}} and {count} {count} on https://a/b?q=%20'), ['%2$s', '{count}', '{count}', '{{one}}'].sort());
});

test('translation CSV preserves IDs, source texts and current target; protects formula-like cells', () => {
  const { translatorCsv } = require('../scripts/localization/inventory.cjs');
  const csv = translatorCsv([{
    id: 'file::labels.open', file: 'file', line: 5, kind: 'keyed',
    values: { en: 'Open "menu"', ru: '=Открыть', de: 'Menü öffnen' }
  }], 'de');
  assert.match(csv, /"en","ru","de"/);
  assert.match(csv, /"Open ""menu""","'=Открыть","Menü öffnen"/);
  assert.throws(() => translatorCsv([], 'unsupported'), /Unknown locale/);
});

test('missing and mismatched placeholders are counted, not treated as released localization', (t) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const os = require('node:os');
  const { inventory } = require('../scripts/localization/inventory.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aoz-i18n-inventory-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.writeFileSync(path.join(root, 'index.html'), `<script>const words = { en: "Ready: {done}/{total}", ru: "Готово: {done}/{total}", es: "Listo: {done}", de: "Fertig: {done}/{total}" };</script>`);
  const report = inventory(root);
  assert.equal(report.totals.missing.de, 0);
  assert.equal(report.totals.missing.fr, 1);
  assert.deepEqual(report.placeholderMismatches.map(({locale}) => locale), ['es']);
});
