import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {plan} from '../collections/artifacts-core.mjs';
import {winterNotice,allSets,globalStats,nextBonus,searchEntries,localize} from '../collections/artifact-global.mjs';
import {readFileSync} from 'node:fs';
import {remaining,uiText} from '../collections/artifact-exploration.mjs';
const require=createRequire(import.meta.url);
const data=require('../collections/artifacts.global.json');
const [fatal,winter]=allSets(data);
const common=require('../collections/artifacts.json');
const progress=require('../collections/artifact-progression.json');
const stats=require('../data/combat-stat-index.js');

test('Global additions do not overwrite shared catalog rows',()=>{
 assert.equal(common.artifacts.length,57);
 assert.equal(common.sets.length,7);
 assert.equal(data.artifacts.length,15);
 assert.equal(new Set(data.artifacts.map(x=>x.fragment)).size,15);
 assert.equal(data.artifacts.slice(0,10).flatMap(x=>data.rows[x.id]).length,742);
 assert.equal(Object.values(data.rows).flat().length,837);
 for(const {id,maxStars} of data.artifacts){
  const rows=data.rows[id];
  assert.equal(progress.rows[id],undefined);
  assert.equal(rows.at(-1)[0],maxStars);
  assert.equal(plan(rows,-1,rows.length-1).total,id>=570425413?190:({21:10998,18:5942,15:2281})[maxStars]);
  for(const [i,[s,ss,c,p,fx]] of rows.entries()){
   assert(c>0&&p>0&&fx.length);
   if(i>0)assert((s===rows[i-1][0]&&ss===rows[i-1][1]+1)||(s===rows[i-1][0]+1&&ss===0));
   for(const [key] of fx)assert(progress.effects[key]&&data.effectNames[key]);
  }
 }
 assert.deepEqual(fatal.tiers.map(([n])=>n),[4,6,8,10,12,13,14,15]);
 assert.deepEqual(fatal.tiers.at(-1),[15,[[50397513,128],[50397423,288],[50397424,288]]]);
 assert(fatal.items.every(id=>data.rows[id]));
 assert.equal(progress.sets[fatal.id],undefined);
});

test('Each member must reach the next bonus with whole stars',()=>{
 assert.deepEqual(nextBonus(fatal,[4,6,3,4]),{reached:[],next:4,missing:[0,0,1,0]});
 assert.deepEqual(nextBonus(fatal,[4,6,4,4]),{reached:[4],next:6,missing:[2,0,2,2]});
 assert.equal(nextBonus(fatal,[15,15,15,15]).next,null);
 for(const v of [[15,15,15],[15,15,15,16],[0,0,0,2.5]])assert.throws(()=>nextBonus(fatal,v),RangeError);
});

test('Every locale can find all new items and the set by original or local name',()=>{
 assert.equal(Object.keys(data.translations).length,21);
 for(const [lang,words] of Object.entries(data.translations)){
  assert.equal(words.length,20);
  assert(words.every(t=>t.trim()));
  const entries=searchEntries(data,lang);
  const copy=localize(data,lang);
  assert.equal(entries.length,17);
  assert.equal(entries.at(-1).title,copy.sets.at(-1).label);
  entries.forEach(({title,extra},i)=>{assert.equal(title,i===16?winter.labels[lang]:words[i]);assert(extra.includes(i===16?winter.labels.en:data.translations.en[i]));assert(!extra.includes('undefined'))});
  for(const map of Object.values(data.effectNames))assert(map[lang].trim());
 }
});

test('Global search sources are independent of the original stat index',()=>{
 const before=JSON.stringify(stats),edition=globalStats(stats,data);
 assert.equal(JSON.stringify(stats),before);
 assert.equal(edition.targets.length,stats.targets.length+17);
 const check=(id,owner,gate,first,last)=>{
  const source=edition.stats[id].sources.find(x=>edition.targets[x.target].option.id===owner);
  assert.deepEqual(source.gate,gate);assert.equal(source.first,first);assert.equal(source.last,last);
 };
 check(50397513,101711880,['setStars',4],1.6,12.8);
 check(50462871,101711882,['setStars',0],500,3200);
 check(50397423,570425398,['artifact',3,0,0],1.5,59.5);
});

test('Catalog cards have distinct images linked to their item IDs',()=>{
 const files=new Set();
 const items=[...common.artifacts,...data.artifacts];
 for(const item of items){
  if(!item.image){assert([570425398,570425413,570425414,570425415,570425416,570425417].includes(item.id));continue}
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
 assert.deepEqual(nextBonus(fatal,[6,8,5,7]),{reached:[4],next:6,missing:[0,0,1,0]});
 assert.deepEqual(nextBonus(fatal,[0,0,0,0]).missing,[4,4,4,4]);
 for(const [i,n] of fatal.stars.entries()){
  const actual=nextBonus(fatal,[n,n,n,n]);
  assert.deepEqual(actual.reached,fatal.stars.slice(0,i+1));
  assert.equal(actual.next,fatal.stars[i+1]??null);
 }
});
test('Limited exploration counts only valid runs since the full reward',()=>{
 for(const lang of Object.keys(data.translations))assert(Object.values(uiText(lang)).every(v=>v.trim()));
 for(const [done,stock] of [[NaN,0],[0,NaN],[-1,1],[50,0],[1.2,2],[0,-1],[12,1.5],['',0]])assert.equal(remaining(done,stock),null);
 assert.deepEqual(remaining(0,0),{left:50,need:50});
 assert.deepEqual(remaining(17,8),{left:33,need:25});
 assert.deepEqual(remaining(49,2),{left:1,need:0});
});

test('Winter Night uses every member, distinguishes missing from 0 stars and has absolute bonuses',()=>{
 assert.equal(winter.id,101711882);
 assert.deepEqual(winter.items,[570425413,570425416,570425417,570425414,570425415]);
 assert.deepEqual(winter.stars,Array.from({length:19},(_,i)=>i));
 assert.deepEqual(nextBonus(winter,[null,0,0,0,0]).reached,[]);
 assert.deepEqual(nextBonus(winter,[0,0,0,0,0]),{reached:[0],next:1,missing:[1,1,1,1,1]});
 assert.deepEqual(nextBonus(winter,[2,3,4,5,6]),{reached:[0,1,2],next:3,missing:[1,0,0,0,0]});
 assert.equal(nextBonus(winter,[18,18,18,18,18]).next,null);
 for(const [i,row] of winter.tiers.entries())assert.deepEqual(row,[i,[[50462871,500+150*i]]]);
 for(const [i,id] of [570425413,570425414,570425415,570425416,570425417].entries()){
  const rows=data.rows[id];
  assert.equal(rows.length,19);
  for(const [j,[star,ss,c,,fx]] of rows.entries()){
   assert.deepEqual([star,ss,c],[j,0,10]);
   assert.deepEqual(fx,[[[50397214,50397513,50397254,50397427,50397428][i],[120,59,59,120,120][i]-(18-j)*[6,3,3,6,6][i]]]);
  }
  assert.equal(plan(rows,3,18,20).left,130);
 }
});

test('The winter notice is localized and limited to this set and its five items',()=>{
 const ids=[winter.id,...winter.items];
 for(const lang of Object.keys(data.translations)){
  for(const id of ids){
   const {availability,translation}=winterNotice(data,id,lang);
   assert(availability.trim());
   assert.equal(Boolean(translation),lang!=='en');
   if(lang==='ru'){
    assert.equal(availability,'Доступность в игре не подтверждена');
    assert.equal(translation,'Перевод Хаба');
   }
  }
  for(const row of [...common.artifacts,...data.artifacts,...common.sets,fatal]){
   if(!ids.includes(row.id))assert.equal(winterNotice(data,row.id,lang),null);
  }
 }
});

test('Winter item activation costs 10 and upgrading from an owned zero costs 180',()=>{
 for(const id of winter.items){
  const rows=data.rows[id];
  assert.equal(plan(rows,-1,0).total,10);
  assert.equal(plan(rows,-1,18).total,190);
  assert.equal(plan(rows,0,18).total,180);
  for(let i=1;i<=18;i++)assert.equal(plan(rows,i-1,i).total,10);
 }
 assert.equal(data.effectNames[50462871].ru,'Лимит войск в межсерверной битве');
});
