const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../data/city-video-import.js');
const sample=(time,n,quality=1)=>({time,signature:new Uint8Array(4608).fill(n),quality});
test('repeated screen keeps the sharper frame',()=>assert.equal(api.select([sample(0,20),sample(1,20,2)]).selected[0].time,1));
test('distinct screens are retained in time order',()=>assert.deepEqual(api.select([sample(3,40),sample(0,20)]).selected.map(s=>s.time),[0,3]));
test('limit is explicit and endpoints retained',()=>{const r=api.select(Array.from({length:30},(_,i)=>sample(i,i*5)));assert.equal(r.truncated,true);assert.equal(r.unique,30);assert.equal(r.selected.length,24);assert.equal(r.selected[0].time,0);assert.equal(r.selected.at(-1).time,29);});
test('cancelled extraction never opens a video',async()=>{const a=new AbortController();a.abort();await assert.rejects(api.extract({size:1},{signal:a.signal}),{name:'AbortError'});});
test('oversized input rejected before decoding',async()=>assert.rejects(api.extract({size:api.limits.bytes+1}),/video-size/));
