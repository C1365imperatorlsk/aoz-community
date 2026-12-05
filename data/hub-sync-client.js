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
    if(profile.data===null)return {revision:profile.revision,data:null};
    const data=HubSyncState.validate(profile.data);
    if(!data)throw Error('invalid-remote');
    return {revision:profile.revision,data};
  }
  function create({storage,request,credential,uuid=()=>crypto.randomUUID()}){
    let account=null, liveCredential='', generation=0, closed=false, queue=Promise.resolve();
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
        account=null;liveCredential='';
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
    function sync({allowUpload=false,pick={}, choice, reviewed, recreate=false,create=false}={}){
      return serialize(async()=>{
        const id=identity(), local=readLocal(), base=journal(id);
        const fetched=await call('read');
        if(!same(local,readLocal()))throw Error('local-changed');
        const remote=fetched.profile;
        if(remote?.data===null&&!recreate)return {status:'deleted',changed:[]};
        const current=remote?.data??{};
        const pending=HubSyncState.merge(base?.data??null,local,current);
        const review={revision:remote?.revision??null,baseRevision:base?.revision??null,local};
        const validChoice=Boolean(reviewed)&&same(reviewed,review)&&['local','cloud'].includes(choice);
        const undecided=pending.conflicts.filter(k=>!validChoice&&pick[k]!=='local'&&pick[k]!=='cloud');
        if(undecided.length)return {status:'review', conflicts:undecided, review, changed:[]};
        const merged=pending.values;
        for(const k of pending.conflicts){
          const selected=(validChoice?choice:pick[k])==='local'?local[k]:current[k];
          if(selected!==undefined)merged[k]=selected;
        }
        const values=HubSyncState.validate(merged);
        if(!values)throw Error('settings-too-large');
        let next=remote;
        if(!same(values,current)||recreate||(create&&!remote)){
          if(!allowUpload)return {status:'upload-needed',changed:[]};
          if(validChoice&&choice==='local'&&pending.conflicts.length){
            storage.setItem(accountStore(id,'cloud-recovery'),JSON.stringify(remote));
          }
          const sent=await call('write',{expectedRevision:remote?.revision??null,mutationId:uuid(),data:values});
          if(sent.status==='conflict')return {status:'retry',changed:[]};
          if(!sent.profile?.data||!same(sent.profile.data,values))throw Error('invalid-remote');
          next=sent.profile;
        }
        if(next)apply(id,next,local,values);
        return {status:'synced',linked:Boolean(next?.data),changed:HubSyncState.keys.filter(k=>values[k]!==local[k])};
      });
    }
    function close(){closed=true;generation++;account=null;liveCredential=''}
    return Object.freeze({connect,scoped,migrate,sync,close});
  }
  return Object.freeze({create});
})(typeof module!=='undefined'?require('./hub-sync-state.js'):HubSyncState);
if(typeof module!=='undefined')module.exports=HubSyncClient;
