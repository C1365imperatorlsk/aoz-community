import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {calculate} from '../decorations/calc.mjs';
const require=createRequire(import.meta.url);
const d=require('../decorations/decorations.json');
const stats=require('../data/combat-stat-index.js');

test('New decorations have distinct materials, localized effects and correct ranges',()=>{
 for(const [id,material,levels,cost,stat,value] of [
  [69206026,67240556,10,17,50462851,3400],[69206028,67240566,10,17,50462870,3400],
  [69271562,67240557,10,17,50397255,10.4],[69271564,67240567,10,17,50397254,10.4],
  [67960856,67240560,10,17,50397254,10.4],[69402628,67698902,25,1270,50397255,26.5],
  ...[68485129,68485130,68485131].map(id=>[id,id,1,1,50397254,3])
 ]){
  const item=d.items.find(x=>x.id===id);
  assert.equal(item.levels.length,levels);
  assert.equal(Object.keys(item.names).length,21);
  assert.equal(item.levels.at(-1).effects[0].id,stat);
  assert.equal(item.levels.at(-1).effects[0].value,value);
  assert.equal(calculate(item,0,levels,1).cost[0].left,cost-1);
  assert.deepEqual(calculate(item,levels,levels).cost,[]);
  for(const row of item.levels){
   assert.equal(row.materials[0].id,material);
   for(const effect of [...row.effects,...row.unlocked]){
    if(effect.since)assert(effect.since<=row.level);
    for(const lang of Object.keys(item.names))assert(d.effectLabels[effect.id][lang].trim());
    assert(stats.stats[effect.id].sources.some(s=>stats.targets[s.target].option?.id===id));
   }
  }
 }
 assert.equal(calculate(d.items.find(x=>x.id===69402629),0,1).cost[0].total,40);
});
