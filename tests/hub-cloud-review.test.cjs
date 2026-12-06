'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {create}=require('../data/hub-sync-client.js');
const KEY='aozHubBuildSpeedBonus';
const memory=()=>{
 const m=new Map();
 return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
};
function fixture(){
 const states={};
 let writes=0,lose=false;
 const set=(value)=>{states.profile={data:{[KEY]:value},revision:randomUUID(),updatedAt:new Date().toISOString()};};
 set('10');
 function device(storage=memory()){
   let signing='fixture-normal-telegram-launch';
   const client=create({storage,credential:()=>signing,request:async req=>{
     if(req.action==='identify')return {ok:true,accountId:'7001'};
     if(req.action==='read')return {ok:true,accountId:'7001',profile:structuredClone(states.profile)};
     assert.equal(req.action,'write');
     if(req.expectedRevision!==states.profile.revision)
       return {ok:false,error:'conflict',accountId:'7001',profile:structuredClone(states.profile)};
     writes++;
     states.profile={data:structuredClone(req.data),revision:randomUUID(),updatedAt:new Date().toISOString()};
     if(lose){lose=false;throw new TypeError('connection lost after write');}
     return {ok:true,accountId:'7001',profile:structuredClone(states.profile)};
   }});
   return {client,storage,switchAccount:()=>{signing='new-telegram-launch';}};
 }
 return {state:states,device,set,writes:()=>writes,lose:()=>{lose=true;}};
}
async function conflicted(){
 const f=fixture(), a=f.device(), b=f.device();
 await Promise.all([a.client.connect(),b.client.connect()]);
 await Promise.all([a.client.sync(),b.client.sync()]);
 a.client.scoped.setItem(KEY,'20'); await a.client.sync({allowUpload:true});
 b.client.scoped.setItem(KEY,'30'); const review=await b.client.sync({allowUpload:true});
 assert.equal(review.status,'review');assert.deepEqual(review.conflicts,[KEY]);
 return {f,a,b,review};
}
const choice=(review,source)=>({allowUpload:true,reviewToken:review.reviewToken,pick:{[KEY]:source}});
test('explicit cloud choice changes only local copy and archives both versions',async()=>{
 const {f,b,review}=await conflicted(), writes=f.writes();
 const backup=b.client.reviewBackup(review.reviewToken);
 assert.equal(backup.local[KEY],'30');assert.equal(backup.cloud[KEY],'20');
 const done=await b.client.sync(choice(review,'cloud'));
 assert.equal(done.resolved,true);assert.equal(f.writes(),writes);
 assert.equal(b.client.scoped.getItem(KEY),'20');assert.equal(f.state.profile.data[KEY],'20');
 assert.deepEqual(JSON.parse(b.storage.getItem('aozHubCloud_v1:7001:review-recovery')),[backup]);
});
test('a changed cloud revision invalidates the prior local choice',async()=>{
 const {f,b,review}=await conflicted(), writes=f.writes();
 f.set('40');
 const stale=await b.client.sync(choice(review,'local'));
 assert.equal(stale.status,'review');assert.equal(stale.stale,true);
 assert.notEqual(stale.reviewToken,review.reviewToken);
 assert.equal(f.writes(),writes);assert.equal(f.state.profile.data[KEY],'40');
 assert.equal(b.client.reviewBackup(stale.reviewToken).cloud[KEY],'40');
 const done=await b.client.sync(choice(stale,'local'));
 assert.equal(done.resolved,true);assert.equal(f.state.profile.data[KEY],'30');
});
test('a new edit on the device also invalidates the prior cloud choice',async()=>{
 const {f,b,review}=await conflicted(), writes=f.writes();
 b.client.scoped.setItem(KEY,'55');
 const stale=await b.client.sync(choice(review,'cloud'));
 assert.equal(stale.status,'review');assert.equal(stale.stale,true);
 assert.equal(b.client.scoped.getItem(KEY),'55');assert.equal(f.writes(),writes);
});
test('lost response after successful write reconciles with a read, no second write',async()=>{
 const {f,b,review}=await conflicted(), writes=f.writes();
 f.lose();await assert.rejects(b.client.sync(choice(review,'local')),/connection lost/);
 assert.equal(f.writes(),writes+1);
 const done=await b.client.sync({allowUpload:true});
 assert.equal(done.status,'synced');assert.equal(f.writes(),writes+1);
 assert.equal(b.client.scoped.getItem(KEY),'30');
 assert.equal(JSON.parse(b.storage.getItem('aozHubCloud_v1:7001:review-recovery'))[0].cloud[KEY],'20');
});
test('cannot apply an old choice or read its backup after Telegram account changes',async()=>{
 const {f,b,review}=await conflicted(), writes=f.writes();
 b.switchAccount();
 await assert.rejects(b.client.sync(choice(review,'local')),/account-changed/);
 assert.throws(()=>b.client.reviewBackup(review.reviewToken),/account-changed/);
 assert.equal(f.writes(),writes);
});
test('refusing the local backup prevents overwriting the cloud',async()=>{
 const {f,b,review}=await conflicted(), writes=f.writes();
 const save=b.storage.setItem.bind(b.storage);
 b.storage.setItem=(k,v)=>{if(k.endsWith(':review-recovery'))throw Error('storage full');save(k,v);};
 await assert.rejects(b.client.sync(choice(review,'local')),/storage full/);
 assert.equal(f.writes(),writes);assert.equal(f.state.profile.data[KEY],'20');
});

test('unbound beta.16 downloads require an exact review belonging to the verified account', async () => {
 const {a,b,review}=await conflicted();
 const archive=b.client.reviewBackup(review.reviewToken);
 assert.equal(archive.schema,2);assert.equal(archive.accountId,'7001');
 const legacy={...archive,schema:1};delete legacy.accountId;
 assert.deepEqual(b.client.readCityArchive(legacy),{local:null,cloud:null});
 assert.throws(()=>a.client.readCityArchive(legacy),/archive-account/);
 await b.client.sync(choice(review,'cloud'));
 // The device journal can itself have been written by the previous app version.
 b.storage.setItem('aozHubCloud_v1:7001:review-recovery',JSON.stringify([legacy]));
 assert.deepEqual(b.client.readCityArchive(legacy),{local:null,cloud:null});
 assert.throws(()=>b.client.readCityArchive({...legacy,local:{[KEY]:'31'}}),/archive-account/);
 assert.throws(()=>b.client.readCityArchive({...archive,accountId:'7002'}),/archive-account/);
 assert.throws(()=>b.client.readCityArchive({...archive,accountId:undefined}),/archive-account/);
 assert.throws(()=>b.client.readCityArchive({...archive,cloud:{}}),/archive-invalid/);
 assert.throws(()=>b.client.readCityArchive({...archive,cloud:{[KEY]:'invalid'}}),/archive-invalid/);
 b.switchAccount();
 assert.throws(()=>b.client.readCityArchive(archive),/account-changed/);
});
