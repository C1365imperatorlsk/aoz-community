/* Account-scoped client for the Hub settings endpoint. UI activation is separate. */
'use strict';
const HubSyncClient = ((HubSyncState) => {
  const idPattern=/^[1-9]\d{0,15}$/;
  const revisionPattern=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
  const own=(x,k)=>Object.hasOwn(x,k);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function parseProfile(profile){
    if(profile===null)return null;
    if(!profile||typeof profile.revision!=='string'||!revisionPattern.test(profile.revision)||
        typeof profile.updatedAt!=='string'||!Number.isFinite(Date.parse(profile.updatedAt)))throw Error('invalid-remote');
    if(profile.data===null)return {revision:profile.revision,updatedAt:profile.updatedAt,data:null};
    const data=HubSyncState.validate(profile.data);
    if(!data)throw Error('invalid-remote');
    return {revision:profile.revision,updatedAt:profile.updatedAt,data};
  }
  function create({storage,request,credential,uuid=()=>crypto.randomUUID()}){
    let account=null, liveCredential='', generation=0, closed=false, queue=Promise.resolve(), review=null, sequence=0;
    const serialize=run=>{const next=queue.then(run,run);queue=next.catch(()=>{});return next};
    const accountStore=(id,key)=>'aozHubCloud_v1:'+id+':'+key;
    function identity(){
      if(closed||!account||credential()!==liveCredential)throw Error('account-changed');
      return account;
    }
    function adapter(){
      const keyFor=k=>accountStore(identity(),'setting:'+k);
      return {
        getItem:k=>{if(!HubSyncState.keys.includes(k))throw Error('unknown-setting');return storage.getItem(keyFor(k))},
        setItem:(k,v)=>{if(!HubSyncState.keys.includes(k))throw Error('unknown-setting');storage.setItem(keyFor(k),v)},
        removeItem:k=>{if(!HubSyncState.keys.includes(k))throw Error('unknown-setting');storage.removeItem(keyFor(k))}
      };
    }
    const scoped=adapter();
    function readLocal(){return HubSyncState.snapshot(k=>scoped.getItem(k))}
    function journal(id){
      const raw=storage.getItem(accountStore(id,'base'));
      if(raw===null)return null;
      const item=JSON.parse(raw);
      if(!item||!revisionPattern.test(item.revision)||!HubSyncState.validate(item.data))throw Error('invalid-journal');
      return item;
    }
    async function call(action,fields={}){
      const expected=identity(),current=generation;
      const response=await request({action, initData:liveCredential,...fields});
      if(current!==generation||identity()!==expected)throw Error('account-changed');
      if(response?.accountId!==expected)throw Error(response?.error||'account-mismatch');
      if(response.ok!==true&&response.error!=='conflict')throw Error(response.error||'unavailable');
      return {status:response.ok===true?'ok':'conflict',profile:parseProfile(response.profile)};
    }
    function apply(id,base,before,values){
      // Do not apply a remote reply over an edit or a switched account.
      if(identity()!==id||!same(before,readLocal()))throw Error('local-changed');
      const backups={};
      for(const key of HubSyncState.keys){
        if(values[key]===before[key])continue;
        backups[key]=scoped.getItem(key);
      }
      if(Object.keys(backups).length)storage.setItem(accountStore(id,'recovery'),JSON.stringify(backups));
      const written=[];
      try{
        for(const key of Object.keys(backups)){
          const next=HubSyncState.restoreValue(key,values[key]??null,backups[key]);
          written.push(key);
          if(next===null)scoped.removeItem(key);else scoped.setItem(key,next);
        }
        storage.setItem(accountStore(id,'base'),JSON.stringify(base));
      }catch(error){
        for(const key of written.reverse())try{if(backups[key]===null)scoped.removeItem(key);else scoped.setItem(key,backups[key]);}catch{}
        throw error;
      }
    }
    function connect(){
      return serialize(async()=>{
        if(closed)throw Error('closed');
        const signed=credential(),check=++generation;
        account=null;liveCredential='';review=null;
        if(typeof signed!=='string'||!signed)throw Error('no-telegram');
        const r=await request({action:'identify',initData:signed});
        if(closed||generation!==check||credential()!==signed)throw Error('account-changed');
        if(r?.ok!==true||typeof r.accountId!=='string'||!idPattern.test(r.accountId))throw Error('auth');
        account=r.accountId;liveCredential=signed;
        return account;
      });
    }
    function migrate(readLegacy,{accountScoped=false}={}){
      return serialize(async()=>{
        const id=identity(), key=accountStore(id,'claimed');
        if(storage.getItem(key)!==null)return false;
        const owner=storage.getItem('aozHubCloud_v1:legacy-owner');
        if(!accountScoped&&owner!==null&&owner!==id)throw Error('legacy-owned-by-other-account');
        const known=readLocal(), source=HubSyncState.snapshot(readLegacy);
        // Record ownership before recording values; a retry for the same account is safe.
        if(!accountScoped)storage.setItem('aozHubCloud_v1:legacy-owner',id);
        for(const [k,value] of Object.entries(source))if(!own(known,k))scoped.setItem(k,value);
        storage.setItem(key,'1');
        return true;
      });
    }
    function presentReview(id,base,local,remote,keys,stale){
      const token=++sequence;
      const views=keys.map(key=>({
        key, device:own(local,key), cloud:own(remote?.data??{},key)
      }));
      review={token,account:id,base:base?.revision??null,local,revision:remote?.revision??null,
        updatedAt:remote?.updatedAt??null,cloud:remote?.data??{},keys:[...keys]};
      return {status:'review',conflicts:[...keys],sections:views,reviewToken:token,stale,changed:[]};
    }
    function reviewBackup(token){
      const id=identity();
      if(!review||review.token!==token||review.account!==id)return null;
      const local={},cloud={};
      for(const key of review.keys){
        local[key]=review.local[key]??null;
        cloud[key]=review.cloud[key]??null;
      }
      return {format:'aoz-hub-conflict-backup',schema:2,accountId:id,cloudRevision:review.revision,
        cloudUpdatedAt:review.updatedAt,local,cloud};
    }
    function readCityArchive(file){
      const id=identity();
      const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
      if(!record(file)||file.format!=='aoz-hub-conflict-backup'||![1,2].includes(file.schema)||
          !record(file.local)||!record(file.cloud))throw Error('archive-invalid');
      if(file.schema===2||own(file,'accountId')){
        if(file.accountId!==id)throw Error('archive-account');
      }
      const rev=file.cloudRevision, at=file.cloudUpdatedAt;
      if(!(rev===null&&at===null)&&!(typeof rev==='string'&&revisionPattern.test(rev)&&
          typeof at==='string'&&Number.isFinite(Date.parse(at))))throw Error('archive-invalid');
      const keys=Object.keys(file.local);
      if(!keys.length||keys.length!==Object.keys(file.cloud).length||keys.some(k=>
          !HubSyncState.keys.includes(k)||!own(file.cloud,k)||(file.local[k]===null&&file.cloud[k]===null)))
        throw Error('archive-invalid');
      for(const side of [file.local,file.cloud]){
        const present=Object.fromEntries(Object.entries(side).filter(([,value])=>value!==null));
        if(!HubSyncState.validate(present))throw Error('archive-invalid');
      }
      if(file.schema===1){
        // Original downloads have no owner. Only a matching review from this
        // verified account can establish provenance, including before resolution.
        const matches=entry=>entry?.format===file.format&&(!own(entry,'accountId')||entry.accountId===id)&&
          entry.cloudRevision===rev&&entry.cloudUpdatedAt===at&&[entry.local,entry.cloud].every(side=>
            record(side)&&Object.keys(side).length===keys.length)&&
          keys.every(k=>entry.local[k]===file.local[k]&&entry.cloud[k]===file.cloud[k]);
        if(!matches(review&&reviewBackup(review.token))){
          const saved=JSON.parse(storage.getItem(accountStore(id,'review-recovery'))||'[]');
          if(!Array.isArray(saved)||!saved.some(matches))throw Error('archive-account');
        }
      }
      return {local:file.local.aozMyCity_v1??null,cloud:file.cloud.aozMyCity_v1??null};
    }
    function archiveReview(id,token){
      const record=reviewBackup(token);
      if(!record)throw Error('review-changed');
      // Keep two revisions in account-only storage. Refuse to write remotely
      // when a backup cannot be persisted.
      const key=accountStore(id,'review-recovery');
      const existing=JSON.parse(storage.getItem(key)||'[]');
      const entries=Array.isArray(existing)?existing:[];
      const size=JSON.stringify(record);
      if(entries[0]&&JSON.stringify(entries[0])===size)return;
      storage.setItem(key,JSON.stringify([record,...entries.slice(0,1)]));
    }
    function sync({allowUpload=false,pick={},reviewToken=null,recreate=false,create=false,canHydrate=null}={}){
      return serialize(async()=>{
        const id=identity(), local=readLocal(), base=journal(id);
        const fetched=await call('read');
        const remote=fetched.profile;
        // Initial hydration is optional after the player starts interacting.
        // Do not write, replace, or select a snapshot in that case.
        if(canHydrate&&!canHydrate()&&(!same(local,remote?.data??{})||!same(local,readLocal())))
          return {status:'deferred',changed:[]};
        if(!same(local,readLocal()))throw Error('local-changed');
        if(remote?.data===null&&!recreate){review=null;return {status:'deleted',changed:[]}}
        const current=remote?.data??{};
        const pending=HubSyncState.merge(base?.data??null,local,current);
        const submitted=reviewToken!==null||Object.keys(pick).length>0;
        const reviewed=submitted&&review&&review.token===reviewToken&&review.account===id&&
          review.revision===(remote?.revision??null)&&review.base===(base?.revision??null)&&
          same(review.local,local)&&same(review.keys,pending.conflicts);
        if(pending.conflicts.length&&(!reviewed||pending.conflicts.some(k=>pick[k]!=='local'&&pick[k]!=='cloud')))
          return presentReview(id,base,local,remote,pending.conflicts,submitted&&!reviewed);
        const resolved=pending.conflicts.length>0;
        if(resolved)archiveReview(id,reviewToken);
        // Never apply a stale choice, even if the conflict disappeared.
        if(submitted&&!reviewed)allowUpload=false;
        review=null;
        const merged=pending.values;
        for(const k of pending.conflicts){
          const selected=pick[k]==='local'?local[k]:current[k];
          if(selected!==undefined)merged[k]=selected;
        }
        const values=HubSyncState.validate(merged);
        if(!values)throw Error('settings-too-large');
        let next=remote;
        if(!same(values,current)||recreate||(create&&!remote)){
          if(!allowUpload)return {status:'upload-needed',changed:[]};
          const sent=await call('write',{expectedRevision:remote?.revision??null,mutationId:uuid(),data:values});
          if(sent.status==='conflict')return {status:'retry',changed:[]};
          if(!sent.profile?.data||!same(sent.profile.data,values))throw Error('invalid-remote');
          next=sent.profile;
        }
        if(next&&canHydrate&&!canHydrate()&&!same(local,values))return {status:'deferred',changed:[]};
        if(next)apply(id,next,local,values);
        return {status:'synced',linked:Boolean(next?.data),resolved,changed:HubSyncState.keys.filter(k=>values[k]!==local[k])};
      });
    }

    function close(){closed=true;generation++;account=null;liveCredential='';review=null}
    const confirmedRevision=()=>journal(identity())?.revision??null;
    const hasLocalChanges=()=>!same(journal(identity())?.data??{},readLocal());
    return Object.freeze({connect,scoped,migrate,sync,reviewBackup,readCityArchive,confirmedRevision,hasLocalChanges,close});
  }
  return Object.freeze({create});
})(typeof module!=='undefined'?require('./hub-sync-state.js'):HubSyncState);
if(typeof module!=='undefined')module.exports=HubSyncClient;
