const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../data/city-video-import.js');
const sample=(time,n,quality=1)=>({time,signature:new Uint8Array(4608).fill(n),quality});
test('repeated screen keeps the sharper frame',()=>assert.equal(api.select([sample(0,20),sample(1,20,2)]).selected[0].time,1));
test('distinct screens are retained in time order',()=>assert.deepEqual(api.select([sample(3,40),sample(0,20)]).selected.map(s=>s.time),[0,3]));
test('limit is explicit and endpoints retained',()=>{const r=api.select(Array.from({length:30},(_,i)=>sample(i,i*5)));assert.equal(r.truncated,true);assert.equal(r.unique,30);assert.equal(r.selected.length,24);assert.equal(r.selected[0].time,0);assert.equal(r.selected.at(-1).time,29);});
test('cancelled extraction never opens a video',async()=>{const a=new AbortController();a.abort();await assert.rejects(api.extract({size:1},{signal:a.signal}),{name:'AbortError'});});
test('oversized input rejected before decoding',async()=>assert.rejects(api.extract({size:api.limits.bytes+1}),/video-size/));

test('scroll registration finds signed displacement and rejects blank signatures',()=>{
  let seed=42;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>16)%201-100;};
  const source=Int16Array.from({length:400*39},random);
  const a=source.slice(0,335*39),b=source.slice(27*39,362*39);
  assert.equal(api.alignScroll(a,b).shift,27);
  assert.equal(api.alignScroll(b,a).shift,-27);
  assert.equal(api.alignScroll(a,new Int16Array(335*39)),null);
});
test('unknown scroll transition keeps both samples instead of assuming overlap',()=>{
  const a={time:1,scroll:new Int16Array(335*39),quality:0};
  const b={time:2,scroll:new Int16Array(335*39),quality:0};
  const r=api.selectScroll([a,b]);
  assert.equal(r.groups,2);assert.equal(r.selected.length,2);
});
test('retry timestamps are bounded, deduplicated and sorted',()=>{
  assert.deepEqual(api.retrySelection([3,1,3],4),[1,3]);
  for(const a of [[],[4],[-1],[NaN],Array(25).fill(1)])assert.throws(()=>api.retrySelection(a,4),/video-retry-times/);
});

test('reserve ranking targets a missing row between recognized rows',()=>{
  const mk=id=>({stat:{id},entry:{value:'1'},score:1});
  const rows=['a','c'].map(id=>({stat:{id},readings:[{entry:{value:'1'}}],review:false}));
  const r=api.planRetries({statIds:['a','b','c'],rows,observations:[{found:[mk('a')]},{found:[mk('c')]}],times:[5,9],reserveTimes:[0,5,6.25,7,9,20],count:1});
  assert.equal(r.length,1);assert(r[0]>=6&&r[0]<=8);
});
test('retry stops when all values are reliable',()=>{
  const row={stat:{id:'a'},entry:{value:'1'},score:1};
  assert.deepEqual(api.planRetries({statIds:['a'],rows:[{stat:row.stat,readings:[{entry:row.entry}],review:false}],observations:[{found:[row]}],times:[5],reserveTimes:[6,8]}),[]);
});
test('reserve ranking does not exhaust partial recordings chasing unrecorded categories',()=>{
  const row={stat:{id:'c'},entry:{value:'1'},score:1};
  const r=api.planRetries({statIds:['a','b','c','d','e'],rows:[{stat:row.stat,readings:[{entry:row.entry}],review:false}],observations:[{found:[row]}],times:[5],reserveTimes:[5,6,9,30],count:6});
  assert.equal(r.length,2);assert(!r.includes(5));assert(!r.includes(30));
});

test('visual priority retains all deferred timestamps and can be disabled',()=>{
  const samples=[0,1,2,3].map((time,i)=>({time,signature:new Uint8Array(180*400).fill(i===1||i===2?170:30)}));
  const r=api.prioritizeSamples(samples,true);
  assert.equal(r.gated,true);assert.deepEqual(r.primary.map(s=>s.time),[1,2]);assert.deepEqual(r.deferredTimes,[0,3]);
  assert.equal(api.prioritizeSamples(samples,false).primary.length,4);
  assert.equal(api.prioritizeSamples([samples[0],samples[1]],true).gated,false);
  assert.equal(api.detailsLike(new Uint8Array(48*96)),false);
});
test('fallback explores unused regions instead of repeatedly probing one screen',()=>{
  assert.deepEqual(api.fallbackTimes([0,1,2,3,4,5,6],[2,3,4],2),[0,6]);
  assert.deepEqual(api.fallbackTimes([1,2],[1,2],2),[]);
});

test('exact unreadable label prioritizes adjacent reserve frames over already complete rows',()=>{
  const mk=(id,entry)=>({stat:{id},entry,score:1});
  const rows=[{stat:{id:'a'},readings:[{entry:{value:'1'}}],review:true},{stat:{id:'b'},readings:[{entry:null}],review:true,incomplete:true}];
  const r=api.planRetries({statIds:['a','b'],rows,observations:[{found:[mk('a',{value:'1'})]},{found:[mk('b',null)]}],times:[4,10],reserveTimes:[3,5,9.5,10.5,11],count:2});
  assert.deepEqual(r,[9.5,10.5]);
});

test('fuzzy unreadable label is a reserve-search hint only',()=>{
  const result=api.planRetries({statIds:['a'],rows:[{stat:{id:'a'},readings:[{entry:null}],incomplete:true,review:true}],observations:[{found:[{stat:{id:'a'},entry:null,score:.89}]}],times:[10],reserveTimes:[2,9.5,10.5,18],count:2});
  assert.deepEqual(result,[9.5,10.5]);
});

test('adaptive workers require known resource hints and bounded video size',()=>{
  const ready={requested:'auto',device:{deviceMemory:8,hardwareConcurrency:8},frames:7,pixels:1152000,bytes:25000000};
  assert.equal(api.chooseWorkers(ready),2);
  for(const change of [{device:undefined},{device:{deviceMemory:4,hardwareConcurrency:8}},{device:{deviceMemory:8,hardwareConcurrency:4}},{preferred:'ar'},{frames:3},{pixels:4000000},{bytes:50000000},{requested:1}])
    assert.equal(api.chooseWorkers({...ready,...change}),1);
  assert.equal(api.chooseWorkers({requested:2,preferred:'ar'}),1);
  assert.equal(api.chooseWorkers({requested:2,preferred:'ru'}),2);
});

test('initial frame budget leaves room for retries without increasing hard cap',()=>{
  const samples=Array.from({length:30},(_,i)=>sample(i,i*5));
  for(const budget of [0,2,4,6]){
    const r=api.select(samples,api.limits.frames-budget);
    assert.equal(r.selected.length,24-budget);
    assert.equal(r.selected[0].time,0);
    assert.equal(r.selected.at(-1).time,29);
    assert.equal(r.truncated,true);
  }
  assert.equal(api.select(samples.slice(0,4),20).selected.length,4);
  for(const n of [0,1,25,2.5])assert.throws(()=>api.select(samples,n),/video-frame-budget/);
});
test('nearby sharper reserve frames win without jumping to a distant frame',()=>{
  const rows=[{stat:{id:'a'},readings:[{entry:null}],review:true,incomplete:true}];
  const result=api.planRetries({statIds:['a'],rows,observations:[{found:[{stat:{id:'a'},score:1,entry:null}]}],
    times:[10],reserveTimes:[9,9.5,10.5,11,20],reserveQuality:{9:10,9.5:2,10.5:3,11:8,20:100},count:2});
  assert.deepEqual(result,[9,11]);
});
test('an incomplete split value targets other observed frames, not just its first appearance',()=>{
  const row={stat:{id:'a'},entry:{unit:'split',base:'10'},score:1};
  const result=api.planRetries({statIds:['a'],rows:[{stat:row.stat,readings:[{entry:row.entry}],review:true,incomplete:true}],
    observations:[{found:[row]},{found:[row]}],times:[2,10],reserveTimes:[0,9.5,10.5,20],count:2});
  assert.deepEqual(result,[9.5,10.5]);
});

test('scroll deduplication keeps distinct text even when global luminance matches',()=>{
  const a={...sample(0,180),scroll:new Int16Array(13065)};
  const b={...sample(1,180),scroll:new Int16Array(13065)};
  // A small set of changed characters is easy to miss in the whole image.
  for(let i=0;i<113;i++)b.scroll[100+i*3]=40;
  assert.deepEqual(api.select([a,b]).selected.map(x=>x.time),[0,1]);
  const repeat={...b,time:2,quality:3,scroll:b.scroll.slice()};
  repeat.scroll[20]=13;
  assert.deepEqual(api.select([a,b,repeat]).selected.map(x=>x.time),[0,2]);
  const noScroll={...b,time:3,scroll:undefined};
  assert.equal(api.select([b,noScroll]).selected.length,1);
  assert.equal(api.select([a,b],2).selected.length,2);
});

 test('bracketed missing values take precedence over many complete review rows',()=>{
  const ids=['a','b','c','d','e','f','g','h','gap','i'];
  const mk=id=>({stat:{id},entry:{unit:'percent',value:'1'},score:1});
  const earlier=ids.slice(0,7).map(mk), left=mk('h'), right=mk('i');
  const rows=[...earlier,left,right].map(row=>({stat:row.stat,readings:[{entry:row.entry}],review:earlier.includes(row)}));
  const args={statIds:ids,rows,observations:[{found:earlier},{found:[left]},{found:[right]}],times:[2,12,14],reserveTimes:[1,3,4,12.5,13,13.5],count:1};
  const picked=api.planRetries(args);
  assert.equal(picked.length,1);assert.ok(picked[0]>=12.5&&picked[0]<=13.5);
  assert.equal(api.planRetries({...args,reserveTimes:[1,3,4]}).length,1);
});

test('coverage retries prioritize multiple nearby views of the same missing interior row',()=>{
 const mk=(id,y)=>({stat:{id},entry:{unit:'percent',value:'1'},score:1,y});
 const left=mk('a',.19),right=mk('c',.31),next=mk('d',.37),old=mk('e',.5);
 const rows=[left,right,next,old].map(r=>({stat:r.stat,readings:[{entry:r.entry}],review:r===old}));
 const args={statIds:['a','gap','c','d','e'],rows,observations:[{found:[left,right,next]},{found:[old]}],times:[8,20],reserveTimes:[6.5,7.5,8.5,9.5,19,21],count:2};
 const picked=api.planRetries(args);
 assert.equal(picked.length,2);assert(picked.every(t=>t>=6.5&&t<=9.5));
 assert.notEqual(picked[0],picked[1]);
 const noGap=api.planRetries({...args,rows:[...rows,{stat:{id:'gap'},readings:[{entry:{value:'1'}}],review:false}]});
 assert(noGap.every(t=>t>=19));
});
test('coverage location is estimated from two exact adjacent rows at a viewport edge',()=>{
 const mk=(id,y)=>({stat:{id},entry:{unit:'percent',value:'1'},score:1,y});
 const a=mk('a',.78),c=mk('c',.14),d=mk('d',.20);
 const rows=[a,c,d].map(r=>({stat:r.stat,readings:[{entry:r.entry}],review:false}));
 const args={statIds:['a','gap','c','d'],rows,observations:[{found:[a]},{found:[c,d]}],times:[2,8],reserveTimes:[1,3,6.5,7,9,20],count:2};
 assert.equal(api.coverageRetries(args).length,2);
 assert(api.coverageRetries(args).every(t=>t>=6.5&&t<=9));
});
