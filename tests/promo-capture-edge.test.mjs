import test from 'node:test';import assert from 'node:assert/strict';
import {captureRequest} from '../backend/aoz-notifications/promo-capture.ts';
const valid={action:'promo_capture_preview',secret:'a'.repeat(64),group:'-1006030999561',sender:'9061504828',owner:'7276873134',message:19,code:'NEW2026'};
test('bounded input, hashes transport secrets, separate preview and approval',async()=>{
 let requests=[];const rpc=async(name,args)=>{requests.push({name,args});return{total:19}};const digest=async x=>'hash-'+x[0];
 for(const x of [{secret:'bad'},{group:'abc'},{sender:'0'},{owner:2},{message:0},{code:'https://foo'}])assert.equal((await captureRequest({...valid,...x},rpc,digest)).status,403);
 assert.equal(requests.length,0);let r=await captureRequest(valid,rpc,digest);assert.equal(r.status,200);assert.equal(requests[0].args.p_key_hash,null);assert.equal(requests[0].args.p_secret_hash,'hash-a');
 r=await captureRequest({...valid,action:'promo_capture_approve',expected:19,capability:'b'.repeat(64)},rpc,digest);assert.equal(r.status,200);assert.equal(requests[1].args.p_key_hash,'hash-b');assert.equal(requests[1].args.p_action,'approve');
 assert.equal((await captureRequest({...valid,action:'promo_capture_approve',capability:'bad'},rpc,digest)).status,400);
});
