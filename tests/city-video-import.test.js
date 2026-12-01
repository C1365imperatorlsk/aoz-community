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
