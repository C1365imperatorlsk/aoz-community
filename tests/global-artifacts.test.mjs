import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {plan} from '../collections/artifacts-core.mjs';
import {globalStats,nextBonus,searchEntries,localize} from '../collections/artifact-global.mjs';
import {readFileSync} from 'node:fs';
import {remaining,uiText} from '../collections/artifact-exploration.mjs';
const require=createRequire(import.meta.url);
const data=require('../collections/artifacts.global.json');
const common=require('../collections/artifacts.json');
const progress=require('../collections/artifact-progression.json');
const stats=require('../data/combat-stat-index.js');

test('Global additions do not overwrite shared catalog rows',()=>{
 assert.equal(common.artifacts.length,57);
 assert.equal(common.sets.length,7);
 assert.equal(data.artifacts.length,10);
 assert.equal(new Set(data.artifacts.map(x=>x.fragment)).size,10);
 assert.equal(Object.values(data.rows).flat().length,742);
 for(const {id,maxStars} of data.artifacts){
  const rows=data.rows[id];
  assert.equal(progress.rows[id],undefined);
  assert.equal(rows.at(-1)[0],maxStars);
  assert.equal(plan(rows,-1,rows.length-1).total,({21:10998,18:5942,15:2281})[maxStars]);
  for(const [i,[s,ss,c,p,fx]] of rows.entries()){
   assert(c>0&&p>0&&fx.length);
   if(i>0)assert((s===rows[i-1][0]&&ss===rows[i-1][1]+1)||(s===rows[i-1][0]+1&&ss===0));
   for(const [key] of fx)assert(progress.effects[key]&&data.effectNames[key]);
  }
 }
 assert.deepEqual(data.tiers.map(([n])=>n),[4,6,8,10,12,13,14,15]);
 assert.deepEqual(data.tiers.at(-1),[15,[[50397513,128],[50397423,288],[50397424,288]]]);
 assert(data.set.items.every(id=>data.rows[id]));
 assert.equal(progress.sets[data.set.id],undefined);
});

test('Each member must reach the next bonus with whole stars',()=>{
 assert.deepEqual(nextBonus(data.set,[4,6,3,4]),{reached:[],next:4,missing:[0,0,1,0]});
 assert.deepEqual(nextBonus(data.set,[4,6,4,4]),{reached:[4],next:6,missing:[2,0,2,2]});
 assert.equal(nextBonus(data.set,[15,15,15,15]).next,null);
 for(const v of [[15,15,15],[15,15,15,16],[0,0,0,2.5]])assert.throws(()=>nextBonus(data.set,v),RangeError);
});

test('Every locale can find all new items and the set by original or local name',()=>{
 assert.equal(Object.keys(data.translations).length,21);
 for(const [lang,words] of Object.entries(data.translations)){
  assert.equal(words.length,15);
  assert(words.every(t=>t.trim()));
  const entries=searchEntries(data,lang);
  const copy=localize(data,lang);
  assert.equal(entries.length,11);
  assert.equal(entries.at(-1).title,copy.set.label);
  entries.forEach(({title,extra},i)=>{assert.equal(title,words[i]);assert(extra.includes(data.translations.en[i]));assert(!extra.includes('undefined'))});
  for(const map of Object.values(data.effectNames))assert(map[lang].trim());
 }
});

test('Global search sources are independent of the original stat index',()=>{
 const before=JSON.stringify(stats),edition=globalStats(stats,data);
 assert.equal(JSON.stringify(stats),before);
 assert.equal(edition.targets.length,stats.targets.length+11);
 const check=(id,owner,gate,first,last)=>{
  const source=edition.stats[id].sources.find(x=>edition.targets[x.target].option.id===owner);
  assert.deepEqual(source.gate,gate);assert.equal(source.first,first);assert.equal(source.last,last);
 };
 check(50397513,101711880,['setStars',4],1.6,12.8);
 check(50397423,570425398,['artifact',3,0,0],1.5,59.5);
});

test('Catalog cards have distinct images linked to their item IDs',()=>{
 const files=new Set();
 const items=[...common.artifacts,...data.artifacts];
 for(const item of items){
  if(!item.image){assert.equal(item.id,570425398);continue}
  assert.equal(item.image.match(/\d{9}/)?.[0],String(item.id));
  if(data.artifacts.includes(item))assert.equal(item.image,item.id+'.webp');
  const bytes=readFileSync(new URL('../collections/art/'+item.image,import.meta.url));
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  if(item.imageStyle==='icon')assert.equal(bytes.toString('ascii',12,16),'VP8L',item.name);
  files.add(bytes.toString('base64'));
 }
 assert.equal(files.size,items.filter(item=>item.image).length);
 assert(files.size>=66);
 assert(common.artifacts.filter(item=>item.imageStyle==='icon').length>=12);
});

test('Each threshold depends on the lowest member, no bonus is summed twice',()=>{
 assert.deepEqual(nextBonus(data.set,[6,8,5,7]),{reached:[4],next:6,missing:[0,0,1,0]});
 assert.deepEqual(nextBonus(data.set,[0,0,0,0]).missing,[4,4,4,4]);
 for(const [i,n] of data.set.stars.entries()){
  const actual=nextBonus(data.set,[n,n,n,n]);
  assert.deepEqual(actual.reached,data.set.stars.slice(0,i+1));
  assert.equal(actual.next,data.set.stars[i+1]??null);
 }
});
test('Limited exploration counts only valid runs since the full reward',()=>{
 for(const lang of Object.keys(data.translations))assert(Object.values(uiText(lang)).every(v=>v.trim()));
 for(const [done,stock] of [[NaN,0],[0,NaN],[-1,1],[50,0],[1.2,2],[0,-1],[12,1.5],['',0]])assert.equal(remaining(done,stock),null);
 assert.deepEqual(remaining(0,0),{left:50,need:50});
 assert.deepEqual(remaining(17,8),{left:33,need:25});
 assert.deepEqual(remaining(49,2),{left:1,need:0});
});
