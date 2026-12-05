/* Versioned cloud settings contract; never enumerate or upload browser storage. */
'use strict';
const HubSyncState = (() => {
  const locale = /^(?:ru|en|es|vi|ar|zh|hr|it|pt|de|nl|fr|zh-hans|ja|ko|th|tr|pl|ms|id)$/;
  const core = {
    aozHubManualLang:'language', aozHubLang:'language', aozHubWinterDisabled_v1:'boolean',
    'aoz.tactical.home.v1':'home', aozHubBuildSpeedBonus:'bonus',
    aozCityCenter_v1:'object', aozTitanLastCalculation_v1:'object', aozPlanePlannerV1:'array',
    aozPlaneDevelopmentV2:'object', aozTechnologyPlannerV1:'object', aozOfficerHubV2:'object',
    aozOfficerPlannerV1:'object', aozIslandPreviewV1:'object', aozEmpressPlanner_v1:'object',
    aozEmpressDevelopmentV1:'object', aozSpiritDevelopmentV1:'object', 'aoz-biolab-plan-v1':'object',
    aozMessageEditor_v1:'editor', aozMyCity_v1:'city',
    'aozInventory_v1:global':'inventory', 'aozInventory_v1:v3':'inventory'
  };
  const ids = new Set('food oil steel minerals fuel xp universal construction healing recruitment research'.split(' '));
  const keys = Object.freeze(Object.keys(core));
  const byteLen = s => new TextEncoder().encode(s).length;
  const record = x => x!==null && typeof x==='object' && !Array.isArray(x);
  const own = (x,key) => Object.hasOwn(x,key);
  function structure(value, depth=0, counter={count:0}){
    if(++counter.count>14000 || depth>18)return false;
    if(value===null || typeof value==='boolean')return true;
    if(typeof value==='number')return Number.isFinite(value);
    if(typeof value==='string')return value.length<=32768;
    if(Array.isArray(value))return value.every(x=>structure(x,depth+1,counter));
    return record(value)&&Object.entries(value).every(([k,x])=>k.length<=120&&!['__proto__','constructor','prototype'].includes(k)&&structure(x,depth+1,counter));
  }
  function parse(raw,kind){
    if(typeof raw!=='string'||byteLen(raw)>65536)return null;
    if(kind==='language')return locale.test(raw)?raw:null;
    if(kind==='boolean')return /^(?:0|1|true|false)$/.test(raw)?raw:null;
    if(kind==='bonus')return /^\d{1,5}(?:\.\d{1,3})?$/.test(raw)?raw:null;
    try{
      const x=JSON.parse(raw);
      if(!structure(x))return null;
      if(kind==='array')return Array.isArray(x)?JSON.stringify(x):null;
      if(!record(x))return null;
      if(kind==='editor'){
        const out=Object.fromEntries(['templates','favorites','settings','extras'].filter(k=>own(x,k)).map(k=>[k,x[k]]));
        return JSON.stringify(out);
      }
      if(kind==='home'){
        if(Object.keys(x).some(k=>!['pins','recent','showRecent','showDownload','compact','showIntro'].includes(k)))return null;
        const routes=new Set('build city titan plane officer biolab island tech editor download install codes board feedback troops equip artifacts decorations commander recruitment allianceBuildings militaryRanks'.split(' '));
        if(own(x,'pins')&&(!Array.isArray(x.pins)||x.pins.some(v=>!routes.has(v))))return null;
        const defaults={showRecent:true,showDownload:true,compact:false,showIntro:false};
        for(const k of Object.keys(defaults))if(own(x,k)&&typeof x[k]!=='boolean')return null;
        return JSON.stringify({pins:[...new Set(x.pins??['build','titan','codes','editor'])],...Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,x[k]??v]))});
      }
      if(kind==='inventory'){
        if(x.schema!==1||!record(x.rows)||Object.keys(x).length!==2)return null;
        if(!Object.entries(x.rows).every(([k,v])=>ids.has(k)&&record(v)&&Object.keys(v).length===3&&Number.isSafeInteger(v.n)&&v.n>=0&&typeof v.approx==='boolean'&&typeof v.text==='string'&&v.text.length<=64))return null;
      }
      if(kind==='city'){
        if(x.format!=='aoz-city-profile'||!record(x.profiles)||x.schema!==1||
            !['global','v3'].includes(x.version)||Object.keys(x.profiles).some(g=>!['global','v3'].includes(g)))return null;
        for(const profile of Object.values(x.profiles)){
          if(!record(profile)||!record(profile.levels)||!Array.isArray(profile.stock)||!Number.isInteger(profile.target))return null;
          delete profile.detailsUndo;
        }
      }
      return JSON.stringify(x);
    }catch{return null}
  }
  function snapshot(read){
    const out={};
    for(const key of keys){
      const v=read(key);
      if(v===null||v===undefined)continue;
      const cleaned=parse(v,core[key]);
      if(cleaned===null)throw Error('invalid-local:'+key);
      out[key]=cleaned;
    }
    return out;
  }
  function validate(fields){
    if(!record(fields)||Object.keys(fields).some(k=>!own(core,k)))return null;
    const out={};
    for(const key of keys){
      if(!own(fields,key))continue;
      const v=parse(fields[key],core[key]);
      if(v===null)return null;
      out[key]=v;
    }
    return byteLen(JSON.stringify(out))<=196608?out:null;
  }
  // On first pairing, take remote when this device has no value. If both already
  // have different values, make the player decide. Never infer a first-run deletion.
  function merge(base,local,remote){
    for(const fields of [base||{},local,remote])if(!validate(fields))throw Error('invalid-sync-data');
    const values={},conflicts=[];
    for(const key of keys){
      const l=local[key],r=remote[key],b=base?.[key];
      let chosen;
      if(l===r)chosen=l;
      else if(base===null){
        if(l===undefined)chosen=r;
        else if(r===undefined)chosen=l;
        else {conflicts.push(key);continue;}
      }else if(l===b)chosen=r;
      else if(r===b)chosen=l;
      else {conflicts.push(key);continue;}
      if(chosen!==undefined)values[key]=chosen;
    }
    return {values,conflicts};
  }
  // Import only the editor's chosen settings/templates; preserve the live draft.
  function restoreValue(key,remote,local){
    if(!own(core,key))throw Error('unknown-setting');
    const v=remote===null?null:parse(remote,core[key]);
    if(remote!==null&&v===null)throw Error('invalid-cloud:'+key);
    if(key==='aoz.tactical.home.v1'){
      const previous=local===null?{}:JSON.parse(local);
      if(!record(previous))throw Error('invalid-home');
      return JSON.stringify({...v&&JSON.parse(v),...Array.isArray(previous.recent)&&{recent:previous.recent}});
    }
    if(key!=='aozMessageEditor_v1')return v;
    let current={};
    if(local!==null){current=JSON.parse(local);if(!record(current))throw Error('invalid-editor');}
    return JSON.stringify({...v&&JSON.parse(v),...own(current,'draft')&&{draft:current.draft}});
  }
  return Object.freeze({keys,snapshot,validate,merge,restoreValue});
})();
if(typeof module!=='undefined')module.exports=HubSyncState;
