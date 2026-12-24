import {test} from 'node:test';import assert from 'node:assert/strict';
import {deliverPromoBatch} from '../backend/aoz-notifications/promo-worker.ts';
test('100 simulated recipients, max 10 in flight, no sends for revoked consent; distinguish explicit flood and uncertain',async()=>{
 let n=0,peak=0;const sent=[],read=[];
 const opts={category:'v3',recipientIds:Array.from({length:10},(_,i)=>String(i+1)),read:async id=>{read.push(id);return id==='3'?{v3:false,consent_at:'now'}:{v3:true,consent_at:'now',language:'ru'};},send:async id=>{n++;peak=Math.max(peak,n);sent.push(id);await new Promise(r=>setTimeout(r,2));n--;
 if(id==='4')return {httpOk:false,body:{ok:false,error_code:403,description:'Forbidden: bot was blocked by the user'}};
 if(id==='5')return {httpOk:false,body:{ok:false,error_code:429,description:'Too Many Requests',parameters:{retry_after:12}}};
 if(id==='6')throw Error('network');
 return {httpOk:true,body:{ok:true}};}};
 const result=await deliverPromoBatch(opts);
 assert.equal(result.wait,12);assert.equal(result.rows.length,10);assert.equal(result.rows.find(x=>x.id==='3').status,'skipped');assert.equal(result.rows.find(x=>x.id==='4').error_code,403);assert.equal(result.rows.find(x=>x.id==='5').status,'pending');assert.equal(result.rows.find(x=>x.id==='6').status,'uncertain');assert.equal(sent.includes('3'),false);
 assert.equal(peak,9);assert.equal(read.length,10);
 for(let i=0;i<9;i++)await deliverPromoBatch({...opts,recipientIds:Array.from({length:10},(_,j)=>String(11+i*10+j))});
 assert.equal(peak,10);assert.equal(sent.length,99);assert.equal(new Set(sent).size,99);
 await assert.rejects(deliverPromoBatch({...opts,recipientIds:Array.from({length:11},(_,i)=>String(i+1))}),/batch/);
});
