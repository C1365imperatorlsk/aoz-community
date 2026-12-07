'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const data=require(path.join(root,'data/combat-stat-index.js'));
const search=require(path.join(root,'data/combat-stat-search.js'));
const index=search.build(data);
const langs=['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'];
const ids=[50462864,50462865,50462867,50462868,50397350];
test('85 stats, 20 languages, no empty labels or sources',()=>{
 assert.equal(Object.keys(data.stats).length,85);
 for(const [id,s] of Object.entries(data.stats)){
  for(const l of langs)assert.ok(s.labels[l]?.some(x=>typeof x==='string'&&x.trim()),`${id}/${l}`);
  assert.ok(s.sources.length,`${id}: sources`);
 }
});
for(const id of ids)for(const lang of langs)test(`${id}/${lang}: unique localized match and all sources`,()=>{
 const s=data.stats[id], expected=id===50397350?'percent':'absolute';
 assert.equal(s.unit,expected);
 const raw=s.labels[lang][0]+(expected==='percent'?' 5%':' 420000');
 const m=search.resolve(index,raw);assert.equal(m?.state,'match');assert.equal(m.id,String(id));
 const r=search.result(index,m,lang);assert.equal(r.rows.length,id===50397350?1:5);
 assert.equal(r.title,s.labels[lang][0]);
 for(const row of r.rows)assert.doesNotMatch(row.title,/undefined|null/);
 if(id===50397350)assert.deepEqual(r.rows[0].option.id,[201326762,'health',null]);
});
test('Lua-backed English and Malay aliases resolve uniquely',()=>{
 for(const [id,words] of [[50462864,['Source Spirit HP Boost','Nyawa Dewa meningkat']],[50462865,['Source Spirit Attack Boost','Serangan Dewa meningkat']],[50462867,['Empress HP Boost','Nyawa Ratu meningkat']],[50462868,['Empress Attack Boost','Serangan Ratu meningkat']],[50397350,['Biochemical Hospital Wounded Ratio','Kadar Kecederaan Hospital Biokimia']]])for(const w of words){const m=search.resolve(index,w);assert.equal(m?.id,String(id),w);assert.equal(m.state,'match')}
});
test('generic English wound ratio stays ambiguous',()=>assert.equal(search.resolve(index,'Wounded ratio 5%').state,'ambiguous'));
test('wrong unit does not resolve a different Titan stat',()=>assert.equal(search.resolve(index,'Здоровье Источника духа 5%').state,'unitMismatch'));
test('Lucy health stages 3/5/14 match raw catalog, no cumulative double-counting',()=>{
 const source=data.stats[50397350].sources;assert.equal(source.length,1);
 assert.deepEqual(source[0].gate,['level',3]);assert.equal(source[0].first,5);assert.equal(source[0].last,11);
 const html=fs.readFileSync(path.join(root,'biolab-preview.html'),'utf8');
 const bio=JSON.parse(html.match(/<script\b[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/)[1]);
 const stages=pet=>bio.pets[pet].health.flatMap(([stage,,a])=>{let i=a.indexOf(50397350);return i<0?[]:[[stage,a[i+1]/10]]});
 assert.deepEqual(stages(201326762),Array.from({length:14},(_,i)=>[i+3,i+3<5?5:i+3<14?8:11]));
 assert.deepEqual(stages(201326792),[]);
});
test('Titan owners and units are not swapped',()=>{
 for(const [id,who,parts] of [[50462864,0,[1,5]],[50462865,0,[0,4]],[50462867,1,[1,5]],[50462868,1,[0,4]]]){
  const s=data.stats[id];const gear=s.sources.map(x=>({x,t:data.targets[x.target]})).filter(({t})=>t.k==='titan');
  assert.deepEqual(gear.map(({t})=>t.option.titanBonus),parts.map(i=>[who,i,'equipment']));
  for(const {x,t} of gear){assert.deepEqual(x.gate,['level',1]);assert.equal(x.first,parts[0]===1?420000:23000);assert.equal(x.last,parts[0]===1?12600000:690000);assert.match(data.titles[t.title].ru,who?/^Императрица ·/:/^Источник духа ·/);if(!who)assert.doesNotMatch(data.titles[t.title].ru,/Императриц/)}
 }
});
test('generic wound-ratio aliases retain ambiguity on all 15 affected languages',()=>{
 const generic={en:'Wounded ratio',es:'Proporción de heridos',ar:'نسبة الجرحى',zh:'傷兵比例',hr:'Udio ranjenih',it:'Percentuale feriti',pt:'Proporção de feridos',de:'Verwundetes Verhältnis',nl:'Gewonde verhouding','zh-hans':'伤兵比例',ja:'負傷率',ko:'부상률',th:'อัตราบาดเจ็บ',ms:'Nisbah luka',id:'Rasio yang terluka'};
 for(const [l,label] of Object.entries(generic)){
  assert.ok(data.stats[50397350].labels[l].includes(label),l);
  const m=search.resolve(index,label+' 5%');assert.equal(m?.state,'ambiguous',l);assert.deepEqual(search.result(index,m,l).rows,[]);
 }
});
test('the existing biolab adapter accepts Lucy treatment without changing saved health stage',()=>{
 const vm=require('node:vm');
 const html=fs.readFileSync(path.join(root,'biolab-preview.html'),'utf8');
 const bio=JSON.parse(html.match(/<script\b[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/)[1]);
 const tabs=JSON.parse(html.match(/tabs=(\[[^\]]+\])/)[1].replaceAll("'",'"'));
 const fn=html.match(/aozSearchOpen=(function\(pet,requestedTab,branchId\)\{.*?\});L\.onchange=/)[1];
 const ctx={tabs,D:bio,P:{value:'201326792'},tab:'genes',state:{heal201326762:{stage:5}},calls:0,render(){ctx.calls++},$:()=>null};
 const open=vm.runInNewContext('('+fn+')',ctx);
 const r=search.result(index,search.resolve(index,'Доля раненых биозомби 5%'),'ru').rows[0];
 assert.ok(open(...r.option.id));assert.equal(ctx.P.value,'201326762');assert.equal(ctx.tab,'health');assert.equal(ctx.calls,1);assert.equal(ctx.state.heal201326762.stage,5);
 assert.equal(open(123,'health',null),false);assert.equal(open(201326762,'unknown',null),false);assert.equal(ctx.calls,1);
 const hub=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(hub.includes('frame.contentWindow?.aozSearchOpen?.(pet,tab,branchId)'));
});
test('each target stat rejects opposite unit and keeps section filtering on all 20 languages',()=>{
 for(const id of ids)for(const l of langs){
  const s=data.stats[id],w=s.labels[l][0],correct=id===50397350?' 5%':' 420000';
  const wrong=id===50397350?' 5':' 420000%';
  assert.equal(search.resolve(index,w+wrong)?.state,'unitMismatch',`${id}/${l}`);
  const m=search.resolve(index,w+correct);const expected=id===50397350?'biolab':'titan';
  const out=search.result(index,m,l,k=>k===expected);assert.equal(out.rows.length,id===50397350?1:2);
  assert(out.rows.every(r=>r.k===expected));
 }
});
