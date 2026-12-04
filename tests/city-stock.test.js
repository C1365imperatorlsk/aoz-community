'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Stock = require('../data/city-stock-core.js');

test('recognizes only verified headings in the right order', () => {
  const title = 'Детали ресурсов и ускорений';
  assert.equal(Stock.identify(title,'Сумма предметов','Всего ресурсов'),'balance');
  assert.equal(Stock.identify(title,'Всего ресурсов','Сумма предметов'),null);
  assert.equal(Stock.identify(title,'Общее время ускорения',''),'speed');
  assert.equal(Stock.identify('Другая страница','Общее время ускорения',''),null);
});

test('abbreviations remain estimates; ambiguous numerals are rejected', () => {
  assert.deepEqual(Stock.balance('1.2M'),{n:1200000,text:'1.2M',approx:true});
  assert.equal(Stock.balance('1.26'),null);
  assert.equal(Stock.duration('144 06:45:00'),null);
  assert.equal(Stock.duration('14d 06:65:00'),null);
  assert.deepEqual(Stock.duration('14d 06:45:00'),{n:14*86400+6*3600+45*60,text:'14d 06:45:00',approx:false});
});

test('duplicate values are counted once and disagreeing values are not imported', () => {
  const a = {key:'oil',v:Stock.balance('6.4M')};
  const b = {key:'oil',v:Stock.balance('6.5M')};
  assert.deepEqual(Stock.merge([[a],[a]]),{readings:{oil:a.v},conflicts:[]});
  assert.deepEqual(Stock.merge([[a],[b],[a]]),{readings:{},conflicts:['oil']});
});

test('existing exact values and unrecognized rows are never replaced', () => {
  const previous = {oil:Stock.balance('6405831'),fuel:Stock.balance('42')};
  const next = Stock.apply(previous,{oil:Stock.balance('6.5M'),food:Stock.balance('5M'),uranium:Stock.balance('0')});
  assert.deepEqual(next,{...previous,food:Stock.balance('5M')});
});
