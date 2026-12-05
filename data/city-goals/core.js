(function (root,make) {
  const value=make(); if(typeof module==='object'&&module.exports)module.exports=value;else root.AOZCityGoals=value;
})(globalThis,function(){
  'use strict';
  const resources=Object.freeze(['food','oil','steel','minerals','uranium','badges','biochemical']);
  const pools=Object.freeze(['construction','recruitment','universal']);
  const max=32, own=(x,k)=>x!==null&&typeof x==='object'&&Object.hasOwn(x,k);
  const count=(x,min=0,upper=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=upper;
  const speed=x=>typeof x==='number'&&Number.isFinite(x)&&x>-100&&x<=100000;
  const copy=x=>JSON.parse(JSON.stringify(x));
  function parse(v){
    if(v==null)return {schema:1,items:[],universal:true};
    if(v.schema!==1||!Array.isArray(v.items)||v.items.length>max)return null;
    const ids=new Set(),items=[];
    for(const r of v.items){
      if(typeof r?.id!=='string'||!/^[a-z0-9-]{1,45}$/i.test(r.id)||ids.has(r.id))return null;
      ids.add(r.id);
      if(r.kind==='build'){
        if(typeof r.building!=='string'||!/^[a-z][a-zA-Z0-9]{0,24}$/.test(r.building)||!count(r.target,1,100))return null;
        items.push({id:r.id,kind:'build',building:r.building,target:r.target});
      }else if(r.kind==='recruit'){
        if(!count(r.unit,1,1e9)||!count(r.quantity,1,1e6))return null;
        if(r.speed!=null&&!speed(r.speed)||r.observed!=null&&!count(r.observed,1,1e9)||r.capacity!=null&&!count(r.capacity,1,1e6))return null;
        items.push({id:r.id,kind:'recruit',unit:r.unit,quantity:r.quantity,...(r.speed==null?{}:{speed:r.speed}),...(r.observed==null?{}:{observed:r.observed}),...(r.capacity==null?{}:{capacity:r.capacity})});
      }else return null;
    }
    return {schema:1,items,universal:v.universal!==false};
  }
  function edit(value,command){
    const next=parse(value);if(!next||!command)return null;
    const items=next.items, i=items.findIndex(a=>a.id===command.id);
    if(command.type==='add'&&items.length<max)items.push(command.item);
    else if(command.type==='remove'&&i>=0)items.splice(i,1);
    else if(command.type==='move'&&i>=0&&[-1,1].includes(command.by)&&i+command.by>=0&&i+command.by<items.length)[items[i],items[i+command.by]]=[items[i+command.by],items[i]];
    else if(command.type==='universal'&&typeof command.value==='boolean')next.universal=command.value;
    else return null;
    return parse(next);
  }
  function calculate(v,snapshot,adapter) {
    const config=parse(v);if(!config||!snapshot||!adapter)throw TypeError('plan');
    const stock={},remaining={},spent={},uncertain=new Set(),speedup={},speedUncertain=new Set();
    for(const k of resources){const n=snapshot.stock?.[k];stock[k]=count(n)?n:null;remaining[k]=stock[k];spent[k]=0;}
    for(const k of pools) {
      const n=snapshot.speedups?.[k]?.n;speedup[k]=count(n)?n:null;
    }
    const levels={...snapshot.levels}, slots=[], buildSeen=new Set();
    let blockedPrior=false;
    function useCost(k,needed){
      if(!count(needed,1)||!count(spent[k]+needed))throw RangeError('resource total');
      const got=remaining[k]===null?null:Math.min(remaining[k],needed);
      if(got!==null)remaining[k]-=got;
      spent[k]+=needed;
      return {needed,reserved:got,missing:got===null?null:needed-got,approximate:!!snapshot.approximate?.[k],lowerBound:uncertain.has(k)};
    }
    function useTime(kind,n,estimated,partial){
      if(!count(n,1))return null;
      let left=n,unknown=false;const usage={};
      const order=config.universal?[kind,'universal']:[kind];
      for(const k of order) {
        if(speedup[k]===null){
          if(left>0){unknown=true;if(k!== 'universal'&&config.universal)speedUncertain.add('universal');}
          break;
        }
        const used=Math.min(left,speedup[k]);speedup[k]-=used;left-=used;if(used)usage[k]=used;
      }
      return {needed:n,usage,missing:unknown&&left>0?null:left,estimated:estimated||order.some(k=>!!snapshot.speedups?.[k]?.approx),
        lowerBound:partial||order.some(k=>speedUncertain.has(k)),unknown};
    }
    for(const item of config.items){
      const r=adapter.quote(item,{levels:{...levels},snapshot})||{};
      const cost={}, tasks=[], times=[];
      for(const step of (r.steps||[])){
        if(typeof step.key!=='string'||!count(step.level,1,1000))continue;
        const stepId=step.key+':'+step.level;
        if(buildSeen.has(stepId))continue;
        buildSeen.add(stepId);levels[step.key]=Math.max(levels[step.key]||0,step.level);
        tasks.push({key:step.key,level:step.level,unpriced:step.unpriced===true});
        if(step.cost)for(const k of resources)if(count(step.cost[k],1))cost[k]=(cost[k]||0)+step.cost[k];
      }
      for(const k of resources)if(count(r.cost?.[k],1))cost[k]=(cost[k]||0)+r.cost[k];
      const parts=typeof r.times==='function'?r.times(tasks):r.times||[];
      for(const t of parts){
        if(!['construction','recruitment'].includes(t.kind))continue;
        const time=useTime(t.kind,t.seconds,!!t.estimated,!!t.partial);
        times.push({...t,...time});
        if(t.partial===true){speedUncertain.add(t.kind);if(config.universal)speedUncertain.add('universal');}
      }
      const rows=Object.fromEntries(Object.entries(cost).map(([k,n])=>[k,useCost(k,n)]));
      const localUnknown=r.incomplete===true||tasks.some(t=>t.unpriced);
      if(localUnknown)for(const k of resources)uncertain.add(k);
      const short=Object.values(rows).some(r=>r.missing===null||r.missing>0||r.lowerBound);
      slots.push({item,rows,tasks,times,blockedPrior,unavailable:r.unavailable===true,
        verification:r.verification===true,requirements:r.requirements||[],assumptions:r.assumptions||[],incomplete:localUnknown,short});
      blockedPrior=blockedPrior||localUnknown||short||r.unavailable===true||r.verification===true;
    }
    const totals=Object.fromEntries(resources.filter(k=>spent[k]>0).map(k=>[k,{needed:spent[k],have:stock[k],remaining:remaining[k],missing:stock[k]===null?null:Math.max(0,spent[k]-stock[k]),lowerBound:uncertain.has(k),approximate:!!snapshot.approximate?.[k]}]));
    return {slots,totals,levels,speedup,uncertain:[...uncertain],universal:config.universal};
  }
  return Object.freeze({parse,edit,calculate,resources,max,copy});
});
