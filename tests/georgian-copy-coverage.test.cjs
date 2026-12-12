'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const root = path.resolve(__dirname, '..');
const georgian = /\p{Script=Georgian}/u;
const read = file => fs.readFileSync(path.join(root, 'data', file + '.js'), 'utf8');
const scope = vm.createContext({});
for (const file of ['city-import-details', 'city-import-ka', 'city-stock-game-words', 'officer-learnable', 'plane-ui',
    'titan-talents/empress-planner']) {
  vm.runInContext(read(file), scope, {filename: file});
}

test('Georgian review copy covers every import section and stat without an OCR profile', () => {
  const {screen, copy, stock} = vm.runInContext('({screen: CityImportDetails, copy: CityImportGeorgianCopy, stock: CityStockGame})', scope);
  assert.deepEqual(Object.keys(copy.sections).sort(), Object.keys(screen.sections).sort());
  assert.deepEqual(Object.keys(copy.stats).sort(), Array.from(screen.stats, stat => stat.id).sort());
  assert.deepEqual(Object.keys(copy.languages).sort(), Object.keys(stock.profiles).sort());
  assert(Array.from(screen.languages).every(language => copy.languages[language]));
  for (const value of [copy.title, ...Object.values(copy.sections), ...Object.values(copy.stats), ...Object.values(copy.languages)]) {
    assert.match(value, georgian);
  }
  assert.equal(screen.profile('ka'), undefined);
  assert.equal(screen.profile('ka-GE'), undefined);
});

test('Georgian planner copy aligns with skill descriptions and fallback controls', () => {
  const tables = vm.runInContext(`[
    officerLearnableData.words, officerRulesExtra, officerActiveMechanics, officerMechanicWords,
    planeActiveDescriptions, epDescriptions, titanEffectAuditText, edAwakeDesc, msEffectText, msSkinText
  ]`, scope);
  for (const {en, ka} of tables) {
    assert.equal(ka.length, en.length);
    for (let i = 0; i < en.length; i++) if (en[i]) assert.match(ka[i], georgian);
  }
});

test('Translated and original report wording resolve to the same stat and source IDs', () => {
  const combat = require('../data/combat-stat-search.js');
  const data = require('../data/combat-stat-index.js');
  const search = combat.build(data);
  const matches = ['ჯარის შეტევა', 'Troop attack'].map(text => combat.resolve(search, text + ' +1%'));
  assert.deepEqual(matches[0], matches[1]);
  assert.equal(matches[0].id, '50397254');
  const result = combat.result(search, matches[0], 'ka');
  assert.equal(result.title, 'ჯარის შეტევა');
  assert(result.rows.length > 0);
  assert(result.rows.every(row => !/\bStage\b|\bundefined\b/u.test(row.description)));
});
