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

test('all twenty locales identify both screen types and all inventory rows', () => {
  const Game = require('../data/city-stock-game-words.js');
  const langs = 'ru en es vi ar zh hr it pt de nl fr zh-hans ja ko th tr pl ms id'.split(' ');
  assert.deepEqual(Object.keys(Game.profiles).sort(),langs.sort());
  for(const lang of langs){
    const {columns,rows,model}=Game.profiles[lang];
    const [title,item,total,time]=columns.map(a=>a[0]);
    assert.ok(model);
    assert.equal(Game.identify(lang,title,item,total),'balance',lang);
    assert.equal(Game.identify(lang,title,time,''),'speed',lang);
    assert.equal(Game.identify(lang,title,total,item),null,lang);
    assert.equal(Game.identify(lang,'Other screen',item,total),null,lang);
    assert.deepEqual(rows.map((names,i)=>Game.row(lang,i<6?'balance':'speed',names[0])),Object.keys(Stock.labels),lang);
  }
});

test('localized digits, units and durations remain round-trip safe', () => {
  assert.equal(Stock.balance('１２.３万').n,123000);
  assert.equal(Stock.balance('١٫٢M').n,1200000);
  assert.equal(Stock.balance('๒.๓M').n,2300000);
  assert.equal(Stock.balance('1,25億').n,125000000);
  assert.equal(Stock.duration('١٤ يوم ٠٦:٤٥:٠٠').n,14*86400+6*3600+45*60);
  assert.equal(Stock.duration('14日06:45:00').n,14*86400+6*3600+45*60);
  assert.equal(Stock.duration('١٤ يوم ٠٦:٦٥:٠٠'),null);
});
